import { useState } from "react";
import { api } from "../lib/api.js";
import { useToast } from "../components/ToastProvider.jsx";

export function CrmPage({ section }) {
  const { addToast } = useToast() || {};
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const [form, setForm] = useState({
    segment: "New",
    title: "Premium Pharmacy update",
    message: "A new pharmacy promotion is available for you.",
    link: "/shop"
  });

  async function refreshSegments() {
    setRefreshing(true);
    try {
      const data = await api("/admin/crm/segments/recalculate", { method: "POST", body: "{}" });
      addToast?.(`${data.updatedCustomers} customer segments refreshed.`, "success");
    } catch (error) {
      addToast?.(error.message || "Unable to refresh CRM segments.", "error");
    } finally {
      setRefreshing(false);
    }
  }

  async function sendCampaign(event) {
    event.preventDefault();
    setSending(true);
    try {
      const payload = { ...form, link: form.link?.trim() || undefined };
      const data = await api("/admin/crm/segments/notify", { method: "POST", body: JSON.stringify(payload) });
      addToast?.(`Promotion sent to ${data.recipients} ${data.segment} customers.`, "success");
    } catch (error) {
      addToast?.(error.message || "Unable to send CRM campaign.", "error");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">{section?.key || "crm"}</span>
        <h1>{section?.label || "Customer CRM"}</h1>
        <p>{section?.description || "Manage segments and send targeted campaigns."}</p>
      </div>
      <div className="settings-stack">
        <article className="resource-card">
          <span className="eyebrow">Lifecycle segments</span>
          <h2>Customer relationship workspace</h2>
          <p>Refresh customer groups from completed-order history, then send opted-in promotional updates to one segment.</p>
          <button className="button ghost" type="button" onClick={refreshSegments} disabled={refreshing}>
            {refreshing ? "Refreshing..." : "Refresh segments"}
          </button>
        </article>
        <form className="resource-card form-grid" onSubmit={sendCampaign}>
          <label>Segment
            <select value={form.segment} onChange={(event) => setForm({ ...form, segment: event.target.value })}>
              {["New", "VIP", "High Value", "At Risk", "Regular"].map((segment) => <option key={segment}>{segment}</option>)}
            </select>
          </label>
          <label>Store link<input value={form.link} onChange={(event) => setForm({ ...form, link: event.target.value })} /></label>
          <label className="wide">Title<input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required /></label>
          <label className="wide">Message<textarea value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} required /></label>
          <button className="button primary wide" type="submit" disabled={sending}>{sending ? "Sending..." : "Send targeted promotion"}</button>
        </form>
      </div>
    </section>
  );
}
