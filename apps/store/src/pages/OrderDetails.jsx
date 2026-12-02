import { useEffect, useState } from "react";
import { Ban, Download, ExternalLink, QrCode, Upload, FileText, ShoppingBag, Truck } from "lucide-react";
import { useParams } from "react-router-dom";
import { api, uploadFile } from "../lib/api.js";
import { useToast } from "../context/ToastContext.jsx";
import { useCart } from "../context/CartContext.jsx";
import { DEFAULT_UPLOAD_POLICY, getUploadPolicy, uploadValidationError } from "../lib/uploadPolicy.js";
import { formatCurrency } from "../lib/formatters.js";

export function OrderDetails() {
  const { id } = useParams();
  const { showToast } = useToast();
  const { addItem } = useCart();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [receiptFile, setReceiptFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadPolicy, setUploadPolicy] = useState(DEFAULT_UPLOAD_POLICY);
  const [editRequestMessage, setEditRequestMessage] = useState("");
  const [editRequestFields, setEditRequestFields] = useState([]);
  const [editRequestSubmitting, setEditRequestSubmitting] = useState(false);

  useEffect(() => {
    if (!id) return;
    api(`/orders/${id}`)
      .then(setOrder)
      .catch(() => setOrder(null))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    api("/settings")
      .then((settings) => setUploadPolicy(getUploadPolicy(settings)))
      .catch(() => setUploadPolicy(DEFAULT_UPLOAD_POLICY));
  }, []);

  const verified = order?.payment?.status === "Paid";

  async function downloadInvoice() {
    try {
      const base = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";
      const response = await fetch(`${base}/orders/${order._id}/invoice/download`, {
        credentials: "include"
      });
      if (!response.ok) throw new Error("Failed to download invoice");
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Invoice-${order.orderNumber}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      showToast(err.message || "Failed to download invoice", "error");
    }
  }

  async function submitReceipt() {
    if (!receiptFile) return;
    const validationError = uploadValidationError(receiptFile, uploadPolicy, "bank receipt file");
    if (validationError) {
      showToast(validationError, "error");
      return;
    }
    setSubmitting(true);
    try {
      const upload = await uploadFile(receiptFile, "payment_receipt", "private");
      await api(`/orders/${order._id}/payment-receipt`, { method: "PATCH", body: JSON.stringify({ publicId: upload.publicId, fileType: upload.format }) });
      setOrder({ ...order, payment: { ...order.payment, status: "Payment Submitted" } });
      showToast("Bank transfer receipt uploaded successfully!", "success");
    } catch (err) {
      showToast(err.message || "Failed to submit receipt", "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReorder() {
    try {
      const data = await api(`/orders/${order._id}/reorder`, { method: "POST" });
      const items = data?.items || [];
      items.forEach((item) => addItem(item, item.quantity || 1, { silent: true }));
      showToast(items.length ? "Available order items added back to your cart" : "This order cannot be reordered automatically", items.length ? "success" : "error");
    } catch (err) {
      showToast(err.message || "Unable to reorder these items", "error");
    }
  }

  async function handleCancelOrder() {
    if (!window.confirm("Cancel this order before dispatch?")) return;
    try {
      const cancelled = await api(`/orders/${order._id}/cancel`, {
        method: "PATCH",
        body: JSON.stringify({ note: "Customer requested cancellation from order details page" })
      });
      setOrder(cancelled);
      showToast("Order cancelled successfully", "success");
    } catch (err) {
      showToast(err.message || "Unable to cancel this order", "error");
    }
  }

  async function submitEditRequest() {
    if (!editRequestMessage.trim()) return;
    setEditRequestSubmitting(true);
    try {
      const updated = await api(`/orders/${order._id}/edit-request`, {
        method: "PATCH",
        body: JSON.stringify({
          message: editRequestMessage.trim(),
          requestedFields: editRequestFields
        })
      });
      setOrder(updated);
      setEditRequestMessage("");
      setEditRequestFields([]);
      showToast("Order edit request sent for pharmacy staff review", "success");
    } catch (err) {
      showToast(err.message || "Unable to request this order edit", "error");
    } finally {
      setEditRequestSubmitting(false);
    }
  }

  if (loading) return <section className="page section-shell"><div className="skeleton-line" style={{ height: "200px" }} /></section>;
  if (!order) return <section className="page section-shell"><p>Order not found.</p></section>;

  return (
    <section className="page section-shell">
      <div className="page-header">
        <span className="eyebrow">Accounting Portal</span>
        <h1>Order Invoice</h1>
        <p>Order #{order.orderNumber} · Status: <strong>{order.status}</strong></p>
      </div>
      
      <OrderTimeline order={order} />
      <CourierTracking order={order} />
      <OrderEditRequest
        order={order}
        message={editRequestMessage}
        fields={editRequestFields}
        onMessage={setEditRequestMessage}
        onFields={setEditRequestFields}
        onSubmit={submitEditRequest}
        submitting={editRequestSubmitting}
      />

      <div className="cart-layout">
        <div className="cart-items">
          {order.items?.map((item) => (
            <article className="cart-item" key={item._id}>
              <div className="cart-item-thumb">
                <img
                  src={item.image || "/placeholder.jpg"}
                  alt={item.name}
                  onError={(event) => {
                    event.currentTarget.src = "/placeholder.jpg";
                  }}
                />
              </div>
              <div className="cart-item-details">
                <strong>{item.name}</strong>
                {item.variantLabel && <span className="chip outlined">{item.variantLabel}</span>}
                <span>Quantity: {item.quantity} · {formatCurrency(item.price)}</span>
              </div>
              <div className="cart-item-actions">
                <b>{formatCurrency((item.price || 0) * (item.quantity || 1))}</b>
              </div>
            </article>
          ))}
        </div>
        <aside className="summary-panel" style={{ border: verified ? "2px solid var(--green)" : "1px solid var(--line)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--line)", paddingBottom: "12px", marginBottom: "16px" }}>
            <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Invoice Details</h2>
            {verified && (
              <span style={{ background: "var(--green-soft)", color: "var(--green)", fontWeight: 700, padding: "4px 8px", borderRadius: "8px", fontSize: "0.75rem", border: "1px solid var(--green)" }}>
                VERIFIED PAID
              </span>
            )}
          </div>
          
          {verified ? (
            <div style={{ display: "grid", gap: "16px", marginBottom: "20px" }}>
              <div className="qr-box" style={{ background: "var(--bg-2)", padding: "16px", borderRadius: "12px", display: "flex", flexDirection: "row", alignItems: "center", gap: "12px", border: "1px solid var(--line)" }}>
                <QrCode size={44} style={{ color: "var(--ink)", flexShrink: 0 }} />
                <div style={{ fontSize: "0.78rem", color: "var(--muted)", lineHeight: "1.4" }}>
                  <div>This invoice is QR-verified ({order.orderNumber}).</div>
                  <a
                    href={`${import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api"}/invoices/verify/${encodeURIComponent(order.orderNumber)}`}
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: "var(--accent)", fontWeight: 700 }}
                  >
                    Verify authenticity ↗
                  </a>
                </div>
              </div>
              <button className="button primary full" onClick={downloadInvoice} style={{ minHeight: "44px" }}>
                <Download size={16} style={{ marginRight: "6px" }} /> Download Verified Bill (PDF)
              </button>
            </div>
          ) : (
            <div style={{ display: "grid", gap: "16px", marginBottom: "20px" }}>
              <div className="safe-note-premium" style={{ margin: 0 }}>
                <FileText size={18} style={{ color: "var(--gold)", flexShrink: 0 }} />
                <div>
                  <strong>Verification Pending</strong>
                  <p style={{ margin: "2px 0 0 0", fontSize: "0.75rem", lineHeight: "1.3" }}>
                    Verified paid bill becomes active once payment matches or pharmacy reviews receipt.
                  </p>
                </div>
              </div>
              
              <label className="file-label" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", padding: "12px", border: "1px dashed var(--line)", borderRadius: "12px", cursor: "pointer", background: "var(--bg-2)" }}>
                <Upload size={16} /> 
                <span style={{ fontSize: "0.85rem", fontWeight: 650 }}>Choose receipt file</span>
                <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setReceiptFile(e.target.files?.[0])} style={{ display: "none" }} />
              </label>
              
              {receiptFile && (
                <div style={{ fontSize: "0.8rem", color: "var(--ink)", background: "var(--surface-2)", padding: "8px 12px", borderRadius: "8px", border: "1px solid var(--line)", wordBreak: "break-all" }}>
                  📄 {receiptFile.name}
                </div>
              )}
              
              <button className="button ghost full" onClick={submitReceipt} disabled={!receiptFile || submitting} style={{ minHeight: "44px" }}>
                {submitting ? "Submitting..." : <><FileText size={16} style={{ marginRight: "6px" }} /> Submit Payment Receipt</>}
              </button>
            </div>
          )}
          
          <div style={{ borderTop: "1px solid var(--line)", paddingTop: "12px", marginTop: "12px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontWeight: 600, color: "var(--muted)" }}>Fulfillment:</span>
            <span style={{ fontWeight: 700, color: "var(--ink)", fontSize: "0.9rem" }}>{order.fulfillmentMethod}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "8px" }}>
            <span style={{ fontWeight: 600, color: "var(--muted)" }}>Payment Method:</span>
            <span style={{ fontWeight: 700, color: "var(--ink)", fontSize: "0.9rem" }}>{order.payment?.method || "Bank Transfer"}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "8px" }}>
            <span style={{ fontWeight: 600, color: "var(--muted)" }}>Payment Status:</span>
            <span style={{ fontWeight: 750, color: verified ? "var(--green)" : "var(--gold)", fontSize: "0.9rem" }}>
              {order.payment?.status || "Pending Verification"}
            </span>
          </div>
          
          <div className="total-line summary-row" style={{ marginTop: "16px", paddingTop: "16px", borderTop: "1px solid var(--line)" }}>
            Total <b>{formatCurrency(order.total)}</b>
          </div>
          <button className="button ghost full" type="button" onClick={handleReorder} style={{ marginTop: "14px" }}>
            <ShoppingBag size={16} style={{ marginRight: "6px" }} /> Reorder Items
          </button>
          {["Pending", "Under Review", "Confirmed"].includes(order.status) && (
            <button className="button danger full" type="button" onClick={handleCancelOrder} style={{ marginTop: "10px" }}>
              <Ban size={16} style={{ marginRight: "6px" }} /> Cancel Order
            </button>
          )}
        </aside>
      </div>
    </section>
  );
}

function OrderEditRequest({ order, message, fields, onMessage, onFields, onSubmit, submitting }) {
  const editable = ["Pending", "Under Review", "Confirmed"].includes(order.status);
  const pendingRequest = (order.customerEditRequests || []).find((request) => request.status === "Pending");
  if (!editable && !pendingRequest) return null;

  const fieldOptions = ["Delivery address", "Pickup time", "Phone number", "Order note", "Payment method"];
  function toggleField(field) {
    onFields(fields.includes(field) ? fields.filter((item) => item !== field) : [...fields, field]);
  }

  return (
    <div className="order-edit-request">
      <div>
        <span className="eyebrow">Before dispatch</span>
        <h2>Need to change this order?</h2>
        <p>Send a request for staff review. The order is not changed automatically, and prescription-related edits stay under pharmacist/admin review.</p>
      </div>
      {pendingRequest ? (
        <div className="safe-note-premium">
          <FileText size={18} style={{ color: "var(--gold)", flexShrink: 0 }} />
          <div>
            <strong>Edit request pending</strong>
            <p>{pendingRequest.message}</p>
          </div>
        </div>
      ) : (
        <>
          <div className="edit-field-chips">
            {fieldOptions.map((field) => (
              <button key={field} type="button" className={`chip outlined ${fields.includes(field) ? "active" : ""}`} onClick={() => toggleField(field)}>
                {field}
              </button>
            ))}
          </div>
          <textarea aria-label="Requested order changes" value={message} onChange={(event) => onMessage(event.target.value)} rows={3} maxLength={1000} placeholder="Describe the exact change you need before dispatch..." />
          <button className="button primary" type="button" disabled={submitting || !message.trim()} onClick={onSubmit}>
            {submitting ? "Sending..." : "Request edit"}
          </button>
        </>
      )}
    </div>
  );
}

function CourierTracking({ order }) {
  if (order.fulfillmentMethod !== "Delivery" || !order.courier?.dispatchId) return null;
  return (
    <div className="safe-note-premium" style={{ marginBottom: "20px" }}>
      <Truck size={19} style={{ color: "var(--gold)", flexShrink: 0 }} />
      <div>
        <strong>Courier tracking: {order.courier.status || "Dispatch requested"}</strong>
        <p style={{ margin: "4px 0 0" }}>
          {order.courier.trackingNumber ? `Tracking number: ${order.courier.trackingNumber}` : "Your courier dispatch has been created."}
        </p>
        {order.courier.trackingUrl && (
          <a href={order.courier.trackingUrl} target="_blank" rel="noreferrer" className="button ghost small" style={{ marginTop: "10px" }}>
            <ExternalLink size={14} /> Open live tracking
          </a>
        )}
      </div>
    </div>
  );
}

function OrderTimeline({ order }) {
  const steps = [
    { label: "Placed", statuses: ["Pending", "Under Review", "Confirmed", "Ready for Pickup", "Out for Delivery", "Completed"] },
    { label: "Review", statuses: ["Under Review", "Confirmed", "Ready for Pickup", "Out for Delivery", "Completed"] },
    { label: "Confirmed", statuses: ["Confirmed", "Ready for Pickup", "Out for Delivery", "Completed"] },
    { label: order.fulfillmentMethod === "Delivery" ? "In Transit" : "Ready", statuses: ["Out for Delivery", "Ready for Pickup", "Completed"] },
    { label: "Completed", statuses: ["Completed"] }
  ];

  const currentStatus = order.status;
  const currentStepIndex = steps.findIndex((step) => step.statuses.includes(currentStatus));
  const progressPercent = currentStepIndex === -1 ? 0 : (currentStepIndex / (steps.length - 1)) * 100;

  if (currentStatus === "Cancelled") {
    return (
      <div className="order-timeline-container" style={{ borderColor: "var(--danger)" }}>
        <h2 style={{ color: "var(--danger)", margin: 0, fontSize: "1.1rem", display: "flex", alignItems: "center", gap: "8px" }}>
          <span style={{ fontSize: "1.3rem" }}>✕</span> Order Cancelled
        </h2>
        <p style={{ margin: "8px 0 0 0", fontSize: "0.9rem", color: "var(--muted)" }}>
          This order was cancelled. Please contact support if you believe this was an error.
        </p>
      </div>
    );
  }

  return (
    <div className="order-timeline-container">
      <div className="timeline-stepper">
        <div className="timeline-progress-bar" style={{ width: `${progressPercent}%` }} />
        {steps.map((step, idx) => {
          const isCompleted = idx < currentStepIndex;
          const isActive = idx === currentStepIndex;
          return (
            <div key={idx} className={`timeline-step ${isCompleted ? "completed" : ""} ${isActive ? "active" : ""}`}>
              <div className="step-bubble">
                {isCompleted ? "✓" : idx + 1}
              </div>
              <span className="step-label">{step.label}</span>
            </div>
          );
        })}
      </div>

      {order.statusTimeline && order.statusTimeline.length > 0 && (
        <div className="timeline-history">
          <h3>Activity Log</h3>
          <div className="history-list">
            {[...order.statusTimeline].reverse().map((event, index) => (
              <div className="history-item" key={index}>
                <div className="history-dot" />
                <div className="history-content">
                  <div className="history-header">
                    <span className="history-status">{event.status}</span>
                    <span className="history-date">
                      {new Date(event.changedAt || event.createdAt || order.createdAt).toLocaleString("en-GB", {
                        day: "2-digit",
                        month: "2-digit",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit"
                      })}
                    </span>
                  </div>
                  {event.note && <p className="history-note">{event.note}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
