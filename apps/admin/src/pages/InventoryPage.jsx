import { useEffect, useState } from "react";
import { AlertTriangle, Box, Calendar, Camera, PackageCheck, PackageX, RefreshCcw, ScanLine, Search } from "lucide-react";
import { api } from "../lib/api.js";
import { formatCurrency } from "../lib/formatters.js";
import { TableSkeleton } from "../components/Skeleton.jsx";

export function InventoryPage() {
  const [summary, setSummary] = useState(null);
  const [activeTab, setActiveTab] = useState("low-stock");
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [days, setDays] = useState(90);
  const [movements, setMovements] = useState([]);
  const [movementsLoading, setMovementsLoading] = useState(false);
  const [scannerCode, setScannerCode] = useState("");
  const [scannerResult, setScannerResult] = useState(null);
  const [scannerMessage, setScannerMessage] = useState("");
  const [scannerLoading, setScannerLoading] = useState(false);
  const [adjustmentAmount, setAdjustmentAmount] = useState("");
  const [adjustmentReason, setAdjustmentReason] = useState("Manual scanner adjustment");
  const [adjusting, setAdjusting] = useState(false);
  const [movementFilters, setMovementFilters] = useState({
    product: "",
    admin: "",
    from: "",
    to: ""
  });

  useEffect(() => {
    api("/admin/inventory/summary").then((res) => setSummary(res)).catch(() => setSummary(null));
  }, []);

  useEffect(() => {
    const endpoint = activeTab === "low-stock" 
      ? "/admin/inventory/low-stock" 
      : activeTab === "expiry"
        ? `/admin/inventory/expiry-alerts?days=${days}`
        : "/admin/inventory/movements";
    
    if (activeTab === "movements") {
      loadStockMovements();
    } else {
      loadInventoryData(endpoint);
    }
  }, [activeTab, days, movementFilters]);

  const loadInventoryData = async (endpoint) => {
    setLoading(true);
    try {
      const res = await api(endpoint);
      setData(res.docs || []);
    } catch (error) {
      console.error("Failed to load inventory data:", error);
      setData([]);
    } finally {
      setLoading(false);
    }
  };

  const loadStockMovements = async () => {
    setMovementsLoading(true);
    try {
      const params = new URLSearchParams();
      if (movementFilters.product) params.set("product", movementFilters.product);
      if (movementFilters.admin) params.set("admin", movementFilters.admin);
      if (movementFilters.from) params.set("from", movementFilters.from);
      if (movementFilters.to) params.set("to", movementFilters.to);
      params.set("limit", "100");
      
      const res = await api(`/admin/inventory/movements?${params.toString()}`);
      setMovements(res.docs || []);
    } catch (error) {
      console.error("Failed to load stock movements:", error);
      setMovements([]);
    } finally {
      setMovementsLoading(false);
    }
  };

  const handleFiltersChange = (filters) => {
    setMovementFilters(filters);
  };

  const lookupProduct = async (code = scannerCode) => {
    const value = String(code || "").trim();
    if (!value) return;
    setScannerLoading(true);
    setScannerMessage("");
    try {
      const product = await api(`/admin/inventory/lookup/${encodeURIComponent(value)}`);
      setScannerCode(value);
      setScannerResult(product);
    } catch (error) {
      setScannerResult(null);
      setScannerMessage(error.message || "No inventory product matched this code.");
    } finally {
      setScannerLoading(false);
    }
  };

  const decodeBarcodeImage = async (file) => {
    if (!file) return;
    if (!("BarcodeDetector" in window)) {
      setScannerMessage("Image decoding is not supported in this browser. Use a hardware scanner or enter the code.");
      return;
    }
    setScannerLoading(true);
    setScannerMessage("");
    try {
      const bitmap = await createImageBitmap(file);
      const results = await new window.BarcodeDetector().detect(bitmap);
      bitmap.close?.();
      if (!results[0]?.rawValue) throw new Error("No barcode or QR code was detected in that image.");
      await lookupProduct(results[0].rawValue);
    } catch (error) {
      setScannerMessage(error.message || "Unable to decode this image.");
    } finally {
      setScannerLoading(false);
    }
  };

  const adjustScannerStock = async () => {
    const changeAmount = Number(adjustmentAmount);
    if (!scannerResult?._id || !Number.isInteger(changeAmount) || changeAmount === 0) {
      setScannerMessage("Enter a non-zero whole-number stock change.");
      return;
    }
    setAdjusting(true);
    setScannerMessage("");
    try {
      const result = await api(`/admin/products/${scannerResult._id}/stock`, {
        method: "PATCH",
        body: JSON.stringify({
          changeAmount,
          reason: adjustmentReason,
          variantId: scannerResult.matchedVariant?._id
        })
      });
      const matchedVariant = scannerResult.matchedVariant?._id
        ? result.product.variants?.find((variant) => variant._id === scannerResult.matchedVariant._id)
        : undefined;
      setScannerResult({ ...result.product, matchedVariant });
      setAdjustmentAmount("");
      setScannerMessage("Stock adjustment saved and logged.");
      api("/admin/inventory/summary").then(setSummary).catch(() => {});
      if (activeTab === "movements") loadStockMovements();
    } catch (error) {
      setScannerMessage(error.message || "Unable to adjust stock.");
    } finally {
      setAdjusting(false);
    }
  };

  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">Inventory Management</span>
        <h1>Stock & Expiry Alerts</h1>
        <p>Monitor low stock items and products approaching expiry.</p>
      </div>

      <div className="metric-grid" style={{ marginBottom: "24px" }}>
        <MetricCard icon={PackageCheck} label="In Stock" value={Math.max(0, (summary?.totalProducts || 0) - (summary?.lowStock || 0) - (summary?.outOfStock || 0))} />
        <MetricCard icon={AlertTriangle} label="Low Stock" value={summary?.lowStock || 0} warn />
        <MetricCard icon={PackageX} label="Out of Stock" value={summary?.outOfStock || 0} danger />
        <MetricCard icon={Calendar} label="Expiring Soon" value={summary?.expiringSoon || 0} warn />
        <MetricCard icon={Box} label="Expired" value={summary?.expired || 0} danger />
        <MetricCard icon={Box} label="Inventory Value" value={summary?.inventoryValue ? `${formatCurrency(summary.inventoryValue)}` : "Rs. 0"} />
      </div>

      <div className="resource-card inventory-scanner">
        <div>
          <span className="eyebrow">Barcode / QR Lookup</span>
          <h2>Scan inventory product</h2>
          <p>Use a USB scanner, enter the SKU/code, or decode a barcode image when the browser supports it.</p>
        </div>
        <form className="inventory-scanner-controls" onSubmit={(event) => { event.preventDefault(); lookupProduct(); }}>
          <label className="search-field">
            <ScanLine size={17} />
            <input value={scannerCode} onChange={(event) => setScannerCode(event.target.value)} placeholder="Scan barcode, QR value, SKU, or slug" autoComplete="off" />
          </label>
          <button className="button primary" type="submit" disabled={!scannerCode.trim() || scannerLoading}>
            <Search size={16} /> {scannerLoading ? "Looking up..." : "Lookup"}
          </button>
          <label className="button ghost" title="Decode barcode or QR from a captured image">
            <Camera size={16} /> Scan image
            <input className="visually-hidden" type="file" accept="image/*" capture="environment" onChange={(event) => decodeBarcodeImage(event.target.files?.[0])} />
          </label>
        </form>
        {scannerMessage && (
          <div className={scannerMessage.toLowerCase().includes("saved") ? "form-success" : "form-error"}>
            {scannerMessage}
          </div>
        )}
        {scannerResult && (
          <>
            <div className="scanner-result">
              <div>
                <strong>{scannerResult.name}</strong>
                <span>{scannerResult.sku || "No SKU"}{scannerResult.barcode ? ` · ${scannerResult.barcode}` : ""}</span>
                {scannerResult.matchedVariant && <span>Matched pack: {scannerResult.matchedVariant.label} · {scannerResult.matchedVariant.sku}</span>}
              </div>
              <span className={`status-chip ${(scannerResult.matchedVariant?.stockStatus || scannerResult.stockStatus)?.toLowerCase().replace(/\s+/g, "-")}`}>{scannerResult.matchedVariant?.stockStatus || scannerResult.stockStatus}</span>
              <b>{scannerResult.matchedVariant?.stockQuantity ?? scannerResult.stockQuantity} units</b>
            </div>
            <div className="inventory-scanner-controls">
              <input type="number" step="1" value={adjustmentAmount} onChange={(event) => setAdjustmentAmount(event.target.value)} placeholder="Change, e.g. 10 or -2" />
              <input value={adjustmentReason} onChange={(event) => setAdjustmentReason(event.target.value)} placeholder="Adjustment reason" />
              <button className="button ghost" type="button" onClick={adjustScannerStock} disabled={adjusting}>
                {adjusting ? "Saving..." : "Save adjustment"}
              </button>
            </div>
          </>
        )}
      </div>

      <div className="tabs">
        <button 
          className={activeTab === "low-stock" ? "active" : ""} 
          onClick={() => setActiveTab("low-stock")}
        >
          Low Stock Items
        </button>
        <button 
          className={activeTab === "expiry" ? "active" : ""} 
          onClick={() => setActiveTab("expiry")}
        >
          Expiry Alerts
        </button>
        <button 
          className={activeTab === "movements" ? "active" : ""} 
          onClick={() => setActiveTab("movements")}
        >
          Stock Movements
        </button>
      </div>

      {activeTab === "expiry" && (
        <div className="filter-row">
          <label>
            Days ahead
            <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
              <option value={30}>30 days</option>
              <option value={60}>60 days</option>
              <option value={90}>90 days</option>
              <option value={180}>180 days</option>
            </select>
          </label>
        </div>
      )}

      {activeTab === "movements" && (
        <div className="filter-row">
          <div className="filter-field">
            <label>Product</label>
            <input 
              placeholder="Search product name or SKU" 
              value={movementFilters.product || ""}
              onChange={(e) => {
                setMovementFilters(prev => ({ ...prev, product: e.target.value }));
              }}
            />
          </div>
          <div className="filter-field">
            <label>Admin</label>
            <input 
              placeholder="Admin name or email" 
              value={movementFilters.admin || ""}
              onChange={(e) => {
                setMovementFilters(prev => ({ ...prev, admin: e.target.value }));
              }}
            />
          </div>
          <div className="filter-field">
            <label>From Date</label>
            <input 
              type="date" 
              value={movementFilters.from || ""}
              onChange={(e) => {
                setMovementFilters(prev => ({ ...prev, from: e.target.value }));
              }}
            />
          </div>
          <div className="filter-field">
            <label>To Date</label>
            <input 
              type="date" 
              value={movementFilters.to || ""}
              onChange={(e) => {
                setMovementFilters(prev => ({ ...prev, to: e.target.value }));
              }}
            />
          </div>
          <button 
            className="button ghost" 
            onClick={() => {
              setMovementFilters({
                product: "",
                admin: "",
                from: "",
                to: ""
              });
            }}
          >
            Reset Filters
          </button>
        </div>
      )}

      <div className="table-wrap" style={{ marginTop: "16px" }}>
        {activeTab === "movements" ? (
          <StockMovementsTable 
            movements={movements} 
            loading={movementsLoading}
            onFiltersChange={handleFiltersChange}
          />
        ) : (
          <InventoryTable 
            data={data} 
            loading={loading}
            activeTab={activeTab}
          />
        )}
      </div>
    </section>
  );
}

function InventoryTable({ data, loading, activeTab }) {
  if (loading) {
    return <TableSkeleton rows={5} />;
  }

  return (
    <table>
      <thead>
        <tr>
          <th>Product</th>
          <th>SKU</th>
          <th>Category</th>
          {activeTab === "low-stock" ? <th>Stock</th> : <th>Expires In</th>}
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        {data.length === 0 ? (
          <tr><td colSpan="5" className="empty-state">No items found.</td></tr>
        ) : (
          data.map((item) => (
            <tr key={item._id}>
              <td data-label="Product"><strong>{item.name}</strong></td>
              <td data-label="SKU">{item.sku || "—"}</td>
              <td data-label="Category">{item.category?.name || "—"}</td>
              <td data-label={activeTab === "low-stock" ? "Stock" : "Expires In"}>
                {activeTab === "low-stock" ? (
                  <span className={item.stockQuantity <= item.lowStockThreshold ? "warn" : ""}>
                    {item.stockQuantity} / {item.lowStockThreshold} threshold
                  </span>
                ) : (
                  <span className={item.daysUntilExpiry <= 30 ? "danger" : item.daysUntilExpiry <= 60 ? "warn" : ""}>
                    {item.daysUntilExpiry} days
                  </span>
                )}
              </td>
              <td data-label="Status">
                <span className={`status-chip ${item.stockStatus?.toLowerCase().replace(/\s+/g, "-")}`}>
                  {item.stockStatus}
                </span>
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}

function StockMovementsTable({ movements, loading, onFiltersChange }) {
  if (loading) {
    return <TableSkeleton rows={5} />;
  }

  return (
    <>
      <div className="table-header">
        <h3>Stock Movement Logs</h3>
        <button 
          className="button ghost" 
          onClick={() => onFiltersChange({
            product: "",
            admin: "",
            from: "",
            to: ""
          })}
        >
          <RefreshCcw size={16} /> Reset Filters
        </button>
      </div>
      <table>
        <thead>
          <tr>
            <th>Product</th>
            <th>SKU</th>
            <th>Change</th>
            <th>Reason</th>
            <th>Admin</th>
            <th>Date</th>
          </tr>
        </thead>
        <tbody>
          {movements.length === 0 ? (
            <tr><td colSpan="6" className="empty-state">No stock movements found.</td></tr>
          ) : (
            movements.map((movement) => (
              <tr key={movement._id}>
                <td data-label="Product">
                  <strong>{movement.product?.name || "Unknown Product"}</strong>
                </td>
                <td data-label="SKU">{movement.product?.sku || "—"}</td>
                <td data-label="Change">
                  <span className={movement.changeAmount > 0 ? "positive" : "negative"}>
                    {movement.changeAmount > 0 ? `+` : ``}{movement.changeAmount}
                  </span>
                </td>
                <td data-label="Reason">{movement.reason || "Manual adjustment"}</td>
                <td data-label="Admin">{movement.admin?.name || "Unknown Admin"}</td>
                <td data-label="Date">
                  {new Date(movement.createdAt).toLocaleDateString()}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </>
  );
}

function MetricCard({ icon: Icon, label, value, warn, danger }) {
  return (
    <div className={`metric-card ${warn ? "warn" : ""} ${danger ? "danger" : ""}`}>
      <div className="metric-icon"><Icon size={20} /></div>
      <div className="metric-value">{value}</div>
      <div className="metric-label">{label}</div>
    </div>
  );
}
