import { useEffect, useState } from "react";
import { API_BASE_URL, api } from "../lib/api.js";
import { Modal } from "../components/ModalDrawer.jsx";
import { useAuth } from "../context/AuthContext.jsx";

const ROLE_OPTIONS = ["Super Admin", "Admin", "Pharmacist / Staff", "Customer"];
const STATUS_OPTIONS = ["Active", "Suspended", "Deactivated", "Pending Verification"];
const ALL_PERMISSIONS = [
  "manage_products", "manage_categories", "manage_orders", "review_prescriptions",
  "manage_inventory", "manage_users", "manage_roles", "manage_content", "manage_payments",
  "view_analytics", "manage_suppliers", "manage_coupons", "manage_settings",
  "export_reports", "view_audit_logs", "manage_chat", "manage_notifications", "manage_tasks", "manage_upload_policy"
];

function normalizeStatus(status) {
  const s = (status || "").toLowerCase().replace(/\s+/g, "-");
  return s;
}

// Helper for controlled inputs
export function UserManagementPage() {
  const { user: currentAdmin } = useAuth() || {};
  const canManageAccess = currentAdmin?.role === "Super Admin";
  const [users, setUsers] = useState([]);
  const [permissionProfiles, setPermissionProfiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedUser, setSelectedUser] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [form, setForm] = useState({
    name: "", email: "", phone: "",
    role: "Customer", status: "Active",
      loyaltyPoints: 0,
      permissions: [],
      permissionProfile: "",
    });
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [csvImport, setCsvImport] = useState("");
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);

  useEffect(() => {
    const timer = window.setTimeout(() => loadUsers(), 250);
    return () => window.clearTimeout(timer);
  }, [query, roleFilter, statusFilter]);

  async function downloadCustomersCsv() {
    if (exporting) return;
    setExporting(true);
    try {
      const response = await fetch(`${API_BASE_URL}/admin/exports/customers`, { credentials: "include" });
      if (!response.ok) throw new Error("Failed to export customers");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `customers-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      // handled silently or via toast if added
    } finally {
      setExporting(false);
    }
  }
  useEffect(() => {
    if (canManageAccess) loadPermissionProfiles();
  }, [canManageAccess]);

  async function loadPermissionProfiles() {
    try {
      const data = await api("/admin/roles?limit=100&systemRole=false&status=Active");
      setPermissionProfiles(data.docs || []);
    } catch {
      setPermissionProfiles([]);
    }
  }

  async function loadUsers() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query) params.set("search", query);
      if (roleFilter) params.set("role", roleFilter);
      if (statusFilter) params.set("status", statusFilter);
      params.set("limit", "100");
      const data = await api(`/admin/users?${params.toString()}`);
      setUsers(data.docs || []);
    } catch (err) {
      console.error("Failed to load users:", err);
      setUsers([]);
    } finally { setLoading(false); }
  }

  function openDetail(user) {
    setSelectedUser(user);
    setModalOpen(true);
    setEditMode(false);
    setFormError("");
    setFormSuccess("");
  }

  function openEdit(user) {
    setSelectedUser(user);
    setEditMode(true);
    setModalOpen(true);
    setFormError("");
    setFormSuccess("");
    setForm({
      name: user.name || "",
      email: user.email || "",
      phone: user.phone || "",
      role: user.role || "Customer",
      status: user.status || "Active",
      loyaltyPoints: user.loyaltyPoints || 0,
      permissions: user.permissions || [],
      permissionProfile: user.permissionProfile?._id || user.permissionProfile || "",
    });
  }

  async function handleSaveUser() {
    if (saving) return;
    if (!form.name.trim()) { setFormError("Name is required."); return; }
    if (!form.email.trim()) { setFormError("Email is required."); return; }
    setSaving(true);
    setFormError("");
    setFormSuccess("");
    try {
      const payload = canManageAccess
        ? form
        : {
            name: form.name,
            email: form.email,
            phone: form.phone,
            status: form.status,
            loyaltyPoints: form.loyaltyPoints
          };
      const updatedUser = await api(`/admin/users/${selectedUser._id}`, {
        method: "PATCH",
        body: JSON.stringify(payload)
      });
      setFormSuccess("User updated successfully.");
      loadUsers();
      setSelectedUser(updatedUser);
      setModalOpen(false);
    } catch (err) {
      setFormError(err.message || "Failed to save user.");
    } finally {
      setSaving(false);
    }
  }

  async function handleResetCredentials() {
    setFormError("");
    setFormSuccess("");
    try {
      await api(`/admin/users/${selectedUser._id}/send-password-reset`, {
        method: "POST",
        body: JSON.stringify({})
      });
      setFormSuccess("Password reset link sent to user's email.");
    } catch (err) {
      setFormError(err.message || "Failed to send password reset link.");
    }
  }

  async function handleImportCustomers() {
    if (!csvImport.trim()) return;
    setImporting(true);
    setImportResult(null);
    try {
      const result = await api("/admin/users/import-csv", {
        method: "POST",
        body: JSON.stringify({ csv: csvImport })
      });
      setImportResult(result);
      setCsvImport("");
      await loadUsers();
    } catch (err) {
      setImportResult({ importedCount: 0, skipped: [{ row: "-", reason: err.message || "Import failed" }] });
    } finally {
      setImporting(false);
    }
  }

  async function readCsvFile(file) {
    if (!file) return;
    setCsvImport(await file.text());
  }

  function roleClass(role) {
    const s = (role || "").toLowerCase().replace(/\s+/g, "-");
    if (s === "super-admin") return "chip-red";
    if (s === "admin") return "chip-amber";
    if (s === "pharmacist-staff") return "chip-green";
    return "chip-default";
  }

  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">User Management</span>
        <h1>Customers, Admin &amp; Staff</h1>
        <p>Manage user profiles, roles, loyalty points, and account status.</p>
      </div>

      <div className="resource-toolbar analytics-filter-bar">
        <div className="search-field">
          <input
            aria-label="Search users by name, email, or phone"
            placeholder="Search by name, email, phone…"
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
        </div>
        <select aria-label="Filter users by role" value={roleFilter} onChange={e => setRoleFilter(e.target.value)}>
          <option value="">All roles</option>
          {ROLE_OPTIONS.map(r => <option key={r} value={r}>{r}</option>)}
        </select>
        <select aria-label="Filter users by status" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="">All statuses</option>
          {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <button className="button ghost" onClick={() => { setQuery(""); setRoleFilter(""); setStatusFilter(""); }}>Reset</button>
        <button type="button" className="button ghost" onClick={downloadCustomersCsv} disabled={exporting}>{exporting ? "Exporting..." : "Export customers CSV"}</button>
      </div>

      <div className="form-card customer-import-card">
        <div>
          <span className="eyebrow">Bulk customer import</span>
          <h2>Import customers from CSV</h2>
          <p>Columns: name, email, phone, status, loyaltyPoints. New customers get random temporary passwords and should use reset/verification flows.</p>
        </div>
        <input aria-label="Choose customer CSV file" type="file" accept=".csv,text/csv" onChange={(event) => readCsvFile(event.target.files?.[0])} />
        <textarea aria-label="Customer CSV data" value={csvImport} onChange={(event) => setCsvImport(event.target.value)} rows={4} placeholder="name,email,phone,status,loyaltyPoints" />
        <button className="button primary" type="button" onClick={handleImportCustomers} disabled={importing || !csvImport.trim()}>
          {importing ? "Importing..." : "Import customers"}
        </button>
        {importResult && (
          <div className="safe-note">
            Imported {importResult.importedCount || 0}. Skipped {importResult.skipped?.length || 0}.
            {!!importResult.skipped?.length && ` First issue: row ${importResult.skipped[0].row} - ${importResult.skipped[0].reason}`}
          </div>
        )}
      </div>

      <div className="table-wrap">
        {loading ? (
          <div className="table-skeleton"><div className="skeleton-table-row" style={{gridTemplateColumns:"2fr 2fr 1fr 1fr 1fr 1fr"}} /><div className="skeleton-table-row" /><div className="skeleton-table-row" /><div className="skeleton-table-row" /></div>
        ) : users.length === 0 ? (
          <div className="empty-state">No users found.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Loyalty pts</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map(u => (
                <tr key={u._id}>
                  <td data-label="Name"><strong>{u.name}</strong><small>Loyalty: {u.loyaltyPoints ? u.loyaltyPoints + " pts" : "—"}</small></td>
                  <td data-label="Email">{u.email}</td>
                  <td data-label="Role"><span className={`status-chip ${roleClass(u.role)}`}>{u.role}</span></td>
                  <td data-label="Status"><span className={`status-chip ${normalizeStatus(u.status)}`}>{u.status}</span></td>
                  <td data-label="Loyalty">{u.loyaltyPoints ?? 0}</td>
                  <td data-label="Actions">
                    <div className="action-buttons">
                      <button className="button ghost small" onClick={() => openDetail(u)}>View</button>
                      <button className="button ghost small" onClick={() => openEdit(u)}>Edit</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Detail/Edit modal */}
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editMode ? "Edit user" : `${selectedUser?.name || "User"} details`} size="lg">
        {selectedUser && (
          <div className="form-grid">
            {editMode ? (
              <>
                <div><label>Name<input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label></div>
                <div><label>Email<input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label></div>
                <div><label>Phone<input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></label></div>
                <div><label>Loyalty points<input type="number" value={form.loyaltyPoints} onChange={e => setForm({ ...form, loyaltyPoints: Number(e.target.value) })} /></label></div>
                <div><label>Role{canManageAccess ? <select value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>{ROLE_OPTIONS.map(r => <option key={r} value={r}>{r}</option>)}</select> : <span className={`status-chip ${roleClass(form.role)}`}>{form.role}</span>}</label></div>
                <div><label>Status<select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>{STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}</select></label></div>
                {canManageAccess && (
                  <>
                    <div className="wide"><label>Permission profile<select value={form.permissionProfile} onChange={e => setForm({ ...form, permissionProfile: e.target.value })}><option value="">Base role only</option>{permissionProfiles.map(profile => <option key={profile._id} value={profile._id}>{profile.name}</option>)}</select></label></div>
                    <div className="wide permissions-matrix">
                      <h4>Per-user permission overrides</h4>
                      {ALL_PERMISSIONS.map(permission => (
                        <label className="checkbox-field perm-check" key={permission}>
                          <input
                            type="checkbox"
                            checked={form.permissions.includes(permission)}
                            onChange={() => setForm(prev => ({
                              ...prev,
                              permissions: prev.permissions.includes(permission)
                                ? prev.permissions.filter(value => value !== permission)
                                : [...prev.permissions, permission]
                            }))}
                          />
                          <span>{permission.replace(/_/g, " ").replace(/\b\w/g, letter => letter.toUpperCase())}</span>
                        </label>
                      ))}
                    </div>
                  </>
                )}
              </>
            ) : (
              <>
                <div><label>Name<input value={selectedUser.name} disabled /></label></div>
                <div><label>Email<input value={selectedUser.email} disabled /></label></div>
                <div><label>Phone<input value={selectedUser.phone || "—"} disabled /></label></div>
                <div><label>Loyalty points<input value={selectedUser.loyaltyPoints || 0} disabled /></label></div>
                <div><label>Role<span className={`status-chip ${roleClass(selectedUser.role)}`}>{selectedUser.role}</span></label></div>
                <div><label>Status<span className={`status-chip ${normalizeStatus(selectedUser.status)}`}>{selectedUser.status}</span></label></div>
                <div className="wide"><label>Permission profile<input value={selectedUser.permissionProfile?.name || "Base role only"} disabled /></label></div>
              </>
            )}
            <div className="wide">
              <label>Internal notes
                <textarea
                  value={selectedUser.internalNotes?.map(n => `${new Date(n.createdAt).toLocaleDateString()} — ${n.note}`).join("\n") || "No notes yet."}
                  onChange={() => {}}
                  disabled
                  rows={6}
                />
              </label>
              <button className="button ghost small" type="button" onClick={handleResetCredentials}>Reset credentials</button>
            </div>
          </div>
        )}
        {formError && <p className="form-error">{formError}</p>}
        {formSuccess && <p className="safe-note">{formSuccess}</p>}
        {editMode && (
          <div className="form-actions" style={{ marginTop: 14 }}>
            <button className="button ghost" type="button" onClick={() => setEditMode(false)}>View mode</button>
            <button className="button primary" type="button" onClick={handleSaveUser}>Save changes</button>
          </div>
        )}
        {!editMode && (
          <div className="form-actions" style={{ marginTop: 14 }}>
            <button className="button primary" type="button" onClick={() => { setEditMode(true); setModalOpen(true); }}>Edit user</button>
            <button className="button ghost" type="button" onClick={() => setModalOpen(false)}>Close</button>
          </div>
        )}
      </Modal>
    </section>
  );
}
