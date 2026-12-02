import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { Modal, Drawer } from "../components/ModalDrawer.jsx";
import { Plus, Flag, Clock, User, Check, Calendar } from "lucide-react";

const CT = ["Order", "Prescription", "Product Question", "Complaint", "Customer Message", "General"];
const ST = ["Assigned", "In Progress", "Waiting for Customer", "Resolved"];
const PR = ["Low", "Normal", "High", "Urgent"];
const RF = ["None", "Daily", "Weekly", "Monthly"];

function S(t) { return (t || "").toLowerCase().replace(/\s+/g, "-"); }

function emptyTaskForm() {
  return {
    title: "", description: "", assignedTo: "", contextType: "General", contextId: "",
    status: "Assigned", priority: "Normal", dueAt: "",
    recurrence: { enabled: false, frequency: "None", interval: 1, nextRunAt: "", endsAt: "" },
  };
}

function dateInputValue(value) {
  return value ? new Date(value).toISOString().split("T")[0] : "";
}

function formatDate(value) {
  return value ? new Date(value).toLocaleString() : "Not set";
}

function recurrenceLabel(task) {
  const recurrence = task?.recurrence || {};
  if (!recurrence.enabled || recurrence.frequency === "None") return "One-time";
  const interval = Number(recurrence.interval || 1);
  const cadence = interval > 1 ? `Every ${interval} ${recurrence.frequency.toLowerCase()}` : `Every ${recurrence.frequency.toLowerCase()}`;
  return recurrence.nextRunAt ? `${cadence} from ${new Date(recurrence.nextRunAt).toLocaleDateString()}` : cadence;
}

export function TaskManagementPage() {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [selectedTask, setSelectedTask] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState("view"); // view | edit | create
  const [form, setForm] = useState(emptyTaskForm());
  const [assignableUsers, setAssignableUsers] = useState([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");

  useEffect(() => { loadUsers(); loadTasks(); }, []);
  useEffect(() => { loadTasks(); }, [query, statusFilter, priorityFilter]);

  async function loadTasks() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query) params.set("search", query);
      if (statusFilter) params.set("status", statusFilter);
      if (priorityFilter) params.set("priority", priorityFilter);
      params.set("limit", "100");
      const d = await api(`/admin/tasks?${params.toString()}`);
      setTasks(d.docs || []);
    } catch { setTasks([]); }
    finally { setLoading(false); }
  }

  async function loadUsers() {
    try {
      const d = await api("/admin/users?limit=200");
      const staff = (d.docs || []).filter((u) => ["Pharmacist / Staff", "Admin", "Super Admin"].includes(u.role));
      setAssignableUsers(staff);
    } catch {
      setAssignableUsers([]);
    }
  }

  function openCreate() {
    setMode("create");
    setSelectedTask(null);
    setForm(emptyTaskForm());
    setModalOpen(true);
    setFormError("");
    setFormSuccess("");
  }

  function openDetail(task) {
    setSelectedTask(task);
    setMode("view");
    setModalOpen(true);
    setFormError("");
    setFormSuccess("");
  }

  function openEdit(task) {
    setSelectedTask(task);
    setMode("edit");
    setForm({
      title: task.title || "",
      description: task.description || "",
      assignedTo: task.assignedTo?._id || task.assignedTo || "",
      contextType: task.contextType || "General",
      contextId: task.contextId?.toString() || "",
      status: task.status || "Assigned",
      priority: task.priority || "Normal",
      dueAt: dateInputValue(task.dueAt),
      recurrence: {
        enabled: Boolean(task.recurrence?.enabled),
        frequency: task.recurrence?.frequency || "None",
        interval: task.recurrence?.interval || 1,
        nextRunAt: dateInputValue(task.recurrence?.nextRunAt),
        endsAt: dateInputValue(task.recurrence?.endsAt),
      },
    });
    setModalOpen(true);
    setFormError("");
    setFormSuccess("");
  }

  async function handleSave() {
    if (saving) return;
    if (!form.title.trim()) { setFormError("Task title is required."); return; }
    if (!form.assignedTo.trim()) { setFormError("You must assign the task to a staff member."); return; }
    setSaving(true);
    setFormError("");
    try {
      const recurrenceEnabled = Boolean(form.recurrence?.enabled);
      const payload = {
        ...form,
        contextId: form.contextId || undefined,
        dueAt: form.dueAt || undefined,
        recurrence: {
          enabled: recurrenceEnabled,
          frequency: recurrenceEnabled ? form.recurrence.frequency : "None",
          interval: recurrenceEnabled ? Math.max(1, Number(form.recurrence.interval || 1)) : 1,
          nextRunAt: recurrenceEnabled && form.recurrence.nextRunAt ? form.recurrence.nextRunAt : undefined,
          endsAt: recurrenceEnabled && form.recurrence.endsAt ? form.recurrence.endsAt : undefined,
        },
      };
      if (mode === "create") {
        await api("/admin/tasks", { method: "POST", body: JSON.stringify(payload) });
        setFormSuccess("Task created.");
      } else {
        await api(`/admin/tasks/${selectedTask._id}`, { method: "PATCH", body: JSON.stringify(payload) });
        setFormSuccess("Task updated.");
      }
      loadTasks();
      setModalOpen(false);
    } catch (err) { setFormError(err.message || "Save failed."); }
    finally { setSaving(false); }
  }

  function priorityClass(p) {
    const s = (p || "").toLowerCase();
    if (s === "urgent" || s === "high") return "chip-red";
    if (s === "low") return "chip-green";
    return "chip-default";
  }

  function assignedName(t) {
    if (t.assignedTo && typeof t.assignedTo === "object") return t.assignedTo.name || "Unassigned";
    const u = assignableUsers.find(u => u._id === t.assignedTo);
    return u?.name || "Unassigned";
  }

  function updateRecurrence(next) {
    setForm({ ...form, recurrence: { ...form.recurrence, ...next } });
  }

  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">Task Assignments</span>
        <h1>Tasks &amp; Staff Assignments</h1>
        <p>Assign orders, prescriptions, complaints, or general tasks to staff members.</p>
      </div>

      <div className="resource-toolbar">
        <div className="search-field"><input aria-label="Search tasks" placeholder="Search tasks…" value={query} onChange={e => setQuery(e.target.value)} /></div>
        <select aria-label="Filter tasks by status" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option value="">All statuses</option>{ST.map(s => <option key={s} value={s}>{s}</option>)}</select>
        <select aria-label="Filter tasks by priority" value={priorityFilter} onChange={e => setPriorityFilter(e.target.value)}><option value="">All priorities</option>{PR.map(p => <option key={p} value={p}>{p}</option>)}</select>
        <button className="button ghost" onClick={() => { setQuery(""); setStatusFilter(""); setPriorityFilter(""); }}>Reset</button>
        <button className="button primary" onClick={openCreate}><Plus size={16} /> New task</button>
      </div>

      <div className="table-wrap">
        {loading ? (
          <div className="table-skeleton"><div className="skeleton-table-row" style={{gridTemplateColumns:"2fr 1fr 1fr 1fr 1fr"}} /><div className="skeleton-table-row" /><div className="skeleton-table-row" /></div>
        ) : tasks.length === 0 ? (
          <div className="empty-state">No tasks found.</div>
        ) : (
          <table>
            <thead><tr><th>Title</th><th>Assigned to</th><th>Context</th><th>Recurring</th><th>Priority</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {tasks.map(t => (
                <tr key={t._id}>
                  <td data-label="Title"><strong>{t.title}</strong><small>{t.description}</small></td>
                  <td data-label="Assigned to">{assignedName(t)}</td>
                  <td data-label="Context"><span className="status-chip default">{t.contextType}</span></td>
                  <td data-label="Recurring"><span className={`status-chip ${t.recurrence?.enabled ? "active" : "default"}`}>{recurrenceLabel(t)}</span></td>
                  <td data-label="Priority"><span className={`priority-chip ${S(t.priority)}`}>{t.priority}</span></td>
                  <td data-label="Status"><span className={`status-chip ${S(t.status)}`}>{t.status}</span></td>
                  <td data-label="Actions"><div className="action-buttons"><button className="button ghost small" onClick={() => openDetail(t)}>View</button><button className="button ghost small" onClick={() => openEdit(t)}>Edit</button></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={mode === "view" ? selectedTask?.title : mode === "create" ? "Create task" : `Edit "${selectedTask?.title}"`} size="lg">
        {selectedTask && mode === "view" && (
          <div className="detail-read-panel">
            <div className="detail-card">
              <div className="detail-card-header"><h3>{selectedTask.title}</h3>
                <div style={{display:"flex",gap:6}}>
                  <span className={`priority-chip ${S(selectedTask.priority)}`}>{selectedTask.priority}</span>
                  <span className={`status-chip ${S(selectedTask.status)}`}>{selectedTask.status}</span>
                </div>
              </div>
              <div className="detail-body">
                <p>{selectedTask.description || "No description."}</p>
                <div className="detail-meta">
                  <span>Assigned to: {assignedName(selectedTask)}</span>
                  <span>Context: {selectedTask.contextType}</span>
                  {selectedTask.dueAt && <span>Due: {formatDate(selectedTask.dueAt)}</span>}
                  <span>Recurring: {recurrenceLabel(selectedTask)}</span>
                  {selectedTask.recurrence?.endsAt && <span>Ends: {formatDate(selectedTask.recurrence.endsAt)}</span>}
                  <span>By: {selectedTask.assignedBy ? (typeof selectedTask.assignedBy === "object" ? selectedTask.assignedBy.name : "—") : "—"}</span>
                </div>
              </div>
            </div>
          </div>
        )}
        {(mode === "edit" || mode === "create") && (
          <div className="form-grid">
            <div className="wide"><label>Task title<input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="What needs to be done?" /></label></div>
            <div className="wide"><label>Description<textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} rows={3} /></label></div>
            <div><label>Assign to<select value={form.assignedTo} onChange={e => setForm({ ...form, assignedTo: e.target.value })}>
              <option value="">Select staff member…</option>
              {assignableUsers.map(u => <option key={u._id} value={u._id}>{u.name} ({u.role})</option>)}
            </select></label></div>
            <div><label>Priority<select value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })}>{PR.map(p => <option key={p}>{p}</option>)}</select></label></div>
            <div><label>Context type<select value={form.contextType} onChange={e => setForm({ ...form, contextType: e.target.value })}>{CT.map(c => <option key={c} value={c}>{c}</option>)}</select></label></div>
            <div><label>Status<select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>{ST.map(s => <option key={s}>{s}</option>)}</select></label></div>
            <div className="wide">
              <label>Context ID (order / prescription / complaint etc.)
                <input value={form.contextId} onChange={e => setForm({ ...form, contextId: e.target.value })} placeholder="Object ID of the related item" />
              </label>
            </div>
            <div className="wide">
              <label>Due date<input type="date" value={form.dueAt} onChange={e => setForm({ ...form, dueAt: e.target.value })} /></label>
            </div>
            <div className="wide">
              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={form.recurrence.enabled}
                  onChange={e => updateRecurrence({ enabled: e.target.checked, frequency: e.target.checked ? "Weekly" : "None" })}
                />
                Repeat this task
              </label>
            </div>
            {form.recurrence.enabled && (
              <>
                <div>
                  <label>Repeat every
                    <select value={form.recurrence.frequency} onChange={e => updateRecurrence({ frequency: e.target.value })}>
                      {RF.filter(f => f !== "None").map(f => <option key={f}>{f}</option>)}
                    </select>
                  </label>
                </div>
                <div>
                  <label>Interval
                    <input type="number" min="1" max="365" value={form.recurrence.interval} onChange={e => updateRecurrence({ interval: e.target.value })} />
                  </label>
                </div>
                <div>
                  <label>Next run<input type="date" value={form.recurrence.nextRunAt} onChange={e => updateRecurrence({ nextRunAt: e.target.value })} /></label>
                </div>
                <div>
                  <label>Ends on<input type="date" value={form.recurrence.endsAt} onChange={e => updateRecurrence({ endsAt: e.target.value })} /></label>
                </div>
              </>
            )}
          </div>
        )}
        {formError && <p className="form-error">{formError}</p>}
        {formSuccess && <p className="safe-note">{formSuccess}</p>}
        {(mode === "edit" || mode === "create") && (
          <div className="form-actions" style={{ marginTop: 14 }}>
            <button className="button primary" onClick={handleSave}>{mode === "create" ? "Create task" : "Save changes"}</button>
            <button className="button ghost" onClick={() => setModalOpen(false)}>Cancel</button>
          </div>
        )}
        {mode === "view" && (
          <div className="form-actions" style={{ marginTop: 14 }}>
            <button className="button primary" type="button" onClick={() => openEdit(selectedTask)}>Edit task</button>
            <button className="button ghost" onClick={() => setModalOpen(false)}>Close</button>
          </div>
        )}
      </Modal>
    </section>
  );
}
