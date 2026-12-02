import { useState, useMemo, useEffect } from "react";
import { Link } from "react-router-dom";
import { Minus, Plus, Trash2, Tag, Percent, ArrowRight } from "lucide-react";
import { useCart } from "../context/CartContext.jsx";
import { ProductCard } from "../components/ProductCard.jsx";
import { EmptyState } from "../components/EmptyState.jsx";
import { api } from "../lib/api.js";
import { useToast } from "../context/ToastContext.jsx";
import { formatCurrency } from "../lib/formatters.js";

export function Cart() {
  const { items, updateQuantity, removeItem, appliedCoupon, setAppliedCoupon } = useCart();
  const [couponCode, setCouponCode] = useState("");
  const [couponError, setCouponError] = useState("");
  const [couponSuccess, setCouponSuccess] = useState("");
  const [validating, setValidating] = useState(false);
  const [suggestedProducts, setSuggestedProducts] = useState([]);
  const [settings, setSettings] = useState(null);
  const [savingId, setSavingId] = useState("");
  const { showToast } = useToast();

  useEffect(() => {
    api("/products?limit=8")
      .then((res) => {
        setSuggestedProducts(res?.docs || []);
      })
      .catch(() => {
        setSuggestedProducts([]);
      });
    api("/settings").then(setSettings).catch(() => setSettings(null));
  }, []);

  const subtotal = useMemo(() => items.reduce((sum, item) => sum + item.price * item.quantity, 0), [items]);

  // Sync coupon when subtotal changes (minimum order amount check)
  useEffect(() => {
    if (appliedCoupon && subtotal < (appliedCoupon.minimumOrderAmount || 0)) {
      setAppliedCoupon(null);
      setCouponSuccess("");
      setCouponError(`Coupon removed: minimum subtotal of ${formatCurrency(appliedCoupon.minimumOrderAmount)} required.`);
    }
  }, [subtotal, appliedCoupon, setAppliedCoupon]);

  const discount = useMemo(() => {
    if (!appliedCoupon) return 0;
    return appliedCoupon.discountType === "percentage"
      ? Math.round(subtotal * (appliedCoupon.discountValue / 100))
      : appliedCoupon.discountValue;
  }, [appliedCoupon, subtotal]);

  const deliveryFee = useMemo(() => {
    if (!subtotal || !settings?.delivery) return 0;
    if (settings.delivery.freeDeliveryAbove > 0 && subtotal >= settings.delivery.freeDeliveryAbove) return 0;
    return settings.delivery.fixedDeliveryFee || 0;
  }, [settings, subtotal]);
  const total = Math.max(subtotal + deliveryFee - discount, 0);
  const deliveryEta = useMemo(() => {
    if (!settings?.delivery || !items.length) return "ETA shown at checkout";
    if (deliveryFee === 0 && subtotal >= (settings.delivery.freeDeliveryAbove || Infinity)) return "Free delivery eligible";
    return "Estimated delivery: 1-2 business days";
  }, [deliveryFee, items.length, settings, subtotal]);

  async function handleApplyCoupon(e) {
    e.preventDefault();
    if (!couponCode.trim()) return;
    setValidating(true);
    setCouponError("");
    setCouponSuccess("");
    try {
      const res = await api(`/orders/coupons/validate/${couponCode.trim()}?subtotal=${subtotal}`);
      setAppliedCoupon(res);
      setCouponSuccess(`Coupon "${res.code}" applied!`);
      setCouponCode("");
    } catch (err) {
      setCouponError(err.message || "Invalid or expired coupon code.");
      setAppliedCoupon(null);
    } finally {
      setValidating(false);
    }
  }

  function handleRemoveCoupon() {
    setAppliedCoupon(null);
    setCouponSuccess("");
    setCouponError("");
    setCouponCode("");
  }

  async function saveForLater(item) {
    const itemKey = `${item._id}:${item.selectedVariant?._id || "base"}`;
    setSavingId(itemKey);
    try {
      await api("/customer/wishlist", { method: "POST", body: JSON.stringify({ productId: item._id }) });
      removeItem(itemKey);
      showToast(`${item.name} saved for later`, "success");
    } catch (err) {
      showToast(err.message || "Please sign in to save this item for later.", "error");
    } finally {
      setSavingId("");
    }
  }

  return (
    <section className="page section-shell">
      <div className="page-header">
        <span className="eyebrow">Checkout Prep</span>
        <h1>Your Pharmacy Cart</h1>
        <p>Review items, apply promo codes, and proceed to secure billing.</p>
      </div>
      {items.length === 0 ? (
        <EmptyState
          title="Your Pharmacy Cart is Empty"
          description="Browse our wide selection of healthcare products, prescription items, and wellness essentials."
          buttonText="Shop Medicines"
          buttonLink="/shop"
          illustrationType="cart"
        />
      ) : (
        <>
          {settings?.delivery?.freeDeliveryAbove > 0 && (
            <div className="cart-free-delivery-banner" style={{ background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: "12px", padding: "12px 18px", marginBottom: "20px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.85rem", fontWeight: 600, marginBottom: "8px" }}>
                <span>
                  {subtotal >= settings.delivery.freeDeliveryAbove
                    ? "🎉 Congratulations! You have unlocked FREE Delivery!"
                    : `Add ${formatCurrency(settings.delivery.freeDeliveryAbove - subtotal)} more to qualify for FREE Delivery`}
                </span>
                <span style={{ color: "var(--accent)", fontWeight: 700 }}>
                  {Math.min(100, Math.round((subtotal / settings.delivery.freeDeliveryAbove) * 100))}%
                </span>
              </div>
              <div style={{ height: "6px", background: "var(--line)", borderRadius: "3px", overflow: "hidden" }}>
                <div
                  style={{
                    height: "100%",
                    width: `${Math.min(100, (subtotal / settings.delivery.freeDeliveryAbove) * 100)}%`,
                    background: subtotal >= settings.delivery.freeDeliveryAbove ? "var(--green)" : "var(--accent)",
                    transition: "width 0.4s ease, background 0.3s ease"
                  }}
                />
              </div>
            </div>
          )}
          <div className="cart-layout">
          <div className="cart-items">
            {items.map((item) => (
              <article className="cart-item" key={item.cartKey || `${item._id}:${item.selectedVariant?._id || "base"}`}>
                <div className="cart-item-thumb">
                  <img
                    src={item.images?.[0]?.url || "/placeholder.jpg"}
                    alt={item.name}
                    onError={(event) => {
                      event.currentTarget.src = "/placeholder.jpg";
                    }}
                  />
                </div>
                <div className="cart-item-details">
                  <strong>{item.name}</strong>
                  <span>{item.category?.name || "General Health"}</span>
                  {item.selectedVariant?.label && <span className="chip outlined">{item.selectedVariant.label}</span>}
                  <div className="price-row">
                    <b>{formatCurrency(item.price)}</b>
                    {item.compareAtPrice && <s>{formatCurrency(item.compareAtPrice)}</s>}
                  </div>
                </div>
                <div className="qty-control">
                  <button type="button" onClick={() => updateQuantity(`${item._id}:${item.selectedVariant?._id || "base"}`, item.quantity - 1)} aria-label="Decrease quantity"><Minus size={14} /></button>
                  <span className="qty-value">{item.quantity}</span>
                  <button type="button" onClick={() => updateQuantity(`${item._id}:${item.selectedVariant?._id || "base"}`, item.quantity + 1)} aria-label="Increase quantity"><Plus size={14} /></button>
                </div>
                <div className="cart-item-actions">
                  <button className="button ghost small" type="button" onClick={() => saveForLater(item)} disabled={savingId === `${item._id}:${item.selectedVariant?._id || "base"}`}>
                    {savingId === `${item._id}:${item.selectedVariant?._id || "base"}` ? "Saving..." : "Save for later"}
                  </button>
                  <button className="icon-button delete-btn" type="button" onClick={() => removeItem(`${item._id}:${item.selectedVariant?._id || "base"}`)} aria-label="Remove item"><Trash2 size={16} /></button>
                </div>
              </article>
            ))}
          </div>
          <aside className="summary-panel">
            <h2>Order Summary</h2>
            <div className="summary-details">
              <span className="summary-row">Subtotal <b>{formatCurrency(subtotal)}</b></span>
              
              {discount > 0 && (
                <span className="summary-row discount-row" style={{ color: "var(--green)" }}>
                  <span><Percent size={14} style={{ marginRight: "4px" }} /> Discount</span>
                  <b>- {formatCurrency(discount)}</b>
                </span>
              )}
              
              <span className="summary-row">Delivery fee <b>{formatCurrency(deliveryFee)}</b></span>
              <span className="summary-row"><span>Delivery preview</span><b>{deliveryEta}</b></span>
              <span className="total-line summary-row">Total <b>{formatCurrency(total)}</b></span>
            </div>

            {/* Coupon Application Panel */}
            <div className="coupon-card-section" style={{ borderTop: "1px solid var(--line)", paddingTop: "16px", marginTop: "16px" }}>
              <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--muted)", display: "block", marginBottom: "8px" }}>Promo Coupon</span>
              
              {appliedCoupon ? (
                <div className="applied-coupon-pill" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "var(--accent-soft)", border: "1px solid color-mix(in oklab, var(--accent) 36%, var(--line))", borderRadius: "12px", padding: "8px 12px", marginBottom: "8px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Tag size={14} style={{ color: "var(--gold)" }} />
                    <span style={{ fontWeight: 600, fontSize: "0.85rem", color: "var(--ink)" }}>{appliedCoupon.code}</span>
                  </div>
                  <button type="button" className="button ghost" onClick={handleRemoveCoupon} style={{ padding: "4px 8px", minHeight: "auto", fontSize: "0.75rem", borderRadius: "8px" }}>Remove</button>
                </div>
              ) : (
                <form onSubmit={handleApplyCoupon} style={{ display: "flex", gap: "8px" }}>
                  <input
                    type="text"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="ENTER COUPON"
                    style={{ minHeight: "42px", padding: "8px 12px", borderRadius: "10px", fontSize: "0.85rem" }}
                  />
                  <button type="submit" className="button primary" disabled={validating || !couponCode.trim()} style={{ padding: "0 12px", minHeight: "42px", minWidth: "80px", fontSize: "0.85rem" }}>
                    {validating ? "..." : "Apply"}
                  </button>
                </form>
              )}
              {couponError && <p style={{ color: "var(--red)", fontSize: "0.8rem", margin: "6px 0 0 0", fontWeight: 500 }}>{couponError}</p>}
              {couponSuccess && <p style={{ color: "var(--green)", fontSize: "0.8rem", margin: "6px 0 0 0", fontWeight: 600 }}>{couponSuccess}</p>}
            </div>

            <Link className="button primary full" style={{ marginTop: '20px' }} to="/checkout">
              Proceed to Checkout <ArrowRight size={16} style={{ marginLeft: "6px" }} />
            </Link>
          </aside>
        </div>
        </>
      )}
      
      {/* Frequently bought items snap scroll rail */}
      {suggestedProducts.length > 0 && (
        <section className="content-section section-shell" style={{ marginTop: "40px" }}>
          <div className="section-heading">
            <div>
              <span className="eyebrow">Hot Products</span>
              <h2>Frequently Bought Together</h2>
              <p>Popular customer selections to complete your wellness cabinet.</p>
            </div>
          </div>
          <div className="rail">
            {suggestedProducts.map((product) => (
              <ProductCard key={product._id} product={product} />
            ))}
          </div>
        </section>
      )}
    </section>
  );
}
