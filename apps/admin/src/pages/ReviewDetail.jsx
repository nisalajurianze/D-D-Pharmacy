import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Star, Check, Eye, EyeOff, Trash2 } from "lucide-react";
import { api } from "../lib/api.js";

export const ReviewDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [review, setReview] = useState(null);
  const [draftText, setDraftText] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");

  useEffect(() => { loadReview(); }, [id]);

  async function loadReview() {
    try {
      setStatusMessage("");
      const data = await api(`/admin/reviews/${id}`);
      setReview(data);
      setDraftText(data?.text || "");
    } catch (err) {
      setReview(null);
      setStatusMessage(err.message || "Unable to load review.");
    } finally { setLoading(false); }
  }

  async function changeStatus(newStatus) {
    if (saving) return;
    if (newStatus === "Deleted" && !window.confirm("Delete this review? It will no longer appear to customers.")) return;
    setSaving(true);
    try {
      setStatusMessage("");
      const data = await api(`/admin/reviews/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: newStatus })
      });
      setReview(data);
      setDraftText(data?.text || "");
    } catch (err) {
      setStatusMessage(err.message || "Unable to update review status.");
    } finally { setSaving(false); }
  }

  async function updateRatingText() {
    if (saving) return;
    setSaving(true);
    try {
      setStatusMessage("");
      const data = await api(`/admin/reviews/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ text: draftText })
      });
      setReview(data);
      setDraftText(data?.text || "");
      setStatusMessage("Review text updated.");
    } catch (err) {
      setStatusMessage(err.message || "Unable to update review text.");
    } finally { setSaving(false); }
  }

  async function updateProductRating(newRating) {
    try {
      setStatusMessage("");
      const data = await api(`/admin/reviews/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ rating: newRating, status: "Approved" })
      });
      setReview(data);
    } catch (err) {
      setStatusMessage(err.message || "Unable to update rating.");
    }
  }

  async function changePhotoStatus(photoIndex, status) {
    try {
      setStatusMessage("");
      const photoId = review.photos?.[photoIndex]?._id;
      if (!photoId) throw new Error("Review photo was not found.");
      const data = await api(`/admin/reviews/${id}/photos/${photoId}`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      setReview(data);
    } catch (err) {
      setStatusMessage(err.message || "Unable to moderate review photo.");
    }
  }

  if (loading) return (
    <section className="admin-page"><div className="page-header"><span className="eyebrow">Reviews</span><h1>Loading…</h1></div></section>
  );

  if (!review) return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">Reviews</span><h1>Review not found</h1>
        <button className="button ghost" onClick={() => navigate("/admin/reviews")}>← Back</button>
      </div>
    </section>
  );

  function toneClass(status) {
    const m = { Approved: "", Pending: "warn", Hidden: "", Deleted: "" };
    return m[status] || "";
  }

  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">Reviews &amp; Ratings</span>
        <h1>Review Detail</h1>
        <button className="button ghost" onClick={() => navigate("/admin/reviews")}>← Back to all reviews</button>
      </div>

      {statusMessage && <div className="safe-note" style={{ marginBottom: 16 }}>{statusMessage}</div>}

      <div className="detail-split">
        {/* Review read panel */}
        <div className="detail-read-panel">
          <article className="detail-card">
            <div className="detail-card-header">
              <div className="rating-display">
                <strong>{review.rating} / 5</strong>
                <Star size={18} fill="var(--accent)" color="var(--accent)" />
              </div>
              <span className={`status-chip ${toneClass(review.status)}`}>{review.status}</span>
              <span className="detail-time">{new Date(review.createdAt).toLocaleDateString("en-GB")}</span>
            </div>

            <div className="detail-body">
              <label className="review-text-display"><strong>Review text</strong>
                <p>{review.text || "—"}</p>
              </label>
              <div className="detail-meta">
                <span>Product: {review.product?.name || review.product}</span>
                <span>Customer: {review.customer?.name || "—"}</span>
                <span>Product UVW: {review.product?.ratingAverage?.toFixed(1) || "—"} — {review.product?.ratingCount || "—"} total ratings</span>
              </div>
              {!!review.photos?.length && (
                <div className="admin-review-photo-grid">
                  {review.photos.map((photo, index) => (
                    <article key={`${photo.publicId}-${index}`}>
                      <a href={photo.url} target="_blank" rel="noreferrer">
                        <img src={photo.url} alt={`Review upload ${index + 1}`} />
                      </a>
                      <span className={`status-chip ${photo.status === "Pending" ? "warn" : ""}`}>{photo.status}</span>
                      <div>
                        <button className="button ghost small" onClick={() => changePhotoStatus(index, "Approved")}>Approve</button>
                        <button className="button ghost small" onClick={() => changePhotoStatus(index, "Hidden")}>Hide</button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </article>
        </div>

        {/* Admin edit panel */}
        <div className="detail-edit-panel">
          <h3>Rating &amp; Status</h3>
          <div className="rating-editor">
            <label>Set rating
              <select value={review.rating} onChange={(e) => updateProductRating(Number(e.target.value))}>
                {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} star{n > 1 ? "s" : ""}</option>)}
              </select>
            </label>
          </div>

          <h3 className="divider-label">Quick Actions</h3>
          <div className="status-actions">
            {["Pending", "Approved", "Hidden", "Deleted"].map((s) => (
              <button key={s} className={`button ghost small ${review.status === s ? "active-status" : ""}`} onClick={() => changeStatus(s)}>
                {s === "Approved" && <><Check size={13} /> &nbsp;</>}
                {s === "Hidden" && <><EyeOff size={13} /> &nbsp;</>}
                {s === "Deleted" && <><Trash2 size={13} /> &nbsp;</>}
                {s === "Pending" && <><Eye size={13} /> &nbsp;</>}
                {s}
              </button>
            ))}
          </div>

          <h3 className="divider-label">Edit Text</h3>
          <label className="wide">
            Review text
            <textarea value={draftText} onChange={(e) => setDraftText(e.target.value)} placeholder="Review text" rows={5} />
          </label>
          <button type="button" className="button primary small" style={{ marginTop: 8 }} onClick={updateRatingText} disabled={saving}>
            {saving ? "Saving…" : "Save review text"}
          </button>
        </div>
      </div>
    </section>
  );
};
