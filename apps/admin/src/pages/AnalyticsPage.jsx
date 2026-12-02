import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { api } from "../lib/api.js";
import { formatCurrency } from "../lib/formatters.js";
import { Modal } from "../components/ModalDrawer.jsx";
import { InteractiveChart } from "../components/InteractiveChart.jsx";

const analyticsEndpoints = {
  sales: "analytics/sales",
  revenue: "analytics/revenue",
  customers: "analytics/customers",
  inventory: "analytics/inventory",
  prescriptions: "analytics/prescriptions",
  coupons: "analytics/coupons"
};

function StatusChip({ status }) {
  return <span className={`status-chip ${(status || "").toLowerCase().replace(/\s+/g, "-")}`}>{status}</span>;
}

function StatusChipClass(status) {
  const s = (status || "").toLowerCase().replace(/\s+/g, "-");
  if (["active","completed","delivered","approve","approved","paid","success"].includes(s)) return "chip-green";
  if (["pending","under-review","under review","awaiting","waiting"].includes(s)) return "chip-amber";
  if (["cancelled","rejected","failed","suspended","deactivated","closed","refunded"].includes(s)) return "chip-red";
  return "chip-default";
}

function MiniBarChart({ data, max, title }) {
  if (!data || !data.length) return <p style={{ color:"var(--muted)" }}>No data</p>;
  const maximum = max || Math.max(...data.map(d => d.value ?? d.revenue ?? d.orders ?? d.sold ?? d.count ?? 0)) || 1;
  return (
    <div className="chart-wrap">
      <div className="chart-header"><span>{title}</span></div>
      <div className="bar-chart">
        {data.map((d, i) => {
          const val = d.value ?? d.revenue ?? d.orders ?? d.sold ?? d.count ?? 0;
          const label = d.label || d.name || d._id || `Item ${i+1}`;
          const isNegative = val < 0;
          const pct = Math.min(Math.abs(val) / maximum * 100, 100);
          return (
            <div className="bar-row" key={i}>
              <span className="bar-row-label">{label}</span>
              <div className="bar-track">
                <div className={`bar-fill ${isNegative ? "neg" : ""}`} style={{ flexBasis: `${pct}%` }} />
              </div>
              <span className="bar-row-value">{Number(val).toLocaleString()}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function StatCard({ label, value, sub, accent }) {
  return (
    <div className="analytics-card" style={accent ? { borderLeft: `3px solid ${accent}` } : undefined}>
      <span className="analytics-card-label">{label}</span>
      <strong className="analytics-card-value">{value}</strong>
      {sub && <small className="analytics-card-sub">{sub}</small>}
    </div>
  );
}

function SparkLine({ data }) {
  if (!data || !data.length) return null;
  const vals = data.map(d => d.value ?? d.revenue ?? d.orders ?? d.sold ?? d.count ?? 0);
  const max = Math.max(...vals) || 1;
  const min = Math.min(...vals);
  const range = max - min || 1;
  const w = 100;
  const step = w / (vals.length - 1);
  const points = vals.map((v, i) => {
    const x = i * step;
    const y = 100 - ((v - min) / range) * 100;
    return `${x},${y}`;
  }).join(" ");
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="spark-line">
      <polyline points={points} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function AnalyticsPage({ initialTab = "sales" }) {
  const [tab, setTab] = useState(initialTab);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({});
  const [dateRange, setDateRange] = useState({ from: "", to: "" });
  const [compareEnabled, setCompareEnabled] = useState(false);
  const [compareRange, setCompareRange] = useState({ from: "", to: "" });
  const [comparisonData, setComparisonData] = useState(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const controller = {
    sales: "Sales",
    revenue: "Revenue",
    customers: "Customers",
    inventory: "Inventory",
    prescriptions: "Prescriptions",
    coupons: "Coupons"
  };

  useEffect(() => {
    loadData();
  }, [tab, dateRange, compareEnabled, compareRange]);

  async function loadData() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (dateRange.from) params.set("from", dateRange.from);
      if (dateRange.to) params.set("to", dateRange.to);
      const endpoint = analyticsEndpoints[tab] || "analytics/sales";
      const result = await api(`/admin/${endpoint}?${params.toString()}`);
      setData(result || {});
      if (compareEnabled && compareRange.from && compareRange.to) {
        const compareParams = new URLSearchParams({ from: compareRange.from, to: compareRange.to });
        const comparison = await api(`/admin/${endpoint}?${compareParams.toString()}`);
        setComparisonData(comparison || null);
      } else {
        setComparisonData(null);
      }
    } catch (err) {
      console.error("Analytics load error:", err);
      setData({});
      setComparisonData(null);
    } finally {
      setLoading(false);
    }
  }

  const salesData = data || {};
  const revenueData = data || {};
  const customerData = data || {};

  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">analytics</span>
        <h1>Analytics Dashboard</h1>
        <p>Performance metrics, trends, and insights backed by MongoDB aggregation.</p>
      </div>

      <div className="analytics-filter-bar">
        <div className="search-field">
          <span>From</span>
          <input aria-label="Analytics start date" type="date" value={dateRange.from} onChange={e => setDateRange(r => ({ ...r, from: e.target.value }))} />
        </div>
        <div className="search-field">
          <span>To</span>
          <input aria-label="Analytics end date" type="date" value={dateRange.to} onChange={e => setDateRange(r => ({ ...r, to: e.target.value }))} />
        </div>
        <button className="button primary" onClick={loadData}>Apply filter</button>
        <button className="button ghost" onClick={() => setDateRange({ from: "", to: "" })}>Clear</button>
        <button className="button ghost" onClick={() => exportAnalyticsCsv(tab, data, dateRange)} disabled={loading}>
          <Download size={15} /> Export CSV
        </button>
      </div>

      <div className="analytics-filter-bar">
        <label className="toggle-row">
          <input type="checkbox" checked={compareEnabled} onChange={(event) => setCompareEnabled(event.target.checked)} />
          Compare period
        </label>
        <div className="search-field">
          <span>Compare from</span>
          <input aria-label="Comparison start date" type="date" value={compareRange.from} onChange={e => setCompareRange(r => ({ ...r, from: e.target.value }))} disabled={!compareEnabled} />
        </div>
        <div className="search-field">
          <span>Compare to</span>
          <input aria-label="Comparison end date" type="date" value={compareRange.to} onChange={e => setCompareRange(r => ({ ...r, to: e.target.value }))} disabled={!compareEnabled} />
        </div>
      </div>

      {comparisonData && (
        <ComparisonSummary tab={tab} current={data} comparison={comparisonData} />
      )}

      <div className="analytics-tabs">
        {Object.keys(controller).map(t => (
          <button key={t} className={`analytics-tab ${tab === t ? "active" : ""}`} onClick={() => setTab(t)}>
              {controller[t]}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="analytics-grid">
          {[1,2,3,4].map(i => <div key={i} className="analytics-card skeleton-card"><div className="skeleton-line" /><div className="skeleton-line short" /></div>)}
        </div>
      ) : tab === "sales" ? (
        <SalesTab data={salesData} />
      ) : tab === "revenue" ? (
        <RevenueTab data={revenueData} />
      ) : tab === "customers" ? (
        <CustomersTab data={customerData} />
      ) : tab === "inventory" ? (
        <InventoryTab data={data} />
      ) : tab === "prescriptions" ? (
        <PrescriptionAnalyticsTab data={data} />
      ) : (
        <CouponAnalyticsTab data={data} />
      )}
    </section>
  );
}

function ComparisonSummary({ tab, current, comparison }) {
  const metric = comparisonMetric(tab, current, comparison);
  const delta = metric.previous ? ((metric.current - metric.previous) / metric.previous) * 100 : 0;
  const sign = delta > 0 ? "+" : "";
  return (
    <div className="detail-card comparison-card">
      <span className="eyebrow">Comparison period</span>
      <h3>{metric.label}</h3>
      <p>
        Current: <strong>{metric.format(metric.current)}</strong> · Previous: <strong>{metric.format(metric.previous)}</strong> · Delta: <strong>{sign}{delta.toFixed(1)}%</strong>
      </p>
    </div>
  );
}

function comparisonMetric(tab, current, comparison) {
  if (tab === "revenue") {
    return {
      label: "Revenue comparison",
      current: Number(current?.totals?.revenue || 0),
      previous: Number(comparison?.totals?.revenue || 0),
      format: (value) => `${formatCurrency(Number(value || 0))}`
    };
  }
  if (tab === "customers") {
    return {
      label: "New customer comparison",
      current: Number(current?.newCustomers || 0),
      previous: Number(comparison?.newCustomers || 0),
      format: (value) => Number(value || 0).toLocaleString()
    };
  }
  if (tab === "prescriptions") {
    return {
      label: "Prescription volume comparison",
      current: Number(current?.total || 0),
      previous: Number(comparison?.total || 0),
      format: (value) => Number(value || 0).toLocaleString()
    };
  }
  if (tab === "coupons") {
    return {
      label: "Coupon revenue comparison",
      current: Number(current?.totals?.revenue || 0),
      previous: Number(comparison?.totals?.revenue || 0),
      format: (value) => `${formatCurrency(Number(value || 0))}`
    };
  }
  const currentOrders = Array.isArray(current?.statusCounts) ? current.statusCounts.reduce((sum, row) => sum + Number(row.count || 0), 0) : 0;
  const previousOrders = Array.isArray(comparison?.statusCounts) ? comparison.statusCounts.reduce((sum, row) => sum + Number(row.count || 0), 0) : 0;
  return {
    label: tab === "inventory" ? "Low-stock comparison" : "Order volume comparison",
    current: tab === "inventory" ? Number(current?.summary?.lowStock || 0) : currentOrders,
    previous: tab === "inventory" ? Number(comparison?.summary?.lowStock || 0) : previousOrders,
    format: (value) => Number(value || 0).toLocaleString()
  };
}

function exportAnalyticsCsv(tab, data, dateRange) {
  const rows = flattenAnalyticsRows(data);
  const csvRows = [["tab", tab], ["from", dateRange.from || "all"], ["to", dateRange.to || "all"], [], ["path", "value"]];
  rows.forEach((row) => csvRows.push([row.path, row.value]));
  const csv = csvRows.map((row) => row.map(csvCell).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `premium-pharmacy-${tab}-analytics.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function flattenAnalyticsRows(value, path = "") {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => flattenAnalyticsRows(item, `${path}[${index}]`));
  }
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, nested]) => flattenAnalyticsRows(nested, path ? `${path}.${key}` : key));
  }
  return [{ path: path || "value", value: value ?? "" }];
}

function csvCell(value) {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function InventoryTab({ data }) {
  const summary = data.summary || {};
  const deadStock = data.deadStock || [];
  const slowMoving = data.slowMoving || [];
  const overstock = data.overstock || [];
  const expiringSoon = data.expiringSoon || [];
  const turnoverRates = data.turnoverRates || [];

  return (
    <div className="detail-read-panel">
      <div className="analytics-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
        <StatCard label="Inventory value" value={`${formatCurrency(Number(summary.value || 0))}`} />
        <StatCard label="Units on hand" value={Number(summary.units || 0).toLocaleString()} />
        <StatCard label="Low stock" value={summary.lowStock || 0} accent="var(--warn)" />
        <StatCard label="Out of stock" value={summary.outOfStock || 0} accent="var(--danger)" />
      </div>
      <div className="analytics-row">
        <div className="detail-card">
          <h3>Dead stock</h3>
          <MiniBarChart data={deadStock.map((p) => ({ label: p.name, value: p.stockQuantity || 0 }))} title="Unsold units" />
        </div>
        <div className="detail-card">
          <h3>Slow moving stock</h3>
          <MiniBarChart data={slowMoving.map((p) => ({ label: p.name, value: p.stockQuantity || 0 }))} title="Units in stock" />
        </div>
        <div className="detail-card">
          <h3>Overstock alerts</h3>
          <MiniBarChart data={overstock.map((p) => ({ label: p.name, value: p.stockQuantity || 0 }))} title="Units in stock" />
        </div>
      </div>
      <div className="detail-card">
        <h3>Turnover rate per product</h3>
        <MiniBarChart data={turnoverRates.map((p) => ({ label: p.name, value: Number(p.turnoverRate || 0).toFixed(2) }))} title="Sold units / current stock" />
      </div>
      <div className="detail-card">
        <h3>Expiring soon</h3>
        <div className="analytics-list">
          {expiringSoon.map((product) => (
            <div className="analytics-list-row" key={product._id}>
              <strong>{product.name}</strong>
              <span>{product.stockQuantity || 0} units</span>
              <StatusChip status={new Date(product.expiryDate).toLocaleDateString()} />
            </div>
          ))}
          {!expiringSoon.length && <p style={{ color: "var(--muted)" }}>No expiry alerts in the next 60 days.</p>}
        </div>
      </div>
    </div>
  );
}

function PrescriptionAnalyticsTab({ data }) {
  const statusCounts = data.statusCounts || [];
  const timeline = data.timeline || [];
  const doctorStats = data.doctorStats || [];
  const rejectionReasons = data.rejectionReasons || [];

  return (
    <div className="detail-read-panel">
      <div className="analytics-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
        <StatCard label="Total prescriptions" value={data.total || 0} />
        <StatCard label="Approval rate" value={`${data.approvalRate || 0}%`} accent="var(--green)" />
        <StatCard label="Rejection rate" value={`${data.rejectionRate || 0}%`} accent="var(--danger)" />
        <StatCard label="Avg review time" value={formatDuration(data.averageReviewTimeMs)} />
        <StatCard label="Doctor records" value={doctorStats.length} />
      </div>
      <div className="analytics-row">
        <div className="detail-card">
          <h3>Status breakdown</h3>
          <MiniBarChart data={statusCounts.map((row) => ({ label: row._id || "Unknown", value: row.count }))} title="Requests" />
        </div>
        <div className="detail-card">
          <h3>Timeline activity</h3>
          <MiniBarChart data={timeline.map((row) => ({ label: row._id || "Unknown", value: row.count }))} title="Events" />
        </div>
      </div>
      <div className="detail-card">
        <h3>Rejection reasons</h3>
        <MiniBarChart data={rejectionReasons.map((row) => ({ label: row._id || "Unspecified", value: row.count }))} title="Requests" />
      </div>
      <div className="detail-card">
        <h3>Doctor / clinic references</h3>
        <MiniBarChart data={doctorStats.map((row) => ({ label: row._id || "Unknown", value: row.count }))} title="Uploads" />
      </div>
    </div>
  );
}

function formatDuration(milliseconds) {
  const minutes = Math.round(Number(milliseconds || 0) / 60_000);
  if (!minutes) return "No data";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} hr`;
  return `${Math.round(hours / 24)} days`;
}

function CouponAnalyticsTab({ data }) {
  const performance = data.performance || [];
  const coupons = data.coupons || [];
  const totals = data.totals || {};

  return (
    <div className="detail-read-panel">
      <div className="analytics-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
        <StatCard label="Coupon orders" value={totals.orders || 0} />
        <StatCard label="Coupon revenue" value={`${formatCurrency(Number(totals.revenue || 0))}`} accent="var(--green)" />
        <StatCard label="Discount given" value={`${formatCurrency(Number(totals.discount || 0))}`} accent="var(--accent)" />
        <StatCard label="Coupons configured" value={coupons.length} />
      </div>
      <div className="analytics-row">
        <div className="detail-card">
          <h3>Revenue by coupon</h3>
          <MiniBarChart data={performance.map((row) => ({ label: row._id, value: row.revenue }))} title="Revenue" />
        </div>
        <div className="detail-card">
          <h3>Discount by coupon</h3>
          <MiniBarChart data={performance.map((row) => ({ label: row._id, value: row.discount }))} title="Discount" />
        </div>
      </div>
      <div className="detail-card">
        <h3>Configured coupon health</h3>
        <div className="analytics-list">
          {coupons.map((coupon) => (
            <div className="analytics-list-row" key={coupon._id}>
              <strong>{coupon.code}</strong>
              <span>{coupon.discountType} - {coupon.discountValue}</span>
              <StatusChip status={coupon.active ? "Active" : "Inactive"} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SalesTab({ data }) {
  const statusCounts = data.statusCounts || [];
  const bestProducts = data.bestProducts || [];
  const orderSeries = data.orderSeries || [];
  const avgOrder = data.averageOrderValue || 0;
  const total = statusCounts.reduce((s, r) => s + (r.count || 0), 0);
  const confirmed = statusCounts.find(r => r._id === "Confirmed")?.count || 0;

  return (
    <div className="detail-read-panel">
      <div className="analytics-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
        <StatCard label="Total orders" value={total} sub={`Avg order: ${formatCurrency(Number(avgOrder))}`} />
        <StatCard label="Confirmed orders" value={confirmed} sub={`${statusCounts.length} status types`} />
        <StatCard label="Avg order value" value={`${formatCurrency(Number(avgOrder))}`} sub="Filtered period" />
        <StatCard label="Status types" value={statusCounts.length} sub="Non-null statuses" />
      </div>

      <div className="analytics-row">
        <div className="detail-card">
          <h3>Order status breakdown</h3>
          <div className="analytics-list">
            {statusCounts.map(s => (
              <div key={s._id} className="analytics-list-row">
                <StatusChip status={s._id} />
                <strong>{s.count} orders</strong>
              </div>
            ))}
            {!statusCounts.length && <p style={{ color:"var(--muted)" }}>No status data for this period</p>}
          </div>
        </div>
        <div className="detail-card">
          <h3>Top selling products</h3>
          <MiniBarChart data={bestProducts.slice(0,8)} title="Qty sold" max={Math.max(...bestProducts.map(b => b.sold || 0), 1)} />
        </div>
      </div>

      <div className="detail-card">
        <h3>Daily order volume</h3>
        <div style={{ marginTop: "16px" }}>
          {orderSeries.length > 0 ? (
            <InteractiveChart data={orderSeries} height={200} suffix=" orders" />
          ) : (
            <p style={{ color:"var(--muted)", textAlign: "center", padding: "40px 0" }}>No data for this period</p>
          )}
        </div>
      </div>
    </div>
  );
}

function RevenueTab({ data }) {
  const totals = data.totals || { revenue: 0, orders: 0 };
  const daily = data.daily || [];
  const byProduct = data.byProduct || [];
  const byCategory = data.byCategory || [];

  return (
    <div className="detail-read-panel">
      <div className="analytics-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
        <StatCard label="Total revenue" value={`${formatCurrency(Number(totals.revenue || 0))}`} sub={`${totals.orders || 0} orders`} accent="var(--green)" />
        <StatCard label="Average order" value={`${formatCurrency(Number(totals.orders ? totals.revenue / totals.orders : 0))}`} sub="Paid orders only" />
        <StatCard label="Top category" value={byCategory[0]?._id || "—"} sub={`${byCategory.length} categories`} />
        <StatCard label="Top product" value={byProduct[0]?.name || "—"} sub={`${formatCurrency(Number(byProduct[0]?.revenue || 0))}`} accent="var(--accent)" />
      </div>

      <div className="detail-card">
        <h3>Daily revenue trend</h3>
        <div style={{ marginTop: "16px" }}>
          {daily.length > 0 ? (
            <InteractiveChart data={daily} height={220} prefix="Rs. " />
          ) : (
            <p style={{ color:"var(--muted)", textAlign: "center", padding: "40px 0" }}>No data for this period</p>
          )}
        </div>
      </div>

      <div className="analytics-row">
        <div className="detail-card">
          <h3>Revenue by product</h3>
          <MiniBarChart data={byProduct.slice(0,10)} title="Revenue (top 10)" max={Math.max(...byProduct.map(p => p.revenue || 0), 1)} />
        </div>
        <div className="detail-card">
          <h3>Revenue by category</h3>
          <MiniBarChart data={byCategory} title="Revenue by category" max={Math.max(...byCategory.map(c => c.revenue || 0), 1)} />
        </div>
      </div>
    </div>
  );
}

function CustomersTab({ data }) {
  const { totalCustomers = 0, newCustomers = 0, returningCustomers = 0, customersWithOrders = 0, customersWithPrescriptionUploads = 0, topCustomers = [], growth = [] } = data || {};

  return (
    <div className="detail-read-panel">
      <div className="analytics-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
        <StatCard label="Total customers" value={totalCustomers} />
        <StatCard label="New (period)" value={newCustomers} accent="var(--green)" />
        <StatCard label="Returning" value={returningCustomers} />
        <StatCard label="With orders" value={customersWithOrders} />
        <StatCard label="Prescription uploads" value={customersWithPrescriptionUploads} accent="var(--accent)" />
      </div>

      <div className="detail-card">
        <h3>Top customers by spend</h3>
        {topCustomers.length === 0 ? <p style={{ color:"var(--muted)" }}>No data yet</p> : (
          <div className="analytics-list">
            {topCustomers.map((c, i) => (
              <div key={i} className="analytics-list-row customer-row">
                <span className="customer-rank">#{i+1}</span>
                <strong>{c.customer?.name || "Unknown"}</strong>
                <span className="customer-spend">{formatCurrency(Number(c.spent || 0))}</span>
                <span className="status-chip small">{c.orders} orders</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {growth.length > 0 && (
        <div className="detail-card">
          <h3>Customer growth trend</h3>
          <MiniBarChart data={growth.map(g => ({ label: g._id, value: g.customers }))} title="New customers per day" max={Math.max(...growth.map(g => g.customers || 0), 1)} />
        </div>
      )}
    </div>
  );
}
