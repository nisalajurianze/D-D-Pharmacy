import { useEffect, useState } from "react";
import { Download, FileText, Users, ShoppingBag, Pill, Truck, Percent, FileJson, ShieldCheck, RefreshCcw, Boxes, MessageSquare, ClipboardList, DatabaseBackup, RotateCcw } from "lucide-react";
import { api, API_BASE_URL } from "../lib/api.js";

const EXPORTS = [
  {
    key: "orders",
    label: "Orders CSV",
    description: "Full order list with items, payment status, and dates filtered by period",
    icon: ShoppingBag,
    params: ["from", "to"],
  },
  {
    key: "products",
    label: "Products CSV",
    description: "All products with prices, stock levels, categories, and suppliers",
    icon: Pill,
    params: [],
  },
  {
    key: "customers",
    label: "Customers CSV",
    description: "All customer and user records with signup dates and loyalty points",
    icon: Users,
    params: [],
  },
  {
    key: "inventory",
    label: "Inventory CSV",
    description: "Stock levels, thresholds, movement data, and low-stock alerts",
    icon: Boxes,
    params: [],
  },
  {
    key: "revenue",
    label: "Revenue Report CSV",
    description: "Period revenue breakdown with product and category aggregation",
    icon: Download,
    params: ["from", "to"],
  },
  {
    key: "suppliers",
    label: "Suppliers CSV",
    description: "All supplier contacts, addresses, and linked products",
    icon: Truck,
    params: [],
  },
  {
    key: "coupons",
    label: "Coupon Report CSV",
    description: "All promo code usage data, redemption counts, and revenue impact",
    icon: Percent,
    params: [],
  },
  {
    key: "analytics",
    label: "Analytics Snapshot",
    description: "Full analytics data as JSON for custom integration and reporting",
    icon: FileJson,
    params: [],
  },
  {
    key: "audit-logs",
    label: "Audit Logs CSV",
    description: "Admin activity trail with actions, targets, and timestamps",
    icon: ShieldCheck,
    params: ["from", "to"],
  },
  {
    key: "prescriptions",
    label: "Prescriptions CSV",
    description: "Prescription requests with status, uploads, and pharmacist replies",
    icon: FileText,
    params: [],
  },
  {
    key: "chat",
    label: "Chat Conversations CSV",
    description: "Conversation records with sent messages and assignments",
    icon: MessageSquare,
    params: [],
  },
  {
    key: "tasks",
    label: "Tasks Assignment CSV",
    description: "Task records by status, priority, assignee, and context type",
    icon: ClipboardList,
    params: [],
  },
];

function S(value) {
  return (value || "").toLowerCase().replace(/\s+/g, "-");
}
function StatusChip({ s }) {
  return <span className={`status-chip ${S(s)}`}>{s}</span>;
}

export function BackupExportPage() {  const [dateRange, setDateRange] = useState({ from: "", to: "" });
  const [loading, setLoading] = useState("");
  const [done, setDone] = useState({});
  const [error, setError] = useState("");
  const [cloudBackups, setCloudBackups] = useState([]);
  const [cloudLoading, setCloudLoading] = useState("");

  useEffect(() => {
    loadCloudBackups();
  }, []);

  async function handleExport(key) {
    setLoading(key);
    setError("");
    try {
      const params = new URLSearchParams();
      if (dateRange.from) params.set("from", dateRange.from);
      if (dateRange.to) params.set("to", dateRange.to);
      const url = `${API_BASE_URL}/admin/exports/${key}?${params.toString()}`;
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error(`Export failed with status ${res.status}`);
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${key}_export_${new Date().toISOString().split("T")[0]}.${key === "analytics" ? "json" : "csv"}`;
      a.click();
      URL.revokeObjectURL(a.href);
      setDone(prev => ({ ...prev, [key]: new Date().toLocaleTimeString() }));
    } catch (err) {
      setError(err.message || "Export failed for " + key);
    } finally {
      setLoading("");
    }
  }

  function handleRefreshDone() {
    setDone({});
    setError("");
  }

  async function loadCloudBackups() {
    try {
      const result = await api("/admin/backups?limit=10");
      setCloudBackups(result.docs || []);
    } catch (err) {
      setError(err.message || "Cloud backup history failed to load.");
    }
  }

  async function triggerCloudBackup() {
    setCloudLoading("run");
    setError("");
    try {
      await api("/admin/backups/run", { method: "POST", body: JSON.stringify({}) });
      await loadCloudBackups();
    } catch (err) {
      setError(err.message || "Encrypted cloud backup failed.");
    } finally {
      setCloudLoading("");
    }
  }

  async function restoreCloudBackup(backup) {
    const confirmation = window.prompt(`Restore ${backup.objectKey}? Enter RESTORE to continue.`);
    if (confirmation !== "RESTORE") return;
    setCloudLoading(backup._id);
    setError("");
    try {
      await api(`/admin/backups/${backup._id}/restore`, {
        method: "POST",
        body: JSON.stringify({ confirmation })
      });
      await loadCloudBackups();
    } catch (err) {
      setError(err.message || "Cloud restore failed.");
    } finally {
      setCloudLoading("");
    }
  }

  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">Backup / Export</span>
        <h1>Export &amp; Backup</h1>
        <p>Download CSV reports and parity-verified audit-tagged data snapshots.</p>
      </div>

      <div className="analytics-filter-bar">
        <span style={{color:"var(--muted)", fontWeight: 800, fontSize: "0.84rem"}}>Date range:</span>
        <div className="search-field"><span>From</span><input aria-label="Export start date" type="date" value={dateRange.from} onChange={e => setDateRange(r => ({...r, from: e.target.value}))} /></div>
        <div className="search-field"><span>To</span><input aria-label="Export end date" type="date" value={dateRange.to} onChange={e => setDateRange(r => ({...r, to: e.target.value}))} /></div>
        <button className="button ghost" onClick={handleRefreshDone}><RefreshCcw size={14} /> Reset</button>
      </div>

      {error && <p className="form-error">{error}</p>}

      <div className="resource-card compact-tool" style={{ marginBottom: 16 }}>
        <div className="resource-toolbar">
          <div>
            <span className="eyebrow"><DatabaseBackup size={14} /> Encrypted Cloud Backup</span>
            <h2>Database backup history</h2>
            <p>Runs encrypted MongoDB archives through the configured presigned S3/B2 storage adapter.</p>
          </div>
          <button className="button primary" type="button" disabled={!!cloudLoading} onClick={triggerCloudBackup}>
            <DatabaseBackup size={15} /> {cloudLoading === "run" ? "Backing up..." : "Run Backup"}
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Created</th><th>Object</th><th>Status</th><th>Size</th><th>Retention</th><th>Action</th></tr></thead>
            <tbody>
              {cloudBackups.map((backup) => (
                <tr key={backup._id}>
                  <td>{new Date(backup.createdAt).toLocaleString()}</td>
                  <td>{backup.objectKey}</td>
                  <td><StatusChip s={backup.status} /></td>
                  <td>{backup.encryptedBytes ? `${Math.ceil(backup.encryptedBytes / 1024)} KB` : "-"}</td>
                  <td>{backup.expiresAt ? new Date(backup.expiresAt).toLocaleDateString() : "-"}</td>
                  <td>
                    <button className="button ghost small" type="button" disabled={backup.status !== "Completed" || !!cloudLoading} onClick={() => restoreCloudBackup(backup)}>
                      <RotateCcw size={14} /> {cloudLoading === backup._id ? "Restoring..." : "Restore"}
                    </button>
                  </td>
                </tr>
              ))}
              {!cloudBackups.length && <tr><td colSpan="6" className="empty-state">No cloud backup runs recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="export-grid">
        {EXPORTS.map(({ key, label, description, icon: Icon, params }) => (
          <div key={key} className="export-card">
            <div className="export-card-head">
              <Icon size={20} />
              <span>{label}</span>
              {loading === key && <span className="export-spinner" />}
              {done[key] && <span className="status-chip active">{`Exported ${done[key]}`}</span>}
            </div>
            <p className="export-desc">{description}</p>
            {!params.length && (
              <button className="button primary full" disabled={!!loading} onClick={() => handleExport(key)}>
                {loading === key ? "Exporting..." : "Download CSV"}
              </button>
            )}
            {params.length > 0 && (
              <div style={{marginTop:8}}>
                <p><small className="info-muted">Requires date range for this export.</small></p>
                <button className="button primary full" disabled={!!loading || !dateRange.from || !dateRange.to} onClick={() => handleExport(key)}>
                  {loading === key ? "Exporting..." : "Download CSV"}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
