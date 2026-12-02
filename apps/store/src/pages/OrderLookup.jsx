import { useState } from "react";
import { Search } from "lucide-react";
import { api } from "../lib/api.js";
import { formatCurrency } from "../lib/formatters.js";

export function OrderLookup() {
  const [form, setForm] = useState({ email: "", orderNumber: "" });
  const [order, setOrder] = useState(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    setOrder(null);
    try {
      const data = await api(`/orders/lookup?email=${encodeURIComponent(form.email)}&orderNumber=${encodeURIComponent(form.orderNumber)}`);
      setOrder(data);
    } catch (err) {
      setMessage(err.message || "Order not found");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="page section-shell narrow">
      <div className="page-header">
        <span className="eyebrow">Guest Orders</span>
        <h1>Order lookup</h1>
        <p>Use the same email and order number from guest checkout.</p>
      </div>
      <form className="form-card" onSubmit={submit}>
        <label>Email<input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
        <label>Order number<input required value={form.orderNumber} onChange={(e) => setForm({ ...form, orderNumber: e.target.value })} placeholder="RX-..." /></label>
        <button className="button primary" disabled={loading}><Search size={16} /> {loading ? "Checking..." : "Find Order"}</button>
      </form>
      {message && <div className="safe-note" style={{ marginTop: 16 }}>{message}</div>}
      {order && (
        <article className="form-card" style={{ marginTop: 18 }}>
          <span className="eyebrow">{order.orderNumber}</span>
          <h2>{order.status}</h2>
          <p>Payment: {order.payment?.method} - {order.payment?.status}</p>
          <p>Total: {formatCurrency(Number(order.total || 0))}</p>
          <p>{order.fulfillmentMethod === "Delivery" ? order.delivery?.address : order.pickup?.personName}</p>
        </article>
      )}
    </section>
  );
}
