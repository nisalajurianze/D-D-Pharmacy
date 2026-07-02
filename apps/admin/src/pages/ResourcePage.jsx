import { ResourceTable } from "../components/ResourceTable.jsx";
import { InventoryPage } from "./InventoryPage.jsx";
import { PaymentSettings } from "./PaymentSettings.jsx";
import { PrescriptionList } from "./PrescriptionList.jsx";
import { api, API_BASE_URL } from "../lib/api.js";
import { useState, useEffect } from "react";
import { X } from "lucide-react";
import { useToast } from "../components/ToastProvider.jsx";

export function ResourcePage({ section }) {
  if (section.key === "inventory") {
    return <InventoryPage />;
  }

  if (section.key === "payments") {
    return <PaymentSettings />;
  }

  if (section.key === "prescriptions") {
    return <PrescriptionList />;
  }

  if (section.key === "crm") {
    return <CrmPanel />;
  }

  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">{section.key}</span>
        <h1>{section.label}</h1>
        <p>{section.description}</p>
      </div>
      {section.key === "content" ? (
        <ContentCmsPanel section={section} />
      ) : section.key === "manual-orders" ? <ManualOrder /> : section.key === "exports" ? <BackupExportView /> : section.key.includes("settings") || section.key === "loyalty" || section.key === "upload-policy" || section.key === "footer" ? <SettingsPanel section={section} /> : <ResourceTable section={section} />}
    </section>
  );
}

function CrmPanel() {
  const { addToast } = useToast() || {};
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const [form, setForm] = useState({
    segment: "New",
    title: "Premium Pharmacy update",
    message: "A new pharmacy promotion is available for you.",
    link: "/shop"
  });

  async function refreshSegments() {
    setRefreshing(true);
    try {
      const data = await api("/admin/crm/segments/recalculate", { method: "POST", body: "{}" });
      addToast?.(`${data.updatedCustomers} customer segments refreshed.`, "success");
    } catch (error) {
      addToast?.(error.message || "Unable to refresh CRM segments.", "error");
    } finally {
      setRefreshing(false);
    }
  }

  async function sendCampaign(event) {
    event.preventDefault();
    setSending(true);
    try {
      const data = await api("/admin/crm/segments/notify", { method: "POST", body: JSON.stringify(form) });
      addToast?.(`Promotion sent to ${data.recipients} ${data.segment} customers.`, "success");
    } catch (error) {
      addToast?.(error.message || "Unable to send CRM campaign.", "error");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="settings-stack">
      <article className="resource-card">
        <span className="eyebrow">Lifecycle segments</span>
        <h2>Customer relationship workspace</h2>
        <p>Refresh customer groups from completed-order history, then send opted-in promotional updates to one segment.</p>
        <button className="button ghost" type="button" onClick={refreshSegments} disabled={refreshing}>
          {refreshing ? "Refreshing..." : "Refresh segments"}
        </button>
      </article>
      <form className="resource-card form-grid" onSubmit={sendCampaign}>
        <label>Segment
          <select value={form.segment} onChange={(event) => setForm({ ...form, segment: event.target.value })}>
            {["New", "VIP", "High Value", "At Risk", "Regular"].map((segment) => <option key={segment}>{segment}</option>)}
          </select>
        </label>
        <label>Store link<input value={form.link} onChange={(event) => setForm({ ...form, link: event.target.value })} /></label>
        <label className="wide">Title<input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required /></label>
        <label className="wide">Message<textarea value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} required /></label>
        <button className="button primary wide" type="submit" disabled={sending}>{sending ? "Sending..." : "Send targeted promotion"}</button>
      </form>
    </div>
  );
}

function ContentCmsPanel({ section }) {
  return (
    <div className="settings-stack">
      <HeroContentEditor />
      <ResourceTable section={section} />
    </div>
  );
}

function HeroContentEditor() {
  const [heroId, setHeroId] = useState("");
  const [products, setProducts] = useState([]);
  const [productSearch, setProductSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({
    title: "",
    subtitle: "",
    ctaText: "Upload Prescription",
    ctaLink: "/prescription",
    foregroundProduct: "",
    foregroundImageUrl: "",
    foregroundImageAlt: "",
    foregroundLink: "",
    status: "Active"
  });

  useEffect(() => {
    api("/admin/content?type=home_hero&limit=1")
      .then((data) => {
        const hero = data.docs?.[0];
        if (!hero) return;
        const productId = typeof hero.foregroundProduct === "object" ? hero.foregroundProduct?._id : hero.foregroundProduct;
        setHeroId(hero._id);
        setForm({
          title: hero.title || "",
          subtitle: hero.subtitle || "",
          ctaText: hero.cta?.text || "Upload Prescription",
          ctaLink: hero.cta?.link || "/prescription",
          foregroundProduct: productId || "",
          foregroundImageUrl: hero.foregroundImage?.url || hero.data?.foregroundImage?.url || "",
          foregroundImageAlt: hero.foregroundImage?.alt || hero.data?.foregroundImage?.alt || "",
          foregroundLink: hero.foregroundLink || hero.data?.foregroundLink || "",
          status: hero.status || "Active"
        });
        if (hero.foregroundProduct && typeof hero.foregroundProduct === "object") {
          setProducts([hero.foregroundProduct]);
        }
      })
      .catch(() => setMessage("Could not load home hero content."));
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      api(`/admin/products?search=${encodeURIComponent(productSearch)}&limit=12`)
        .then((data) => setProducts(data.docs || []))
        .catch(() => {});
    }, 260);
    return () => window.clearTimeout(id);
  }, [productSearch]);

  const selectedProduct = products.find((product) => product._id === form.foregroundProduct);
  const selectedProductLink = selectedProduct?.slug ? `/products/${selectedProduct.slug}` : "";

  const update = (field, value) => setForm((current) => ({ ...current, [field]: value }));

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSaving(true);
    setMessage("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("purpose", "banner_image");
      formData.append("access", "public");

      const responseData = await api("/uploads", {
        method: "POST",
        body: formData
      });
      
      const url = responseData.url;
      update("foregroundImageUrl", url);
      setMessage("Hero image uploaded to Cloudinary successfully.");
    } catch (err) {
      console.error(err);
      setMessage(err.message || "Failed to upload image.");
    } finally {
      setSaving(false);
    }
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    const payload = {
      key: "home-hero",
      type: "home_hero",
      title: form.title,
      subtitle: form.subtitle,
      cta: { text: form.ctaText, link: form.ctaLink },
      foregroundProduct: form.foregroundProduct || null,
      foregroundImage: {
        url: form.foregroundImageUrl || selectedProduct?.images?.[0]?.url || "",
        alt: form.foregroundImageAlt || selectedProduct?.name || "Featured pharmacy product"
      },
      foregroundLink: form.foregroundLink || selectedProductLink || "/shop",
      status: form.status,
      displayOrder: 1
    };

    try {
      const saved = heroId
        ? await api(`/admin/content/${heroId}`, { method: "PATCH", body: JSON.stringify(payload) })
        : await api("/admin/content", { method: "POST", body: JSON.stringify(payload) });
      setHeroId(saved._id);
      setMessage("Home hero product saved. Storefront updates from API content.");
    } catch (error) {
      setMessage(error.message || "Failed to save home hero product.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="resource-card form-grid" onSubmit={save}>
      <div className="wide">
        <span className="eyebrow">Homepage Hero</span>
        <h2>Featured product image and link</h2>
        <p>Choose the product shown in the store hero. Customers can click the image to open that product page.</p>
      </div>
      <label>Hero title
        <input value={form.title} onChange={(e) => update("title", e.target.value)} />
      </label>
      <label>Hero subtitle
        <input value={form.subtitle} onChange={(e) => update("subtitle", e.target.value)} />
      </label>
      <label>CTA text
        <input value={form.ctaText} onChange={(e) => update("ctaText", e.target.value)} />
      </label>
      <label>CTA link
        <input value={form.ctaLink} onChange={(e) => update("ctaLink", e.target.value)} />
      </label>
      <label>Search hero product
        <input value={productSearch} onChange={(e) => setProductSearch(e.target.value)} placeholder="Search products by name, SKU, brand..." />
      </label>
      <label>Selected hero product
        <select value={form.foregroundProduct} onChange={(e) => update("foregroundProduct", e.target.value)}>
          <option value="">No product selected</option>
          {products.map((product) => (
            <option key={product._id} value={product._id}>{product.name}</option>
          ))}
        </select>
      </label>

      <div className="wide image-upload-area" style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '20px', alignItems: 'center' }}>
        <div>
          <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '8px' }}>Hero Image Upload</label>
          <div className="image-upload-instructions">
            <p style={{ margin: 0 }}>Select or drag a transparent/clean product photo for the homepage hero section.</p>
            <input 
              type="file" 
              accept="image/*" 
              className="file-input" 
              style={{ display: 'block', marginTop: '10px' }} 
              onChange={handleUpload} 
              disabled={saving}
            />
          </div>
        </div>
        <div>
          {form.foregroundImageUrl ? (
            <div className="image-preview-grid">
              <div className="image-preview-item" style={{ position: 'relative' }}>
                <img src={form.foregroundImageUrl} alt="Preview" />
                <div className="image-overlay">
                  <button 
                    type="button" 
                    className="image-remove-btn" 
                    onClick={() => update("foregroundImageUrl", "")}
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="empty-preview" style={{ width: '112px', height: '112px', display: 'grid', placeItems: 'center', border: '1px dashed var(--line)', borderRadius: '15px', color: 'var(--muted)', fontSize: '0.8rem' }}>
              No image
            </div>
          )}
        </div>
      </div>

      <label className="wide">Override image URL
        <input value={form.foregroundImageUrl} onChange={(e) => update("foregroundImageUrl", e.target.value)} placeholder="Optional Cloudinary/product image URL" />
      </label>
      <label>Image alt text
        <input value={form.foregroundImageAlt} onChange={(e) => update("foregroundImageAlt", e.target.value)} />
      </label>
      <label>Override click link
        <input value={form.foregroundLink} onChange={(e) => update("foregroundLink", e.target.value)} placeholder={selectedProductLink || "/shop"} />
      </label>
      <label>Status
        <select value={form.status} onChange={(e) => update("status", e.target.value)}>
          <option>Active</option>
          <option>Draft</option>
          <option>Hidden</option>
        </select>
      </label>
      {message && <p className="wide" style={{ fontWeight: 800, color: 'var(--accent)' }}>{message}</p>}
      <button className="button primary wide" type="submit" disabled={saving}>
        {saving ? "Saving..." : "Save hero product"}
      </button>
    </form>
  );
}

function orderItemKey(productId, variantId) {
  return `${productId}:${variantId || ""}`;
}

function ManualOrder() {
  const { addToast } = useToast() || {};
  const linkedPrescriptionId = new URLSearchParams(window.location.search).get("prescriptionRequest") || "";
  const initialFormData = {
    customerId: "",
    customerSearch: "",
    customerName: "",
    customerEmail: "",
    customerPhone: "",
    branch: "",
    fulfillmentMethod: "Delivery",
    deliveryAddress: "",
    deliveryCity: "",
    deliveryArea: "",
    status: "Under Review",
    paymentMethod: "Bank Transfer",
    adminNotes: "",
    prescriptionRequest: linkedPrescriptionId,
  };

  const [formData, setFormData] = useState(initialFormData);
  const [customerResults, setCustomerResults] = useState([]);
  const [productSearch, setProductSearch] = useState("");
  const [productResults, setProductResults] = useState([]);
  const [orderItems, setOrderItems] = useState([]);
  const [branches, setBranches] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api("/branches")
      .then((data) => {
        const activeBranches = Array.isArray(data) ? data : [];
        setBranches(activeBranches);
        const preferred = activeBranches.find((branch) => branch.isDefault) || activeBranches[0];
        if (preferred?._id) setFormData((current) => ({ ...current, branch: current.branch || preferred._id }));
      })
      .catch(() => setBranches([]));
  }, []);

  useEffect(() => {
    const query = formData.customerSearch.trim();
    if (formData.customerId && query === formData.customerName) {
      setCustomerResults([]);
      return undefined;
    }
    if (query.length < 2) {
      setCustomerResults([]);
      return undefined;
    }

    const id = window.setTimeout(() => {
      api(`/admin/users?role=Customer&search=${encodeURIComponent(query)}&limit=8`)
        .then((data) => setCustomerResults(data.docs || []))
        .catch(() => setCustomerResults([]));
    }, 260);

    return () => window.clearTimeout(id);
  }, [formData.customerSearch]);

  useEffect(() => {
    const query = productSearch.trim();
    if (query.length < 2) {
      setProductResults([]);
      return undefined;
    }

    const id = window.setTimeout(() => {
      api(`/admin/products?search=${encodeURIComponent(query)}&limit=8`)
        .then((data) => setProductResults(data.docs || []))
        .catch(() => setProductResults([]));
    }, 260);

    return () => window.clearTimeout(id);
  }, [productSearch]);

  const selectCustomer = (customer) => {
    setFormData((current) => ({
      ...current,
      customerId: customer._id,
      customerSearch: customer.name,
      customerName: customer.name || "",
      customerEmail: customer.email || "",
      customerPhone: customer.phone || ""
    }));
    setCustomerResults([]);
  };

  const addProduct = (product) => {
    const selectedVariant = product.variants?.[0] || null;
    const key = orderItemKey(product._id, selectedVariant?._id);
    setOrderItems((current) => {
      const existing = current.find((item) => orderItemKey(item.product._id, item.selectedVariant?._id) === key);
      if (existing) {
        return current.map((item) => (
          orderItemKey(item.product._id, item.selectedVariant?._id) === key ? { ...item, quantity: item.quantity + 1 } : item
        ));
      }
      return [...current, { product, selectedVariant, quantity: 1 }];
    });
    setProductSearch("");
    setProductResults([]);
  };

  const updateItemQuantity = (key, quantity) => {
    setOrderItems((current) => current.map((item) => (
      orderItemKey(item.product._id, item.selectedVariant?._id) === key ? { ...item, quantity: Math.max(1, Number(quantity) || 1) } : item
    )));
  };

  const updateItemVariant = (key, variantId) => {
    setOrderItems((current) => current.map((item) => (
      orderItemKey(item.product._id, item.selectedVariant?._id) === key
        ? { ...item, selectedVariant: item.product.variants?.find((variant) => variant._id === variantId) || null }
        : item
    )));
  };

  const removeItem = (key) => {
    setOrderItems((current) => current.filter((item) => orderItemKey(item.product._id, item.selectedVariant?._id) !== key));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!formData.customerId && (!formData.customerName.trim() || !formData.customerPhone.trim())) {
      addToast?.("Add an existing customer or enter customer name and phone.", "error");
      return;
    }
    if (orderItems.length === 0) {
      addToast?.("Add at least one product to create a manual order.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const orderPayload = {
        customer: formData.customerId || undefined,
        customerName: formData.customerName,
        customerEmail: formData.customerEmail,
        customerPhone: formData.customerPhone,
        fulfillmentMethod: formData.fulfillmentMethod,
        paymentMethod: formData.paymentMethod,
        branch: formData.branch || undefined,
        status: formData.status,
        customerNotes: formData.adminNotes,
        prescriptionRequest: formData.prescriptionRequest || undefined,
        delivery: formData.fulfillmentMethod === "Delivery"
          ? {
              address: formData.deliveryAddress,
              city: formData.deliveryCity,
              area: formData.deliveryArea
            }
          : undefined,
        items: orderItems.map((item) => ({
          product: item.product._id,
          variantId: item.selectedVariant?._id,
          quantity: item.quantity
        }))
      };

      await api("/orders/manual", {
        method: "POST",
        body: JSON.stringify(orderPayload)
      });

      setFormData(initialFormData);
      setOrderItems([]);
      setProductSearch("");

      addToast?.("Manual order created successfully!", "success");
    } catch (err) {
      console.error("Failed to create manual order:", err);
      addToast?.(err.message || "Failed to create manual order. Please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="resource-card" onSubmit={handleSubmit}>
      <div className="form-grid">
        <div className="wide" style={{ position: "relative" }}>
          <label>Customer search<input
            value={formData.customerSearch}
            onChange={(e) => setFormData({ ...formData, customerId: "", customerSearch: e.target.value })}
            placeholder="Search existing customer or enter details"
          /></label>
          {customerResults.length > 0 && (
            <div className="search-panel" style={{ position: "absolute", zIndex: 20, left: 0, right: 0 }}>
              {customerResults.map((customer) => (
                <button key={customer._id} type="button" className="search-result" onClick={() => selectCustomer(customer)}>
                  <span>
                    <strong>{customer.name}</strong>
                    <small>{customer.email || customer.phone || "Customer account"}</small>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div>
          <label>Customer name<input
            value={formData.customerName}
            onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
            placeholder="Full name"
          /></label>
        </div>
        <div>
          <label>Customer email<input
            value={formData.customerEmail}
            onChange={(e) => setFormData({ ...formData, customerEmail: e.target.value })}
            placeholder="Email address"
          /></label>
        </div>
        <div>
          <label>Customer phone<input
            value={formData.customerPhone}
            onChange={(e) => setFormData({ ...formData, customerPhone: e.target.value })}
            placeholder="Phone number"
          /></label>
        </div>
        <div>
          <label>Branch<select
            value={formData.branch}
            onChange={(e) => setFormData({ ...formData, branch: e.target.value })}
          >
            <option value="">Global stock / no branch</option>
            {branches.map((branch) => <option key={branch._id} value={branch._id}>{branch.name}</option>)}
          </select></label>
        </div>
        <div>
          <label>Fulfillment<select
            value={formData.fulfillmentMethod}
            onChange={(e) => setFormData({ ...formData, fulfillmentMethod: e.target.value })}
          >
            <option value="Delivery">Delivery</option>
            <option value="Store Pickup">Store Pickup</option>
          </select></label>
        </div>
        <div>
          <label>Status<select
            value={formData.status}
            onChange={(e) => setFormData({ ...formData, status: e.target.value })}
          >
            <option value="Under Review">Under Review</option>
            <option value="Pending">Pending</option>
            <option value="Confirmed">Confirmed</option>
          </select></label>
        </div>
        {formData.fulfillmentMethod === "Delivery" && (
          <>
            <div className="wide">
              <label>Delivery address<textarea
                required
                value={formData.deliveryAddress}
                onChange={(e) => setFormData({ ...formData, deliveryAddress: e.target.value })}
                placeholder="Full delivery address"
              /></label>
            </div>
            <div>
              <label>Delivery city<input
                value={formData.deliveryCity}
                onChange={(e) => setFormData({ ...formData, deliveryCity: e.target.value })}
              /></label>
            </div>
            <div>
              <label>Delivery area<input
                value={formData.deliveryArea}
                onChange={(e) => setFormData({ ...formData, deliveryArea: e.target.value })}
              /></label>
            </div>
          </>
        )}
        <div>
          <label>Payment method<select
            value={formData.paymentMethod}
            onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
          >
            <option value="Bank Transfer">Bank Transfer</option>
            <option value="Store Pickup">Pay at Pickup</option>
            <option value="Cash">Cash</option>
          </select></label>
        </div>
        <div className="wide" style={{ position: "relative" }}>
          <label>Product search<input
            value={productSearch}
            onChange={(e) => setProductSearch(e.target.value)}
            placeholder="Search product by name, SKU, or brand"
          /></label>
          {productResults.length > 0 && (
            <div className="search-panel" style={{ position: "absolute", zIndex: 20, left: 0, right: 0 }}>
              {productResults.map((product) => (
                <button key={product._id} type="button" className="search-result" onClick={() => addProduct(product)}>
                  {product.images?.[0]?.url && <img src={product.images[0].url} alt="" />}
                  <span>
                    <strong>{product.name}</strong>
                    <small>{product.sku || product.category?.name || "Product"} - {product.stockStatus}</small>
                  </span>
                  <b>Rs. {product.price?.toLocaleString()}</b>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="wide">
          <div className="resource-table">
            <div className="table-header">
              <span>Product</span>
              <span>Quantity</span>
              <span>Total</span>
              <span />
            </div>
            {orderItems.length === 0 ? (
              <div className="empty-state compact">No products selected yet.</div>
            ) : orderItems.map((item) => {
              const key = orderItemKey(item.product._id, item.selectedVariant?._id);
              const price = item.selectedVariant?.price ?? item.product.price;
              return (
              <div className="table-row" key={key}>
                <span>
                  {item.product.name}
                  {item.product.variants?.length > 0 && (
                    <select value={item.selectedVariant?._id || ""} onChange={(e) => updateItemVariant(key, e.target.value)}>
                      {item.product.variants.map((variant) => <option key={variant._id} value={variant._id}>{variant.label}</option>)}
                    </select>
                  )}
                </span>
                <input
                  type="number"
                  min="1"
                  value={item.quantity}
                  onChange={(e) => updateItemQuantity(key, e.target.value)}
                  style={{ maxWidth: "90px" }}
                />
                <span>Rs. {(price * item.quantity).toLocaleString()}</span>
                <button type="button" className="button ghost" onClick={() => removeItem(key)}>Remove</button>
              </div>
            );})}
          </div>
        </div>
        <div>
          <label>Prescription Request (optional)<input
            value={formData.prescriptionRequest}
            onChange={(e) => setFormData({ ...formData, prescriptionRequest: e.target.value })}
            placeholder="Prescription request ID to link"
          /></label>
        </div>
        <div className="wide">
          <label>Internal admin notes<textarea
            value={formData.adminNotes}
            onChange={(e) => setFormData({ ...formData, adminNotes: e.target.value })}
            placeholder="Admin-only notes"
          /></label>
        </div>
      </div>
      <div className="form-actions">
        <button
          type="button"
          onClick={() => {
            setFormData(initialFormData);
            setOrderItems([]);
            setProductSearch("");
          }}
          className="button ghost"
        >
          Clear
        </button>
        <button type="submit" className="button primary wide" disabled={submitting}>
          {submitting ? "Creating..." : "Create manual order"}
        </button>
      </div>
    </form>
  );
}

function BackupExportView() {
  const { addToast } = useToast() || {};
  const [loadingType, setLoadingType] = useState("");
  const exports = [
    { label: "Orders CSV", type: "orders" },
    { label: "Products CSV", type: "products" },
    { label: "Customers CSV", type: "customers" },
    { label: "Supplier CSV", type: "suppliers" },
    { label: "Coupon reports", type: "coupons" }
  ];

  const downloadExport = async (type, label) => {
    setLoadingType(type);
    try {
      const response = await fetch(`${API_BASE_URL}/admin/exports/${type}`, {
        credentials: "include"
      });
      if (!response.ok) throw new Error(`Failed to export ${label}`);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${type}-${Date.now()}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      addToast?.(`${label} downloaded.`, "success");
    } catch (err) {
      addToast?.(err.message || "Failed to download export.", "error");
    } finally {
      setLoadingType("");
    }
  };

  return (
    <div className="export-grid">
      {exports.map((item) => (
        <article className="metric-card" key={item.type}>
          <span>{item.label}</span>
          <button
            className="button ghost"
            type="button"
            disabled={loadingType === item.type}
            onClick={() => downloadExport(item.type, item.label)}
          >
            {loadingType === item.type ? "Exporting..." : "Export"}
          </button>
        </article>
      ))}
    </div>
  );
}

function formatTextareaValue(value) {
  if (Array.isArray(value) || (value && typeof value === "object")) {
    return JSON.stringify(value, null, 2);
  }
  return value || "";
}

function SettingsPanel({ section }) {
  const [settings, setSettings] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  // Map section keys to their respective settings models and fetch functions
  const sectionToModelMap = {
    "branch-settings": "branch",
    "advanced-settings": "branch",
    "footer": "branch",
    "delivery-settings": "delivery",
    "loyalty": "loyalty",
    "upload-policy": "uploadPolicy"
  };

  // Load settings on mount
  useEffect(() => {
    const routeKey = sectionToModelMap[section.key];
    if (!routeKey) {
      setLoading(false);
      return;
    }

    api(`/admin/settings/${routeKey}`)
      .then((data) => {
        let loadedSettings = { ...data };
        if (loadedSettings.socialLinks && typeof loadedSettings.socialLinks === 'string') {
          try {
            loadedSettings.socialLinks = JSON.parse(loadedSettings.socialLinks);
          } catch (e) {
            loadedSettings.socialLinks = {};
          }
        }
        setSettings(loadedSettings || {});
        setError(null);
      })
      .catch(() => setError("Failed to load settings"))
      .finally(() => setLoading(false));
  }, [section.key]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const routeKey = sectionToModelMap[section.key];
    if (!routeKey) return;

    setLoading(true);
    setError(null);
    setSuccess(false);

    // Prepare data based on section type
    let updateData = { ...settings };
    
    // Handle special cases for nested objects
    if (["branch-settings", "advanced-settings", "footer"].includes(section.key)) {
      // Flatten nested objects for BranchSetting
      if (settings.logo && typeof settings.logo === 'string') {
        // Handle logo URL if stored as string
        updateData.logo = { url: settings.logo };
      } else if (settings.logo && typeof settings.logo === 'object' && settings.logo !== null) {
        // Already an object
        updateData.logo = settings.logo;
      }
      if (settings.socialLinks && typeof settings.socialLinks === 'string') {
        try {
          updateData.socialLinks = JSON.parse(settings.socialLinks);
        } catch (e) {
          // Keep as is if not JSON
          updateData.socialLinks = settings.socialLinks;
        }
      } else if (settings.socialLinks && typeof settings.socialLinks === 'object' && settings.socialLinks !== null) {
        // Already an object
        updateData.socialLinks = settings.socialLinks;
      }
      if (settings.openingHours && typeof settings.openingHours === 'string') {
        try {
          updateData.openingHours = JSON.parse(settings.openingHours);
        } catch (e) {
          // Keep as is if not JSON
          updateData.openingHours = settings.openingHours;
        }
      } else if (settings.openingHours && typeof settings.openingHours === 'object' && settings.openingHours !== null) {
        // Already an object
        updateData.openingHours = settings.openingHours;
      }
    }
    try {
      for (const [path, label] of [
        ["openingHours", "Opening hours"],
        ["areas", "Delivery areas"],
        ["allowedMimeTypes", "Allowed MIME types"],
        ["privateUploadPurposes", "Private upload purposes"],
        ["footerShopLinks", "Footer shop links"],
        ["footerSupportLinks", "Footer support links"],
        ["footerPolicyLinks", "Footer policy links"]
      ]) {
        const value = getNestedValue(updateData, path);
        if (typeof value !== "string") continue;
        updateData = setNestedValue(updateData, path, value.trim() ? JSON.parse(value) : []);
      }
    } catch (jsonError) {
      setError(`Invalid JSON: ${jsonError.message}`);
      setLoading(false);
      return;
    }

    api(`/admin/settings/${routeKey}`, {
      method: "PUT",
      body: JSON.stringify(updateData)
    })
      .then((data) => {
        let loadedSettings = { ...data };
        if (loadedSettings.socialLinks && typeof loadedSettings.socialLinks === 'string') {
          try {
            loadedSettings.socialLinks = JSON.parse(loadedSettings.socialLinks);
          } catch (e) {
            loadedSettings.socialLinks = {};
          }
        }
        setSettings(loadedSettings || {});
        setSuccess(true);
        setError(null);
      })
      .catch((err) => setError(err.message || "Failed to save settings"))
      .finally(() => setLoading(false));
  };

  if (loading) {
    return <div className="resource-card">Loading settings...</div>;
  }

  if (error) {
    return <div className="resource-card error">{error}</div>;
  }

  // Generate form fields based on section type
  let formFields = [];

  if (section.key === "branch-settings" || section.key === "advanced-settings") {
    formFields = [
      { label: "Store Name", name: "storeName", type: "text" },
      { label: "Branch Name", name: "branchName", type: "text" },
      { label: "Address", name: "address", type: "textarea" },
      { label: "Phone", name: "phone", type: "tel" },
      { label: "Email", name: "email", type: "email" },
      { label: "Map Link", name: "mapLink", type: "url" },
      { label: "Status", name: "status", type: "select", options: ["Open", "Closed", "Holiday"] },
      { label: "Logo URL", name: "logo.url", type: "text", placeholder: "Enter Cloudinary URL or leave empty to use default" },
      { label: "Facebook Link", name: "socialLinks.facebook", type: "url", placeholder: "https://facebook.com/..." },
      { label: "Instagram Link", name: "socialLinks.instagram", type: "url", placeholder: "https://instagram.com/..." },
      { label: "TikTok Link", name: "socialLinks.tiktok", type: "url", placeholder: "https://tiktok.com/@..." },
      { label: "YouTube Link", name: "socialLinks.youtube", type: "url", placeholder: "https://youtube.com/..." },
      { label: "WhatsApp Link", name: "socialLinks.whatsapp", type: "url", placeholder: "https://wa.me/..." },
      { label: "LinkedIn Link", name: "socialLinks.linkedin", type: "url", placeholder: "https://linkedin.com/company/..." },
      { label: "Opening Hours (JSON)", name: "openingHours", type: "textarea", placeholder: '[{"day": "Monday", "opensAt": "09:00", "closesAt": "18:00", "closed": false}, ...]' },
      { label: "Auto Reply Enabled", name: "autoReply.enabled", type: "checkbox" },
      { label: "Outside Hours Message", name: "autoReply.outsideHoursMessage", type: "textarea" },
      { label: "Medical Safety Message", name: "autoReply.medicalSafetyMessage", type: "textarea" },
      { label: "Bank Transfer Enabled", name: "paymentMethods.bankTransferEnabled", type: "checkbox" },
      { label: "Payment Gateway Enabled", name: "paymentMethods.paymentGatewayEnabled", type: "checkbox" },
      { label: "Store Pickup Payment Enabled", name: "paymentMethods.storePickupPaymentEnabled", type: "checkbox" },
      { label: "Bank Name", name: "paymentMethods.bankDetails.bankName", type: "text" },
      { label: "Account Name", name: "paymentMethods.bankDetails.accountName", type: "text" },
      { label: "Account Number", name: "paymentMethods.bankDetails.accountNumber", type: "text" },
      { label: "Branch", name: "paymentMethods.bankDetails.branch", type: "text" },
      { label: "Instructions", name: "paymentMethods.bankDetails.instructions", type: "textarea" },
      { label: "Delivery Enabled", name: "deliveryMethods.deliveryEnabled", type: "checkbox" },
      { label: "Store Pickup Enabled", name: "deliveryMethods.storePickupEnabled", type: "checkbox" },
      { label: "Email Notifications Enabled", name: "notificationSettings.emailEnabled", type: "checkbox" },
      { label: "In-App Notifications Enabled", name: "notificationSettings.inAppEnabled", type: "checkbox" }
    ];
  } else if (section.key === "footer") {
    formFields = [
      { label: "Footer Description", name: "footerDescription", type: "textarea" },
      { label: "Trust Tagline 1", name: "footerTagline1", type: "text" },
      { label: "Trust Tagline 2", name: "footerTagline2", type: "text" },
      { label: "Trust Tagline 3", name: "footerTagline3", type: "text" },
      { label: "Trust Tagline 4", name: "footerTagline4", type: "text" },
      { label: "Facebook Link", name: "socialLinks.facebook", type: "url", placeholder: "https://facebook.com/..." },
      { label: "Instagram Link", name: "socialLinks.instagram", type: "url", placeholder: "https://instagram.com/..." },
      { label: "TikTok Link", name: "socialLinks.tiktok", type: "url", placeholder: "https://tiktok.com/@..." },
      { label: "YouTube Link", name: "socialLinks.youtube", type: "url", placeholder: "https://youtube.com/..." },
      { label: "WhatsApp Link", name: "socialLinks.whatsapp", type: "url", placeholder: "https://wa.me/..." },
      { label: "LinkedIn Link", name: "socialLinks.linkedin", type: "url", placeholder: "https://linkedin.com/company/..." },
      { label: "Shop Links (JSON)", name: "footerShopLinks", type: "textarea", placeholder: '[{"label": "Products", "href": "/shop"}]' },
      { label: "Support Links (JSON)", name: "footerSupportLinks", type: "textarea", placeholder: '[{"label": "Contact", "href": "/contact"}]' },
      { label: "Policy Links (JSON)", name: "footerPolicyLinks", type: "textarea", placeholder: '[{"label": "Privacy Policy", "href": "/privacy"}]' }
    ];
  } else if (section.key === "delivery-settings") {
    formFields = [
      { label: "Fixed Delivery Fee", name: "fixedDeliveryFee", type: "number", min: 0 },
      { label: "Free Delivery Above (Amount)", name: "freeDeliveryAbove", type: "number", min: 0 },
      { label: "Store Pickup Available", name: "storePickupAvailable", type: "checkbox" },
      { label: "Delivery Areas (JSON)", name: "areas", type: "textarea", placeholder: '[{"name": "Colombo", "city": "Colombo", "fee": 500, "active": true}, ...]' }
    ];
  } else if (section.key === "loyalty") {
    formFields = [
      { label: "Loyalty Program Enabled", name: "enabled", type: "checkbox" },
      { label: "Earn Points Per Currency", name: "earnPointsPerCurrency", type: "number", min: 0, step: 0.01 },
      { label: "Currency Per Point", name: "currencyPerPoint", type: "number", min: 0 },
      { label: "Allow Redeem for Discount", name: "allowRedeemForDiscount", type: "checkbox" },
      { label: "Minimum Redeem Points", name: "minimumRedeemPoints", type: "number", min: 0 }
    ];
  } else if (section.key === "upload-policy") {
    formFields = [
      { label: "Max Upload Size (MB)", name: "maxUploadMb", type: "number", min: 1, max: 20 },
      { label: "Allowed MIME Types (JSON)", name: "allowedMimeTypes", type: "textarea", placeholder: '["image/jpeg", "image/png", "image/webp", "application/pdf"]' },
      { label: "Private Upload Purposes (JSON)", name: "privateUploadPurposes", type: "textarea", placeholder: '["prescription", "payment_receipt", "complaint_attachment", "chat_attachment", "review_photo"]' }
    ];
  }

  // Helper to get nested value
  const getNestedValue = (obj, path) => {
    return path.split('.').reduce((o, p) => (o && o[p] !== undefined) ? o[p] : undefined, obj);
  };

  // Helper to set nested value
  const setNestedValue = (obj, path, value) => {
    const next = { ...obj };
    const keys = path.split('.');
    const lastKey = keys.pop();
    let target = next;
    for (const key of keys) {
      if (target[key] === undefined || target[key] === null || typeof target[key] !== "object") target[key] = {};
      else target[key] = { ...target[key] };
      target = target[key];
    }
    target[lastKey] = value;
    return next;
  };

  return (
    <form className="resource-card form-grid" onSubmit={handleSubmit}>
      {formFields.map((field) => {
        const value = getNestedValue(settings, field.name);
        return (
          <div key={field.name} className="form-group">
            <label>{field.label}</label>
            {field.type === "select" ? (
              <select name={field.name} value={value || ""} onChange={(e) => setSettings((prev) => setNestedValue(prev, field.name, e.target.value))}>
                {field.options.map(option => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            ) : field.type === "checkbox" ? (
              <input 
                type="checkbox" 
                name={field.name} 
                checked={!!value} 
                onChange={(e) => setSettings((prev) => setNestedValue(prev, field.name, e.target.checked))} 
              />
            ) : field.type === "textarea" ? (
              <textarea 
                name={field.name} 
                value={formatTextareaValue(value)}
                onChange={(e) => setSettings((prev) => setNestedValue(prev, field.name, e.target.value))} 
              />
            ) : (
              <input 
                type={field.type} 
                name={field.name} 
                value={value || ""} 
                onChange={(e) => setSettings((prev) => setNestedValue(prev, field.name, e.target.value))} 
              />
            )}
          </div>
        );
      })}
      
      {success && <div className="success-message">Settings saved successfully!</div>}
      <button className="button primary wide" type="submit" disabled={loading}>
        {loading ? "Saving..." : "Save Settings"}
      </button>
    </form>
  );
}
