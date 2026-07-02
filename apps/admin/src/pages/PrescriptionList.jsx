import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { Table } from "../components/Table.jsx";
import { Clock, FileText, MessageCircle, Trash2, User } from "lucide-react";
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
        // First update the prescription to "Order Created" status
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
    try {
      await api(`/prescriptions/${prescription._id}/ocr-assist/queue`, { method: "POST", body: "{}" });
      await loadPrescriptions();
    } catch (err) {
      setError(err.message || "Unable to queue OCR assistance");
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

  if (loading) return <p className="text-center">Loading...</p>;

  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">Prescription Requests</span>
        <h1>Prescription Request List</h1>
        <p>Review, reply, request re-upload, or create orders from prescriptions.</p>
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
          rowClick={() => {}} // We're using actions instead
        />
        </>
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={actionType === "review" ? "Review Prescription" : actionType === "reupload" ? "Request Re-upload" : "Create Order from Prescription"} size="lg">
        <div style={{ padding: "20px" }}>
          <form onSubmit={(e) => { e.preventDefault(); handleSubmit(); }}>
            <div className="form-grid">
              {actionType === "create-order" && (
                <>
                  <p>You are about to create an order from this prescription. The prescription status will be updated to "Order Created".</p>
                  <p>After updating the prescription, please go to the Manual Order Creation section to create the actual order linked to this prescription.</p>
                </>
              )}
              <label>
                Status<select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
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
              {actionType !== "create-order" && (
                <label className="wide">
                  Notes<textarea
                    value={formData.note}
                    onChange={(e) => setFormData({ ...formData, note: e.target.value })}
                  />
                </label>
              )}
              <label>
                Prescription expiry
                <input
                  type="date"
                  value={formData.prescriptionExpiresAt}
                  onChange={(e) => setFormData({ ...formData, prescriptionExpiresAt: e.target.value })}
                />
              </label>
              <label>
                Doctor verification
                <select
                  value={formData.doctorVerificationStatus}
                  onChange={(e) => setFormData({ ...formData, doctorVerificationStatus: e.target.value })}
                >
                  {["Not Checked", "Verified", "Could Not Verify"].map((status) => <option key={status}>{status}</option>)}
                </select>
              </label>
              <label className="wide">
                Doctor verification notes
                <textarea
                  value={formData.doctorVerificationNote}
                  onChange={(e) => setFormData({ ...formData, doctorVerificationNote: e.target.value })}
                  placeholder="Record clinic call result, license check, or why verification could not be completed."
                />
              </label>
            </div>
            <div className="form-actions">
              <Button type="button" onClick={() => setModalOpen(false)} variant="ghost">
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                {actionType === "review" ? "Update Review" : actionType === "reupload" ? "Request Re-upload" : "Update Prescription"}
              </Button>
            </div>
          </form>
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
