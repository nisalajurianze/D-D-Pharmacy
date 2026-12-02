import { useEffect, useState } from "react";
import { API_BASE_URL, api } from "../lib/api.js";
import { Clock, Download, FileText, ShieldCheck, ShoppingBag, Trash2 } from "lucide-react";

const ACTION_ICONS = {
  login: ShieldCheck, logout: Clock, create: FileText, update: ShoppingBag, "delete": Trash2,
  manual_order: ShoppingBag, export_csv: Download, get: FileText,
};

function S(t) { return (t || "").toLowerCase().replace(/\s+/g, "-"); }
function actionIcon(action) { return ACTION_ICONS[action] || FileText; }

export function AuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => loadLogs(), 250);
    return () => window.clearTimeout(timer);
  }, [query, actionFilter, typeFilter]);

  async function downloadAuditCsv() {
    if (exporting) return;
    setExporting(true);
    try {
      const response = await fetch(`${API_BASE_URL}/admin/exports/audit-logs`, { credentials: "include" });
      if (!response.ok) throw new Error("Export failed");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      // silent fallback handled by UI state
    } finally {
      setExporting(false);
    }
  }

  async function loadLogs() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query) params.set("search", query);
      if (actionFilter) params.set("actionType", actionFilter);
      if (typeFilter) params.set("targetType", typeFilter);
      params.set("limit", "200");
      const d = await api(`/admin/audit-logs?${params.toString()}`);
      setLogs(d.docs || []);
    } catch { setLogs([]); }
    finally { setLoading(false); }
  }

  function actorName(log) {
    if (!log.actor) return "System";
    if (typeof log.actor === "object") return log.actor.name || log.actor.email || "Unknown";
    return "—";
  }

  function actionLabel(action) {
    return action || "get";
  }

  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">Admin Activity</span>
        <h1>Audit Logs</h1>
        <p>Read-only view of all admin actions, changes, and system events with actor details.</p>
      </div>
      <div className="resource-toolbar">
        <div className="search-field"><input aria-label="Search audit action, target, or actor" placeholder="Search action, target, actor…" value={query} onChange={e => setQuery(e.target.value)} /></div>
        <select aria-label="Filter audit logs by action" value={actionFilter} onChange={e => setActionFilter(e.target.value)}><option value="">All actions</option><option>login</option><option>logout</option><option>create</option><option>update</option><option>delete</option><option>manual_order</option><option>export_csv</option><option>status_change</option></select>
        <select aria-label="Filter audit logs by target" value={typeFilter} onChange={e => setTypeFilter(e.target.value)}><option value="">All targets</option><option>User</option><option>Product</option><option>Category</option><option>Order</option><option>Prescription</option><option>Payment</option><option>Settings</option><option>Coupon</option><option>Task</option></select>
        <button type="button" className="button ghost" onClick={downloadAuditCsv} disabled={exporting}>
          <Download size={15} /> {exporting ? "Exporting..." : "Export CSV"}
        </button>
        <button className="button ghost" onClick={() => { setQuery(""); setActionFilter(""); setTypeFilter(""); }}>Reset</button>
      </div>
      <div className="table-wrap">
        {loading ? (
          <div className="table-skeleton"><div className="skeleton-table-row" style={{gridTemplateColumns:"1fr 2fr 1fr 1fr"}} /><div className="skeleton-table-row" /><div className="skeleton-table-row" /></div>
        ) : logs.length === 0 ? (
          <div className="empty-state">No audit log entries found.</div>
        ) : (
          <table>
            <thead><tr><th>Actor</th><th>Action</th><th>Target</th><th>When</th></tr></thead>
            <tbody>
              {logs.map(log => {
                const Icon = actionIcon(log.actionType);
                return (
                  <tr key={log._id}>
                    <td data-label="Actor"><strong>{actorName(log)}</strong></td>
                    <td data-label="Action"><span className="status-chip default"><Icon size={14} /> {actionLabel(log.actionType)}</span></td>
                    <td data-label="Target"><span className="status-chip under-review">{log.targetType || "—"}</span><small>{log.targetRecord}</small></td>
                    <td data-label="When">{new Date(log.createdAt).toLocaleString()}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
