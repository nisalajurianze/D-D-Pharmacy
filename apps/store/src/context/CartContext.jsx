import { createContext, useContext, useEffect, useMemo, useState, useRef } from "react";
import { useToast } from "./ToastContext.jsx";
import { useAuth } from "./AuthContext.jsx";
import { SAFETY_ACKNOWLEDGEMENT_TEXT, requiresSafetyAcknowledgement } from "../lib/productSafety.js";
import { api as apiClient } from "../lib/api.js";

const CartContext = createContext(null);

function clampQuantity(item, quantity) {
  const minimum = Math.max(1, Number(quantity) || 1);
  return typeof item.stockQuantity === "number" ? Math.min(minimum, item.stockQuantity) : minimum;
}

function cartKey(item) {
  return `${item._id}:${item.selectedVariant?._id || "base"}`;
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(() => JSON.parse(localStorage.getItem("pharmacy-cart") || "[]"));
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const { showToast } = useToast();
  const { user } = useAuth();
  const isInitialMount = useRef(true);
  const skipNextSync = useRef(false);

  // Sync with localStorage
  useEffect(() => {
    localStorage.setItem("pharmacy-cart", JSON.stringify(items));
  }, [items]);

  // Fetch cart from server on login
  useEffect(() => {
    let active = true;
    if (user) {
      apiClient("/customer/cart").then(res => {
        if (!active) return;
        if (res?.data?.items) {
          // Optional: merge local items here if desired, but for now we just overwrite with server truth
          // Or merge by keeping server truth and appending local ones that aren't on server
          setItems(currentLocal => {
            const serverItems = res.data.items;
            const merged = [...serverItems];
            const serverKeys = new Set(serverItems.map(cartKey));
            
            // Bring in local items that are not on the server
            for (const item of currentLocal) {
              if (!serverKeys.has(cartKey(item))) {
                merged.push(item);
              }
            }
            
            skipNextSync.current = false; // We should sync the merged result
            return merged;
          });
          if (res.data.couponCode) {
            setAppliedCoupon(res.data.couponCode);
          }
        }
      }).catch(err => {
        console.error("Failed to fetch cart from server", err);
      });
    }
    return () => { active = false; };
  }, [user]);

  // Push cart to server when items change
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    
    if (skipNextSync.current) {
      skipNextSync.current = false;
      return;
    }

    if (user) {
      const timeoutId = setTimeout(() => {
        apiClient("/customer/cart", {
          method: "PUT",
          body: JSON.stringify({ items, couponCode: appliedCoupon })
        }).catch(err => {
          console.error("Failed to sync cart to server", err);
        });
      }, 500); // debounce
      return () => clearTimeout(timeoutId);
    }
  }, [items, appliedCoupon, user]);

  const api = useMemo(
    () => ({
      items,
      appliedCoupon,
      setAppliedCoupon,
      addItem(product, quantity = 1, options = {}) {
        if (requiresSafetyAcknowledgement(product) && !options.skipSafetyAcknowledgement) {
          const accepted = window.confirm(`Pharmacy safety acknowledgement\n\n${SAFETY_ACKNOWLEDGEMENT_TEXT}\n\nThis is not medical advice. Prescription and clinical questions are reviewed by pharmacy staff.`);
          if (!accepted) {
            showToast("Safety acknowledgement is required before adding this item.", "info");
            return false;
          }
        }
        const requestedQuantity = Math.max(1, Number(quantity) || 1);
        setItems((current) => {
          const productKey = cartKey(product);
          const existing = current.find((item) => cartKey(item) === productKey);
          if (existing) {
            return current.map((item) => (
              cartKey(item) === productKey
                ? { ...item, quantity: clampQuantity(item, item.quantity + requestedQuantity) }
                : item
            ));
          }
          return [...current, { ...product, quantity: clampQuantity(product, requestedQuantity) }];
        });
        if (!options.silent) {
          showToast(`${product.name} added to cart`, "success");
        }
        return true;
      },
      updateQuantity(id, quantity) {
        setItems((current) => current.map((item) => (cartKey(item) === id ? { ...item, quantity: clampQuantity(item, quantity) } : item)));
      },
      removeItem(id) {
        setItems((current) => current.filter((item) => cartKey(item) !== id));
        showToast("Item removed from cart", "info");
      },
      clearCart() {
        setItems([]);
        setAppliedCoupon(null);
      },
      getItemSubtotal(item) {
        return item.price * item.quantity;
      }
    }),
    [items, appliedCoupon, showToast]
  );

  return <CartContext.Provider value={api}>{children}</CartContext.Provider>;
}

export function useCart() {
  return useContext(CartContext);
}
