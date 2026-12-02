import { useEffect, useState } from "react";
import { CheckCircle, Download, PackageCheck, Plus, RotateCcw, Search, Trash2, Truck } from "lucide-react";
import { api } from "../lib/api.js";
import { resourceEndpoint } from "../data/adminSections.js";
import { TableSkeleton } from "./Skeleton.jsx";
import { showToast } from "./ToastProvider.jsx";
import { useNavigate, useSearchParams } from "react-router-dom";
import { formatCurrency } from "../lib/formatters.js";

const dedicatedDetailPaths = {
  chat: "/admin/chat",
  "product-questions": "/admin/product-questions",
  complaints: "/admin/complaints",
  reviews: "/admin/reviews"
};

const readOnlySections = new Set(["audit-logs", "chat", "medicine-subscriptions", "receipts"]);

export function ResourceTable({ section }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState(() => searchParams.get("search") || "");
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState("create");
  const [editorId, setEditorId] = useState("");
  const [editorText, setEditorText] = useState("");
  const [editorError, setEditorError] = useState("");
  const [saving, setSaving] = useState(false);
  const [receivingId, setReceivingId] = useState("");
  const [orderActionId, setOrderActionId] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkStatus, setBulkStatus] = useState("");

  const endpoint = resourceEndpoint[section.key];
  const canWrite = Boolean(
    endpoint
    && endpoint.startsWith("/admin/")
    && !endpoint.includes("/analytics/")
    && !endpoint.includes("/settings/")
    && !endpoint.includes("/exports/")
    && !endpoint.includes("/inventory/summary")
    && !readOnlySections.has(section.key)
  );

  useEffect(() => {
    const id = window.setTimeout(async () => {
      if (!endpoint || endpoint.includes("/settings/") || endpoint.includes("/exports/") || endpoint.endsWith("/manual")) return;
      setLoading(true);
      try {
        setError("");
        const params = new URLSearchParams();
        if (query) params.set("search", query);
        if (status) params.set("status", status);
        if (section.key === "receipts") params.set("paymentStatus", "Payment Submitted,Payment Under Review");
        const data = await api(`${endpoint}?${params.toString()}`);
        const docs = data.docs || data.statusCounts || data.daily || [];
        setRows(Array.isArray(docs) ? normalizeRows(docs, section.key) : []);
        setSelectedIds([]);
      } catch (err) {
        setRows([]);
        setError(err.message || "Unable to load records.");
      } finally {
        setLoading(false);
      }
    }, 280);
    return () => window.clearTimeout(id);
  }, [query, status, section.key, endpoint, refreshKey]);

  function openCreateEditor() {
    setEditorMode("create");
    setEditorId("");
    setEditorError("");
    setEditorText(JSON.stringify(resourceTemplate(section.key), null, 2));
    setEditorOpen(true);
  }

  async function openEditEditor(row) {
    if (!endpoint) return;
    const detailPath = dedicatedDetailPaths[section.key];
    if (detailPath && row.raw?._id) {
      navigate(`${detailPath}/${row.raw._id}`);
      return;
    }
    setEditorMode("edit");
    setEditorId(row.raw?._id || row.id);
    setEditorError("");
    setSaving(true);
    try {
      const doc = row.raw?._id ? await api(`${endpoint}/${row.raw._id}`) : row.raw;
      setEditorText(JSON.stringify(stripReadonly(doc || row.raw || {}, section.key), null, 2));
      setEditorOpen(true);
    } catch (err) {
      setError(err.message || "Unable to open record.");
    } finally {
      setSaving(false);
    }
  }

  async function saveEditor() {
    if (!endpoint || saving) return;
    setSaving(true);
    setEditorError("");
    try {
      const payload = JSON.parse(editorText);
      const path = editorMode === "edit" && editorId ? `${endpoint}/${editorId}` : endpoint;
      await api(path, {
        method: editorMode === "edit" ? "PATCH" : "POST",
        body: JSON.stringify(payload)
      });
      setEditorOpen(false);
      setRefreshKey((value) => value + 1);
    } catch (err) {
      setEditorError(err.message || "Save failed. Check required fields and object IDs.");
    } finally {
      setSaving(false);
    }
  }

  async function receiveRemainingStock(row) {
    const purchaseOrderId = row.raw?._id;
    if (!purchaseOrderId || receivingId) return;
    if (!window.confirm(`Receive all remaining stock for ${row.id}? This updates inventory immediately.`)) return;
    setReceivingId(purchaseOrderId);
    try {
      await api(`/admin/purchase-orders/${purchaseOrderId}/receive`, {
        method: "POST",
        body: JSON.stringify({})
      });
      showToast(`${row.id} stock received and inventory updated.`, "success");
      setRefreshKey((value) => value + 1);
    } catch (err) {
      showToast(err.message || "Unable to receive purchase-order stock.", "error");
    } finally {
      setReceivingId("");
    }
  }

  async function updateOrderStatus(row, status) {
    const orderId = row.raw?._id;
    if (!orderId || orderActionId) return;
    if (status === "Cancelled" && !window.confirm(`Cancel order ${row.id}? Reserved inventory will be returned.`)) return;
    setOrderActionId(orderId);
    try {
      await api(`/orders/${orderId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status, note: `Updated to ${status} from the admin order queue` })
      });
      showToast(`${row.id} moved to ${status}.`, "success");
      setRefreshKey((value) => value + 1);
    } catch (err) {
      showToast(err.message || "Unable to update order status.", "error");
    } finally {
      setOrderActionId("");
    }
  }

  function toggleSelectedOrder(orderId) {
    setSelectedIds((current) => (
      current.includes(orderId)
        ? current.filter((id) => id !== orderId)
        : [...current, orderId]
    ));
  }

  async function bulkUpdateOrders() {
    const selectedRows = rows.filter((row) => selectedIds.includes(row.raw?._id));
    if (!selectedRows.length || !bulkStatus) return;
    if (!window.confirm(`Move ${selectedRows.length} selected order(s) to ${bulkStatus}?`)) return;
    setOrderActionId("bulk");
    try {
      const results = await Promise.allSettled(selectedRows.map((row) => api(`/orders/${row.raw._id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: bulkStatus, note: `Bulk updated to ${bulkStatus} from the admin order queue` })
      })));
      const failed = results.filter((result) => result.status === "rejected").length;
      showToast(failed ? `${selectedRows.length - failed} updated, ${failed} skipped due to transition rules.` : `${selectedRows.length} order(s) updated.`, failed ? "warning" : "success");
      setSelectedIds([]);
      setBulkStatus("");
      setRefreshKey((value) => value + 1);
    } catch (err) {
      showToast(err.message || "Unable to bulk update orders.", "error");
    } finally {
      setOrderActionId("");
    }
  }

  function printPackingSlips() {
    const selectedRows = rows.filter((row) => selectedIds.includes(row.raw?._id));
    if (!selectedRows.length) return;
    const html = `<!doctype html><html><head><title>Packing slips</title><style>
      body{font-family:Arial,sans-serif;margin:24px;color:#111}
      article{break-after:page;border:1px solid #ddd;border-radius:12px;padding:18px;margin-bottom:18px}
      h1{font-size:20px;margin:0 0 8px}
      table{width:100%;border-collapse:collapse;margin-top:12px}
      th,td{border-bottom:1px solid #ddd;text-align:left;padding:8px;font-size:13px}
      .meta{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;font-size:13px}
    </style></head><body>${selectedRows.map((row) => packingSlipHtml(row.raw)).join("")}</body></html>`;
    const popup = window.open("", "_blank", "noopener,noreferrer");
    if (!popup) {
      showToast("Popup blocked. Allow popups to print packing slips.", "warning");
      return;
    }
    popup.document.write(html);
    popup.document.close();
    popup.focus();
    popup.print();
  }

  async function verifyReceipt(row, status) {
    const orderId = row.raw?._id;
    if (!orderId || orderActionId) return;
    if (!window.confirm(`${status} the receipt for ${row.id}?`)) return;
    setOrderActionId(orderId);
    try {
      await api(`/orders/${orderId}/verify-payment`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      showToast(`${row.id} receipt ${status.toLowerCase()}.`, "success");
      setRefreshKey((value) => value + 1);
    } catch (err) {
      showToast(err.message || "Unable to review receipt.", "error");
    } finally {
      setOrderActionId("");
    }
  }

  async function updateCourier(row, action) {
    const orderId = row.raw?._id;
    if (!orderId || orderActionId) return;
    setOrderActionId(orderId);
    try {
      const order = await api(`/orders/${orderId}/courier/${action}`, { method: "POST", body: JSON.stringify({}) });
      showToast(`${row.id} courier ${action === "dispatch" ? "dispatch created" : "tracking refreshed"}: ${order.courier?.status || "Pending"}.`, "success");
      setRefreshKey((value) => value + 1);
    } catch (err) {
      showToast(err.message || "Unable to update courier tracking.", "error");
    } finally {
      setOrderActionId("");
    }
  }

  async function reviewMedicineSubscription(row, status) {
    const subscriptionId = row.raw?._id;
    if (!subscriptionId || saving) return;
    if (!window.confirm(`Set this recurring medicine plan to ${status} after pharmacist review?`)) return;
    setSaving(true);
    try {
      await api(`/admin/medicine-subscriptions/${subscriptionId}/review`, {
        method: "PATCH",
        body: JSON.stringify({ status, note: `Set to ${status} by pharmacy staff after review` })
      });
      showToast(`Recurring medicine plan set to ${status}.`, "success");
      setRefreshKey((value) => value + 1);
    } catch (err) {
      showToast(err.message || "Unable to activate recurring medicine plan.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function deleteRecord(row) {
    const id = row.raw?._id;
    if (!endpoint || !id || !canWrite || saving) return;
    if (!window.confirm(`Delete "${row.name}"? This action cannot be undone.`)) return;
    setSaving(true);
    try {
      await api(`${endpoint}/${id}`, { method: "DELETE" });
      showToast("Record deleted.", "success");
      setRefreshKey((value) => value + 1);
    } catch (err) {
      showToast(err.message || "Unable to delete record.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="resource-card">
      <div className="resource-toolbar">
        <label className="search-field">
          <Search size={17} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${section.label.toLowerCase()}`}
          />
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {[
            "Pending",
            "Under Review",
            "Confirmed",
            "Ready for Pickup",
            "Out for Delivery",
            "Approved",
            "Rejected",
            "Resolved",
            "Reopened",
            "Active",
            "Published",
            "Draft",
            "Ordered",
            "Received",
            "Scheduled",
            "Completed",
            "Cancelled",
            "Hidden",
            "Inactive"
          ].map((opt) => (
            <option key={opt} value={opt}>{opt}</option>
          ))}
        </select>
        <button className="button ghost" type="button" onClick={() => { setQuery(""); setStatus(""); }}>
          <RotateCcw size={16} /> Reset
        </button>
        <button className="button ghost" type="button" onClick={() => navigate("/admin/exports")} title="Open Backup / Exports">
          <Download size={16} /> Export
        </button>
        <button className="button primary" type="button" disabled={!canWrite} onClick={openCreateEditor} title={canWrite ? "Create a new record" : "Use the dedicated workflow for this section"}>
          <Plus size={16} /> New
        </button>
        {section.key === "orders" && (
          <>
            <select value={bulkStatus} onChange={(event) => setBulkStatus(event.target.value)} disabled={!selectedIds.length}>
              <option value="">Bulk status</option>
              {["Confirmed", "Ready for Pickup", "Out for Delivery", "Completed", "Cancelled"].map((value) => <option key={value}>{value}</option>)}
            </select>
            <button className="button ghost" type="button" onClick={bulkUpdateOrders} disabled={!selectedIds.length || !bulkStatus || Boolean(orderActionId)}>
              Bulk update
            </button>
            <button className="button ghost" type="button" onClick={printPackingSlips} disabled={!selectedIds.length}>
              Print packing slips
            </button>
          </>
        )}
      </div>

      {editorOpen && (
        <div className="json-editor-panel">
          <div>
            <span className="eyebrow">{editorMode === "edit" ? "Edit record" : "New record"}</span>
            <h3>{section.label}</h3>
            <p>{canWrite ? "Use valid JSON. ObjectId fields should use existing IDs from the related pages." : "Read-only preview. Use the dedicated workflow buttons for updates."}</p>
          </div>
          <textarea value={editorText} onChange={(event) => setEditorText(event.target.value)} spellCheck="false" readOnly={!canWrite} />
          {editorError && <div className="form-error">{editorError}</div>}
          <div className="form-actions">
            <button className="button ghost" type="button" onClick={() => setEditorOpen(false)} disabled={saving}>Cancel</button>
            {canWrite && <button className="button primary" type="button" onClick={saveEditor} disabled={saving}>{saving ? "Saving..." : "Save Record"}</button>}
          </div>
        </div>
      )}

      <div className="active-chips">
        {query && <span>Search: {query}</span>}
        {status && <span>Status: {status}</span>}
      </div>

      <div className="table-wrap">
        {loading ? (
          <TableSkeleton rows={4} />
        ) : (
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Status</th>
                <th>Owner</th>
                <th>Value</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {error && (
                <tr>
                  <td colSpan="6" data-label="Status" style={{ color: "var(--danger)", fontWeight: 700 }}>
                    {error}
                  </td>
                </tr>
              )}
              {!error && rows.length === 0 && (
                <tr>
                  <td colSpan="6" data-label="Status" style={{ color: "var(--muted)" }}>
                    No records found for this section.
                  </td>
                </tr>
              )}
              {!error && rows.map((row) => (
                <tr key={row.id}>
                  <td data-label="ID">
                    {section.key === "orders" ? (
                      <label className="order-select-cell">
                        <input type="checkbox" checked={selectedIds.includes(row.raw?._id)} onChange={() => toggleSelectedOrder(row.raw?._id)} />
                        <span>{row.id}</span>
                      </label>
                    ) : row.id}
                  </td>
                  <td data-label="Name">
                    <strong>{row.name}</strong>
                    <small>{section.description}</small>
                  </td>
                  <td data-label="Status">
                    <span className={`status-chip ${String(row.status).toLowerCase().replace(/\s+/g, "-")}`}>
                      {row.status}
                    </span>
                  </td>
                  <td data-label="Owner">{row.owner}</td>
                  <td data-label="Value">{row.total || row.payment}</td>
                  <td data-label="Action">
                    <div className="action-buttons">
                      <button className="button ghost small" type="button" onClick={() => openEditEditor(row)} disabled={saving}>
                        Open
                      </button>
                      {section.key === "orders" && nextOrderStatus(row.raw) && (
                        <button className="button primary small" type="button" onClick={() => updateOrderStatus(row, nextOrderStatus(row.raw))} disabled={Boolean(orderActionId)}>
                          {orderActionId === row.raw?._id ? "Updating..." : `Move to ${nextOrderStatus(row.raw)}`}
                        </button>
                      )}
                      {section.key === "orders" && ["Pending", "Under Review", "Confirmed", "Ready for Pickup"].includes(row.status) && (
                        <button className="button ghost small" type="button" onClick={() => updateOrderStatus(row, "Cancelled")} disabled={Boolean(orderActionId)}>Cancel</button>
                      )}
                      {section.key === "orders" && row.raw?.fulfillmentMethod === "Delivery" && !row.raw?.courier?.dispatchId && !["Cancelled", "Completed"].includes(row.status) && (
                        <button className="button ghost small" type="button" onClick={() => updateCourier(row, "dispatch")} disabled={Boolean(orderActionId)} title="Create a courier dispatch for this delivery order">
                          <Truck size={14} /> Dispatch courier
                        </button>
                      )}
                      {section.key === "orders" && row.raw?.courier?.dispatchId && (
                        <button className="button ghost small" type="button" onClick={() => updateCourier(row, "refresh")} disabled={Boolean(orderActionId)} title="Fetch latest tracking updates from courier provider">
                          <RotateCcw size={14} /> Refresh tracking
                        </button>
                      )}
                      {section.key === "receipts" && row.raw?.payment?.receipt?.url && (
                        <a className="button ghost small" href={row.raw.payment.receipt.url} target="_blank" rel="noreferrer">View receipt</a>
                      )}
                      {section.key === "receipts" && ["Payment Submitted", "Payment Under Review"].includes(row.raw?.payment?.status) && (
                        <>
                          <button className="button primary small" type="button" onClick={() => verifyReceipt(row, "Approved")} disabled={Boolean(orderActionId)}>Approve</button>
                          <button className="button ghost small" type="button" onClick={() => verifyReceipt(row, "Rejected")} disabled={Boolean(orderActionId)}>Reject</button>
                        </>
                      )}
                      {canWrite && row.raw?._id && !["branch-inventory", "notifications"].includes(section.key) && (
                        <button className="button ghost small" type="button" onClick={() => deleteRecord(row)} disabled={saving} title="Delete record">
                          <Trash2 size={14} /> Delete
                        </button>
                      )}
                      {section.key === "purchase-orders" && !["Received", "Cancelled"].includes(row.status) && (
                        <button
                          className="button primary small"
                          type="button"
                          onClick={() => receiveRemainingStock(row)}
                          disabled={Boolean(receivingId)}
                          title="Receive all remaining products into inventory"
                        >
                          <PackageCheck size={15} />
                          {receivingId === row.raw?._id ? "Receiving..." : "Receive stock"}
                        </button>
                      )}
                      {section.key === "medicine-subscriptions" && row.status === "Pending Pharmacist Review" && (
                        <>
                          <button className="button primary small" type="button" onClick={() => reviewMedicineSubscription(row, "Active")} disabled={saving} title="Approve and activate this recurring medicine subscription">
                            <CheckCircle size={15} /> Activate
                          </button>
                          <button className="button ghost small" type="button" onClick={() => reviewMedicineSubscription(row, "Rejected")} disabled={saving}>Reject</button>
                        </>
                      )}
                      {section.key === "medicine-subscriptions" && row.status === "Active" && (
                        <button className="button ghost small" type="button" onClick={() => reviewMedicineSubscription(row, "Paused")} disabled={saving}>Pause</button>
                      )}
                      {section.key === "medicine-subscriptions" && row.status === "Paused" && (
                        <button className="button primary small" type="button" onClick={() => reviewMedicineSubscription(row, "Active")} disabled={saving}>Resume</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function nextOrderStatus(order) {
  if (!order) return "";
  if (order.status === "Pending" || order.status === "Under Review") return "Confirmed";
  if (order.status === "Confirmed") return order.fulfillmentMethod === "Store Pickup" ? "Ready for Pickup" : "Out for Delivery";
  if (order.status === "Ready for Pickup" || order.status === "Out for Delivery") return "Completed";
  return "";
}

function packingSlipHtml(order) {
  const items = (order.items || []).map((item) => `
    <tr>
      <td>${escapeHtml(item.name)}</td>
      <td>${escapeHtml(item.variantLabel || "")}</td>
      <td>${Number(item.quantity || 0)}</td>
    </tr>
  `).join("");
  const address = order.fulfillmentMethod === "Delivery"
    ? [order.delivery?.address, order.delivery?.area, order.delivery?.city].filter(Boolean).join(", ")
    : "Store pickup";
  return `
    <article>
      <h1>Packing slip - ${escapeHtml(order.orderNumber)}</h1>
      <div class="meta">
        <div><strong>Customer</strong><br>${escapeHtml(order.customerSnapshot?.name || order.customer?.name || "Customer")}</div>
        <div><strong>Phone</strong><br>${escapeHtml(order.customerSnapshot?.phone || "")}</div>
        <div><strong>Fulfillment</strong><br>${escapeHtml(order.fulfillmentMethod || "")}</div>
        <div><strong>Address / pickup</strong><br>${escapeHtml(address)}</div>
      </div>
      <table>
        <thead><tr><th>Item</th><th>Variant</th><th>Qty</th></tr></thead>
        <tbody>${items}</tbody>
      </table>
      ${order.customerNotes ? `<p><strong>Customer note:</strong> ${escapeHtml(order.customerNotes)}</p>` : ""}
    </article>
  `;
}

function normalizeRows(docs, sectionKey) {
  return docs.map((doc, index) => {
    const pendingEdit = (doc.customerEditRequests || []).some((request) => request.status === "Pending");
    const baseName = doc.name || doc.title || doc.customerName || doc.subject || doc.orderNumber || doc.items?.[0]?.productName || "Record";
    return {
      id: doc.orderNumber || doc.code || doc.sku || doc._id || doc.id || `ROW-${index + 1}`,
      name: pendingEdit ? `${baseName} - Edit requested` : baseName,
      status: sectionKey === "receipts" ? (doc.payment?.status || doc.status || "Pending") : (doc.status || (doc.active === true ? "Active" : "Open")),
      owner: rowOwner(doc, sectionKey),
      total: doc.total ? `${formatCurrency(Number(doc.total))}${doc.payment?.status ? ` (${doc.payment.status})` : ""}` : doc.stockQuantity ?? doc.payment?.status ?? "View",
      raw: doc
    };
  });
}

function rowOwner(doc, sectionKey) {
  if (doc.customer?.name) return doc.customer.name;
  if (doc.customerSnapshot?.name) return doc.customerSnapshot.name;
  if (doc.email) return doc.email;
  if (sectionKey === "complaints") return "Guest / public";
  return "Admin";
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function stripReadonly(doc, sectionKey) {
  const copy = { ...doc };
  delete copy._id;
  delete copy.__v;
  delete copy.createdAt;
  delete copy.updatedAt;
  if (sectionKey === "purchase-orders" && Array.isArray(copy.items)) {
    copy.items = copy.items.map(({ _id, receivedQuantity, ...item }) => item);
  }
  if (sectionKey === "branch-inventory") {
    delete copy.branch;
    delete copy.product;
    delete copy.variantId;
    delete copy.stockStatus;
    copy.reason = "Adjusted branch stock allocation from admin inventory";
  }
  return copy;
}

function resourceTemplate(key) {
  const templates = {
    "canned-responses": {
      title: "Safe pharmacy response",
      category: "General",
      safetyLevel: "General",
      status: "Active",
      body: "Thanks for reaching out. A pharmacist/admin will review medicine-specific questions before advice is given."
    },
    "purchase-orders": {
      poNumber: `PO-${Date.now()}`,
      supplier: "",
      branch: "",
      status: "Draft",
      expectedAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      items: [],
      notes: "Add product IDs and quantities before sending to supplier."
    },
    "staff-shifts": {
      staff: "",
      startsAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString(),
      roleLabel: "Pharmacist",
      channel: "All",
      status: "Scheduled",
      notes: ""
    },
    "medicine-subscriptions": {
      customer: "",
      items: [{ productName: "Medicine name for pharmacist review", quantity: 1, notes: "" }],
      cadence: "Every 30 days",
      fulfillmentMethod: "Delivery",
      status: "Pending Pharmacist Review",
      pharmacistNotes: ""
    },
    branches: {
      code: "MAIN",
      name: "Main Branch",
      address: "",
      phone: "",
      status: "Active",
      isDefault: false,
      deliveryZones: []
    },
    "branch-inventory": {
      branch: "",
      product: "",
      variantId: "",
      stockQuantity: 0,
      lowStockThreshold: 5,
      notes: "",
      reason: "Created branch stock allocation from admin inventory"
    },
    notifications: {
      audience: "Customer",
      type: "promotion",
      title: "Promotion update",
      message: "A new pharmacy promotion is available.",
      link: "/shop"
    },
    "health-tips": {
      title: "New health education article",
      slug: `health-tip-${Date.now()}`,
      excerpt: "General education only. Not medical advice.",
      body: "Write pharmacist-reviewed educational content here.",
      status: "Published",
      publishedAt: new Date().toISOString(),
      tags: ["wellness"]
    },
    "advertising-posts": {
      title: "Flash sale",
      subtitle: "Limited-time pharmacy offer",
      status: "Active",
      displayOrder: 1,
      ctaText: "Shop now",
      ctaLink: "/shop"
    }
  };

  return templates[key] || {
    status: "Active",
    name: "",
    notes: ""
  };
}
