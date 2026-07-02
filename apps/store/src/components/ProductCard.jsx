import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useCart } from "../context/CartContext.jsx";
import { cloudinaryThumb } from "../lib/api.js";
import PharmacyIcon from "./PharmacyIcon.jsx";

export function ProductCard({ product, isFeatured = false }) {
  const { addItem } = useCart();
  const hasProductImage = Boolean(product.images?.[0]?.url);
  const rawImage = product.images?.[0]?.url || "";
  const image = cloudinaryThumb(rawImage, 480);
  const imageSmall = cloudinaryThumb(rawImage, 320);
  const imageLarge = cloudinaryThumb(rawImage, 720);
  const [imageState, setImageState] = useState(hasProductImage ? "loading" : "fallback");
  const disabled = product.stockStatus === "Out of Stock";
  const productHref = `/products/${product.slug || product._id}`;
  const fallbackLabel = product.category?.name || product.brand || "Premium Pharmacy";
  const createdAtTime = product.createdAt ? new Date(product.createdAt).getTime() : 0;
  const isNewArrival = Number.isFinite(createdAtTime) && Date.now() - createdAtTime <= 1000 * 60 * 60 * 24 * 30;

  useEffect(() => {
    setImageState(hasProductImage ? "loading" : "fallback");
  }, [hasProductImage, rawImage]);

  return (
    <article className={`product-card ${isFeatured ? "featured-card-large" : ""}`}>
      <div className="product-image-container" style={{ position: "relative" }}>
        <Link className={`product-image image-state-${imageState}`} to={productHref}>
          {(product.discountBadge || product.isSpecialOffer || isNewArrival) && (
            <div className="product-badge-stack">
              {product.discountBadge && <span className="product-badge"><PharmacyIcon name="tag" size={14} className="badge-icon" />{product.discountBadge}</span>}
              {product.isSpecialOffer && <span className="product-badge accent"><PharmacyIcon name="award" size={14} className="badge-icon accent" />Offer</span>}
              {isNewArrival && <span className="product-badge fresh"><PharmacyIcon name="award" size={14} className="badge-icon fresh" />New</span>}
            </div>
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
          <button className="button primary quick-add-overlay" type="button" disabled={disabled} onClick={() => addItem(product)}>
            <PharmacyIcon name="shopping-bag" size={16} /> Quick Add
          </button>
        </div>
      </div>
      <div className="product-card-body">
        <span className={`stock-chip ${disabled ? "danger" : product.stockStatus === "Low Stock" ? "warn" : product.isPrescriptionRequired ? "info" : ""}`}>
          {product.isPrescriptionRequired ? "Prescription" : product.stockStatus}
        </span>
        <h3>{product.name}</h3>
        <p className="category-name">{product.category?.name}</p>
        <div className="price-row">
          <strong>Rs. {product.price?.toLocaleString()}</strong>
          {product.compareAtPrice && (
            <s>Rs. {product.compareAtPrice.toLocaleString()}</s>
          )}
        </div>
        <div className="card-actions">
          <Link className="button ghost" to={productHref}>
            View Details
          </Link>
          <button 
            className="button icon-text" 
            type="button" 
            disabled={disabled} 
            onClick={() => addItem(product)}
          >
            <PharmacyIcon name="shopping-bag" size={16} />
            Add
          </button>
        </div>
      </div>
    </article>
  );
}
