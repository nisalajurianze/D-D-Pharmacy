import { useEffect, useState } from "react";
import { Star, Send, Loader2, ImagePlus } from "lucide-react";
import { api, cloudinaryThumb, uploadFile } from "../lib/api.js";

export function Reviews() {
  const [reviews, setReviews] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [actionLoading, setActionLoading] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [productId, setProductId] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [photoFile, setPhotoFile] = useState(null);
  const [editingReview, setEditingReview] = useState(null);
  const [editRating, setEditRating] = useState(0);
  const [editText, setEditText] = useState("");

  useEffect(() => {
    loadReviews();
    api("/products?limit=100").then((res) => setProducts(res?.docs || [])).catch(() => setProducts([]));
  }, []);

  async function loadReviews() {
    try {
      const data = await api("/customer/reviews");
      setReviews((data.docs || []).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
      setStatusMessage("");
    } catch (err) {
      setReviews([]);
      setStatusMessage(err.message || "Unable to load reviews.");
    } finally {
      setLoading(false);
    }
  }

  async function submitReview(e) {
    e.preventDefault();
    if (!rating || !productId || submitting) return;
    setSubmitting(true);
    try {
      const photo = photoFile ? await uploadFile(photoFile, "review_photo", "private") : null;
      await api("/customer/reviews", {
        method: "POST",
        body: JSON.stringify({ product: productId, rating, text: text.trim(), photoAssetIds: photo ? [photo.publicId] : [] })
      });
      setRating(0);
      setText("");
      setPhotoFile(null);
      setFormOpen(false);
      await loadReviews();
      setStatusMessage("Review submitted for moderation.");
    } catch (err) {
      setStatusMessage(err.message || "Unable to submit review.");
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(review) {
    setEditingReview(review);
    setEditRating(review.rating || 0);
    setEditText(review.text || "");
    setFormOpen(false);
  }

  async function submitEdit(e) {
    e.preventDefault();
    if (!editingReview || !editRating) return;
    setActionLoading(editingReview._id);
    try {
      await api(`/customer/reviews/${editingReview._id}`, {
        method: "PATCH",
        body: JSON.stringify({ rating: editRating, text: editText.trim() })
      });
      setEditingReview(null);
      setEditRating(0);
      setEditText("");
      await loadReviews();
      setStatusMessage("Review updated and sent back to moderation.");
    } catch (err) {
      setStatusMessage(err.message || "Unable to update review.");
    } finally {
      setActionLoading("");
    }
  }

  async function withdrawReview(review) {
    if (!window.confirm("Withdraw this review? It will be removed from the public rating after moderation sync.")) return;
    setActionLoading(review._id);
    try {
      await api(`/customer/reviews/${review._id}`, { method: "DELETE" });
      await loadReviews();
      setStatusMessage("Review withdrawn.");
    } catch (err) {
      setStatusMessage(err.message || "Unable to withdraw review.");
    } finally {
      setActionLoading("");
    }
  }

  function StarRow({ value, interactive, setValue }) {
    const [hovered, setHovered] = useState(0);
    return (
      <div className="star-row">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            disabled={!interactive}
            className={interactive ? "star-btn" : "star-display"}
            onClick={() => interactive && setValue(n)}
            onMouseEnter={() => interactive && setHovered(n)}
            onMouseLeave={() => interactive && setHovered(0)}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
          >
            <Star size={interactive ? 24 : 16} fill={n <= (interactive ? hovered || value : value) ? "currentColor" : "none"} />
          </button>
        ))}
      </div>
    );
  }

  return (
    <section className="page section-shell narrow">
      <div className="page-header">
        <span className="eyebrow">Reviews</span>
        <h1>Your Reviews &amp; Ratings</h1>
        <p>Reviews are published after admin moderation. Ratings reflect products you've purchased and received.</p>
      </div>
      {statusMessage && <div className="safe-note" style={{ marginBottom: 16 }}>{statusMessage}</div>}

      <div className="list-toolbar">
        <button className="button primary" type="button" onClick={() => setFormOpen(!formOpen)}>
          <Send size={15} /> Write a Review
        </button>
      </div>

      {formOpen && (
        <form className="form-card form-grid" onSubmit={submitReview} style={{marginBottom: "32px"}}>
          <label>Select Product
            <select required value={productId} onChange={(e) => setProductId(e.target.value)}>
              <option value="">Choose a product...</option>
              {products.map((p) => (
                <option key={p._id} value={p._id}>{p.name}</option>
              ))}
            </select>
          </label>
          <label className="wide">Your rating<StarRow value={rating} interactive setValue={setRating} /></label>
          <label className="wide">Review<textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Share your experience with this product…" rows={4} /></label>
          <label className="review-photo-picker wide">
            <ImagePlus size={17} />
            <span>{photoFile ? photoFile.name : "Add an optional product photo"}</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setPhotoFile(event.target.files?.[0] || null)} />
          </label>
          <div className="safe-note wide">Reviews are subject to admin moderation before being published.</div>
          <div className="form-actions">
            <button type="button" className="button ghost" onClick={() => setFormOpen(false)} disabled={submitting}>Cancel</button>
            <button type="submit" className="button primary" disabled={!rating || !productId || submitting}>
              {submitting ? "Submitting..." : "Submit Review"}
            </button>
          </div>
        </form>
      )}

      {editingReview && (
        <form className="form-card form-grid" onSubmit={submitEdit} style={{marginBottom: "32px"}}>
          <label className="wide">Update rating<StarRow value={editRating} interactive setValue={setEditRating} /></label>
          <label className="wide">Update review<textarea value={editText} onChange={(e) => setEditText(e.target.value)} rows={4} /></label>
          <div className="safe-note wide">Edited reviews return to Pending status for admin moderation before publishing again.</div>
          <div className="form-actions">
            <button type="button" className="button ghost" onClick={() => setEditingReview(null)} disabled={Boolean(actionLoading)}>Cancel</button>
            <button type="submit" className="button primary" disabled={!editRating || actionLoading === editingReview._id}>
              {actionLoading === editingReview._id ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="empty-state"><Loader2 className="spin" size={22} /> Loading reviews…</div>
      ) : reviews.length === 0 ? (
        <div className="empty-state">Your reviews will appear here after you submit one.</div>
      ) : (
        <div className="review-list">
          {reviews.map((r) => (
            <article key={r._id} className={`review-card ${r.status !== "Approved" ? "pending" : ""}`}>
              <div className="review-header">
                <StarRow value={r.rating} />
                <span className={`chip status-chip ${r.status === "Approved" ? "" : "warn"}`}>{r.status}</span>
              </div>
              {r.text && <p>{r.text}</p>}
              {!!r.photos?.length && (
                <div className="review-photo-grid">
                  {r.photos.map((photo, index) => (
                    <a key={`${photo.url}-${index}`} href={photo.url} target="_blank" rel="noreferrer">
                      <img src={cloudinaryThumb(photo.url, 220)} alt={`Review upload ${index + 1}`} loading="lazy" />
                    </a>
                  ))}
                </div>
              )}
              <small>
                {r.product ? "Product: " + (r.product?.name || "unknown") : "General review"} · {new Date(r.createdAt).toLocaleDateString()}
              </small>
              <div className="review-card-actions">
                <button className="button ghost small" type="button" onClick={() => startEdit(r)}>
                  Edit
                </button>
                <button className="button ghost small danger" type="button" onClick={() => withdrawReview(r)} disabled={actionLoading === r._id}>
                  {actionLoading === r._id ? "Working..." : "Withdraw"}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
