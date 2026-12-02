import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { Modal } from "../components/ModalDrawer.jsx";
import { Plus } from "lucide-react";
import { useToast } from "../components/ToastProvider.jsx";

function S(t) { return (t || "").toLowerCase().replace(/\s+/g, "-"); }

export function SupplierManagementPage() {
  const { addToast } = useToast() || {};
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [selected, setSelected] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState("view");
  const [form, setForm] = useState({
    name: "", contactPerson: "", phone: "", email: "", address: "", notes: "", status: "Active", contactLink: "",
    newNote: "",
  });
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [tableError, setTableError] = useState("");
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const modalTitle = (() => {
    if (mode === "view" && selected) return selected.name || "Supplier";
    if (mode === "create") return "Add supplier";
    return "Edit supplier";
  })();

  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        setTableError("");
        const d = await api(`/admin/suppliers?search=${encodeURIComponent(query)}`);
        setSuppliers(d.docs || []);
      } catch (err) {
        setSuppliers([]);
        setTableError(err.message || "Unable to load suppliers.");
      }
      finally { setLoading(false); }
    }, 280);
    return () => clearTimeout(t);
  }, [query, reloadKey]);

  function openCreate() {
    setMode("create");
    setSelected(null);
    setForm({ name: "", contactPerson: "", phone: "", email: "", address: "", notes: "", status: "Active", contactLink: "", newNote: "" });
    setModalOpen(true);
    setFormError("");
  }

  function openDetail(s) {
    setSelected(s);
    setMode("view");
    setForm({ name: s.name, contactPerson: s.contactPerson || "", phone: s.phone || "", email: s.email || "", address: s.address || "", notes: s.notes || "", status: s.status || "Active", contactLink: s.contactLink || "", newNote: "" });
    setModalOpen(true);
    setFormError("");
  }

  function openEdit(s) {
    setSelected(s);
    setMode("edit");
    setForm({ name: s.name, contactPerson: s.contactPerson || "", phone: s.phone || "", email: s.email || "", address: s.address || "", notes: s.notes || "", status: s.status || "Active", contactLink: s.contactLink || "", newNote: "" });
    setModalOpen(true);
    setFormError("");
  }

  async function handleSave() {
    if (saving) return;
    if (!form.name.trim()) { setFormError("Supplier name is required."); return; }
    setSaving(true);
    setFormError("");
    try {
      if (mode === "create") {
        await api("/admin/suppliers", { method: "POST", body: JSON.stringify(form) });
        addToast?.("Supplier created successfully", "success");
      } else {
        await api(`/admin/suppliers/${selected._id}`, { method: "PATCH", body: JSON.stringify(form) });
        addToast?.("Supplier updated successfully", "success");
      }
      setModalOpen(false);
      setQuery("");
      setReloadKey((value) => value + 1);
    } catch (err) {
      setFormError(err.message || "Save failed.");
      addToast?.(err.message || "Save failed.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    try {
      await api(`/admin/suppliers/${id}`, { method: "DELETE" });
      addToast?.("Supplier deleted successfully", "success");
      setDeleteConfirmId(null);
      setQuery("");
      setReloadKey((value) => value + 1);
    } catch (err) {
      addToast?.(err.message || "Failed to delete supplier.", "error");
    }
  }

  async function handleAddNote() {
    if (!form.newNote.trim()) return;
    try {
      await api(`/admin/suppliers/${selected._id}/internal-notes`, {
        method: "POST",
        body: JSON.stringify({ note: form.newNote }),
      });
      setForm(f => ({ ...f, newNote: "" }));
      // Reload supplier to refresh the details view
      const d = await api(`/admin/suppliers?search=${encodeURIComponent(query)}`);
      const updated = d.docs?.find(s => s._id === selected._id);
      if (updated) setSelected(updated);
      setReloadKey((value) => value + 1);
      addToast?.("Note added successfully", "success");
    } catch (err) {
      addToast?.(err.message || "Failed to add note.", "error");
    }
  }

  return (
        <section className="admin-page">
          <div className="page-header">
            <span className="eyebrow">Supplier Management</span>
            <h1>Suppliers</h1>
            <p>Contact details, internal notes, and linked product references.</p>
          </div>
          <div className="resource-toolbar">
            <div className="search-field"><input aria-label="Search suppliers" placeholder="Search suppliers…" value={query} onChange={e => setQuery(e.target.value)} /></div>
            <button className="button primary" onClick={openCreate}><Plus size={16} /> Add supplier</button>
          </div>

          <div className="table-wrap">
        {tableError ? (
          <div className="empty-state">{tableError}</div>
        ) : loading ? (
          <div className="table-skeleton"><div className="skeleton-table-row" /><div className="skeleton-table-row" /><div className="skeleton-table-row" /></div>
        ) : suppliers.length === 0 ? (
          <div className="empty-state">No suppliers found.</div>
        ) : (
          <table>
            <thead><tr><th>Name</th><th>Contact</th><th>Phone</th><th>Email</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {suppliers.map(s => (
                <tr key={s._id}>
                  <td data-label="Name"><strong>{s.name}</strong>{s.address && <small>{s.address}</small>}</td>
                  <td data-label="Contact">{s.contactPerson || "—"}</td>
                  <td data-label="Phone">{s.phone || "—"}</td>
                  <td data-label="Email">{s.email || "—"}</td>
                  <td data-label="Status"><span className={`status-chip ${S(s.status) === "active" ? "active" : S(s.status) === "inactive" ? "cancelled" : "default"}`}>{s.status}</span></td>
                  <td data-label="Actions">
                    <div className="action-buttons">
                      <button className="button ghost small" onClick={() => openDetail(s)}>Details</button>
                      <button className="button ghost small" onClick={() => openEdit(s)}>Edit</button>
                      {deleteConfirmId === s._id ? (
                        <>
                          <button className="button ghost small" onClick={() => setDeleteConfirmId(null)}>Cancel</button>
                          <button className="button ghost small danger" onClick={() => handleDelete(s._id)}>Confirm</button>
                        </>
                      ) : (
                        <button className="button ghost small danger" onClick={() => setDeleteConfirmId(s._id)}>Delete</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={modalTitle} size="lg">
        {selected && mode === "view" && (
          <div className="detail-read-panel">
            <div className={`detail-card ${S(selected.status) === "active" ? "chip-green" : ""}`}>
              <div className="detail-card-header"><h3>{selected.name}</h3><span className={`status-chip ${S(selected.status) === "active" ? "active" : "default"}`}>{selected.status}</span></div>
              <div className="detail-body">
                <p><strong>Email:</strong> {selected.email || "—"}</p>
                <p><strong>Phone:</strong> {selected.phone || "—"}</p>
                <p><strong>Contact:</strong> {selected.contactPerson || "—"}</p>
                <p><strong>Address:</strong> {selected.address || "—"}</p>
                {selected.contactLink && <p><a href={selected.contactLink} target="_blank" rel="noopener" className="button ghost small">Contact link</a></p>}
              </div>
            </div>
            <div className="detail-card">
              <h4>Internal notes</h4>
              <div className="notes-list">
                {selected?.internalNotes?.length ? selected.internalNotes.map((n, i) => (
                  <div key={i} className="note-chip"><small>{new Date(n.createdAt).toLocaleString()}:</small> {n.note}</div>
                )) : <p className="info-muted">No internal notes yet.</p>}
              </div>
              <div className="search-field" style={{ marginTop: 8 }}>
                <input placeholder="Add internal note…" value={form.newNote} onChange={e => setForm(f => ({ ...f, newNote: e.target.value }))} />
                <button className="button primary small" type="button" onClick={handleAddNote} style={{ flexShrink: 0, minWidth: "80px" }}>Add</button>
              </div>
            </div>
          </div>
        )}
        {(mode === "edit" || mode === "create") && (
          <div className="form-grid">
            <div><label>Supplier name<input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Supplier name" /></label></div>
            <div><label>Contact person<input value={form.contactPerson} onChange={e => setForm({ ...form, contactPerson: e.target.value })} placeholder="Primary contact" /></label></div>
            <div><label>Phone<input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="+94..." /></label></div>
            <div><label>Email<input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="supplier@example.com" /></label></div>
            <div><label>Status<select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}><option>Active</option><option>Inactive</option></select></label></div>
            <div><label>Contact link<input value={form.contactLink} onChange={e => setForm({ ...form, contactLink: e.target.value })} placeholder="https://..." /></label></div>
            <div className="wide"><label>Address<textarea value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} rows={3} placeholder="Supplier address" /></label></div>
            <div className="wide"><label>Notes<textarea value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} rows={3} placeholder="Commercial notes" /></label></div>
          </div>
        )}
        {formError && <p className="form-error">{formError}</p>}
        {(mode === "edit" || mode === "create") && (
          <div className="form-actions" style={{ marginTop: 14 }}>
            <button className="button primary" onClick={handleSave}>{mode === "create" ? "Add supplier" : "Save changes"}</button>
            <button className="button ghost" onClick={() => setModalOpen(false)}>Cancel</button>
          </div>
        )}
        {mode === "view" && (
          <div className="form-actions" style={{ marginTop: 14 }}>
            <button className="button primary" onClick={() => { setMode("edit"); setModalOpen(true); }}>Edit supplier</button>
            <button className="button ghost" onClick={() => setModalOpen(false)}>Close</button>
          </div>
        )}
      </Modal>
    </section>
  );
}
