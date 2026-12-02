import { useEffect, useState } from "react";
import { HelpCircle, Send, AlertTriangle, Loader2 } from "lucide-react";
import { api, cloudinaryThumb } from "../lib/api.js";
import { EmptyState } from "../components/EmptyState.jsx";

const COMPLAINT_TYPES = [
  "Complaint",
  "Return Request",
  "Order Issue",
  "Damaged/Wrong Item"
];
const COMPLAINT_STATUSES = ["Submitted", "Reviewing", "Need More Info", "Approved", "Rejected", "Resolved"];

export function Complaints() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [type, setTypeState] = useState("Complaint");
  const [orderId, setOrderId] = useState("");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api("/customer/complaints").then((data) => {
      setItems((data.docs || []).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
      setStatusMessage("");
    }).catch((err) => {
      setItems([]);
      setStatusMessage(err.message || "Unable to load reports.");
    })
      .finally(() => setLoading(false));
  }, []);

  async function submitComplaint(e) {
    e.preventDefault();
    if (!reason.trim() || submitting) return;
    setSubmitting(true);
    try {
      let attachmentData = attachment ? await api("/uploads", { method: "POST", body: await buildForm() }) : undefined;
      await api("/customer/complaints", {
        method: "POST",
        body: JSON.stringify({
          type, order: orderId || undefined, reason: reason.trim(),
          message: message.trim(),
          attachment: attachmentData || undefined
        })
      });
      setReason(""); setMessage(""); setAttachment(null); setFormOpen(false);
      const data = await api("/customer/complaints");
      setItems((data.docs || []).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
      setStatusMessage("Report submitted for admin review.");
    } catch (err) {
      setStatusMessage(err.message || "Unable to submit report.");
    } finally {
      setSubmitting(false);
    }
  }

  async function reopenComplaint(complaintId) {
    setSubmitting(true);
    try {
      await api(`/customer/complaints/${complaintId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "Reopened" })
      });
      const data = await api("/customer/complaints");
      setItems((data.docs || []).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
      setStatusMessage("Report reopened for further review.");
    } catch (err) {
      setStatusMessage(err.message || "Unable to reopen report.");
    } finally {
      setSubmitting(false);
    }
  }

  async function buildForm() {
    const form = new FormData();
    form.append("file", attachment);
    form.append("purpose", "complaint_attachment");
    form.append("access", "private");
    return form;
  }

  function onFileChange(e) {
    setAttachment(e.target.files?.[0] || null);
  }

  const statusColor = (status) => {
    const m = { Submitted: "", Reviewing: "warn", Resolved: "", "Need More Info": "warn", Approved: "", Rejected: "" };
    return m[status] || "";
  };

  return (
    <section className="page section-shell narrow">
      <div className="page-header">
        <span className="eyebrow">Complaints &amp; Returns</span>
        <h1>Submit a Complaint or Return Request</h1>
        <p>Wrong item, damaged product, or an order issue — our admin team reviews every report and updates you on the status.</p>
      </div>

      {statusMessage && <div className="safe-note" style={{ marginBottom: 16 }}>{statusMessage}</div>}

      <div className="list-toolbar">
        <button className="button primary" onClick={() => setFormOpen(!formOpen)}>
          <Send size={15} /> New Report
        </button>
      </div>

      {formOpen && (
        <form className="form-card form-grid" onSubmit={submitComplaint} style={{marginBottom: "32px"}}>
          <label>
            Type
            <select value={type} onChange={(e) => setTypeState(e.target.value)}>
              {COMPLAINT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label>
            Order ID (if applicable)
            <input value={orderId} onChange={(e) => setOrderId(e.target.value)} placeholder="Order number" />
          </label>
          <label className="wide">Reason<textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Brief reason for the complaint or return" rows={3} /></label>
          <label className="wide">Additional message<textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Provide more details, photos, or context…" rows={4} /></label>
          <label className="wide">
            Attachment (photo of damaged item, if any)
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onFileChange} />
          </label>
          <div className="form-actions">
            <button type="button" className="button ghost" onClick={() => setFormOpen(false)} disabled={submitting}>Cancel</button>
            <button type="submit" className="button primary" disabled={!reason.trim() || submitting}>
              {submitting ? "Submitting..." : "Submit Report"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="empty-state"><Loader2 className="spin" size={22} /> Loading reports…</div>
      ) : items.length === 0 ? (
        <EmptyState
          title="No Reports Filed"
          description="If you received a damaged item, have order delivery issues, or want to request a product return, file a report here."
          illustrationType="box"
        />
      ) : (
        <div className="complaint-list">
          {items.map((item) => (
            <article key={item._id} className={`complaint-card ${statusColor(item.status)}`}>
              <div className="complaint-header">
                <strong>{item.type}</strong>
                <div className="complaint-meta">
                  <span className={`chip status-chip ${statusColor(item.status)}`}>{item.status}</span>
                  <span>{item.order ? `Order: ${item.order?.orderNumber || item.order}` : "No order linked"}</span>
                </div>
              </div>
              <p>{item.reason}</p>
              {item.message && <p className="complaint-msg">"{item.message}"</p>}
              {item.adminReply && (
                <div className="safe-note" style={{ margin: "10px 0" }}>
                  <strong>Pharmacy response:</strong> {item.adminReply}
                </div>
              )}
              {item.attachment?.url && (
                <a className="complaint-attachment" href={item.attachment.url} target="_blank" rel="noreferrer">
                  <img
                    src={cloudinaryThumb(item.attachment.url, 220)}
                    alt="Complaint attachment"
                    loading="lazy"
                    onError={(event) => {
                      event.currentTarget.style.display = "none";
                    }}
                  />
                  <span>View attachment</span>
                </a>
              )}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "8px", gap: "10px" }}>
                <small>{new Date(item.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</small>
                {["Resolved", "Rejected"].includes(item.status) && (
                  <button
                    type="button"
                    className="button ghost small"
                    disabled={submitting}
                    onClick={() => reopenComplaint(item._id)}
                  >
                    Reopen
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
