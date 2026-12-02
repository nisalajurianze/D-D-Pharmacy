import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { Modal, Drawer } from "../components/ModalDrawer.jsx";
import { Plus, Calendar, Phone, MessageSquare, Check, Send, Ban, Clock } from "lucide-react";

const ST = ["Requested", "Approved", "Rejected", "Rescheduled", "Completed"];
const PREF = ["Call", "Video", "Chat", "In-Person"];

function S(t) { return (t || "").toLowerCase().replace(/\s+/g, "-"); }

function dateTimeInputValue(value) {
  if (!value) return "";
  const date = new Date(value);
  const offsetDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return offsetDate.toISOString().slice(0, 16);
}

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function monthDays(monthDate) {
  const start = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1);
  const end = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0);
  const days = [];
  for (let pad = start.getDay(); pad > 0; pad -= 1) days.push(null);
  for (let day = 1; day <= end.getDate(); day += 1) days.push(new Date(monthDate.getFullYear(), monthDate.getMonth(), day));
  return days;
}

export function ConsultationPage() {
  const [consultations, setConsultations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [viewMode, setViewMode] = useState("list");
  const [calendarMonth, setCalendarMonth] = useState(() => new Date());
  const [selected, setSelected] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState("view"); // view | edit | create
  const [form, setForm] = useState({
    name: "", phone: "", preference: "Call", message: "",
    preferredAt: "", assignedTo: "", adminReply: "", status: "Requested",
  });
  const [staff, setStaff] = useState([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");

  useEffect(() => { loadStaff(); }, []);
  useEffect(() => {
    loadConsultations();
  }, [query, statusFilter]);

  async function loadConsultations() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query) params.set("search", query);
      if (statusFilter) params.set("status", statusFilter);
      params.set("limit", "200");
      const d = await api(`/admin/consultations?${params.toString()}`);
      setConsultations(d.docs || []);
    } catch { setConsultations([]); }
    finally { setLoading(false); }
  }

  async function loadStaff() {
    try {
      const d = await api("/admin/users?limit=200");
      setStaff((d.docs || []).filter((u) => ["Pharmacist / Staff", "Admin", "Super Admin"].includes(u.role)));
    } catch {
      setStaff([]);
    }
  }

  function openCreate() {
    setMode("create");
    setSelected(null);
    setForm({ name: "", phone: "", preference: "Call", message: "", preferredAt: "", assignedTo: "", adminReply: "", status: "Requested" });
    setModalOpen(true);
    setFormError("");
    setFormSuccess("");
  }

  function openDetail(c) {
    setSelected(c);
    setMode("view");
    setForm({
      name: c.name || "", phone: c.phone || "", preference: c.preference || "Call",
      message: c.message || "", preferredAt: dateTimeInputValue(c.preferredAt),
      assignedTo: c.assignedTo?._id || c.assignedTo || "",
      adminReply: c.adminReply || "",
      status: c.status || "Requested",
    });
    setModalOpen(true);
    setFormError("");
    setFormSuccess("");
  }

  function openEdit(c, overrides = {}) {
    setSelected(c);
    setMode("edit");
    setForm({
      name: c.name || "", phone: c.phone || "", preference: c.preference || "Call",
      message: c.message || "", preferredAt: dateTimeInputValue(c.preferredAt),
      assignedTo: c.assignedTo?._id || c.assignedTo || "",
      adminReply: c.adminReply || "",
      status: c.status || "Requested",
      ...overrides,
    });
    setModalOpen(true);
    setFormError("");
    setFormSuccess("");
  }

  async function handleSave() {
    if (saving) return;
    if (!form.name.trim()) { setFormError("Name is required."); return; }
    if (!form.phone.trim()) { setFormError("Phone is required."); return; }
    setSaving(true);
    setFormError("");
    try {
      const payload = { ...form, assignedTo: form.assignedTo || undefined, preferredAt: form.preferredAt || undefined };
      if (mode === "create") {
        await api("/admin/consultations", { method: "POST", body: JSON.stringify(payload) });
        setFormSuccess("Consultation request created.");
      } else {
        await api(`/admin/consultations/${selected._id}`, { method: "PATCH", body: JSON.stringify(payload) });
        setFormSuccess("Updated.");
      }
      loadConsultations();
      setModalOpen(false);
    } catch (err) { setFormError(err.message || "Save failed."); }
    finally { setSaving(false); }
  }

  function displayDate(c) { return c?.preferredAt ? new Date(c.preferredAt).toLocaleString() : "Not set"; }
  function monthLabel() {
    return calendarMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  }

  function shiftMonth(delta) {
    setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + delta, 1));
  }

  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">Appointment / Consultation</span>
        <h1>Consultation Requests</h1>
        <p>Review, approve, reject, reschedule, or complete consultation requests.</p>
      </div>

      <div className="resource-toolbar">
        <div className="search-field"><input aria-label="Search consultations by name or phone" placeholder="Search name, phone…" value={query} onChange={e => setQuery(e.target.value)} /></div>
        <select aria-label="Filter consultations by status" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option value="">All statuses</option>{ST.map(s => <option key={s} value={s}>{s}</option>)}</select>
        <select aria-label="Consultation view" value={viewMode} onChange={e => setViewMode(e.target.value)}><option value="list">List view</option><option value="calendar">Calendar view</option></select>
        <button className="button ghost" onClick={() => { setQuery(""); setStatusFilter(""); }}>Reset</button>
        <button className="button primary" onClick={openCreate}><Plus size={16} /> New request</button>
      </div>

      {viewMode === "calendar" && (
        <div className="calendar-panel">
          <div className="calendar-panel-header">
            <button className="button ghost small" type="button" onClick={() => shiftMonth(-1)}>Prev</button>
            <h2>{monthLabel()}</h2>
            <button className="button ghost small" type="button" onClick={() => shiftMonth(1)}>Next</button>
          </div>
          <div className="calendar-weekdays">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day => <span key={day}>{day}</span>)}
          </div>
          <div className="calendar-grid">
            {monthDays(calendarMonth).map((day, index) => {
              const dayItems = day ? consultations.filter(c => c.preferredAt && sameDay(new Date(c.preferredAt), day)) : [];
              return (
                <div key={day ? day.toISOString() : `blank-${index}`} className={`calendar-cell ${day ? "" : "is-empty"} ${day && sameDay(day, new Date()) ? "is-today" : ""}`}>
                  {day && <span className="calendar-date">{day.getDate()}</span>}
                  {dayItems.slice(0, 4).map(item => (
                    <button key={item._id} type="button" className={`calendar-event ${S(item.status)}`} onClick={() => openDetail(item)}>
                      <strong>{new Date(item.preferredAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</strong>
                      <span>{item.name}</span>
                    </button>
                  ))}
                  {dayItems.length > 4 && <small className="calendar-more">+{dayItems.length - 4} more</small>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {viewMode === "list" && (
      <div className="table-wrap">
        {loading ? (
          <div className="table-skeleton"><div className="skeleton-table-row" /><div className="skeleton-table-row" /><div className="skeleton-table-row" /></div>
        ) : consultations.length === 0 ? (
          <div className="empty-state">No consultation requests yet.</div>
        ) : (
          <table>
            <thead><tr><th>Name</th><th>Phone</th><th>Preference</th><th>Preferred time</th><th>Assigned to</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {consultations.map(c => (
                <tr key={c._id}>
                  <td data-label="Name"><strong>{c.name}</strong></td>
                  <td data-label="Phone">{c.phone}</td>
                  <td data-label="Preference"><span className={`status-chip ${c.preference === "Call" ? "under-review" : ""}`}>{c.preference}</span></td>
                  <td data-label="Preferred time">{displayDate(c)}</td>
                  <td data-label="Assigned to">{c.assignedTo && typeof c.assignedTo === "object" ? c.assignedTo.name : "—"}</td>
                  <td data-label="Status"><span className={`status-chip ${S(c.status)}`}>{c.status}</span></td>
                  <td data-label="Actions">
                    <div className="action-buttons">
                      <button className="button ghost small" onClick={() => openDetail(c)}>View</button>
                      {c.status === "Requested" && (
                        <><button className="button ghost small" onClick={() => openEdit(c, { status: "Approved" })}>Approve</button><button className="button ghost small danger" onClick={() => openEdit(c, { status: "Rejected", adminReply: "Consultation cannot be approved at this time." })}>Reject</button></>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={mode === "view" ? `Consultation – ${form.name || "Request"}` : mode === "create" ? "New consultation request" : "Edit request"} size="lg">
        {mode === "view" && selected && (
          <div className="detail-read-panel">
            <div className="detail-card">
              <div className="detail-card-header"><h3>{form.name}</h3><span className={`status-chip ${S(selected?.status)}`}>{selected?.status}</span></div>
              <div className="detail-body">
                <p><strong>Phone:</strong> {form.phone}</p>
                <p><strong>Preference:</strong> {form.preference}</p>
                <p><strong>Preferred:</strong> {displayDate(selected)}</p>
                {form.message && <p><strong>Message:</strong> {form.message}</p>}
                {selected?.adminReply && (
                  <div className="detail-answer-section"><h4>Admin reply</h4><p>{selected.adminReply}</p></div>
                )}
              </div>
            </div>
            <div className="form-actions" style={{ gap: 10 }}>
              <button className="button primary" onClick={() => openEdit(selected)}>Edit</button>
              <button className="button ghost" onClick={() => setModalOpen(false)}>Close</button>
            </div>
          </div>
        )}
        {(mode === "edit" || mode === "create") && (
          <div className="form-grid">
            {(mode === "create") && (
              <>
                <div><label>Name<input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label></div>
                <div><label>Phone<input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></label></div>
              </>
            )}
            <div><label>Communication preference<select value={form.preference} onChange={e => setForm({ ...form, preference: e.target.value })}>{PREF.map(p => <option key={p}>{p}</option>)}</select></label></div>
            {(mode === "create") && (
              <div><label>Preferred time<input type="datetime-local" value={form.preferredAt} onChange={e => setForm({ ...form, preferredAt: e.target.value })} /></label></div>
            )}
            {(mode === "edit") && (
              <div><label>Status<select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>{ST.map(s => <option key={s}>{s}</option>)}</select></label></div>
            )}
            {(mode === "edit") && (
              <div><label>Assign to<select value={form.assignedTo} onChange={e => setForm({ ...form, assignedTo: e.target.value })}><option value="">Unassigned</option>{staff.map(s => <option key={s._id} value={s._id}>{s.name}</option>)}</select></label></div>
            )}
            <div className="wide"><label>Admin reply<textarea value={form.adminReply} onChange={e => setForm({ ...form, adminReply: e.target.value })} rows={3} /></label></div>
            <div className="wide"><label>Customer message<textarea value={form.message} onChange={e => setForm({ ...form, message: e.target.value })} rows={3} /></label></div>
            {(mode === "edit") && (
              <div><label>Preferred time<input type="datetime-local" value={form.preferredAt} onChange={e => setForm({ ...form, preferredAt: e.target.value })} /></label></div>
            )}
          </div>
        )}
        {formError && <p className="form-error">{formError}</p>}
        {formSuccess && <p className="safe-note">{formSuccess}</p>}
        {(mode === "edit" || mode === "create") && (
          <div className="form-actions" style={{ marginTop: 14 }}>
            <button className="button primary" onClick={handleSave}>{mode === "create" ? "Create request" : "Save changes"}</button>
            <button className="button ghost" onClick={() => setModalOpen(false)}>Cancel</button>
          </div>
        )}
        {mode === "view" && (
          <div className="form-actions" style={{ marginTop: 14 }}>
            <button className="button primary" onClick={() => openEdit(selected)}>Edit</button>
            <button className="button ghost" onClick={() => setModalOpen(false)}>Close</button>
          </div>
        )}
      </Modal>
    </section>
  );
}
