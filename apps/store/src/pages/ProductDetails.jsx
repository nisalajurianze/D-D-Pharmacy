import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Activity, AlertTriangle, Bell, CheckCircle, ChevronLeft, ChevronRight, FileText, ImagePlus, MessageCircle, Minus, Pill, Plus, Share2, ShieldCheck, ShoppingBag, Star, Thermometer, ThumbsUp, X } from "lucide-react";
import { api, cloudinaryThumb, uploadFile } from "../lib/api.js";
import { ProductCard } from "../components/ProductCard.jsx";
import { ProductDetailsSkeleton } from "../components/Skeleton.jsx";
import { useCart } from "../context/CartContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { rememberRecentlyViewedProduct } from "../lib/recentlyViewed.js";
import { SAFETY_ACKNOWLEDGEMENT_TEXT, requiresSafetyAcknowledgement } from "../lib/productSafety.js";
import { formatCurrency } from "../lib/formatters.js";

export function ProductDetails() {
  const { idOrSlug } = useParams();
  const { addItem } = useCart();
  const { isAuthenticated, user } = useAuth();
  const selectedBranch = getBranchId(user?.selectedBranch);
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [zoom, setZoom] = useState(false);
  const [questionOpen, setQuestionOpen] = useState(false);
  const [requestSent, setRequestSent] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [requestLoading, setRequestLoading] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [selectedVariantId, setSelectedVariantId] = useState("");
  const [safetyAccepted, setSafetyAccepted] = useState(false);
  const [activeSpecTab, setActiveSpecTab] = useState("clinical");

  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [touchStart, setTouchStart] = useState(null);
  const [touchEnd, setTouchEnd] = useState(null);

  const images = useMemo(() => {
    const prod = data?.product;
    return prod?.images?.length ? prod.images : [{ url: "/placeholder.jpg" }];
  }, [data]);

  const nextImage = () => {
    setActiveImageIndex((prev) => (prev + 1) % images.length);
  };
  const prevImage = () => {
    setActiveImageIndex((prev) => (prev - 1 + images.length) % images.length);
  };

  const minSwipeDistance = 50;

  const onTouchStart = (e) => {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
  };

  const onTouchMove = (e) => {
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const onTouchEnd = () => {
    if (!touchStart || !touchEnd) return;
    const distance = touchStart - touchEnd;
    const isLeftSwipe = distance > minSwipeDistance;
    const isRightSwipe = distance < -minSwipeDistance;
    if (isLeftSwipe) {
      nextImage();
    } else if (isRightSwipe) {
      prevImage();
    }
  };

  function load() {
    const branchQuery = selectedBranch ? `?branch=${encodeURIComponent(selectedBranch)}` : "";
    api(`/products/${idOrSlug}${branchQuery}`)
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    setLoading(true);
    setActiveImageIndex(0);
    setQuantity(1);
    setSelectedVariantId("");
    setSafetyAccepted(false);
    load();
  }, [idOrSlug, selectedBranch]);

  const product = data?.product;
  const related = data?.related || [];
  const questions = data?.questions || [];
  const frequentlyBoughtTogether = data?.frequentlyBoughtTogether || [];
  const selectedVariant = useMemo(
    () => product?.variants?.find((variant) => variant._id === selectedVariantId) || product?.variants?.[0] || null,
    [product, selectedVariantId]
  );
  const selectedPackProduct = useMemo(() => selectedVariant ? {
    ...product,
    price: selectedVariant.price,
    compareAtPrice: selectedVariant.compareAtPrice,
    stockStatus: selectedVariant.stockStatus,
    stockQuantity: selectedVariant.stockQuantity ?? product?.stockQuantity,
    selectedVariant
  } : product, [product, selectedVariant]);
  const maxOrderQuantity = useMemo(() => {
    const qty = Number(selectedPackProduct?.stockQuantity);
    return Number.isFinite(qty) && qty > 0 ? Math.min(99, qty) : 99;
  }, [selectedPackProduct]);
  const activeImageUrl = images[activeImageIndex]?.url || "/placeholder.jpg";
  const mainImage = cloudinaryThumb(activeImageUrl, 900);
  const mainImageSmall = cloudinaryThumb(activeImageUrl, 480);
  const mainImageLarge = cloudinaryThumb(activeImageUrl, 1200);

  const disabled = useMemo(() => selectedPackProduct?.stockStatus === "Out of Stock", [selectedPackProduct]);
  const needsSafetyAcknowledgement = useMemo(
    () => requiresSafetyAcknowledgement(selectedPackProduct),
    [selectedPackProduct]
  );
  const reviewSummary = useMemo(() => {
    const reviews = Array.isArray(data?.reviews) ? data.reviews : [];
    const total = reviews.length;
    const counts = [5, 4, 3, 2, 1].map((rating) => ({
      rating,
      count: reviews.filter((review) => Number(review.rating) === rating).length
    }));
    return { total, counts };
  }, [data?.reviews]);
  const bundleItems = useMemo(
    () => frequentlyBoughtTogether.map(toDefaultPackProduct),
    [frequentlyBoughtTogether]
  );
  const bundleDisabled = useMemo(
    () => disabled || bundleItems.some((item) => item.stockStatus === "Out of Stock"),
    [bundleItems, disabled]
  );
  const productJsonLd = useMemo(() => {
    if (!product) return null;
    return {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.name,
      image: images.map((image) => image.url).filter(Boolean),
      description: product.description,
      sku: product.sku,
      brand: product.brand ? { "@type": "Brand", name: product.brand } : undefined,
      aggregateRating: product.ratingCount
        ? { "@type": "AggregateRating", ratingValue: product.ratingAverage || 0, reviewCount: product.ratingCount || 0 }
        : undefined,
      offers: {
        "@type": "Offer",
        priceCurrency: "LKR",
        price: selectedPackProduct?.price,
        availability: disabled ? "https://schema.org/OutOfStock" : "https://schema.org/InStock"
      }
    };
  }, [disabled, images, product, selectedPackProduct?.price]);

  useEffect(() => {
    if (product?._id) rememberRecentlyViewedProduct(product);
  }, [product]);

  if (loading) {
    return <ProductDetailsSkeleton />;
  }

  if (!product) {
    return (
      <section className="page section-shell">
        <div className="page-header">
          <span className="eyebrow">Product Details</span>
          <h1>Product not found</h1>
          <p>This item is unavailable or has been hidden by the pharmacy team.</p>
          <Link className="button primary" to="/shop">Back to Shop</Link>
        </div>
      </section>
    );
  }

  // Format expiry date for display
  const formatExpiryDate = (dateString) => {
    if (!dateString) return null;
    const date = new Date(dateString);
    return date.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  // Calculate days until expiry
  const daysUntilExpiry = (dateString) => {
    if (!dateString) return null;
    const expiryDate = new Date(dateString);
    const today = new Date();
    const diffTime = expiryDate - today;
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  async function handleAvailabilityRequest() {
    if (!isAuthenticated) {
      setRequestError("Please login to request availability alerts.");
      return;
    }
    setRequestLoading(true);
    setRequestError("");
    try {
      await api(`/customer/products/${product._id}/availability-request`, {
        method: "POST",
        body: JSON.stringify({})
      });
      setRequestSent(true);
      setTimeout(() => setRequestSent(false), 5000);
    } catch (err) {
      setRequestError(err.message || "Failed to request availability alert.");
    } finally {
      setRequestLoading(false);
    }
  }

  async function handleShare() {
    const shareData = {
      title: product.name,
      text: `View ${product.name} at Premium Pharmacy`,
      url: window.location.href
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(shareData.url);
        showToast("Product link copied", "success");
      }
    } catch (err) {
      if (err?.name !== "AbortError") showToast("Unable to share this product", "error");
    }
  }

  async function voteQuestion(questionId) {
    if (!isAuthenticated) {
      showToast("Please login to vote on product questions.", "info");
      return;
    }
    try {
      const vote = await api(`/customer/product-questions/${questionId}/vote`, { method: "POST" });
      setData((current) => ({
        ...current,
        questions: (current?.questions || []).map((question) => (
          question._id === questionId
            ? { ...question, helpfulVotes: vote.helpfulVotes, voted: true }
            : question
        ))
      }));
      showToast("Thanks, your vote was recorded.", "success");
    } catch (err) {
      showToast(err.message || "Unable to record vote.", "error");
    }
  }

  function addSelectedQuantity() {
    if (needsSafetyAcknowledgement && !safetyAccepted) {
      showToast("Please accept the pharmacy safety acknowledgement first.", "info");
      return;
    }
    addItem(selectedPackProduct, quantity, { skipSafetyAcknowledgement: safetyAccepted });
  }

  function addBundleToCart() {
    if (needsSafetyAcknowledgement && !safetyAccepted) {
      showToast("Please accept the pharmacy safety acknowledgement first.", "info");
      return;
    }
    addItem(selectedPackProduct, quantity, { silent: true, skipSafetyAcknowledgement: safetyAccepted });
    bundleItems.forEach((item) => addItem(item, 1, { silent: true }));
    showToast("Frequently bought together items added to cart", "success");
  }

  return (
    <section className="page section-shell">
      {productJsonLd && (
        <script type="application/ld+json">
          {JSON.stringify(productJsonLd)}
        </script>
      )}
      <div className="detail-layout">
        <div className="detail-gallery-container">
          <div 
            className="detail-image-wrapper"
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
            onClick={() => setZoom(true)}
            style={{ cursor: "zoom-in" }}
          >
            {product.discountBadge && <span className="badge">{product.discountBadge}</span>}
            <img 
              src={mainImage}
              srcSet={`${mainImageSmall} 480w, ${mainImage} 900w, ${mainImageLarge} 1200w`}
              sizes="(max-width: 880px) 92vw, 44vw"
              alt={product.name} 
              className="gallery-main-img"
              loading="eager"
              decoding="async"
              fetchPriority="high"
              onError={(event) => {
                event.currentTarget.srcSet = "";
                event.currentTarget.src = "/placeholder.jpg";
              }}
            />
            {images.length > 1 && (
              <>
                <button type="button" className="gallery-arrow prev" onClick={(e) => { e.stopPropagation(); prevImage(); }} aria-label="Previous image"><ChevronLeft size={18} /></button>
                <button type="button" className="gallery-arrow next" onClick={(e) => { e.stopPropagation(); nextImage(); }} aria-label="Next image"><ChevronRight size={18} /></button>
              </>
            )}
          </div>
          {images.length > 1 && (
            <div className="gallery-thumbnails">
              {images.map((img, idx) => (
                <button
                  key={idx}
                  type="button"
                  className={`gallery-thumb-btn ${idx === activeImageIndex ? "active" : ""}`}
                  onClick={() => setActiveImageIndex(idx)}
                >
                  <img
                    src={cloudinaryThumb(img.url, 160)}
                    alt={`Thumbnail ${idx + 1}`}
                    loading="lazy"
                    decoding="async"
                    onError={(event) => {
                      event.currentTarget.src = "/placeholder.jpg";
                    }}
                  />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="detail-copy">
          <span className="eyebrow">{product.category?.name}</span>
          <h1>{product.name}</h1>
          <div className="price-row large">
            <strong>{formatCurrency(selectedPackProduct.price)}</strong>
            {selectedPackProduct.compareAtPrice && (
              <span className="price-compare">{formatCurrency(selectedPackProduct.compareAtPrice)}</span>
            )}
          </div>
          {(product.brand || product.tags?.length > 0) && (
            <div className="product-meta-strip">
              {product.brand && <Link to={`/shop?brand=${encodeURIComponent(product.brand)}`} className="chip outlined">Brand: {product.brand}</Link>}
              {product.tags?.slice(0, 5).map((tag) => (
                <Link key={tag} to={`/shop?tag=${encodeURIComponent(tag)}`} className="chip outlined">{tag}</Link>
              ))}
            </div>
          )}
          {product.variants?.length > 0 && (
            <div className="variant-picker">
              <strong>Choose pack</strong>
              <div className="variant-options">
                {product.variants.map((variant) => (
                  <button
                    className={`variant-option ${selectedVariant?._id === variant._id ? "active" : ""}`}
                    type="button"
                    key={variant._id}
                    onClick={() => { setSelectedVariantId(variant._id); setQuantity(1); }}
                  >
                    <span>{variant.label}</span>
                    <small>{formatCurrency(variant.price)} / {variant.stockStatus}</small>
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="inventory-info">
            <div className="inventory-row">
              <span className="inventory-label">Stock Status:</span>
              <span className={`stock-chip ${disabled ? "danger" : ""}`}>{selectedPackProduct.stockStatus}</span>
            </div>
            {product.expiryDate && (
              <div className="inventory-row">
                <span className="inventory-label">Expiry Date:</span>
                <span
                  className={daysUntilExpiry(product.expiryDate) !== null && daysUntilExpiry(product.expiryDate) <= 30 ? "expiry-soon" : ""}
                >
                  {formatExpiryDate(product.expiryDate)}
                  {(() => {
                    const days = daysUntilExpiry(product.expiryDate);
                    if (days === null) return null;
                    if (days < 0) return <span className="expiry-days"> (Expired)</span>;
                    if (days === 0) return <span className="expiry-days"> (Expires today)</span>;
                    return <span className="expiry-days"> ({days} days left)</span>;
                  })()}
                </span>
              </div>
            )}
          </div>
          {/* Low Stock Warning */}
          {!disabled && selectedPackProduct.stockQuantity > 0 && selectedPackProduct.stockQuantity <= (product.lowStockThreshold || 5) && (
            <div className="low-stock-callout" style={{ display: "flex", alignItems: "center", gap: "8px", background: "color-mix(in oklab, var(--red) 10%, var(--surface-2))", border: "1px solid color-mix(in oklab, var(--red) 25%, transparent)", padding: "9px 13px", borderRadius: "10px", fontSize: "0.85rem", color: "var(--red)", fontWeight: 600, margin: "12px 0" }}>
              <AlertTriangle size={15} /> Only {selectedPackProduct.stockQuantity} units left in stock — order soon!
            </div>
          )}
          {/* Prescription Required Callout */}
          {(product.isPrescriptionRequired || product.medicineClassification === "Prescription" || product.medicineClassification === "Controlled") && (
            <div className="rx-required-callout" style={{ display: "flex", alignItems: "center", gap: "10px", background: "color-mix(in oklab, var(--accent) 10%, var(--surface-2))", border: "1px solid color-mix(in oklab, var(--accent) 25%, transparent)", padding: "10px 14px", borderRadius: "10px", fontSize: "0.85rem", margin: "12px 0" }}>
              <Pill size={18} style={{ color: "var(--accent)", flexShrink: 0 }} />
              <div>
                <strong style={{ display: "block", color: "var(--ink)" }}>Prescription Required (Rx)</strong>
                <span style={{ color: "var(--muted)", fontSize: "0.8rem" }}>Valid doctor&apos;s prescription required for review by our licensed pharmacist before fulfillment.</span>
              </div>
            </div>
          )}
          <p>{product.description}</p>
          {product.safeNotes && (
            <div className="safe-note-premium" style={{ marginBottom: "20px" }}>
              <AlertTriangle size={18} style={{ color: "var(--gold)", flexShrink: 0 }} />
              <div>
                <strong>Usage &amp; Storage Guidelines</strong>
                <p>{product.safeNotes}</p>
              </div>
            </div>
          )}
          {needsSafetyAcknowledgement && (
            <label className="safe-note-premium safety-ack-box" style={{ marginBottom: "20px" }}>
              <input
                type="checkbox"
                checked={safetyAccepted}
                onChange={(event) => setSafetyAccepted(event.target.checked)}
              />
              <div>
                <strong>Pharmacy safety acknowledgement</strong>
                <p>{SAFETY_ACKNOWLEDGEMENT_TEXT}</p>
              </div>
            </label>
          )}
          <div className="hero-actions">
            <div className="quantity-stepper" aria-label="Select quantity">
              <button type="button" onClick={() => setQuantity((value) => Math.max(1, value - 1))} aria-label="Decrease quantity">
                <Minus size={15} />
              </button>
              <input
                type="number"
                min="1"
                max={maxOrderQuantity}
                value={quantity}
                onChange={(event) => setQuantity(Math.min(maxOrderQuantity, Math.max(1, Number(event.target.value) || 1)))}
                aria-label="Quantity"
              />
              <button type="button" onClick={() => setQuantity((value) => Math.min(maxOrderQuantity, value + 1))} aria-label="Increase quantity">
                <Plus size={15} />
              </button>
            </div>
            <button className="button primary" disabled={disabled || (needsSafetyAcknowledgement && !safetyAccepted)} onClick={addSelectedQuantity}><ShoppingBag size={17} /> Add to Cart</button>
            {disabled ? (
              <button 
                className="button ghost" 
                type="button" 
                disabled={requestLoading || requestSent} 
                onClick={handleAvailabilityRequest}
              >
                <Bell size={17} /> {requestSent ? "Alert Set!" : requestLoading ? "Requesting..." : "Request Availability"}
              </button>
            ) : (
              <button className="button ghost" type="button" onClick={() => setQuestionOpen(true)}><MessageCircle size={17} /> Ask Question</button>
            )}
            <button className="button ghost" type="button" onClick={handleShare}><Share2 size={17} /> Share</button>
            {isAuthenticated && (
              <button 
                className="button ghost" 
                type="button" 
                onClick={async () => {
                  try {
                    const res = await api("/customer/wishlist/toggle", {
                      method: "POST",
                      body: JSON.stringify({ productId: product._id })
                    });
                    showToast(res.message || (res.added ? "Saved to wishlist" : "Removed from wishlist"), "info");
                  } catch {
                    showToast("Failed to update wishlist", "error");
                  }
                }}
              >
                <Star size={17} /> Save
              </button>
            )}
          </div>
          {requestError && <div className="error-msg" style={{ color: "var(--red)", marginTop: "8px", fontSize: "0.85rem" }}>{requestError}</div>}
          {requestSent && <div className="success-msg" style={{ color: "var(--green)", marginTop: "8px", fontSize: "0.85rem" }}>We will notify you when this item is back in stock.</div>}
          <div className="review-box">
            <strong>{Number(product.ratingAverage) > 0 ? `${product.ratingAverage} / 5` : "No ratings yet"}</strong>
            <span>Reviews are submitted by verified accounts and moderated before display.</span>
            {reviewSummary.total > 0 && (
              <div className="review-breakdown" aria-label="Rating breakdown">
                {reviewSummary.counts.map((item) => (
                  <div className="review-breakdown-row" key={item.rating}>
                    <span>{item.rating} star</span>
                    <div className="review-bar" aria-hidden="true">
                      <span style={{ width: `${(item.count / reviewSummary.total) * 100}%` }} />
                    </div>
                    <b>{item.count}</b>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Clinical Specifications & Pharmacological Information Tabs */}
      <section className="content-section clinical-specs-section" style={{ marginTop: "40px" }}>
        <div className="form-card" style={{ padding: "28px", background: "var(--surface-1)", border: "1px solid var(--line)", borderRadius: "var(--radius-lg)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "20px" }}>
            <Activity size={22} style={{ color: "var(--accent)" }} />
            <div>
              <h3 style={{ margin: 0, fontSize: "1.25rem", color: "var(--ink)" }}>Pharmaceutical Specifications &amp; Clinical Guidance</h3>
              <p style={{ margin: "2px 0 0 0", fontSize: "0.85rem", color: "var(--muted)" }}>Verified medicinal parameters, dosage notes, and storage protocol.</p>
            </div>
          </div>

          {/* Tab Selector */}
          <div className="spec-tab-buttons" style={{ display: "flex", gap: "8px", flexWrap: "wrap", borderBottom: "1px solid var(--line)", paddingBottom: "12px", marginBottom: "20px" }}>
            <button
              type="button"
              onClick={() => setActiveSpecTab("clinical")}
              className={`button ${activeSpecTab === "clinical" ? "primary" : "ghost"}`}
              style={{ fontSize: "0.85rem", padding: "8px 16px", borderRadius: "10px", display: "flex", alignItems: "center", gap: "6px" }}
            >
              <FileText size={15} /> Clinical Overview
            </button>
            <button
              type="button"
              onClick={() => setActiveSpecTab("dosage")}
              className={`button ${activeSpecTab === "dosage" ? "primary" : "ghost"}`}
              style={{ fontSize: "0.85rem", padding: "8px 16px", borderRadius: "10px", display: "flex", alignItems: "center", gap: "6px" }}
            >
              <Pill size={15} /> Dosage &amp; Usage
            </button>
            <button
              type="button"
              onClick={() => setActiveSpecTab("storage")}
              className={`button ${activeSpecTab === "storage" ? "primary" : "ghost"}`}
              style={{ fontSize: "0.85rem", padding: "8px 16px", borderRadius: "10px", display: "flex", alignItems: "center", gap: "6px" }}
            >
              <Thermometer size={15} /> Storage Protocol
            </button>
            <button
              type="button"
              onClick={() => setActiveSpecTab("safety")}
              className={`button ${activeSpecTab === "safety" ? "primary" : "ghost"}`}
              style={{ fontSize: "0.85rem", padding: "8px 16px", borderRadius: "10px", display: "flex", alignItems: "center", gap: "6px" }}
            >
              <ShieldCheck size={15} /> Safety &amp; NMRA
            </button>
          </div>

          {/* Tab Content Panels */}
          {activeSpecTab === "clinical" && (
            <div className="spec-tab-pane" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px" }}>
              <div style={{ background: "var(--surface-2)", padding: "14px 18px", borderRadius: "10px", border: "1px solid var(--line)" }}>
                <span style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--muted)", display: "block" }}>Classification</span>
                <strong style={{ fontSize: "1rem", color: "var(--ink)", display: "block", marginTop: "4px" }}>
                  {product.medicineClassification || (product.isPrescriptionRequired ? "Prescription Only" : "Over-The-Counter (OTC)")}
                </strong>
              </div>
              <div style={{ background: "var(--surface-2)", padding: "14px 18px", borderRadius: "10px", border: "1px solid var(--line)" }}>
                <span style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--muted)", display: "block" }}>Brand / Manufacturer</span>
                <strong style={{ fontSize: "1rem", color: "var(--ink)", display: "block", marginTop: "4px" }}>{product.brand || "Standard Formulation"}</strong>
              </div>
              <div style={{ background: "var(--surface-2)", padding: "14px 18px", borderRadius: "10px", border: "1px solid var(--line)" }}>
                <span style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--muted)", display: "block" }}>Batch / SKU</span>
                <strong style={{ fontSize: "1rem", color: "var(--ink)", display: "block", marginTop: "4px" }}>{product.batchNumber || product.sku || "Assigned at Dispensing"}</strong>
              </div>
              <div style={{ background: "var(--surface-2)", padding: "14px 18px", borderRadius: "10px", border: "1px solid var(--line)" }}>
                <span style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--muted)", display: "block" }}>Therapeutic Category</span>
                <strong style={{ fontSize: "1rem", color: "var(--ink)", display: "block", marginTop: "4px" }}>{product.category?.name || "General Health"}</strong>
              </div>
            </div>
          )}

          {activeSpecTab === "dosage" && (
            <div className="spec-tab-pane" style={{ fontSize: "0.9rem", lineHeight: "1.6", color: "var(--ink)" }}>
              <div style={{ background: "var(--surface-2)", padding: "18px", borderRadius: "10px", border: "1px solid var(--line)", marginBottom: "12px" }}>
                <strong style={{ display: "block", marginBottom: "6px", color: "var(--accent)" }}>Pharmacist Advisory Notice</strong>
                <p style={{ margin: 0, color: "var(--muted)" }}>
                  {product.safeNotes || "Always administer medicines strictly according to your physician's instructions or the product leaflet. Do not exceed the stated dose without medical consultation."}
                </p>
              </div>
              <ul style={{ paddingLeft: "20px", margin: "12px 0 0 0", color: "var(--muted)" }}>
                <li>Take with a full glass of water unless otherwise directed by your healthcare professional.</li>
                <li>If a dose is missed, take it as soon as remembered unless it is nearly time for the next scheduled dose. Never double up doses.</li>
                <li>Consult our certified pharmacists via the &ldquo;Ask Question&rdquo; button if experiencing unexpected adverse reactions.</li>
              </ul>
            </div>
          )}

          {activeSpecTab === "storage" && (
            <div className="spec-tab-pane" style={{ fontSize: "0.9rem", lineHeight: "1.6" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "14px" }}>
                <div style={{ background: "var(--surface-2)", padding: "16px", borderRadius: "10px", border: "1px solid var(--line)" }}>
                  <strong style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--ink)", marginBottom: "6px" }}>
                    <Thermometer size={16} style={{ color: "var(--accent)" }} /> Temperature Control
                  </strong>
                  <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.85rem" }}>
                    Store below 25°C to 30°C in a dry environment. Protect from extreme heat and humidity.
                  </p>
                </div>
                <div style={{ background: "var(--surface-2)", padding: "16px", borderRadius: "10px", border: "1px solid var(--line)" }}>
                  <strong style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--ink)", marginBottom: "6px" }}>
                    <ShieldCheck size={16} style={{ color: "var(--green)" }} /> Child &amp; Pet Safety
                  </strong>
                  <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.85rem" }}>
                    Keep securely sealed and out of the reach and sight of children and pets at all times.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeSpecTab === "safety" && (
            <div className="spec-tab-pane" style={{ fontSize: "0.9rem", lineHeight: "1.6" }}>
              <div style={{ background: "var(--surface-2)", padding: "16px 20px", borderRadius: "10px", border: "1px solid var(--line)" }}>
                <strong style={{ display: "block", marginBottom: "6px", color: "var(--ink)" }}>National Medicines Regulatory Compliance (NMRA)</strong>
                <p style={{ margin: "0 0 10px 0", color: "var(--muted)", fontSize: "0.85rem" }}>
                  All pharmaceutical inventory at D&amp;D Pharmacy is sourced exclusively from licensed suppliers adhering to Good Distribution Practice (GDP) standards under Sri Lanka NMRA regulations.
                </p>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", fontSize: "0.8rem" }}>
                  <span className="chip outlined">Tamper Evident Packaging</span>
                  <span className="chip outlined">Cold-Chain Monitored</span>
                  <span className="chip outlined">Pharmacist Verification Guaranteed</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Related Products Section snap scroll rail */}
      {related.length > 0 && (
        <section className="content-section section-shell">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Suggestions</span>
              <h2>You may also like</h2>
              <p>Similar premium healthcare and wellness items curated for you.</p>
            </div>
          </div>
          <div className="rail">
            {related.map((item) => <ProductCard key={item._id} product={item} />)}
          </div>
        </section>
      )}

      {bundleItems.length > 0 && (
        <section className="content-section bundle-panel">
          <div>
            <span className="eyebrow">Frequently Bought Together</span>
            <h2>Pair it with related essentials</h2>
            <p>Fast add the current item with pharmacy-curated companions. Prescription items still require human review.</p>
          </div>
          <div className="bundle-items">
            {[selectedPackProduct, ...bundleItems].map((item) => (
              <div className="bundle-item" key={item._id}>
                <img
                  src={cloudinaryThumb(item.images?.[0]?.url || "/placeholder.jpg", 180)}
                  alt={item.name}
                  onError={(event) => {
                    event.currentTarget.src = "/placeholder.jpg";
                  }}
                />
                <div>
                  <strong>{item.name}</strong>
                  <span>{formatCurrency(item.price)}</span>
                  {item.selectedVariant?.label && <small>{item.selectedVariant.label}</small>}
                </div>
              </div>
            ))}
          </div>
          <button className="button primary" type="button" onClick={addBundleToCart} disabled={bundleDisabled}>
            <ShoppingBag size={16} /> Add All
          </button>
        </section>
      )}

      {questions.length > 0 && (
        <section className="content-section product-qa-section">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Product Q&amp;A</span>
              <h2>Answered by the pharmacy team</h2>
              <p>Questions are reviewed before publication. No automatic diagnosis, dosage advice, or medicine recommendation is generated.</p>
            </div>
            <button className="button ghost" type="button" onClick={() => setQuestionOpen(true)}>
              <MessageCircle size={16} /> Ask question
            </button>
          </div>
          <div className="product-qa-list">
            {questions.map((question) => (
              <article className="product-qa-card" key={question._id}>
                <strong>{question.question}</strong>
                <p>{question.answer}</p>
                <div className="product-qa-meta">
                  <small>{question.answeredAt ? new Date(question.answeredAt).toLocaleDateString("en-GB") : "Answered"}</small>
                  <button className="button ghost small" type="button" onClick={() => voteQuestion(question._id)} disabled={question.voted}>
                    <ThumbsUp size={14} /> Helpful {question.helpfulVotes || 0}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Reviews Section */}
      <section className="content-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Reviews</span>
            <h2>Customer Reviews ({data?.reviews?.length || 0})</h2>
            <p>Read experiences from verified buyers. Reviews are admin-moderated before publication.</p>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "24px", marginTop: "20px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            {!data?.reviews || data.reviews.length === 0 ? (
              <p style={{ color: "var(--muted)", fontStyle: "italic" }}>No reviews yet. Be the first to review this product!</p>
            ) : (
              data.reviews.map((r) => (
                <div key={r._id} className="form-card" style={{ padding: "16px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                    <strong>{r.customer?.name || "Verified Buyer"}</strong>
                    <span style={{ color: "var(--gold)", display: "flex", gap: "2px" }}>
                      {[...Array(5)].map((_, i) => (
                        <Star key={i} size={14} fill={i < r.rating ? "var(--gold)" : "none"} color="var(--gold)" />
                      ))}
                    </span>
                  </div>
                  {r.verifiedPurchase && (
                    <span className="verified-purchase-badge">
                      <CheckCircle size={13} /> Verified purchase
                    </span>
                  )}
                  <p style={{ margin: 0, fontSize: "0.9rem" }}>{r.text}</p>
                  {!!r.photos?.length && (
                    <div className="review-photo-grid">
                      {r.photos.map((photo, index) => (
                        <a key={`${photo.url}-${index}`} href={photo.url} target="_blank" rel="noreferrer">
                          <img src={cloudinaryThumb(photo.url, 260)} alt={`Customer review ${index + 1}`} loading="lazy" />
                        </a>
                      ))}
                    </div>
                  )}
                  <small style={{ color: "var(--muted)", display: "block", marginTop: "8px" }}>
                    {new Date(r.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                  </small>
                </div>
              ))
            )}
          </div>
          <div>
            {isAuthenticated ? (
              <ReviewForm productId={product._id} onSubmitted={load} />
            ) : (
              <div className="form-card" style={{ textAlign: "center", padding: "20px" }}>
                <p style={{ color: "var(--muted)", margin: 0 }}>
                  Please <Link to="/login" style={{ color: "var(--accent)", fontWeight: "600" }}>login</Link> to submit a review for this product.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Bottom CTA for inquiry */}
      <section className="content-section" style={{ textAlign: "center", padding: "40px 20px", background: "var(--surface-2)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", marginTop: "40px" }}>
        <span className="eyebrow">Product Inquiry</span>
        <h2>Have questions about this medicine?</h2>
        <p style={{ maxWidth: "600px", margin: "8px auto 20px", color: "var(--muted)" }}>
          Our pharmacist team is here to help with safe alternatives, side effects, storage details, and general guidance. No prescription medicine will be sold or recommended automatically.
        </p>
        <button className="button primary" onClick={() => setQuestionOpen(true)}>
          <MessageCircle size={16} style={{ marginRight: "8px" }} /> Ask Pharmacy Team
        </button>
      </section>

      {/* Mobile Sticky Add-to-Cart Bar */}
      <div className="mobile-product-sticky-bar mobile-only">
        <div className="sticky-bar-info">
          <span className="sticky-bar-price">{formatCurrency(selectedPackProduct.price)}</span>
          <span className={`stock-chip compact ${disabled ? "danger" : ""}`}>
            {selectedPackProduct.stockStatus}
          </span>
        </div>
        <div className="sticky-bar-actions">
          <div className="mini-qty-control">
            <button
              type="button"
              onClick={() => setQuantity((value) => Math.max(1, value - 1))}
              disabled={quantity <= 1}
              aria-label="Decrease quantity"
            >
              <Minus size={13} />
            </button>
            <b>{quantity}</b>
            <button
              type="button"
              onClick={() => setQuantity((value) => Math.min(99, value + 1))}
              aria-label="Increase quantity"
            >
              <Plus size={13} />
            </button>
          </div>
          <button
            className="button primary sticky-add-btn"
            disabled={disabled || (needsSafetyAcknowledgement && !safetyAccepted)}
            onClick={addSelectedQuantity}
            type="button"
          >
            <ShoppingBag size={16} /> Add
          </button>
        </div>
      </div>

      {/* Zero-Dependency Image Lightbox Overlay Portal */}
      {zoom && (
        <div className="lightbox-overlay active" onClick={() => setZoom(false)}>
          <button className="lightbox-close" onClick={() => setZoom(false)} aria-label="Close Lightbox">
            <X size={24} />
          </button>
          <div className="lightbox-content" onClick={(e) => e.stopPropagation()}>
            <img 
              src={cloudinaryThumb(activeImageUrl, 1200)} 
              alt={product.name} 
              className="lightbox-main-img" 
              decoding="async"
              onError={(event) => {
                event.currentTarget.src = "/placeholder.jpg";
              }}
            />
            {images.length > 1 && (
              <>
                <button type="button" className="lightbox-arrow prev" onClick={(e) => { e.stopPropagation(); prevImage(); }} aria-label="Previous image">‹</button>
                <button type="button" className="lightbox-arrow next" onClick={(e) => { e.stopPropagation(); nextImage(); }} aria-label="Next image">›</button>
                <div className="lightbox-counter">
                  {activeImageIndex + 1} / {images.length}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Ask Question Premium Modal Portal */}
      {questionOpen && (
        <div className="modal-overlay active" onClick={() => setQuestionOpen(false)}>
          <div className="modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Product Inquiry</h3>
              <button className="modal-close" onClick={() => setQuestionOpen(false)} aria-label="Close modal">
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <div className="modal-product-summary">
                <img
                  src={images[0]?.url || "/placeholder.jpg"}
                  alt={product.name}
                  className="modal-product-thumb"
                  onError={(event) => {
                    event.currentTarget.src = "/placeholder.jpg";
                  }}
                />
                <div>
                  <strong>{product.name}</strong>
                  <span>{product.category?.name || "General Health"}</span>
                </div>
              </div>
              <ProductQuestionForm 
                productId={product._id} 
                productName={product.name} 
                onClose={() => setQuestionOpen(false)} 
                isAuthenticated={isAuthenticated}
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function getBranchId(branch) {
  if (!branch) return "";
  return typeof branch === "string" ? branch : branch._id || branch.id || "";
}

function toDefaultPackProduct(product) {
  if (!product?.variants?.length) return product;
  const selectedVariant = product.variants.find((variant) => variant.stockStatus !== "Out of Stock") || product.variants[0];
  return {
    ...product,
    price: selectedVariant.price,
    compareAtPrice: selectedVariant.compareAtPrice,
    stockStatus: selectedVariant.stockStatus,
    selectedVariant
  };
}

function ProductQuestionForm({ productId, productName, onClose, isAuthenticated }) {
  const [question, setQuestion] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!question.trim()) return;
    setSubmitting(true);
    setError("");
    try {
      await api("/customer/product-questions", {
        method: "POST",
        body: JSON.stringify({ product: productId, question: question.trim() })
      });
      setQuestion("");
      setSent(true);
      setTimeout(() => {
        setSent(false);
        if (onClose) onClose();
      }, 3000);
    } catch (err) {
      setError(err.message || "Failed to submit question. Please make sure you are logged in.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!isAuthenticated) {
    return (
      <div className="login-prompt-box" style={{ padding: "16px 0", textAlign: "center" }}>
        <AlertTriangle size={28} style={{ color: "var(--gold)", marginBottom: "12px" }} />
        <p style={{ color: "var(--ink)", fontWeight: 600, margin: "0 0 8px 0" }}>Sign In Required</p>
        <p style={{ color: "var(--muted)", fontSize: "0.9rem", margin: "0 0 20px 0" }}>
          You must be signed in to submit product questions to our pharmacy team.
        </p>
        <div style={{ display: "flex", gap: "12px", justifyContent: "center" }}>
          <Link to="/login" className="button primary" onClick={onClose} style={{ minWidth: "120px" }}>Login Now</Link>
          {onClose && <button type="button" className="button ghost" onClick={onClose} style={{ minWidth: "100px" }}>Cancel</button>}
        </div>
      </div>
    );
  }

  return (
    <form className="form-card" onSubmit={submit} style={{ padding: 0, border: "none", background: "none", boxShadow: "none", display: "grid", gap: "16px" }}>
      <div className="safe-note-premium">
        <AlertTriangle size={18} style={{ color: "var(--gold)", flexShrink: 0 }} />
        <div>
          <strong>Medical Safety Disclaimer</strong>
          <p style={{ margin: "4px 0 0 0", fontSize: "0.82rem", lineHeight: "1.4" }}>
            No automatic diagnosis, dosage, or medicine recommendations. General product inquiries are answered by admin/pharmacist staff. Escalations always receive certified human review.
          </p>
        </div>
      </div>
      
      <div className="form-group">
        <label style={{ fontWeight: 600, marginBottom: "6px", display: "block" }}>
          Inquiry details for <strong>{productName}</strong>
        </label>
        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about storage, availability, safe dosage alerts, or active ingredients..."
          rows={4}
          required
        />
      </div>
      
      {error && <div className="error-msg" style={{ color: "var(--red)", fontSize: "0.85rem" }}>{error}</div>}
      {sent && <div className="success-msg" style={{ color: "var(--green)", fontSize: "0.85rem", fontWeight: 600 }}>Question submitted. The pharmacy team will review and reply.</div>}
      
      <div className="form-actions" style={{ display: "flex", gap: "12px", justifyContent: "end" }}>
        {onClose && <button type="button" className="button ghost" onClick={onClose} disabled={submitting}>Cancel</button>}
        <button type="submit" className="button primary" disabled={!question.trim() || submitting || sent}>
          {submitting ? "Submitting..." : "Send Question"}
        </button>
      </div>
    </form>
  );
}

function ReviewForm({ productId, onSubmitted }) {
  const [rating, setRating] = useState(5);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const [photoFile, setPhotoFile] = useState(null);

  async function submitReview(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setLoading(true);
    setError("");
    setSuccess(false);

    try {
      const photo = photoFile ? await uploadFile(photoFile, "review_photo", "private") : null;
      await api("/customer/reviews", {
        method: "POST",
        body: JSON.stringify({ product: productId, rating, text: text.trim(), photoAssetIds: photo ? [photo.publicId] : [] })
      });
      setSuccess(true);
      setText("");
      setRating(5);
      setPhotoFile(null);
      if (onSubmitted) onSubmitted();
    } catch (err) {
      setError(err.message || "Failed to submit review.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="form-card" onSubmit={submitReview} style={{ gap: "16px", display: "flex", flexDirection: "column" }}>
      <h3>Write a Review</h3>
      <div className="form-group">
        <label>Rating</label>
        <div style={{ display: "flex", gap: "8px", fontSize: "1.5rem" }}>
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => setRating(star)}
              style={{ background: "none", border: "none", cursor: "pointer", color: star <= rating ? "var(--gold)" : "var(--muted)", padding: 0 }}
            >
              ★
            </button>
          ))}
        </div>
      </div>
      <div className="form-group">
        <label htmlFor="product-review-comments">Comments</label>
        <textarea
          id="product-review-comments"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Share your experience with this product..."
          required
          rows={3}
        />
      </div>
      <label className="review-photo-picker">
        <ImagePlus size={17} />
        <span>{photoFile ? photoFile.name : "Add an optional product photo"}</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setPhotoFile(event.target.files?.[0] || null)} />
      </label>
      {error && <div className="error-msg" style={{ color: "var(--red)" }}>{error}</div>}
      {success && <div className="success-msg" style={{ color: "var(--green)", fontWeight: 600 }}>Review submitted! It will appear after pharmacist/admin moderation.</div>}
      <button className="button primary" type="submit" disabled={loading || !text.trim()}>
        {loading ? "Submitting..." : "Submit Review"}
      </button>
    </form>
  );
}
