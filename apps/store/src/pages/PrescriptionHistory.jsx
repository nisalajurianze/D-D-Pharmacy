import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api.js";
import { Bell, Circle, FileText, RefreshCcw, User } from "lucide-react";
import { EmptyState } from "../components/EmptyState.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { formatDate } from "../lib/formatters.js";

export function PrescriptionHistory() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setLoading(false);
      setPrescriptions([]);
      setError(null);
      setNotice("");
      return;
    }
    loadPrescriptions();
  }, [authLoading, isAuthenticated]);

  async function loadPrescriptions() {
    try {
      setLoading(true);
      const data = await api("/prescriptions");
      setPrescriptions(Array.isArray(data) ? data : data?.docs || []);
      setNotice("");
    } catch (err) {
      setError("We could not load your prescription history right now. Please sign in again or try later.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  function startRepeatPrescription(prescription) {
    localStorage.setItem("premium-pharmacy-repeat-prescription", JSON.stringify({
      customerName: prescription.customerName || "",
      phone: prescription.phone || "",
      address: prescription.address || "",
      preference: prescription.preference || "Not Sure",
      prescriptionReference: prescription.prescriptionReference || "",
      doctor: prescription.doctor || {},
      message: prescription.prescriptionReference
        ? `Repeat/refill request for prescription reference ${prescription.prescriptionReference}. Pharmacist review required.`
        : "Repeat/refill request based on a previous prescription. Pharmacist review required."
    }));
  }

  function setRefillReminder(prescription) {
    const reminders = JSON.parse(localStorage.getItem("premium-pharmacy-prescription-reminders") || "[]");
    const reminder = {
      id: prescription._id,
      label: prescription.prescriptionReference || prescription.customerName || "Prescription refill",
      remindAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
    };
    const next = [reminder, ...reminders.filter((item) => item.id !== reminder.id)].slice(0, 20);
    localStorage.setItem("premium-pharmacy-prescription-reminders", JSON.stringify(next));
    setError(null);
    setNotice(`Reminder saved for ${new Date(reminder.remindAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}.`);
  }

  if (authLoading || loading) return <p className="text-center">Loading...</p>;

  if (!isAuthenticated) {
    return (
      <section className="page section-shell narrow">
        <div className="empty-state prescription-auth-state">
          <FileText size={34} className="gold-icon" />
          <h2>Sign in to view prescription history</h2>
          <p>Your prescription uploads are private and only visible after secure account sign-in.</p>
          <div className="empty-actions">
            <Link className="button primary" to="/login">Sign in</Link>
            <Link className="button ghost" to="/prescription">Upload prescription</Link>
          </div>
        </div>
      </section>
    );
  }

  if (error) return <p className="text-center text-error">{error}</p>;

  return (
    <section className="page section-shell">
      <div className="page-header">
        <span className="eyebrow">Prescription History</span>
        <h1>My Prescription Requests</h1>
        <p>View your prescription uploads and their review status.</p>
      </div>
      {notice && <div className="safe-note" style={{ marginBottom: 16 }}>{notice}</div>}

      {prescriptions.length === 0 ? (
        <EmptyState
          title="No Prescriptions Uploaded"
          description="Upload your medical prescriptions here to request pharmacist review and secure medicine purchase."
          buttonText="Upload Prescription"
          buttonLink="/prescription"
          illustrationType="box"
        />
      ) : (
        <div className="cart-items">
          {prescriptions.map((prescription) => (
            <article key={prescription._id} className="form-card" style={{ padding: "24px" }}>
              <div className="prescription-header" style={{ display: "flex", justifyContent: "space-between", marginBottom: "16px" }}>
                <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
                  <User size={24} color="var(--accent)" />
                  <h3 style={{ margin: 0 }}>{prescription.customerName}</h3>
                  <p className="text-muted">{formatDate(prescription.createdAt)}</p>
                </div>
                <div className="status-badge">
                  {prescription.status}
                </div>
              </div>

              <div className="prescription-body">
                {prescription.uploads && prescription.uploads.length > 0 && (
                  <div className="upload-preview">
                    <h4>Uploaded Files:</h4>
                    <div className="upload-list">
                      {prescription.uploads.map((upload, index) => (
                        <a
                          key={index}
                          href={upload.url}
                          target="_blank"
                          rel="noreferrer"
                          className="upload-item"
                        >
                          <FileText size={20} />
                          <span>{upload.originalName || `File ${index + 1}`} ↗</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {prescription.message && (
                  <div className="message-box">
                    <h4>Message / Notes:</h4>
                    <p>{prescription.message}</p>
                  </div>
                )}

                {prescription.pharmacistReply && (
                  <div className="safe-note" style={{ marginTop: "10px" }}>
                    <strong>Pharmacist reply:</strong> {prescription.pharmacistReply}
                  </div>
                )}

                {(prescription.doctorVerification?.status || prescription.prescriptionExpiresAt || prescription.linkedOrder) && (
                  <div className="prescription-meta-row" style={{ display: "flex", flexWrap: "wrap", gap: "10px", margin: "12px 0", fontSize: "0.85rem" }}>
                    {prescription.doctorVerification?.status && (
                      <span className="chip outlined">Verification: {prescription.doctorVerification.status}</span>
                    )}
                    {prescription.prescriptionExpiresAt && (
                      <span className="chip outlined">Valid until {formatDate(prescription.prescriptionExpiresAt)}</span>
                    )}
                    {prescription.linkedOrder && (
                      <Link className="chip" to={`/orders/${prescription.linkedOrder._id || prescription.linkedOrder}`}>
                        Linked Order #{prescription.linkedOrder.orderNumber || "View"} ↗
                      </Link>
                    )}
                  </div>
                )}

                <div className="prescription-actions">
                  <Link className="button ghost small" to="/prescription" onClick={() => startRepeatPrescription(prescription)}>
                    <RefreshCcw size={14} /> Repeat / refill
                  </Link>
                  <button className="button ghost small" type="button" onClick={() => setRefillReminder(prescription)}>
                    <Bell size={14} /> Remind in 30 days
                  </button>
                </div>

                <div className="timeline">
                  <h4>Status Timeline:</h4>
                  {prescription.statusTimeline && prescription.statusTimeline.length > 0 ? (
                    <ul className="timeline-list">
                      {prescription.statusTimeline
                        .slice()
                        .reverse()
                        .map((entry, index) => (
                          <li key={index} className="timeline-item">
                            <div className="timeline-marker">
                              <Circle size={16} />
                            </div>
                            <div className="timeline-content">
                              <span className="timeline-status">{entry.status}</span>
                              <span className="timeline-date">{formatDate(entry.changedAt)}</span>
                              {entry.note && (
                                <p className="timeline-note">{entry.note}</p>
                              )}
                            </div>
                          </li>
                        ))}
                    </ul>
                  ) : (
                    <p className="text-muted">No timeline entries yet.</p>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
