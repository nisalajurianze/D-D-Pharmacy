import { useEffect, useMemo, useState } from "react";
import { Copy, FileSpreadsheet, Percent, Plus, Search, UploadCloud } from "lucide-react";
import { api } from "../lib/api.js";
import { formatCurrency } from "../lib/formatters.js";
import { ProductForm } from "../components/ProductForm.jsx";
import { TableSkeleton } from "../components/Skeleton.jsx";
import { showToast } from "../components/ToastProvider.jsx";

export function ProductManagementPage() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [csvText, setCsvText] = useState("name,sku,brand,price,stock,tags\n");
  const [csvFileName, setCsvFileName] = useState("");
  const [csvImporting, setCsvImporting] = useState(false);
  const [bulkPriceForm, setBulkPriceForm] = useState({ mode: "percentage", value: "", brand: "" });
  const [bulkUpdating, setBulkUpdating] = useState(false);
  const [toolMessage, setToolMessage] = useState("");
  const csvPreview = useMemo(() => parseCsvPreview(csvText), [csvText]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadProducts();
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const loadProducts = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.set("search", searchQuery);
      params.set("limit", "100");
      
      const data = await api(`/admin/products?${params.toString()}`);
      setProducts(data.docs || []);
    } catch (error) {
      console.error("Failed to load products:", error);
      setProducts([]);
      showToast(error.message || "Failed to load products.", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleSearchChange = (e) => {
    setSearchQuery(e.target.value);
  };

  const handleCreateProduct = () => {
    setSelectedProduct(null);
    setIsEditing(false);
    setFormOpen(true);
  };

  const handleEditProduct = (product) => {
    setSelectedProduct(product);
    setIsEditing(true);
    setFormOpen(true);
  };

  const handleDeleteProduct = async (productId) => {
    setDeletingId(productId);
    try {
      await api(`/admin/products/${productId}`, { method: "DELETE" });
      setProducts(prev => prev.filter(p => p._id !== productId));
      setDeleteConfirmId(null);
      showToast("Product deleted.", "success");
    } catch (error) {
      console.error("Failed to delete product:", error);
      showToast(error.message || "Failed to delete product.", "error");
    } finally {
      setDeletingId(null);
    }
  };

  const handleDuplicateProduct = async (product) => {
    try {
      const stamp = Date.now();
      const copy = {
        ...product,
        name: `${product.name} Copy`,
        sku: `${product.sku || "SKU"}-COPY-${stamp}`,
        slug: `${product.slug || product.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-copy-${stamp}`,
        barcode: undefined,
        category: product.category?._id || product.category,
        supplier: product.supplier?._id || product.supplier,
        variants: Array.isArray(product.variants)
          ? product.variants.map(({ _id, barcode, sku, ...rest }, idx) => ({
              ...rest,
              sku: `${sku || "VAR"}-COPY-${stamp}-${idx + 1}`
            }))
          : []
      };
      delete copy._id;
      delete copy.__v;
      delete copy.createdAt;
      delete copy.updatedAt;
      await api("/admin/products", { method: "POST", body: JSON.stringify(copy) });
      showToast("Product duplicated.", "success");
      loadProducts();
    } catch (error) {
      showToast(error.message || "Failed to duplicate product.", "error");
    }
  };

  const handleCsvImport = async (event) => {
    event.preventDefault();
    setCsvImporting(true);
    setToolMessage("");
    try {
      const result = await api("/admin/products/import-csv", {
        method: "POST",
        body: JSON.stringify({ csv: csvText })
      });
      setToolMessage(`Imported ${result.importedCount || 0} products. Skipped ${result.skipped?.length || 0}.`);
      loadProducts();
    } catch (error) {
      setToolMessage(error.message || "CSV import failed.");
    } finally {
      setCsvImporting(false);
    }
  };

  const handleCsvFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv") && file.type !== "text/csv") {
      setToolMessage("Choose a CSV file.");
      event.target.value = "";
      return;
    }
    setCsvText(await file.text());
    setCsvFileName(file.name);
    setToolMessage("");
    event.target.value = "";
  };

  const handleBulkPriceUpdate = async (event) => {
    event.preventDefault();
    const value = Number(bulkPriceForm.value);
    if (!Number.isFinite(value)) {
      setToolMessage("Enter a valid price update value.");
      return;
    }
    const scope = bulkPriceForm.brand.trim() || "all products";
    if (!window.confirm(`Apply bulk price update to ${scope}?`)) return;
    setBulkUpdating(true);
    setToolMessage("");
    try {
      const result = await api("/admin/products/bulk-price", {
        method: "POST",
        body: JSON.stringify({
          mode: bulkPriceForm.mode,
          value,
          brand: bulkPriceForm.brand.trim() || undefined
        })
      });
      setToolMessage(`Updated ${result.updatedCount || 0} products.`);
      loadProducts();
    } catch (error) {
      setToolMessage(error.message || "Bulk price update failed.");
    } finally {
      setBulkUpdating(false);
    }
  };

  const handleProductSaved = () => {
    setFormOpen(false);
    setSelectedProduct(null);
    showToast(isEditing ? "Product updated." : "Product created.", "success");
    loadProducts(); // Refresh list
  };

  const handleCancel = () => {
    setFormOpen(false);
    setSelectedProduct(null);
  };

  return (
    <div className="admin-page">
      <div className="page-header">
        <span className="eyebrow">Products</span>
        <h1>Product Management</h1>
        <p>Create, edit, and manage pharmacy products with inventory controls.</p>
      </div>

      <div className="resource-toolbar">
        <div className="search-field">
          <Search size={17} />
          <input
            value={searchQuery}
            onChange={handleSearchChange}
            placeholder="Search products by name, brand, SKU..."
            aria-label="Search products by name, brand, or SKU"
          />
        </div>
        <button 
          className="button primary" 
          type="button" 
          onClick={handleCreateProduct}
        >
          <Plus size={16} /> New Product
        </button>
      </div>

      <div className="catalog-tool-grid">
        <form className="resource-card compact-tool" onSubmit={handleCsvImport}>
          <div>
            <span className="eyebrow"><UploadCloud size={14} /> CSV Import</span>
            <h2>Bulk product import</h2>
            <p>Use headers: name, sku, brand, price, stock, category, supplier, tags, keywords.</p>
          </div>
          <div className="csv-import-actions">
            <label className="button ghost small csv-file-picker">
              <FileSpreadsheet size={15} /> Choose CSV
              <input className="visually-hidden" type="file" accept=".csv,text/csv" onChange={handleCsvFile} />
            </label>
            <span>{csvFileName || "Paste CSV text or choose a file"}</span>
          </div>
          <textarea aria-label="Product CSV data" value={csvText} onChange={(event) => setCsvText(event.target.value)} spellCheck="false" />
          {csvPreview.rows.length > 0 && (
            <div className="csv-preview">
              <strong>Preview: {csvPreview.rows.length} row{csvPreview.rows.length === 1 ? "" : "s"} ready</strong>
              <div className="csv-preview-scroll">
                <table>
                  <thead>
                    <tr>{csvPreview.headers.slice(0, 6).map((header) => <th key={header}>{header}</th>)}</tr>
                  </thead>
                  <tbody>
                    {csvPreview.rows.slice(0, 4).map((row, index) => (
                      <tr key={index}>
                        {csvPreview.headers.slice(0, 6).map((header) => <td key={header}>{row[header] || "-"}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <button className="button ghost" type="submit" disabled={csvImporting || csvPreview.rows.length === 0}>
            {csvImporting ? "Importing..." : "Import CSV"}
          </button>
        </form>

        <form className="resource-card compact-tool" onSubmit={handleBulkPriceUpdate}>
          <div>
            <span className="eyebrow"><Percent size={14} /> Price Tool</span>
            <h2>Bulk price update</h2>
            <p>Filter by brand to update a group, or leave blank for a full catalog operation.</p>
          </div>
          <div className="form-grid compact">
            <label>Mode
              <select value={bulkPriceForm.mode} onChange={(event) => setBulkPriceForm({ ...bulkPriceForm, mode: event.target.value })}>
                <option value="percentage">Percentage</option>
                <option value="fixed">Fixed price</option>
              </select>
            </label>
            <label>Value
              <input type="number" value={bulkPriceForm.value} onChange={(event) => setBulkPriceForm({ ...bulkPriceForm, value: event.target.value })} placeholder={bulkPriceForm.mode === "percentage" ? "10 or -5" : "1500"} />
            </label>
            <label className="wide">Brand filter
              <input value={bulkPriceForm.brand} onChange={(event) => setBulkPriceForm({ ...bulkPriceForm, brand: event.target.value })} placeholder="Optional exact brand" />
            </label>
          </div>
          <button className="button ghost" type="submit" disabled={bulkUpdating}>
            {bulkUpdating ? "Updating..." : "Apply Price Update"}
          </button>
        </form>
      </div>
      {toolMessage && <div className="resource-card tool-message">{toolMessage}</div>}

      {formOpen && (
        <ProductForm
          product={selectedProduct}
          onSave={handleProductSaved}
          onCancel={handleCancel}
        />
      )}

      <div className="table-wrap">
        {loading ? (
          <TableSkeleton rows={5} />
        ) : (
          <table>
            <thead>
              <tr>
                <th>Product Image</th>
                <th>Product Name</th>
                <th>Category</th>
                <th>Price</th>
                <th>Stock Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {products.length === 0 ? (
                <tr>
                  <td colSpan="6" className="empty-state">
                    No products found. Try creating a new product or adjusting search filters.
                  </td>
                </tr>
              ) : (
                products.map((product) => (
                  <tr key={product._id}>
                    <td data-label="Product Image">
                      {product.images && product.images.length > 0 ? (
                        <img 
                          src={product.images[0].url} 
                          alt={product.name} 
                          className="product-list-image"
                        />
                      ) : (
                        <div className="placeholder-image">No Image</div>
                      )}
                    </td>
                    <td data-label="Product Name">
                      <div className="product-info">
                        <strong>{product.name}</strong>
                        {product.sku && <small>SKU: {product.sku}</small>}
                        {product.brand && <small>Brand: {product.brand}</small>}
                      </div>
                    </td>
                    <td data-label="Category">
                      {product.category ? (
                        <span>{product.category.name}</span>
                      ) : (
                        <span className="text-muted">Uncategorized</span>
                      )}
                    </td>
                    <td data-label="Price">
                      {product.compareAtPrice ? (
                        <>
                          <span className="price-current">{formatCurrency(product.price)}</span>
                          <span className="price-original">{formatCurrency(product.compareAtPrice)}</span>
                        </>
                      ) : (
                        <span>{formatCurrency(product.price)}</span>
                      )}
                      {product.discountBadge && (
                        <span className="discount-badge">{product.discountBadge}</span>
                      )}
                    </td>
                    <td data-label="Stock Status">
                      <span className={`status-chip ${product.stockStatus?.toLowerCase().replace(/\s+/g, "-")}`}>
                        {product.stockStatus}
                      </span>
                      {product.lowStockThreshold !== undefined && (
                        <div className="stock-details">
                          <small>{product.stockQuantity} / {product.lowStockThreshold}</small>
                        </div>
                      )}
                    </td>
                    <td data-label="Actions">
                      <div className="action-buttons">
                        <button 
                          className="button ghost small" 
                          onClick={() => handleEditProduct(product)}
                        >
                          Edit
                        </button>
                        <button className="button ghost small" onClick={() => handleDuplicateProduct(product)}>
                          <Copy size={13} /> Duplicate
                        </button>
                        {deletingId === product._id ? (
                          <button className="button ghost small" disabled>
                            Deleting...
                          </button>
                        ) : deleteConfirmId === product._id ? (
                          <>
                            <button className="button ghost small" onClick={() => setDeleteConfirmId(null)}>
                              Cancel
                            </button>
                            <button className="button ghost small danger" onClick={() => handleDeleteProduct(product._id)}>
                              Confirm
                            </button>
                          </>
                        ) : (
                          <button 
                            className="button ghost small danger" 
                            onClick={() => setDeleteConfirmId(product._id)}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function parseCsvPreview(csv) {
  const lines = String(csv || "").split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) return { headers: [], rows: [] };
  const headers = splitCsvLine(lines[0]).map((header) => header.trim()).filter(Boolean);
  if (!headers.length) return { headers: [], rows: [] };
  return {
    headers,
    rows: lines.slice(1).map((line) => {
      const values = splitCsvLine(line);
      return headers.reduce((row, header, index) => {
        row[header] = values[index]?.trim() || "";
        return row;
      }, {});
    })
  };
}

function splitCsvLine(line) {
  const values = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"' && line[index + 1] === '"') {
      current += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      values.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  values.push(current);
  return values;
}
