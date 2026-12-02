import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { formatCurrency } from "../lib/formatters.js";
import { Modal } from "../components/ModalDrawer.jsx";
import { Plus, Wand2 } from "lucide-react";

export function CouponManagementPage() {
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedCoupon, setSelectedCoupon] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState("view"); // view | edit | create
  const [form, setForm] = useState({
      code: "", discountType: "percentage", discountValue: 10,
      minimumOrderAmount: 0, expiresAt: "", usageLimit: 0,
      active: true, applicableProducts: [],
      applicableCategories: [],
    });
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [tableError, setTableError] = useState("");
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);

  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        setTableError("");
        const d = await api(`/admin/coupons?search=${encodeURIComponent(query)}`);
        setCoupons(d.docs || []);
      } catch (err) {
        setCoupons([]);
        setTableError(err.message || "Unable to load coupons.");
      }
      finally { setLoading(false); }
    }, 280);
    return () => clearTimeout(t);
  }, [query, reloadKey]);

  function openCreate() {
    setMode("create");
    setSelectedCoupon(null);
    setForm({ code: "", discountType: "percentage", discountValue: 10, minimumOrderAmount: 0, expiresAt: "", usageLimit: 0, active: true, applicableProducts: [], applicableCategories: [] });
    setModalOpen(true);
    setFormError("");
  }

  function openEdit(coupon) {
    setMode("edit");
    setSelectedCoupon(coupon);
    setForm({
      code: coupon.code || "",
      discountType: coupon.discountType || "percentage",
      discountValue: coupon.discountValue || 0,
      minimumOrderAmount: coupon.minimumOrderAmount || 0,
      expiresAt: coupon.expiresAt ? new Date(coupon.expiresAt).toISOString().split("T")[0] : "",
      usageLimit: coupon.usageLimit || 0,
      active: coupon.active !== false,
      applicableProducts: coupon.applicableProducts || [],
      applicableCategories: coupon.applicableCategories || [],
    });
    setModalOpen(true);
    setFormError("");
  }

  function generateCouponCode() {
    const prefix = form.discountType === "fixed" ? "SAVE" : "DEAL";
    const randomPart = Math.random().toString(36).slice(2, 8).toUpperCase().replace(/[^A-Z0-9]/g, "");
    const valuePart = Number(form.discountValue) > 0 ? String(Math.round(Number(form.discountValue))).slice(0, 3) : "";
    setForm({ ...form, code: `${prefix}${valuePart}${randomPart}`.slice(0, 24) });
  }

  async function handleSave() {
    if (saving) return;
    if (!form.code.trim()) { setFormError("Coupon code is required."); return; }
    setSaving(true);
    setFormError("");
    try {
      if (mode === "create") {
        await api("/admin/coupons", { method: "POST", body: JSON.stringify(form) });
      } else if (selectedCoupon) {
        await api(`/admin/coupons/${selectedCoupon._id}`, { method: "PATCH", body: JSON.stringify(form) });
      }
      setModalOpen(false);
      setQuery("");
      setReloadKey((value) => value + 1);
    } catch (err) {
      setFormError(err.message || "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    try {
      await api(`/admin/coupons/${id}`, { method: "DELETE" });
      setDeleteConfirmId(null);
      setQuery("");
      setReloadKey((value) => value + 1);
    } catch (err) {
      setTableError(err.message || "Unable to delete coupon.");
    }
  }

  function expirationDate(c) {
    if (!c.expiresAt) return "—";
    const d = new Date(c.expiresAt);
    return d.toLocaleDateString() + (d < new Date() ? " (expired)" : "");
  }

  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">Coupons / Promo Codes</span>
        <h1>Discount Coupon Management</h1>
        <p>Create promo codes, set discount rules, expiry, and usage limits.</p>
      </div>

      <div className="resource-toolbar">
        <div className="search-field">
          <input aria-label="Search by coupon code" placeholder="Search by coupon code…" value={query} onChange={e => setQuery(e.target.value)} />
        </div>
        <button className="button primary" type="button" onClick={openCreate}>
          <Plus size={16} /> New coupon
        </button>
      </div>

      <div className="table-wrap">
        {tableError ? (
          <div className="empty-state">{tableError}</div>
        ) : loading ? (
          <div className="table-skeleton"><div className="skeleton-table-row" /><div className="skeleton-table-row" /><div className="skeleton-table-row" /></div>
        ) : coupons.length === 0 ? (
          <div className="empty-state">No coupons found.</div>
        ) : (
          <table>
            <thead><tr><th>Code</th><th>Type</th><th>Value</th><th>Min order</th><th>Expires</th><th>Usage</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {coupons.map(c => (
                <tr key={c._id}>
                  <td data-label="Code"><strong>{c.code}</strong></td>
                  <td data-label="Type"><span className={`status-chip ${c.discountType === "percentage" ? "under-review" : ""}`}>{c.discountType}</span></td>
                  <td data-label="Value">{c.discountType === "percentage" ? `${c.discountValue}%` : `${formatCurrency(c.discountValue)}`}</td>
                  <td data-label="Min">{c.minimumOrderAmount ? formatCurrency(c.minimumOrderAmount) : "None"}</td>
                  <td data-label="Expires">{expirationDate(c)}</td>
                  <td data-label="Usage">{c.usedCount || 0}{c.usageLimit ? ` / ${c.usageLimit}` : ""}</td>
                  <td data-label="Status"><span className={`status-chip ${c.active ? "active" : "cancelled"}`}>{c.active ? "Active" : "Inactive"}</span></td>
                  <td data-label="Actions">
                    <div className="action-buttons">
                      <button className="button ghost small" onClick={() => openEdit(c)}>Edit</button>
                      {deleteConfirmId === c._id ? (
                        <>
                          <button className="button ghost small" onClick={() => setDeleteConfirmId(null)}>Cancel</button>
                          <button className="button ghost small danger" onClick={() => handleDelete(c._id)}>Confirm</button>
                        </>
                      ) : (
                        <button className="button ghost small" onClick={() => setDeleteConfirmId(c._id)}>Delete</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={mode === "create" ? "Create coupon" : `Edit "${form.code}"`} size="lg">
        <div className="form-grid">
          <div>
            <label>Coupon code<input value={form.code.toUpperCase()} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="E.g. SUMMER20" /></label>
            <button className="button ghost small" type="button" onClick={generateCouponCode} style={{ marginTop: 8 }}>
              <Wand2 size={14} /> Generate code
            </button>
          </div>
          <div>
            <label>Discount type<select value={form.discountType} onChange={e => setForm({ ...form, discountType: e.target.value })}>
              <option value="percentage">Percentage (%)</option>
              <option value="fixed">Fixed amount (Rs.)</option>
            </select></label>
          </div>
          <div><label>Discount value<input type="number" min={0} value={form.discountValue} onChange={e => setForm({ ...form, discountValue: Number(e.target.value) })} /></label></div>
          <div><label>Minimum order (Rs.)<input type="number" min={0} value={form.minimumOrderAmount} onChange={e => setForm({ ...form, minimumOrderAmount: Number(e.target.value) })} /></label></div>
          <div><label>Expiry date<input type="date" value={form.expiresAt} onChange={e => setForm({ ...form, expiresAt: e.target.value })} /></label></div>
          <div><label>Usage limit<input type="number" min={0} placeholder="0 = unlimited" value={form.usageLimit} onChange={e => setForm({ ...form, usageLimit: Number(e.target.value) })} /></label></div>
          <div>
            <label className="checkbox-field" style={{alignItems:"center", marginTop: 8}}>
              <input type="checkbox" checked={form.active} onChange={e => setForm({ ...form, active: e.target.checked })} />
              <span>Active</span>
            </label>
          </div>
        </div>
        <div className="form-actions" style={{ marginTop: 14 }}>
          <button className="button primary" onClick={handleSave}>{mode === "create" ? "Create" : "Save changes"}</button>
          <button className="button ghost" onClick={() => setModalOpen(false)}>Cancel</button>
        </div>
        {formError && <p className="form-error">{formError}</p>}
      </Modal>
    </section>
  );
}
