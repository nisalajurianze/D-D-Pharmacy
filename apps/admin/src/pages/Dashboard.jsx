import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, BarChart3, ClipboardList, PackagePlus, Pill, ShieldCheck } from "lucide-react";
import { adminNavGroups } from "../data/adminSections.js";
import { api } from "../lib/api.js";
import { formatCurrency } from "../lib/formatters.js";
import { InteractiveChart } from "../components/InteractiveChart.jsx";

export function Dashboard() {
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);

  useEffect(() => {
    let active = true;
    async function refreshDashboard(silent = false) {
      if (!silent) setLoading(true);
      try {
        const nextMetrics = await api("/admin/dashboard");
        if (!active) return;
        setMetrics(nextMetrics);
        setLoadError("");
        setLastUpdated(new Date());
      } catch (err) {
        if (active) {
          console.error("Error loading dashboard metrics:", err);
          if (!silent) setLoadError(err.message || "Unable to load dashboard metrics.");
        }
      } finally {
        if (active && !silent) setLoading(false);
      }
    }

    refreshDashboard();
    const interval = window.setInterval(() => refreshDashboard(true), 30000);
    const handleNotification = () => refreshDashboard(true);
    window.addEventListener("pharmacy:admin-notification", handleNotification);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("pharmacy:admin-notification", handleNotification);
    };
  }, []);

  const cards = [
    { label: "Total products", value: metrics?.totalProducts ?? "-" },
    { label: "Total orders", value: metrics?.totalOrders ?? "-" },
    { label: "Orders today", value: metrics?.ordersToday ?? "-" },
    { label: "Pending prescriptions", value: metrics?.pendingPrescriptions ?? "-" },
    { label: "Low stock products", value: metrics?.lowStockProducts ?? "-" },
    { label: "Expiry alerts", value: metrics?.expiryAlerts ?? "-" },
    { label: "New messages", value: metrics?.newMessages ?? "-" },
    { label: "Pending payment receipts", value: metrics?.pendingReceipts ?? "-" },
    { label: "Revenue today", value: metrics ? `${formatCurrency(Number(metrics.revenueToday || 0))}` : "-" },
    { label: "Revenue month", value: metrics ? `${formatCurrency(Number(metrics.revenueMonth || 0))}` : "-" },
    { label: "New customers", value: metrics?.newCustomers ?? "-" },
    { label: "Active complaints", value: metrics?.activeComplaints ?? "-" }
  ];

  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">Overview</span>
        <h1>Premium pharmacy command center</h1>
        <p>Fast cards, backend aggregation targets, quick actions, and mobile-friendly admin tables that become cards on small screens.</p>
        {lastUpdated && <small className="muted-copy">Updated {lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</small>}
      </div>
      {loadError && <div className="form-error" style={{ marginBottom: 16 }}>{loadError}</div>}
      
      <div className="metric-grid">
        {cards.map(({ label, value }) => {
          const isUrgent = (label === "Pending prescriptions" && Number(metrics?.pendingPrescriptions || 0) > 0) ||
                           (label === "Pending payment receipts" && Number(metrics?.pendingReceipts || 0) > 0) ||
                           (label === "Low stock products" && Number(metrics?.lowStockProducts || 0) > 0);
          return (
            <article
              className={`metric-card ${loading ? "skeleton-card" : ""} ${isUrgent ? "urgent-card" : ""}`}
              key={label}
              style={isUrgent ? { borderColor: "var(--gold)", background: "linear-gradient(145deg, var(--surface), var(--surface-2))" } : undefined}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>{label}</span>
                {isUrgent && <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: "var(--gold)", boxShadow: "0 0 8px var(--gold)" }} />}
              </div>
              {loading ? (
                <div className="skeleton-line short" style={{ height: "24px", marginTop: "8px" }} />
              ) : (
                <strong style={isUrgent ? { color: "var(--gold)" } : undefined}>{value}</strong>
              )}
            </article>
          );
        })}
      </div>

      <div className="quick-actions">
        <Link className="button primary" to="/admin/manual-orders">
          <PackagePlus size={17} /> Create order
        </Link>
        <Link className="button ghost" to="/admin/products">
          <Pill size={17} /> Add product
        </Link>
        <Link className="button ghost" to="/admin/prescriptions">
          <ShieldCheck size={17} /> Review prescriptions
        </Link>
        <Link className="button ghost" to="/admin/analytics">
          <BarChart3 size={17} /> View analytics
        </Link>
      </div>

      <div className="dashboard-panels">
        <article>
          <h2>7-Day Revenue Trend</h2>
          <div style={{ marginTop: "16px" }}>
            {loading ? (
              <div className="skeleton-line" style={{ height: "200px" }} />
            ) : (
              <InteractiveChart data={metrics?.revenueSeries || []} height={180} prefix="Rs. " />
            )}
          </div>
        </article>
        <article>
          <h2>Safety queue</h2>
          <p>Prescription requests, medical chats, and product questions are routed to pharmacist/admin review. No automatic diagnosis or dosage advice is generated.</p>
          <div className="safety-chips">
            <span className="status-chip under-review">Under Review</span>
            <span className="status-chip pending">Pending</span>
            <span className="status-chip low-stock">Low Stock</span>
          </div>
        </article>
      </div>

      <div className="dashboard-panels">
        <article>
          <h2>Urgent alerts</h2>
          <div className="dashboard-list">
            {(metrics?.urgentAlerts || []).length ? metrics.urgentAlerts.map((alert) => (
              <Link className={`dashboard-list-row ${alert.tone || ""}`} to={alert.link || "/admin/dashboard"} key={alert.label}>
                <AlertTriangle size={16} />
                <span>{alert.label}</span>
                <strong>{alert.value}</strong>
              </Link>
            )) : <p className="muted-copy">No urgent queues at the moment.</p>}
          </div>
        </article>
        <article>
          <h2>Pending orders</h2>
          <div className="dashboard-list">
            {(metrics?.pendingOrders || []).length ? metrics.pendingOrders.map((order) => {
              const hasEditRequest = (order.customerEditRequests || []).some((request) => request.status === "Pending");
              return (
                <Link className="dashboard-list-row" to={`/admin/orders?search=${encodeURIComponent(order.orderNumber)}`} key={order._id}>
                  <ClipboardList size={16} />
                  <span>{order.orderNumber}{hasEditRequest ? " - edit requested" : ""}</span>
                  <strong>{formatCurrency(Number(order.total || 0))}</strong>
                </Link>
              );
            }) : <p className="muted-copy">No pending orders.</p>}
          </div>
        </article>
      </div>

      <div className="dashboard-panels">
        <article>
          <h2>Monthly target</h2>
          <div className="target-progress">
            <div>
              <strong>{formatCurrency(Number(metrics?.monthlyTarget?.achieved || 0))}</strong>
              <span>of {formatCurrency(Number(metrics?.monthlyTarget?.value || 0))}</span>
            </div>
            <div className="target-track" aria-label="Monthly revenue target progress">
              <span style={{ width: `${metrics?.monthlyTarget?.progress || 0}%` }} />
            </div>
            <small>{metrics?.monthlyTarget?.progress || 0}% achieved this month</small>
          </div>
        </article>
        <article>
          <h2>Live activity feed</h2>
          <div className="dashboard-list">
            {(metrics?.activityFeed || []).length ? metrics.activityFeed.map((activity) => (
              <div className="dashboard-list-row" key={activity._id}>
                <ShieldCheck size={16} />
                <span>{activity.actor?.name || "System"} {String(activity.actionType || "").replace(/_/g, " ")}</span>
                <small>{activity.targetType || "Record"}</small>
              </div>
            )) : <p className="muted-copy">No recent admin activity.</p>}
          </div>
        </article>
      </div>

      <section className="admin-group-grid" aria-label="Admin feature groups">
        {adminNavGroups.filter((group) => group.label !== "Command").map((group) => {
          const firstSection = group.sections[0];
          return (
            <article className="admin-group-card" key={group.label}>
              <div>
                <span className="eyebrow">{group.sections.length} tools</span>
                <h2>{group.label}</h2>
                <p>{firstSection?.description}</p>
              </div>
              <div className="admin-group-actions">
                {group.sections.slice(0, 4).map((section) => (
                  <Link className="button ghost small" to={section.path} key={section.key}>
                    <section.Icon size={14} /> {section.label.replace(" / ", " ")}
                  </Link>
                ))}
              </div>
              {firstSection && <Link className="button primary full" to={firstSection.path}>Open {group.label}</Link>}
            </article>
          );
        })}
      </section>
    </section>
  );
}
