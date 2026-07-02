import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useToast } from "./ToastContext.jsx";
import { SAFETY_ACKNOWLEDGEMENT_TEXT, requiresSafetyAcknowledgement } from "../lib/productSafety.js";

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

  useEffect(() => {
    localStorage.setItem("pharmacy-cart", JSON.stringify(items));
  }, [items]);

  // Related items should be fetched from the API on the Cart page itself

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
