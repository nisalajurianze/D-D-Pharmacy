import { useState, useEffect, useCallback } from "react";
import { api } from "../lib/api.js";
import { formatCurrency } from "../lib/formatters.js";
import { useToast } from "../components/ToastProvider.jsx";

function orderItemKey(productId, variantId) {
  return `${productId}:${variantId || ""}`;
}

export function ManualOrderPage() {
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
    if (!linkedPrescriptionId) return;
    api(`/prescriptions/${linkedPrescriptionId}`)
      .then((rx) => {
        if (!rx) return;
        setFormData((current) => ({
          ...current,
          customerId: rx.owner?._id || rx.owner || current.customerId,
          customerName: rx.customerName || rx.owner?.name || current.customerName,
          customerSearch: rx.customerName || rx.owner?.name || current.customerSearch,
          customerEmail: rx.owner?.email || current.customerEmail,
          customerPhone: rx.phone || rx.owner?.phone || current.customerPhone,
          deliveryAddress: rx.address || current.deliveryAddress,
          fulfillmentMethod: rx.preference === "Store Pickup" ? "Store Pickup" : "Delivery",
          adminNotes: `Created from prescription #${rx.prescriptionReference || linkedPrescriptionId.slice(-6)}.${rx.message ? ` Customer note: ${rx.message}` : ""}`
        }));

        if (rx.ocrAssist?.suggestedMatches?.length > 0) {
          const suggestedItems = rx.ocrAssist.suggestedMatches
            .filter((m) => m.product && typeof m.product === "object")
            .map((m) => ({
              product: m.product,
              selectedVariant: m.product.variants?.[0] || null,
              quantity: 1
            }));
          if (suggestedItems.length > 0) {
            setOrderItems(suggestedItems);
          }
        }
      })
      .catch((err) => addToast?.(err.message || "Failed to prefill prescription details.", "error"));
  }, [linkedPrescriptionId, addToast]);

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

  const selectCustomer = useCallback((customer) => {
    setFormData((current) => ({
      ...current,
      customerId: customer._id,
      customerSearch: customer.name,
      customerName: customer.name || "",
      customerEmail: customer.email || "",
      customerPhone: customer.phone || ""
    }));
    setCustomerResults([]);
  }, []);

  const addProduct = useCallback((product) => {
    const selectedVariant = product.variants?.find((v) => v.stockStatus !== "Out of Stock") || product.variants?.[0] || null;
    const isOutOfStock = selectedVariant ? selectedVariant.stockStatus === "Out of Stock" : product.stockStatus === "Out of Stock";
    if (isOutOfStock) {
      addToast?.(`${product.name} is currently out of stock.`, "warning");
      return;
    }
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
  }, []);

  const updateItemQuantity = useCallback((key, quantity) => {
    setOrderItems((current) => current.map((item) => (
      orderItemKey(item.product._id, item.selectedVariant?._id) === key ? { ...item, quantity: Math.max(1, Number(quantity) || 1) } : item
    )));
  }, []);

  const updateItemVariant = useCallback((key, variantId) => {
    setOrderItems((current) => current.map((item) => (
      orderItemKey(item.product._id, item.selectedVariant?._id) === key
        ? { ...item, selectedVariant: item.product.variants?.find((variant) => variant._id === variantId) || null }
        : item
    )));
  }, []);

  const removeItem = useCallback((key) => {
    setOrderItems((current) => current.filter((item) => orderItemKey(item.product._id, item.selectedVariant?._id) !== key));
  }, []);

  const handleSubmit = useCallback(async (e) => {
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

      setFormData((prev) => ({ ...initialFormData, branch: prev.branch, prescriptionRequest: "" }));
      setOrderItems([]);
      setProductSearch("");

      addToast?.("Manual order created successfully!", "success");
    } catch (err) {
      console.error("Failed to create manual order:", err);
      addToast?.(err.message || "Failed to create manual order. Please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  }, [submitting, formData, orderItems, addToast, initialFormData]);

  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">manual-orders</span>
        <h1>Manual Order Creation</h1>
        <p>Create admin orders linked to customers or prescriptions.</p>
      </div>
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
                    <b>{formatCurrency(product.price)}</b>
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
                  <span>{formatCurrency((price * item.quantity))}</span>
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
    </section>
  );
}
