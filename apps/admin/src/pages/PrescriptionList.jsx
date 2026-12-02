import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { Table } from "../components/Table.jsx";
import {
  Clock,
  FileText,
  MessageCircle,
  Trash2,
  User,
  ZoomIn,
  ZoomOut,
  RotateCw,
  ExternalLink,
  Sparkles,
  SearchCheck,
  CheckCircle,
  AlertTriangle,
  Phone,
  MapPin,
  Calendar,
  ShieldCheck,
  Eye
} from "lucide-react";
import { Button } from "../components/FormComponents.jsx";
import { Modal } from "../components/ModalDrawer.jsx";
import { useNavigate } from "react-router-dom";

export function PrescriptionList() {
  const navigate = useNavigate();
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedPrescription, setSelectedPrescription] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [actionType, setActionType] = useState(null); // 'review', 'reupload', 'create-order'
  const [selectedIds, setSelectedIds] = useState([]);
  const [batchStatus, setBatchStatus] = useState("");
  const [batchNote, setBatchNote] = useState("");
  const [activeUploadIdx, setActiveUploadIdx] = useState(0);
  const [imgZoom, setImgZoom] = useState(1);
  const [imgRotation, setImgRotation] = useState(0);
  const [ocrLoading, setOcrLoading] = useState(false);

  const [formData, setFormData] = useState({
    status: "",
    note: "",
    prescriptionExpiresAt: "",
    doctorVerificationStatus: "Not Checked",
    doctorVerificationNote: ""
  });

  useEffect(() => {
    loadPrescriptions();
  }, []);

  async function loadPrescriptions() {
    try {
      setLoading(true);
      const data = await api("/prescriptions");
      setPrescriptions(Array.isArray(data) ? data : data.docs || []);
      setSelectedIds([]);
    } catch (err) {
      setError("Failed to load prescription requests");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  function formatDate(dateString) {
    return new Date(dateString).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function handleReview(prescription) {
    setSelectedPrescription(prescription);
    setActionType("review");
    setActiveUploadIdx(0);
    setImgZoom(1);
    setImgRotation(0);
    setFormData({
      status: prescription.status,
      note: prescription.pharmacistReply || "",
      prescriptionExpiresAt: prescription.prescriptionExpiresAt ? toDateInput(prescription.prescriptionExpiresAt) : "",
      doctorVerificationStatus: prescription.doctorVerification?.status || "Not Checked",
      doctorVerificationNote: prescription.doctorVerification?.notes || ""
    });
    setModalOpen(true);
  }

  function handleRequestReupload(prescription) {
    setSelectedPrescription(prescription);
    setActionType("reupload");
    setActiveUploadIdx(0);
    setImgZoom(1);
    setImgRotation(0);
    setFormData({
      status: "Need More Info",
      note: "",
      prescriptionExpiresAt: prescription.prescriptionExpiresAt ? toDateInput(prescription.prescriptionExpiresAt) : "",
      doctorVerificationStatus: prescription.doctorVerification?.status || "Not Checked",
      doctorVerificationNote: prescription.doctorVerification?.notes || ""
    });
    setModalOpen(true);
  }

  function handleCreateOrder(prescription) {
    setSelectedPrescription(prescription);
    setActionType("create-order");
    setActiveUploadIdx(0);
    setImgZoom(1);
    setImgRotation(0);
    setFormData({
      status: "Order Created",
      note: "Order created from prescription",
      prescriptionExpiresAt: prescription.prescriptionExpiresAt ? toDateInput(prescription.prescriptionExpiresAt) : "",
      doctorVerificationStatus: prescription.doctorVerification?.status || "Not Checked",
      doctorVerificationNote: prescription.doctorVerification?.notes || ""
    });
    setModalOpen(true);
  }

  async function handleSubmit() {
    if (!selectedPrescription) return;
    try {
      if (actionType === "review" || actionType === "reupload") {
        await api(`/prescriptions/${selectedPrescription._id}`, {
          method: "PATCH",
          body: JSON.stringify({
            status: formData.status,
            pharmacistReply: formData.note,
            prescriptionExpiresAt: formData.prescriptionExpiresAt,
            doctorVerificationStatus: formData.doctorVerificationStatus,
            doctorVerificationNote: formData.doctorVerificationNote,
            note: formData.note,
          })
        });
      } else if (actionType === "create-order") {
        await api(`/prescriptions/${selectedPrescription._id}`, {
          method: "PATCH",
          body: JSON.stringify({
            status: "Order Created",
            note: "Order created from prescription",
          })
        });
        navigate(`/admin/manual-orders?prescriptionRequest=${selectedPrescription._id}`);
      }
      
      await loadPrescriptions();
      setModalOpen(false);
    } catch (err) {
      setError("Failed to perform action");
      console.error(err);
    }
  }

  async function handleQueueOcr(prescription) {
    if (!prescription) return;
    try {
      setOcrLoading(true);
      await api(`/prescriptions/${prescription._id}/ocr-assist/queue`, { method: "POST", body: "{}" });
      const updated = await api(`/prescriptions/${prescription._id}`);
      if (updated) setSelectedPrescription(updated);
      await loadPrescriptions();
    } catch (err) {
      setError(err.message || "Unable to queue OCR assistance");
    } finally {
      setOcrLoading(false);
    }
  }

  function toggleSelected(id) {
    setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  async function handleBatchReview() {
    if (!selectedIds.length || !batchStatus) return;
    try {
      const results = await Promise.allSettled(selectedIds.map((id) => api(`/prescriptions/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: batchStatus, note: batchNote || `Batch moved to ${batchStatus}` })
      })));
      const failed = results.filter((result) => result.status === "rejected").length;
      setError(failed ? `${failed} prescription(s) could not be updated. Check expiry/transition notes.` : null);
      setBatchStatus("");
      setBatchNote("");
      await loadPrescriptions();
    } catch (err) {
      setError(err.message || "Batch update failed");
    }
  }

  const currentUpload = selectedPrescription?.uploads?.[activeUploadIdx] || selectedPrescription?.uploads?.[0];

  if (loading) return <p className="text-center">Loading...</p>;

  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">Prescription Requests</span>
        <h1>Prescription Verification Center</h1>
        <p>Review customer prescriptions, run clinical OCR verification, and issue manual dispensary orders.</p>
      </div>
      {error && <div className="safe-note" style={{ marginBottom: 16 }}>{error}</div>}

      {prescriptions.length === 0 ? (
        <div className="empty-state">
          <h2>No prescription requests</h2>
          <p>No prescription requests have been submitted yet.</p>
        </div>
      ) : (
        <>
          <div className="resource-toolbar">
            <span className="status-chip">{selectedIds.length} selected</span>
            <select value={batchStatus} onChange={(event) => setBatchStatus(event.target.value)} disabled={!selectedIds.length}>
              <option value="">Batch status</option>
              {["Under Review", "Need More Info", "Re-upload Requested", "Rejected/Closed"].map((status) => <option key={status}>{status}</option>)}
            </select>
            <input value={batchNote} onChange={(event) => setBatchNote(event.target.value)} placeholder="Batch note" disabled={!selectedIds.length} />
            <button className="button ghost" type="button" onClick={handleBatchReview} disabled={!selectedIds.length || !batchStatus}>Apply batch review</button>
          </div>
          <Table
            data={prescriptions}
            columns={[
              {
                key: "select",
                label: "",
                render: (prescription) => (
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(prescription._id)}
                    onChange={(event) => {
                      event.stopPropagation();
                      toggleSelected(prescription._id);
                    }}
                  />
                )
              },
              { key: "customerName", label: "Customer" },
              { key: "phone", label: "Phone" },
              { key: "preference", label: "Preference" },
              { key: "status", label: "Status" },
              { key: "prescriptionExpiresAt", label: "Expires", format: (date) => date ? toDateInput(date) : "Not set" },
              { key: "doctorVerification.status", label: "Doctor" },
              { key: "ocrAssist.status", label: "OCR Assist" },
              { key: "createdAt", label: "Date", format: (date) => formatDate(date) },
            ]}
            actions={[
              {
                label: "Queue OCR Assist",
                icon: "SearchCheck",
                onClick: handleQueueOcr,
                visible: (prescription) => prescription.uploads?.length > 0 && !["Queued", "Processing", "Ready for Pharmacist Review"].includes(prescription.ocrAssist?.status),
              },
              {
                label: "Review",
                icon: "MessageCircle",
                onClick: handleReview,
                visible: (prescription) => prescription.status !== "Order Created" && prescription.status !== "Completed",
              },
              {
                label: "Request Re-upload",
                icon: "Trash2",
                onClick: handleRequestReupload,
                visible: (prescription) => prescription.status === "Under Review",
              },
              {
                label: "Create Order",
                icon: "FileText",
                onClick: handleCreateOrder,
                visible: (prescription) => prescription.status === "Order Created" || prescription.status === "Customer Confirmed" || prescription.status === "Ready",
              },
            ]}
            rowClick={(prescription) => handleReview(prescription)}
          />
        </>
      )}

      {/* Split-Screen Pharmacist Verification Workbench */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={actionType === "review" ? "Prescription Verification Workbench" : actionType === "reupload" ? "Request Re-upload" : "Create Order from Prescription"}
        size="xl"
      >
        <div className="prescription-workbench">
          {/* Left Pane: Document Viewer & OCR Assistant */}
          <div className="workbench-viewer-pane">
            <div className="workbench-pane-header">
              <span className="pane-title">Uploaded Prescription ({selectedPrescription?.uploads?.length || 0})</span>
              {selectedPrescription?.uploads?.length > 1 && (
                <div className="page-tabs">
                  {selectedPrescription.uploads.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={`page-tab ${activeUploadIdx === idx ? "active" : ""}`}
                      onClick={() => setActiveUploadIdx(idx)}
                    >
                      Doc {idx + 1}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Document display viewport */}
            <div className="workbench-canvas-wrapper">
              {currentUpload ? (
                <>
                  <div className="canvas-controls">
                    <button type="button" onClick={() => setImgZoom((z) => Math.min(2.5, z + 0.25))} title="Zoom In">
                      <ZoomIn size={15} />
                    </button>
                    <span>{Math.round(imgZoom * 100)}%</span>
                    <button type="button" onClick={() => setImgZoom((z) => Math.max(0.5, z - 0.25))} title="Zoom Out">
                      <ZoomOut size={15} />
                    </button>
                    <button type="button" onClick={() => setImgRotation((r) => (r + 90) % 360)} title="Rotate 90deg">
                      <RotateCw size={15} />
                    </button>
                    {(imgZoom !== 1 || imgRotation !== 0) && (
                      <button
                        type="button"
                        onClick={() => { setImgZoom(1); setImgRotation(0); }}
                        title="Reset Zoom &amp; Rotation"
                        style={{ fontSize: "0.75rem", padding: "2px 8px", borderRadius: "6px" }}
                      >
                        Reset
                      </button>
                    )}
                    {imgRotation !== 0 && (
                      <span style={{ fontSize: "0.72rem", color: "var(--accent)", fontWeight: 700 }}>{imgRotation}°</span>
                    )}
                    <a href={currentUpload.url} target="_blank" rel="noopener noreferrer" className="ext-link" title="Open Full in New Tab">
                      <ExternalLink size={15} />
                    </a>
                  </div>
                  <div className="canvas-view">
                    {currentUpload.fileType?.includes("pdf") ? (
                      <iframe src={currentUpload.url} title="Prescription Document" className="workbench-pdf-frame" />
                    ) : (
                      <img
                        src={currentUpload.url}
                        alt="Customer Prescription"
                        className="workbench-doc-img"
                        style={{
                          transform: `scale(${imgZoom}) rotate(${imgRotation}deg)`,
                          transformOrigin: "center center",
                          transition: "transform 150ms ease"
                        }}
                      />
                    )}
                  </div>
                </>
              ) : (
                <div className="workbench-empty-doc">
                  <FileText size={40} />
                  <p>No document attached to this request.</p>
                </div>
              )}
            </div>

            {/* OCR Clinical Assist Panel */}
            <div className="workbench-ocr-card">
              <div className="ocr-card-header">
                <div className="ocr-title">
                  <Sparkles size={16} className="text-gold" />
                  <strong>AI / OCR Clinical Assist</strong>
                </div>
                <span className={`status-pill pill-${(selectedPrescription?.ocrAssist?.status || "not-requested").toLowerCase().replace(/\s+/g, "-")}`}>
                  {selectedPrescription?.ocrAssist?.status || "Not Requested"}
                </span>
              </div>
              {selectedPrescription?.ocrAssist?.status === "Ready for Pharmacist Review" ? (
                <div className="ocr-card-body">
                  {selectedPrescription.ocrAssist.extractedText && (
                    <div className="ocr-text-box">
                      <span className="ocr-label">Recognized Text:</span>
                      <pre>{selectedPrescription.ocrAssist.extractedText}</pre>
                    </div>
                  )}
                  {selectedPrescription.ocrAssist.suggestedMatches?.length > 0 && (
                    <div className="ocr-matches-box">
                      <span className="ocr-label">Suggested Medications:</span>
                      <div className="ocr-match-chips">
                        {selectedPrescription.ocrAssist.suggestedMatches.map((match, i) => (
                          <span key={i} className="ocr-match-chip">
                            {match.matchedText} <small>({Math.round((match.confidence || 0) * 100)}%)</small>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="ocr-card-footer">
                  <p>Extract handwriting and match catalog medicines automatically.</p>
                  <button
                    type="button"
                    className="button ghost small"
                    disabled={ocrLoading || ["Queued", "Processing"].includes(selectedPrescription?.ocrAssist?.status)}
                    onClick={() => handleQueueOcr(selectedPrescription)}
                  >
                    <SearchCheck size={14} /> {ocrLoading ? "Queueing..." : "Run OCR Assistance"}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right Pane: Review Decision Form */}
          <div className="workbench-form-pane">
            {/* Patient Info Card */}
            <div className="workbench-patient-card">
              <div className="patient-header">
                <User size={16} />
                <strong>{selectedPrescription?.customerName || "Customer"}</strong>
                <span className="preference-badge">{selectedPrescription?.preference || "Delivery"}</span>
              </div>
              <div className="patient-meta">
                <span><Phone size={13} /> {selectedPrescription?.phone}</span>
                {selectedPrescription?.address && <span><MapPin size={13} /> {selectedPrescription?.address}</span>}
                <span><Calendar size={13} /> Submitted {selectedPrescription?.createdAt && formatDate(selectedPrescription.createdAt)}</span>
              </div>
              {selectedPrescription?.message && (
                <div className="patient-note-box">
                  <small>Patient's note:</small>
                  <p>"{selectedPrescription.message}"</p>
                </div>
              )}
            </div>

            <form onSubmit={(e) => { e.preventDefault(); handleSubmit(); }} className="workbench-form">
              <div className="form-grid">
                <label className="wide">
                  Review Status
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    required
                  >
                    <option value="">Select Status</option>
                    {[
                      "Prescription Received",
                      "Under Review",
                      "Need More Info",
                      "Re-upload Requested",
                      "Order Created",
                      "Customer Confirmed",
                      "Ready",
                      "Completed",
                      "Rejected/Closed"
                    ].map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Prescription Expiry
                  <input
                    type="date"
                    value={formData.prescriptionExpiresAt}
                    onChange={(e) => setFormData({ ...formData, prescriptionExpiresAt: e.target.value })}
                  />
                </label>

                <label>
                  Doctor Verification
                  <select
                    value={formData.doctorVerificationStatus}
                    onChange={(e) => setFormData({ ...formData, doctorVerificationStatus: e.target.value })}
                  >
                    {["Not Checked", "Verified", "Could Not Verify"].map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="wide">
                  Doctor Verification Notes
                  <input
                    type="text"
                    value={formData.doctorVerificationNote}
                    onChange={(e) => setFormData({ ...formData, doctorVerificationNote: e.target.value })}
                    placeholder="Clinic call outcome, practitioner reg number..."
                  />
                </label>

                <label className="wide">
                  Pharmacist Instructions / Reply Message
                  <textarea
                    rows={4}
                    value={formData.note}
                    onChange={(e) => setFormData({ ...formData, note: e.target.value })}
                    placeholder="Instructions sent to patient regarding dosage, substitutes, or questions..."
                  />
                </label>
              </div>

              <div className="workbench-actions">
                <Button type="button" onClick={() => setModalOpen(false)} variant="ghost">
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    navigate(`/admin/manual-orders?prescriptionRequest=${selectedPrescription._id}`);
                    setModalOpen(false);
                  }}
                  title="Open manual order builder pre-filled with this patient and prescription"
                >
                  Create Order from Rx ↗
                </Button>
                {formData.status === "Order Created" ? (
                  <Button type="submit" variant="primary">
                    Proceed to Create Order →
                  </Button>
                ) : (
                  <Button type="submit" variant="primary">
                    Save Pharmacist Decision
                  </Button>
                )}
              </div>
            </form>
          </div>
        </div>
      </Modal>
    </section>
  );
}

function toDateInput(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}
