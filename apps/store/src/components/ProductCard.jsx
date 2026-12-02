import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useCart } from "../context/CartContext.jsx";
import { cloudinaryThumb } from "../lib/api.js";
import { formatCurrency } from "../lib/formatters.js";
import PharmacyIcon from "./PharmacyIcon.jsx";

export function ProductCard({ product, isFeatured = false }) {
  const { addItem } = useCart();
  const hasProductImage = Boolean(product.images?.[0]?.url);
  const rawImage = product.images?.[0]?.url || "";
  const image = cloudinaryThumb(rawImage, 480);
  const imageSmall = cloudinaryThumb(rawImage, 320);
  const imageLarge = cloudinaryThumb(rawImage, 720);
  const [imageState, setImageState] = useState(hasProductImage ? "loading" : "fallback");
  const [justAdded, setJustAdded] = useState(false);
  const defaultVariant = product.variants?.length
    ? product.variants.find((v) => v.stockStatus !== "Out of Stock") || product.variants[0]
    : null;
  const effectivePrice = defaultVariant?.price ?? product.price;
  const effectiveCompareAt = defaultVariant?.compareAtPrice ?? product.compareAtPrice;
  const effectiveStockStatus = defaultVariant?.stockStatus ?? product.stockStatus;
  const disabled = effectiveStockStatus === "Out of Stock";
  const productHref = `/products/${product.slug || product._id}`;
  const fallbackLabel = product.category?.name || product.brand || "Premium Pharmacy";
  const createdAtTime = product.createdAt ? new Date(product.createdAt).getTime() : 0;
  const isNewArrival = Number.isFinite(createdAtTime) && Date.now() - createdAtTime <= 1000 * 60 * 60 * 24 * 30;
  const discountPercent = effectiveCompareAt && effectiveCompareAt > effectivePrice
    ? Math.round(((effectiveCompareAt - effectivePrice) / effectiveCompareAt) * 100)
    : 0;

  useEffect(() => {
    setImageState(hasProductImage ? "loading" : "fallback");
  }, [hasProductImage, rawImage]);

  const handleAdd = (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    const itemToAdd = defaultVariant
      ? {
          ...product,
          price: defaultVariant.price,
          compareAtPrice: defaultVariant.compareAtPrice,
          stockStatus: defaultVariant.stockStatus,
          selectedVariant: defaultVariant
        }
      : product;
    addItem(itemToAdd);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1200);
  };

  return (
    <article className={`product-card ${isFeatured ? "featured-card-large" : ""}`}>
      <div className="product-image-container">
        <Link className={`product-image image-state-${imageState}`} to={productHref}>
          {(product.discountBadge || product.isSpecialOffer || isNewArrival || discountPercent > 0) && (
            <div className="product-badge-stack">
              {discountPercent > 0 && <span className="product-badge savings" style={{ background: "var(--red, #ef4444)", color: "#fff", fontWeight: 800 }}>{discountPercent}% OFF</span>}
              {product.discountBadge && <span className="product-badge"><PharmacyIcon name="tag" size={14} className="badge-icon" />{product.discountBadge}</span>}
              {product.isSpecialOffer && <span className="product-badge accent"><PharmacyIcon name="award" size={14} className="badge-icon accent" />Offer</span>}
              {isNewArrival && <span className="product-badge fresh"><PharmacyIcon name="award" size={14} className="badge-icon fresh" />New</span>}
            </div>
          )}
          {product.isPrescriptionRequired && (
            <span className="rx-required-indicator" title="Doctor prescription required" style={{ position: "absolute", top: "10px", right: "10px", background: "#0e2b40", color: "#38bdf8", border: "1px solid #0284c7", borderRadius: "6px", fontSize: "0.72rem", fontWeight: 900, padding: "2px 7px", letterSpacing: "0.5px", zIndex: 3 }}>
              Rx
            </span>
          )}
          <div className="product-image-fallback" aria-hidden="true">
            <span>+</span>
            <small>{fallbackLabel}</small>
          </div>
          {hasProductImage && imageState !== "fallback" && (
            <img
              src={image}
              srcSet={`${imageSmall} 320w, ${image} 480w, ${imageLarge} 720w`}
              sizes="(max-width: 640px) 70vw, 274px"
              alt={product.images?.[0]?.alt || product.name}
              loading="lazy"
              decoding="async"
              className="product-image-img"
              onLoad={() => setImageState("loaded")}
              onError={() => setImageState("fallback")}
            />
          )}
        </Link>
        <div className="image-overlay">
          <Link className="button ghost" to={productHref}>
            <PharmacyIcon name="search" size={16} /> Quick View
          </Link>
          <button className="button primary quick-add-overlay" type="button" disabled={disabled} onClick={handleAdd}>
            <PharmacyIcon name={justAdded ? "check" : "shopping-bag"} size={16} /> {justAdded ? "Added ✓" : "Quick Add"}
          </button>
        </div>
      </div>
      <div className="product-card-body">
        <span className={`stock-chip ${disabled ? "danger" : product.stockStatus === "Low Stock" ? "warn" : product.isPrescriptionRequired ? "info" : ""}`}>
          {product.isPrescriptionRequired ? "Prescription" : product.stockStatus}
        </span>
        <h3>{product.name}</h3>
        <p className="category-name">{product.category?.name}</p>
        {product.ratingAverage > 0 && (
          <div className="product-card-rating" style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "0.78rem", color: "var(--muted)", margin: "3px 0 6px 0" }}>
            <span style={{ color: "var(--gold)", fontSize: "0.85rem" }}>★</span>
            <span style={{ fontWeight: 700, color: "var(--ink)" }}>{product.ratingAverage.toFixed(1)}</span>
            {product.ratingCount ? <span>({product.ratingCount})</span> : null}
          </div>
        )}
        <div className="price-row">
          <strong>{formatCurrency(effectivePrice)}</strong>
          {effectiveCompareAt && (
            <s>{formatCurrency(effectiveCompareAt)}</s>
          )}
        </div>
        <div className="card-actions">
          <Link className="button ghost" to={productHref}>
            View Details
          </Link>
          <button 
            className={`button icon-text ${justAdded ? "added-active" : ""}`}
            type="button" 
            disabled={disabled} 
            onClick={handleAdd}
            style={justAdded ? { background: "var(--green, #22c55e)", color: "#fff", borderColor: "var(--green, #22c55e)" } : undefined}
          >
            <PharmacyIcon name={justAdded ? "check" : "shopping-bag"} size={16} />
            {justAdded ? "Added ✓" : "Add"}
          </button>
        </div>
      </div>
    </article>
  );
}
