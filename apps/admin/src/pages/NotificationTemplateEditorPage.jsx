import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { Modal, Drawer } from "../components/ModalDrawer.jsx";
import { Plus, Send } from "lucide-react";

const CHANNEL_OPTIONS = ["email", "in_app", "both"];
const STATUS_OPTIONS = ["Active", "Draft"];

function S(t) { return (t || "").toLowerCase().replace(/\s+/g, "-"); }

function sampleValue(variable) {
  const key = String(variable || "").toLowerCase();
  if (key.includes("name")) return "Nimal Perera";
  if (key.includes("order")) return "ORD-1042";
  if (key.includes("total") || key.includes("amount")) return "LKR 4,250";
  if (key.includes("date")) return "2026-06-03";
  if (key.includes("store")) return "Premium Pharmacy";
  return `Sample ${variable}`;
}

function sampleVariables(variables = []) {
  return variables.reduce((acc, variable) => ({ ...acc, [variable]: sampleValue(variable) }), {});
}

export function NotificationTemplateEditorPage() {
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState("view"); // view | edit | create
    const [form, setForm] = useState({
      key: "", channel: "both", subject: "", title: "", body: "", variables: [], status: "Active",
    });
  const [varInput, setVarInput] = useState("");
  const [previewVariables, setPreviewVariables] = useState({});
  const [previewEmail, setPreviewEmail] = useState("");
  const [previewResult, setPreviewResult] = useState(null);
  const [previewSending, setPreviewSending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => loadTemplates(), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  async function loadTemplates() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query) params.set("search", query);
      const d = await api(`/admin/notification-templates?${params.toString()}`);
      setTemplates(d.docs || []);
    } catch { setTemplates([]); }
    finally { setLoading(false); }
  }

  function openCreate() {
    setMode("create");
    setSelected(null);
    setForm({ key: "", channel: "both", subject: "", title: "", body: "", variables: [], status: "Active" });
    setVarInput("");
    setPreviewVariables({});
    setPreviewResult(null);
    setModalOpen(true);
    setFormError("");
    setFormSuccess("");
  }

  function openDetail(t) {
    setSelected(t);
    setMode("view");
    setForm({
      key: t.key || "",
      channel: t.channel || "both",
      subject: t.subject || "",
      title: t.title || "",
      body: t.body || "",
      variables: t.variables || [],
      status: t.status || "Active",
    });
    setVarInput("");
    setPreviewVariables(sampleVariables(t.variables || []));
    setPreviewEmail("");
    setPreviewResult(null);
    setModalOpen(true);
    setFormError("");
    setFormSuccess("");
  }

  function openEdit(t) {
    setSelected(t);
    setMode("edit");
    setForm({
      key: t.key || "",
      channel: t.channel || "both",
      subject: t.subject || "",
      title: t.title || "",
      body: t.body || "",
      variables: t.variables || [],
      status: t.status || "Active",
    });
    setVarInput("");
    setPreviewVariables(sampleVariables(t.variables || []));
    setPreviewEmail("");
    setPreviewResult(null);
    setModalOpen(true);
    setFormError("");
    setFormSuccess("");
  }

  function addVariable() {
    const v = varInput.trim();
    if (!v || form.variables.includes(v)) { setVarInput(""); return; }
    setForm({ ...form, variables: [...form.variables, v] });
    setPreviewVariables({ ...previewVariables, [v]: sampleValue(v) });
    setVarInput("");
  }

  function removeVariable(v) {
    setForm({ ...form, variables: form.variables.filter(pv => pv !== v) });
    const next = { ...previewVariables };
    delete next[v];
    setPreviewVariables(next);
  }

  async function handleSave() {
    if (saving) return;
    if (!form.key.trim()) { setFormError("Template key is required."); return; }
    setSaving(true);
    setFormError("");
    try {
      if (mode === "create") {
        await api("/admin/notification-templates", { method: "POST", body: JSON.stringify(form) });
        setFormSuccess("Template created.");
      } else {
        await api(`/admin/notification-templates/${selected._id}`, { method: "PATCH", body: JSON.stringify(form) });
        setFormSuccess("Template updated.");
      }
      loadTemplates();
      setModalOpen(false);
    } catch (err) { setFormError(err.message || "Save failed."); }
    finally { setSaving(false); }
  }

  function bodyPreview() {
    return form.body?.replace(/\{\{(\w+)\}\}/g, (_, w) => `<mark>{${w}}</mark>`);
  }

  function renderPreview(variables = previewVariables) {
    const replace = (value = "") => String(value || "").replace(/\{\{(\w+)\}\}/g, (_, token) => variables[token] ?? "");
    return {
      subject: replace(form.subject || form.title || ""),
      title: replace(form.title || form.subject || ""),
      body: replace(form.body || "")
    };
  }

  async function generatePreview() {
    setPreviewResult({ rendered: renderPreview(), emailSent: false });
  }

  async function sendPreviewEmail() {
    if (!selected?._id) {
      setFormError("Save the template before sending a test email.");
      return;
    }
    if (!previewEmail.trim()) {
      setFormError("Enter a test email address.");
      return;
    }
    setPreviewSending(true);
    setFormError("");
    setFormSuccess("");
    try {
      const d = await api(`/admin/notification-templates/${selected._id}/preview-send`, {
        method: "POST",
        body: JSON.stringify({ email: previewEmail.trim(), variables: previewVariables })
      });
      setPreviewResult(d);
      setFormSuccess(d.emailSent ? "Preview email sent." : "Preview rendered, but email delivery was not confirmed.");
    } catch (err) {
      setFormError(err.message || "Preview send failed.");
    } finally {
      setPreviewSending(false);
    }
  }

  function channelLabel(channel) {
    if (channel === "email") return "Email only";
    if (channel === "in_app") return "In-app only";
    return "Both channels";
  }

  const activePreview = renderPreview();

  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">Notification Templates</span>
        <h1>Template Editor</h1>
        <p>Define email and in-app notification templates with live variable substitution.</p>
      </div>
      <div className="resource-toolbar">
        <div className="search-field"><input aria-label="Search notification templates" placeholder="Search templates…" value={query} onChange={e => setQuery(e.target.value)} /></div>
        <button className="button primary" onClick={openCreate}><Plus size={16} /> Create template</button>
      </div>
      <div className="table-wrap">
        {loading ? (
          <div className="table-skeleton"><div className="skeleton-table-row" /><div className="skeleton-table-row" /><div className="skeleton-table-row" /></div>
        ) : templates.length === 0 ? (
          <div className="empty-state">No templates yet.</div>
        ) : (
          <table>
            <thead><tr><th>Key</th><th>Channel</th><th>Subject / Title</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {templates.map(t => (
                <tr key={t._id}>
                  <td data-label="Key"><strong>{t.key}</strong></td>
                  <td data-label="Channel"><span className={`status-chip ${t.channel === "email" ? "under-review" : t.channel === "in_app" ? "active" : "default"}`}>{channelLabel(t.channel)}</span></td>
                  <td data-label="Subject"><small>{t.subject || t.title || "—"}</small></td>
                  <td data-label="Status"><span className={`status-chip ${t.status === "Active" ? "active" : "default"}`}>{t.status}</span></td>
                  <td data-label="Actions"><div className="action-buttons"><button className="button ghost small" onClick={() => openDetail(t)}>View</button><button className="button ghost small" onClick={() => openEdit(t)}>Edit</button></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={mode === "view" ? form.key : mode === "create" ? "Create template" : `Edit "${form.key}"`} size="xl">
        {mode === "view" && (
          <div className="detail-read-panel">
            <div className="detail-card">
              <div className="detail-card-header"><h3>{form.key}</h3><div style={{display:"flex",gap:6}}><span className={`status-chip ${form.channel === "email" ? "under-review" : form.channel === "in_app" ? "active" : "default"}`}>{channelLabel(form.channel)}</span><span className={`status-chip ${form.status === "Active" ? "active" : "default"}`}>{form.status}</span></div></div>
              <div className="detail-body">
                {form.subject && <p><strong>Subject:</strong> {form.subject}</p>}
                {form.title && <p><strong>Title:</strong> {form.title}</p>}
                {form.variables?.length > 0 && <div className="status-chips-wrap"><p><strong>Variables:</strong></p>{form.variables.map(v => <span key={v} className="status-chip small">{v}</span>)}</div>}
                <div className="detail-answer-section"><h4>Body content</h4><div className="template-body" style={{ whiteSpace: "pre-wrap" }}>{form.body || ""}</div></div>
              </div>
            </div>
          </div>
        )}
        {(mode === "edit" || mode === "create") && (
          <div className="form-grid template-editor">
            <div><label>Template key<code className="code-chip">{form.key}</code><input value={form.key} onChange={e => setForm({ ...form, key: e.target.value })} placeholder="e.g. order_confirmation" /></label></div>
            <div><label>Channel<select value={form.channel} onChange={e => setForm({ ...form, channel: e.target.value })}>{CHANNEL_OPTIONS.map(c => <option key={c}>{c}</option>)}</select></label></div>
            <div><label>Subject<em>(email only)</em><input value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} /></label></div>
            <div><label>Title<em>(in-app only)</em><input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label></div>
            <div><label>Variables<small>Comma-separated, no spaces</small><input value={varInput} onChange={e => setVarInput(e.target.value)} placeholder="e.g. customerName, orderTotal, storeName" /></label></div>
            <div style={{display:"flex",alignItems:"center",gap:6}}>
              <span style={{color:"var(--muted)",fontSize:"0.85rem",fontWeight:800}}>Add variable</span>
              <button className="button ghost small" type="button" onClick={addVariable}>Add</button>
            </div>
            {form.variables.length > 0 && (
              <div className="wide" style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                {form.variables.map(v => (
                  <span key={v} className="status-chip small" style={{display:"inline-flex",alignItems:"center",gap:4}}>
                    {`{${v}}`}
                    <button onClick={() => removeVariable(v)} className="clear-search" style={{background:"none",border:0,color:"inherit",cursor:"pointer",display:"inline-flex",width:16,height:16,placeItems:"center",fontSize:13,padding:0}}>&times;</button>
                  </span>
                ))}
              </div>
            )}
            <div className="wide">
              <label>Body<textarea value={form.body} onChange={e => setForm({ ...form, body: e.target.value })} rows={10} placeholder="Use {{variableName}} to insert dynamic values." /></label>
              <small className="info-muted">Use <code>varInput</code> above to add variables, then use them in the body as <code>{`{{customerName}}`}</code>, <code>{`{{orderTotal}}`}</code>, etc.</small>
            </div>
            <div><label>Status<select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>{STATUS_OPTIONS.map(s => <option key={s}>{s}</option>)}</select></label></div>
          </div>
        )}
        <div className="template-preview-card">
          <div className="template-preview-head">
            <div>
              <h3>Rendered preview</h3>
              <p>Use sample values to check the final email and in-app copy.</p>
            </div>
            <button className="button ghost small" type="button" onClick={generatePreview}>Refresh preview</button>
          </div>
          {form.variables?.length > 0 && (
            <div className="template-variable-grid">
              {form.variables.map(variable => (
                <label key={variable}>{variable}
                  <input
                    value={previewVariables[variable] ?? ""}
                    onChange={e => setPreviewVariables({ ...previewVariables, [variable]: e.target.value })}
                  />
                </label>
              ))}
            </div>
          )}
          <div className="template-rendered">
            <p><strong>Subject:</strong> {activePreview.subject || "No subject"}</p>
            <p><strong>Title:</strong> {activePreview.title || "No title"}</p>
            <div className="template-body" style={{ whiteSpace: "pre-wrap" }}>{activePreview.body || "No body content."}</div>
          </div>
          <div className="template-send-row">
            <input type="email" placeholder="test@example.com" value={previewEmail} onChange={e => setPreviewEmail(e.target.value)} />
            <button className="button primary" type="button" onClick={sendPreviewEmail} disabled={previewSending || !selected?._id}>
              <Send size={16} /> {previewSending ? "Sending..." : "Send test"}
            </button>
          </div>
        </div>
        {formError && <p className="form-error">{formError}</p>}
        {formSuccess && <p className="safe-note">{formSuccess}</p>}
        {(mode === "edit" || mode === "create") && (
          <div className="form-actions" style={{ marginTop: 14 }}>
            <button className="button primary" onClick={handleSave}>{mode === "create" ? "Create template" : "Save changes"}</button>
            <button className="button ghost" onClick={() => setModalOpen(false)}>Cancel</button>
          </div>
        )}
      </Modal>
    </section>
  );
}
