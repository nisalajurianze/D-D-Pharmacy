import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { Modal, Drawer } from "../components/ModalDrawer.jsx";
import { ShieldCheck, Lock } from "lucide-react";
import { useToast } from "../components/ToastProvider.jsx";

const ALL_PERMISSIONS = [
  "manage_products", "manage_categories", "manage_orders", "review_prescriptions",
  "manage_inventory", "manage_users", "manage_roles", "manage_content", "manage_payments",
  "view_analytics", "manage_suppliers", "manage_coupons", "manage_settings",
  "export_reports", "view_audit_logs", "manage_chat", "manage_notifications", "manage_tasks", "manage_upload_policy"
];

function StatusChipClass(status) {
  const s = (status || "").toLowerCase().replace(/\s+/g, "-");
  if (["active","enabled"].includes(s)) return "chip-green";
  if (["inactive","disabled","draft","suspended","deactivated"].includes(s)) return "chip-red";
  return "chip-default";
}

export function RoleManagementPage() {
  const { addToast } = useToast() || {};
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedRole, setSelectedRole] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState("view"); // view | edit | create
  const [form, setForm] = useState({ name: "", description: "", status: "Active", permissions: [] });
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [formSuccess, setFormSuccess] = useState("");
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);

  useEffect(() => { loadRoles(); }, []);

  async function loadRoles() {
    setLoading(true);
    try {
      const data = await api("/admin/roles");
      setRoles(data.docs || []);
    } catch (err) {
      console.error(err);
      setRoles([]);
    } finally { setLoading(false); }
  }

  function openCreate() {
    setDrawerMode("create");
    setSelectedRole(null);
    setForm({ name: "", description: "", status: "Active", permissions: [] });
    setDrawerOpen(true);
    setFormError("");
    setFormSuccess("");
  }

  function openEdit(role) {
    setDrawerMode("edit");
    setSelectedRole(role);
    setForm({
      name: role.name,
      description: role.description || "",
      status: role.status || "Active",
      permissions: role.permissions || [],
    });
    setDrawerOpen(true);
    setFormError("");
    setFormSuccess("");
  }

  function togglePermission(perm) {
    setForm(prev => ({
      ...prev,
      permissions: prev.permissions.includes(perm)
        ? prev.permissions.filter(p => p !== perm)
        : [...prev.permissions, perm]
    }));
  }

  function toggleCategory(categoryPerms) {
    const allSelected = categoryPerms.every(p => form.permissions.includes(p));
    setForm(prev => ({
      ...prev,
      permissions: allSelected
        ? prev.permissions.filter(p => !categoryPerms.includes(p))
        : [...new Set([...prev.permissions, ...categoryPerms])]
    }));
  }

  async function handleSave() {
    if (saving) return;
    setFormError("");
    setFormSuccess("");
    if (!form.name.trim()) { setFormError("Role name is required."); return; }
    setSaving(true);
    try {
      if (drawerMode === "create") {
        await api("/admin/roles", {
          method: "POST",
          body: JSON.stringify(form),
        });
        setFormSuccess("Role created.");
        addToast?.("Role created successfully!", "success");
      } else {
        await api(`/admin/roles/${selectedRole._id}`, {
          method: "PATCH",
          body: JSON.stringify(form),
        });
        setFormSuccess("Role updated.");
        addToast?.("Role updated successfully!", "success");
      }
      loadRoles();
      setDrawerOpen(false);
    } catch (err) {
      setFormError(err.message || "Save failed.");
      addToast?.(err.message || "Save failed.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    try {
      await api(`/admin/roles/${id}`, { method: "DELETE" });
      loadRoles();
      setDeleteConfirmId(null);
      addToast?.("Role deleted successfully.", "success");
    } catch (err) {
      addToast?.(err.message || "Failed to delete role", "error");
    }
  }

  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">Roles &amp; Permissions</span>
        <h1>Role Management</h1>
        <p>Define role names, status, and grant precise permissions per staff type.</p>
      </div>

      <div className="resource-toolbar">
        <button className="button primary" type="button" onClick={openCreate}>
          <ShieldCheck size={16} /> New role
        </button>
      </div>

      <div className="table-wrap">
        {loading ? (
          <div className="table-skeleton"><div className="skeleton-table-row" style={{gridTemplateColumns:"1fr 1fr 1fr 1fr 1fr"}} /><div className="skeleton-table-row" /><div className="skeleton-table-row" /></div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Role name</th>
                <th>Description</th>
                <th>Status</th>
                <th>Permissions</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {roles.map(r => (
                <tr key={r._id}>
                  <td data-label="Role"><strong>{r.name}</strong>{r.systemRole && <small>System</small>}</td>
                  <td data-label="Description">{r.description || "—"}</td>
                  <td data-label="Status"><span className={`status-chip ${StatusChipClass(r.status)}`}>{r.status}</span></td>
                  <td data-label="Permissions"><span className="status-chip default">{r.permissions?.length ?? 0}</span></td>
                  <td data-label="Actions">
                    <div className="action-buttons">
                      {r.systemRole
                        ? <span className="status-chip default">Built-in</span>
                        : <button className="button ghost small" onClick={() => openEdit(r)}>Permissions</button>}
                      {!r.systemRole && (
                        deleteConfirmId === r._id ? (
                          <>
                            <button className="button ghost small" onClick={() => setDeleteConfirmId(null)}>Cancel</button>
                            <button className="button ghost small danger" onClick={() => handleDelete(r._id)}>Confirm</button>
                          </>
                        ) : (
                          <button className="button ghost small danger" onClick={() => setDeleteConfirmId(r._id)}>Delete</button>
                        )
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Create/Edit Drawer */}
      <Drawer isOpen={drawerOpen} onClose={() => setDrawerOpen(false)} title={drawerMode === "create" ? "Create role" : `Edit "${form.name}"`}>
        <div className="form-grid">
          <div><label>Role name<input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g., Pharmacist" /></label></div>
          <div><label>Status<select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}><option>Active</option><option>Inactive</option></select></label></div>
          <div className="wide"><label>Description<textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="What this role can do" rows={3} /></label></div>
        </div>

        <div className="permissions-matrix">
          <h4><Lock size={16} /> Permissions matrix</h4>
          <div className="perm-group">
            <h5>All / Select all</h5>
            <label className="checkbox-field">
              <input type="checkbox" checked={form.permissions.length === ALL_PERMISSIONS.length} onChange={() => setForm(prev => ({ ...prev, permissions: prev.permissions.length === ALL_PERMISSIONS.length ? [] : [...ALL_PERMISSIONS] }))} />
              <span>Full access</span>
            </label>
          </div>
          {ALL_PERMISSIONS.map(p => {
            return (
              <label key={p} className="checkbox-field perm-check">
                <input type="checkbox" checked={form.permissions.includes(p)} onChange={() => togglePermission(p)} />
                <span>{p.replace(/_/g, " ").replace(/\b\w/g, l => l.toUpperCase())}</span>
              </label>
            );
          })}
        </div>

        {formError && <p className="form-error">{formError}</p>}
        {formSuccess && <p className="safe-note">{formSuccess}</p>}
        <div className="form-actions" style={{ gap: 8, marginTop: 16 }}>
          <button className="button primary" onClick={handleSave}>{drawerMode === "create" ? "Create role" : "Save changes"}</button>
          <button className="button ghost" onClick={() => setDrawerOpen(false)}>Cancel</button>
        </div>
      </Drawer>
    </section>
  );
}
