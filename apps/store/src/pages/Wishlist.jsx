import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api.js";
import { useCart } from "../context/CartContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import PharmacyIcon from "../components/PharmacyIcon.jsx";
import { EmptyState } from "../components/EmptyState.jsx";
import { formatCurrency } from "../lib/formatters.js";

export function Wishlist() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const { addItem } = useCart();
  const { showToast } = useToast();

  async function loadWishlist() {
    try {
      const data = await api("/customer/wishlist");
      setItems(data || []);
    } catch (err) {
      console.error("Failed to load wishlist:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadWishlist();
  }, []);

  async function removeWishlist(productId) {
    try {
      await api("/customer/wishlist/toggle", {
        method: "POST",
        body: JSON.stringify({ productId })
      });
      setItems(items.filter((item) => item.product._id !== productId));
      showToast("Product removed from wishlist", "info");
    } catch {
      showToast("Failed to remove product", "error");
    }
  }

  async function requestStockAlert(product) {
    try {
      await api(`/customer/products/${product._id}/availability-request`, {
        method: "POST",
        body: JSON.stringify({})
      });
      showToast("Back-in-stock request saved", "success");
    } catch (err) {
      showToast(err.message || "Failed to request stock alert", "error");
    }
  }

  async function shareWishlist() {
    const text = items
      .map((item) => {
        const product = item.product;
        return `${product.name} - ${window.location.origin}/products/${product.slug || product._id}`;
      })
      .join("\n");
    if (!text) return;
    try {
      if (navigator.share) {
        await navigator.share({ title: "My Premium Pharmacy wishlist", text });
      } else {
        await navigator.clipboard?.writeText(text);
        showToast("Wishlist copied", "success");
      }
    } catch {
      showToast("Wishlist sharing cancelled", "info");
    }
  }

  if (loading) {
    return (
      <section className="page section-shell">
        <div className="page-heading">
          <span className="eyebrow">Favorites</span>
          <h1>My Wishlist</h1>
        </div>
        <div className="skeleton-line" style={{ height: 180 }} />
      </section>
    );
  }

  return (
    <section className="page section-shell">
      <div className="page-heading">
        <span className="eyebrow">Favorites</span>
        <h1>My Wishlist</h1>
        {items.length > 0 && (
          <button className="button ghost" type="button" onClick={shareWishlist}>
            Share Wishlist
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="Your Wishlist is Empty"
          description="Add supplements, daily care products, and wellness essentials to save them for later."
          buttonText="Explore Shop"
          buttonLink="/shop"
          illustrationType="wishlist"
        />
      ) : (
        <div className="product-grid">
          {items.map((item) => {
            const p = item.product;
            const disabled = p.stockStatus === "Out of Stock";
            return (
              <article className="product-card" key={item._id}>
                <div className="product-image-container">
                  <Link className="product-image image-state-loading" to={`/products/${p.slug || p._id}`}>
                    {p.discountBadge && (
                      <span className="product-badge">
                        <PharmacyIcon name="tag" size={14} className="badge-icon" />
                        {p.discountBadge}
                      </span>
                    )}
                    <div className="product-image-fallback" aria-hidden="true">
                      <span>+</span>
                      <small>{p.category?.name || "Premium Pharmacy"}</small>
                    </div>
                    {p.images?.[0]?.url && (
                      <img
                        src={p.images[0].url}
                        alt={p.name}
                        loading="lazy"
                        className="product-image-img"
                        onLoad={(event) => {
                          event.currentTarget.closest(".product-image")?.classList.add("image-state-loaded");
                        }}
                        onError={(event) => {
                          event.currentTarget.closest(".product-image")?.classList.add("image-state-fallback");
                          event.currentTarget.remove();
                        }}
                      />
                    )}
                  </Link>
                  <button
                    className="image-overlay-btn"
                    type="button"
                    onClick={() => removeWishlist(p._id)}
                    style={{
                      position: "absolute",
                      top: 10,
                      right: 10,
                      zIndex: 10,
                      background: "rgba(255,255,255,0.9)",
                      border: "none",
                      borderRadius: "50%",
                      width: 32,
                      height: 32,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer",
                      boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
                      color: "var(--danger)"
                    }}
                    title="Remove from Wishlist"
                  >
                    <PharmacyIcon name="x" size={16} />
                  </button>
                </div>
                <div className="product-card-body">
                  <span className={`stock-chip ${disabled ? "danger" : p.stockStatus === "Low Stock" ? "warn" : p.isPrescriptionRequired ? "info" : ""}`}>
                    {p.isPrescriptionRequired ? "Prescription Required" : p.stockStatus}
                  </span>
                  <h3>{p.name}</h3>
                  <p className="category-name">{p.category?.name}</p>
                  <div className="price-row">
                    <strong>{formatCurrency(p.price)}</strong>
                    {p.compareAtPrice && <s>{formatCurrency(p.compareAtPrice)}</s>}
                  </div>
                  <div className="card-actions">
                    <button className="button ghost full" type="button" onClick={() => removeWishlist(p._id)}>
                      Remove
                    </button>
                    {disabled ? (
                      <button className="button primary icon-text full" type="button" onClick={() => requestStockAlert(p)}>
                        <PharmacyIcon name="notification" size={16} />
                        Notify Me
                      </button>
                    ) : (
                      <button className="button primary icon-text full" type="button" onClick={() => addItem(p)}>
                        <PharmacyIcon name="shopping-bag" size={16} />
                        Add to Cart
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
