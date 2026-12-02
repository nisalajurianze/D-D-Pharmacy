import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Check, MessageSquare, RefreshCw, FileText } from "lucide-react";
import { api } from "../lib/api.js";

export const ComplaintDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [complaint, setComplaint] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  useEffect(() => { loadComplaint(); }, [id]);

  async function loadComplaint() {
    try {
      setStatusMessage("");
      const data = await api(`/admin/complaints/${id}`);
      setComplaint(normalizeComplaintForDisplay(data));
      setMessage(data?.adminReply || "");
    } catch (err) {
      setComplaint(null);
      setStatusMessage(err.message || "Unable to load complaint.");
    } finally { setLoading(false); }
  }

  async function updateStatus(newStatus) {
    if (saving) return;
    setSaving(true);
    try {
      const data = await api(`/admin/complaints/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: newStatus })
      });
      setComplaint(normalizeComplaintForDisplay(data));
      setStatusMessage("");
    } catch (err) {
      setStatusMessage(err.message || "Unable to update complaint status.");
    } finally { setSaving(false); }
  }

  async function addInternalNote() {
    if (saving || !note.trim()) return;
    setSaving(true);
    try {
      const data = await api(`/admin/complaints/${id}/internal-notes`, {
        method: "POST",
        body: JSON.stringify({ note: note.trim() })
      });
      setComplaint(normalizeComplaintForDisplay(data));
      setNote("");
      setStatusMessage("Internal note added.");
    } catch (err) {
      setStatusMessage(err.message || "Unable to add internal note.");
    } finally { setSaving(false); }
  }

  async function updateMessage() {
    if (saving || !message.trim()) return;
    setSaving(true);
    try {
      const data = await api(`/admin/complaints/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ adminReply: message.trim() })
      });
      setComplaint(normalizeComplaintForDisplay(data));
      setStatusMessage("Customer-facing reply saved.");
    } catch (err) {
      setStatusMessage(err.message || "Unable to save reply.");
    } finally { setSaving(false); }
  }

  function tone(status) {
    const m = { Submitted: "", Approved: "", Reviewing: "warn", Reopened: "warn", Resolved: "", "Need More Info": "warn", Rejected: "" };
    return m[status] || "";
  }

  if (loading) return (
    <section className="admin-page"><div className="page-header"><span className="eyebrow">Complaints</span><h1>Loading…</h1></div></section>
  );

  if (!complaint) return (
    <section className="admin-page">
      <div className="page-header"><span className="eyebrow">Complaints</span><h1>Not found</h1><button className="button ghost" onClick={() => navigate("/admin/complaints")}>← Back</button></div>
    </section>
  );

  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">Complaints / Returns</span>
        <h1>{complaint.type} — {complaint.customer?.name || "Customer"}</h1>
        <button className="button ghost" onClick={() => navigate("/admin/complaints")}>← Back to all complaints</button>
      </div>

      {statusMessage && <div className="safe-note" style={{ marginBottom: 16 }}>{statusMessage}</div>}

      <div className="detail-split">
        <div className="detail-read-panel">
          <div className="detail-card">
            <div className="detail-card-header">
              <span className={`status-chip ${tone(complaint.status)}`}>{complaint.status}</span>
              <span className="detail-time">{new Date(complaint.createdAt).toLocaleDateString("en-GB")}</span>
            </div>
            <div className="detail-body">
              <h3>Reason</h3>
              <p>{complaint.reason}</p>
              {complaint.message && (
                <p className="description-block" style={{ whiteSpace: "pre-line" }}>{complaint.message}</p>
              )}
              <div className="detail-meta">
                <span>Customer: {complaint.customer?.name || "Guest"}</span>
                {complaint.customer?.email && <span>{complaint.customer.email}</span>}
                {complaint.order && <span>Order: {complaint.order?.orderNumber || complaint.order}</span>}
              </div>
              {complaint.attachment?.url && (
                <div className="attachment-block">
                  <FileText size={16} /> &nbsp;
                  <a href={complaint.attachment.url} target="_blank" rel="noopener noreferrer">View attachment</a>
                </div>
              )}
            </div>

            {complaint.internalNotes?.length > 0 && (
              <div className="detail-answer-section">
                <h3><MessageSquare size={15} /> Internal Notes</h3>
                {complaint.internalNotes.map((n, i) => (
                  <div key={i} className="note-chip">
                    <p>{n.note}</p>
                    <small>{new Date(n.createdAt).toLocaleDateString("en-GB")}</small>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="detail-edit-panel">
          <h3>Status</h3>
          <div className="status-actions">
            {["Submitted", "Reviewing", "Need More Info", "Approved", "Rejected", "Resolved", "Reopened"].map((s) => (
              <button key={s} className={`button ghost small ${complaint.status === s ? "active-status" : ""}`} disabled={saving} onClick={() => updateStatus(s)}>{s}</button>
            ))}
          </div>

          <h3 className="divider-label">Customer Reply</h3>
          {complaint.adminReply && (
            <p className="description-block" style={{ marginBottom: 8, whiteSpace: "pre-line" }}><strong>Current reply:</strong><br />{complaint.adminReply}</p>
          )}
          <label className="wide">Official reply<textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Write the customer-visible response" rows={3} /></label>
          <button className="button primary full" disabled={saving || !message.trim()} onClick={updateMessage}><RefreshCw size={15} /> {saving ? "Saving…" : "Save Reply"}</button>

          <h3 className="divider-label">Internal Note</h3>
          <label className="wide">Add note<textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Admin-only internal note — not visible to customer" rows={3} /></label>
          <button className="button full" disabled={saving || !note.trim()} onClick={addInternalNote}><Check size={15} /> Add Note</button>
        </div>
      </div>
    </section>
  );
};

function normalizeComplaintForDisplay(complaint) {
  if (!complaint || complaint.customer) return complaint;
  return { ...complaint, customer: { name: "Guest / public contact" } };
}
