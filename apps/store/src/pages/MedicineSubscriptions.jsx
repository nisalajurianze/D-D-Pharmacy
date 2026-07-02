import { useEffect, useState } from "react";
import { CalendarClock, RefreshCcw, Send, ShieldCheck, XCircle } from "lucide-react";
import { api } from "../lib/api.js";
import { useToast } from "../context/ToastContext.jsx";

export function MedicineSubscriptions() {
  const { showToast } = useToast();
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    productName: "",
    quantity: 1,
    cadence: "Every 30 days",
    fulfillmentMethod: "Delivery",
    deliveryAddress: "",
    notes: ""
  });

  useEffect(() => { loadPlans(); }, []);

  async function loadPlans() {
    setLoading(true);
    try {
      setPlans(await api("/customer/medicine-subscriptions"));
    } catch (error) {
      showToast(error.message || "Unable to load recurring medicine requests.", "error");
    } finally {
      setLoading(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await api("/customer/medicine-subscriptions", {
        method: "POST",
        body: JSON.stringify({
          items: [{ productName: form.productName, quantity: Number(form.quantity), notes: form.notes }],
          cadence: form.cadence,
          fulfillmentMethod: form.fulfillmentMethod,
          deliveryAddress: form.fulfillmentMethod === "Delivery" ? form.deliveryAddress : undefined
        })
      });
      setForm({ productName: "", quantity: 1, cadence: "Every 30 days", fulfillmentMethod: "Delivery", deliveryAddress: "", notes: "" });
      showToast("Recurring medicine request sent for pharmacist review.", "success");
      await loadPlans();
    } catch (error) {
      showToast(error.message || "Unable to submit recurring medicine request.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function cancel(planId) {
    if (!window.confirm("Cancel this recurring medicine request?")) return;
    try {
      await api(`/customer/medicine-subscriptions/${planId}/cancel`, { method: "PATCH", body: "{}" });
      showToast("Recurring medicine request cancelled.", "success");
      await loadPlans();
    } catch (error) {
      showToast(error.message || "Unable to cancel request.", "error");
    }
  }

  return (
    <section className="page section-shell narrow">
      <div className="page-header">
        <span className="eyebrow">Pharmacist Review</span>
        <h1>Recurring Medicine Requests</h1>
        <p>Request a repeat plan for pharmacy review. A pharmacist confirms each plan before it becomes active.</p>
      </div>

      <div className="safe-note-premium">
        <ShieldCheck size={19} />
        <div>
          <strong>Human review is mandatory</strong>
          <p>No medicine is automatically recommended, confirmed, or dispensed from this request.</p>
        </div>
      </div>

      <form className="form-card form-grid" onSubmit={submit}>
        <label>Medicine or product name<input value={form.productName} onChange={(event) => setForm({ ...form, productName: event.target.value })} required /></label>
        <label>Quantity<input type="number" min="1" max="30" value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} required /></label>
        <label>Review interval
          <select value={form.cadence} onChange={(event) => setForm({ ...form, cadence: event.target.value })}>
            {["Every 30 days", "Every 60 days", "Every 90 days"].map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label>Fulfillment
          <select value={form.fulfillmentMethod} onChange={(event) => setForm({ ...form, fulfillmentMethod: event.target.value })}>
            <option>Delivery</option>
            <option>Store Pickup</option>
          </select>
        </label>
        {form.fulfillmentMethod === "Delivery" && <label className="wide">Delivery address<textarea value={form.deliveryAddress} onChange={(event) => setForm({ ...form, deliveryAddress: event.target.value })} required /></label>}
        <label className="wide">Notes for pharmacist<textarea value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Add refill reference or review context. Do not rely on this page for urgent medical advice." /></label>
        <button className="button primary wide" type="submit" disabled={saving}><Send size={16} /> {saving ? "Sending..." : "Request pharmacist review"}</button>
      </form>

      <section className="content-section">
        <div className="section-heading">
          <div><span className="eyebrow">History</span><h2>Your recurring requests</h2></div>
        </div>
        {loading ? <div className="empty-state">Loading requests...</div> : plans.length === 0 ? <div className="empty-state">No recurring medicine requests yet.</div> : (
          <div className="review-list">
            {plans.map((plan) => (
              <article className="review-card" key={plan._id}>
                <div className="review-header">
                  <strong><RefreshCcw size={16} /> {plan.items?.map((item) => item.productName).join(", ")}</strong>
                  <span className="status-chip">{plan.status}</span>
                </div>
                <p><CalendarClock size={15} /> {plan.cadence} - {plan.fulfillmentMethod}</p>
                {plan.pharmacistNotes && <small>{plan.pharmacistNotes}</small>}
                {!["Cancelled", "Rejected"].includes(plan.status) && <button className="button ghost small" type="button" onClick={() => cancel(plan._id)}><XCircle size={15} /> Cancel request</button>}
              </article>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
