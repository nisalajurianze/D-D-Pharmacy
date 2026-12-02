import { useState, useEffect } from "react";
import { api } from "../lib/api.js";

const JSON_FIELDS = [
  "openingHours",
  "areas",
  "allowedMimeTypes",
  "privateUploadPurposes",
  "footerShopLinks",
  "footerSupportLinks",
  "footerPolicyLinks"
];

function StringListEditor({ name, items, updateItems }) {
  const [newValue, setNewValue] = useState("");

  const handleAddString = (e) => {
    e.preventDefault();
    if (!newValue.trim()) return;
    if (items.includes(newValue.trim())) {
      setNewValue("");
      return;
    }
    updateItems([...items, newValue.trim()]);
    setNewValue("");
  };

  const handleRemoveString = (val) => {
    updateItems(items.filter((item) => item !== val));
  };

  return (
    <div className="structured-json-editor" style={{ border: "1px solid var(--line)", borderRadius: "12px", padding: "16px", background: "var(--surface-2)" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "12px" }}>
        {items.map((item) => (
          <span
            key={item}
            style={{
              display: "inline-flex",
              alignItems: "center",
              background: "var(--accent-soft)",
              color: "var(--gold)",
              padding: "4px 10px",
              borderRadius: "20px",
              fontSize: "0.8rem",
              fontWeight: 700,
              border: "1px solid var(--gold-soft)"
            }}
          >
            {item}
            <button
              type="button"
              onClick={() => handleRemoveString(item)}
              style={{
                background: "transparent",
                border: "none",
                color: "var(--gold)",
                marginLeft: "6px",
                cursor: "pointer",
                fontSize: "0.85rem",
                padding: 0,
                fontWeight: 900
              }}
            >
              ×
            </button>
          </span>
        ))}
        {items.length === 0 && (
          <span style={{ fontSize: "0.8rem", color: "var(--muted)" }}>No items added yet.</span>
        )}
      </div>
      <div style={{ display: "flex", gap: "8px" }}>
        <input
          type="text"
          placeholder={name === "allowedMimeTypes" ? "e.g. image/png" : "e.g. prescription"}
          value={newValue}
          onChange={(e) => setNewValue(e.target.value)}
          style={{ flex: 1, padding: "8px 12px", borderRadius: "8px", border: "1px solid var(--line)", background: "var(--surface-1)", color: "var(--ink)", fontSize: "0.85rem" }}
        />
        <button
          type="button"
          onClick={handleAddString}
          className="button secondary"
          style={{ padding: "8px 16px", margin: 0, fontSize: "0.8rem", width: "auto" }}
        >
          Add
        </button>
      </div>
    </div>
  );
}

function JsonFieldEditor({ name, value, onChange, placeholder }) {
  let items = [];
  try {
    items = Array.isArray(value) ? value : (value ? (typeof value === "string" ? JSON.parse(value) : value) : []);
  } catch (e) {
    if (typeof value === "string") {
      return (
        <div>
          <span style={{ color: "var(--red)", fontSize: "0.8rem", display: "block", marginBottom: "4px" }}>
            Invalid JSON: Editing raw fallback
          </span>
          <textarea
            style={{ width: "100%", minHeight: "100px", fontFamily: "monospace" }}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
      );
    }
  }

  const updateItems = (newItems) => {
    onChange(newItems);
  };

  // 1. OPENING HOURS EDITOR
  if (name === "openingHours") {
    const daysOfWeek = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    const dayMap = new Map(items.map(item => [item.day, item]));
    const list = daysOfWeek.map(day => {
      return dayMap.get(day) || { day, opensAt: "09:00", closesAt: "18:00", closed: false };
    });

    const handleChange = (day, field, val) => {
      const newList = list.map(item => {
        if (item.day === day) {
          return { ...item, [field]: val };
        }
        return item;
      });
      updateItems(newList);
    };

    return (
      <div className="structured-json-editor" style={{ border: "1px solid var(--line)", borderRadius: "12px", padding: "16px", background: "var(--surface-2)" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ borderBottom: "1px solid var(--line)", textAlign: "left", fontSize: "0.8rem", color: "var(--muted)" }}>
              <th style={{ paddingBottom: "8px" }}>Day</th>
              <th style={{ paddingBottom: "8px" }}>Opens At</th>
              <th style={{ paddingBottom: "8px" }}>Closes At</th>
              <th style={{ paddingBottom: "8px", textAlign: "center" }}>Closed</th>
            </tr>
          </thead>
          <tbody>
            {list.map((item) => (
              <tr key={item.day} style={{ borderBottom: "1px solid var(--line)", fontSize: "0.85rem" }}>
                <td style={{ padding: "8px 0", fontWeight: 700 }}>{item.day}</td>
                <td style={{ padding: "8px 0" }}>
                  <input
                    type="time"
                    value={item.opensAt || "09:00"}
                    disabled={item.closed}
                    onChange={(e) => handleChange(item.day, "opensAt", e.target.value)}
                    style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid var(--line)", background: "var(--surface-1)", color: "var(--ink)" }}
                  />
                </td>
                <td style={{ padding: "8px 0" }}>
                  <input
                    type="time"
                    value={item.closesAt || "18:00"}
                    disabled={item.closed}
                    onChange={(e) => handleChange(item.day, "closesAt", e.target.value)}
                    style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid var(--line)", background: "var(--surface-1)", color: "var(--ink)" }}
                  />
                </td>
                <td style={{ padding: "8px 0", textAlign: "center" }}>
                  <input
                    type="checkbox"
                    checked={!!item.closed}
                    onChange={(e) => handleChange(item.day, "closed", e.target.checked)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  // 2. DELIVERY AREAS EDITOR
  if (name === "areas") {
    const handleAddArea = () => {
      updateItems([...items, { name: "", city: "", fee: 350, active: true }]);
    };

    const handleRemoveArea = (index) => {
      updateItems(items.filter((_, i) => i !== index));
    };

    const handleChangeArea = (index, field, val) => {
      updateItems(items.map((item, i) => i === index ? { ...item, [field]: val } : item));
    };

    return (
      <div className="structured-json-editor" style={{ border: "1px solid var(--line)", borderRadius: "12px", padding: "16px", background: "var(--surface-2)" }}>
        {items.length === 0 ? (
          <p style={{ fontSize: "0.8rem", color: "var(--muted)", margin: "0 0 12px 0" }}>No delivery areas configured.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: "12px" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--line)", textAlign: "left", fontSize: "0.8rem", color: "var(--muted)" }}>
                <th style={{ paddingBottom: "8px" }}>Zone Name</th>
                <th style={{ paddingBottom: "8px" }}>City/District</th>
                <th style={{ paddingBottom: "8px" }}>Delivery Fee (Rs.)</th>
                <th style={{ paddingBottom: "8px" }}>Active</th>
                <th style={{ paddingBottom: "8px", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, index) => (
                <tr key={index} style={{ borderBottom: "1px solid var(--line)", fontSize: "0.85rem" }}>
                  <td style={{ padding: "6px 0" }}>
                    <input
                      type="text"
                      placeholder="e.g. Zone A"
                      value={item.name || ""}
                      onChange={(e) => handleChangeArea(index, "name", e.target.value)}
                      style={{ width: "90%", padding: "6px", borderRadius: "6px", border: "1px solid var(--line)", background: "var(--surface-1)", color: "var(--ink)", minHeight: "36px" }}
                    />
                  </td>
                  <td style={{ padding: "6px 0" }}>
                    <input
                      type="text"
                      placeholder="e.g. Colombo"
                      value={item.city || ""}
                      onChange={(e) => handleChangeArea(index, "city", e.target.value)}
                      style={{ width: "90%", padding: "6px", borderRadius: "6px", border: "1px solid var(--line)", background: "var(--surface-1)", color: "var(--ink)", minHeight: "36px" }}
                    />
                  </td>
                  <td style={{ padding: "6px 0" }}>
                    <input
                      type="number"
                      min="0"
                      value={item.fee ?? 350}
                      onChange={(e) => handleChangeArea(index, "fee", Number(e.target.value))}
                      style={{ width: "80px", padding: "6px", borderRadius: "6px", border: "1px solid var(--line)", background: "var(--surface-1)", color: "var(--ink)", minHeight: "36px" }}
                    />
                  </td>
                  <td style={{ padding: "6px 0", textAlign: "center" }}>
                    <input
                      type="checkbox"
                      checked={!!item.active}
                      onChange={(e) => handleChangeArea(index, "active", e.target.checked)}
                    />
                  </td>
                  <td style={{ padding: "6px 0", textAlign: "right" }}>
                    <button
                      type="button"
                      onClick={() => handleRemoveArea(index)}
                      style={{ padding: "6px 10px", background: "var(--red-soft)", color: "var(--red)", border: "none", borderRadius: "6px", cursor: "pointer", fontSize: "0.75rem" }}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <button
          type="button"
          onClick={handleAddArea}
          className="button secondary"
          style={{ padding: "6px 12px", fontSize: "0.8rem", width: "auto" }}
        >
          + Add Delivery Area
        </button>
      </div>
    );
  }

  // 3. MIME TYPES & UPLOAD PURPOSES EDITOR (String lists)
  if (name === "allowedMimeTypes" || name === "privateUploadPurposes") {
    return <StringListEditor name={name} items={items} updateItems={updateItems} />;
  }

  // 4. NAVIGATION LINKS EDITOR (footerShopLinks, footerSupportLinks, footerPolicyLinks)
  if (name.startsWith("footer") && name.endsWith("Links")) {
    const handleAddLink = () => {
      updateItems([...items, { label: "", href: "/" }]);
    };

    const handleRemoveLink = (index) => {
      updateItems(items.filter((_, i) => i !== index));
    };

    const handleChangeLink = (index, field, val) => {
      updateItems(items.map((item, i) => i === index ? { ...item, [field]: val } : item));
    };

    return (
      <div className="structured-json-editor" style={{ border: "1px solid var(--line)", borderRadius: "12px", padding: "16px", background: "var(--surface-2)" }}>
        {items.length === 0 ? (
          <p style={{ fontSize: "0.8rem", color: "var(--muted)", margin: "0 0 12px 0" }}>No links configured.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "12px" }}>
            {items.map((item, index) => (
              <div key={index} style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <input
                  type="text"
                  placeholder="Link Label (e.g. About Us)"
                  value={item.label || ""}
                  onChange={(e) => handleChangeLink(index, "label", e.target.value)}
                  style={{ flex: 1, padding: "8px", borderRadius: "6px", border: "1px solid var(--line)", background: "var(--surface-1)", color: "var(--ink)", fontSize: "0.85rem", minHeight: "36px" }}
                />
                <input
                  type="text"
                  placeholder="URL Path (e.g. /about)"
                  value={item.href || ""}
                  onChange={(e) => handleChangeLink(index, "href", e.target.value)}
                  style={{ flex: 1.5, padding: "8px", borderRadius: "6px", border: "1px solid var(--line)", background: "var(--surface-1)", color: "var(--ink)", fontSize: "0.85rem", minHeight: "36px" }}
                />
                <button
                  type="button"
                  onClick={() => handleRemoveLink(index)}
                  style={{ padding: "8px 12px", background: "var(--red-soft)", color: "var(--red)", border: "none", borderRadius: "6px", cursor: "pointer", fontSize: "0.75rem" }}
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={handleAddLink}
          className="button secondary"
          style={{ padding: "6px 12px", fontSize: "0.8rem", width: "auto" }}
        >
          + Add Link Row
        </button>
      </div>
    );
  }

  return (
    <textarea
      placeholder={placeholder}
      value={typeof value === "object" ? JSON.stringify(value, null, 2) : value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function formatTextareaValue(value) {
  if (Array.isArray(value) || (value && typeof value === "object")) {
    return JSON.stringify(value, null, 2);
  }
  return value || "";
}

export function SettingsPage({ section }) {
  const [settings, setSettings] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [saveError, setSaveError] = useState(null);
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
    const routeKey = sectionToModelMap[section?.key];
    if (!routeKey) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    setSaveError(null);
    setSuccess(false);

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
        setLoadError(null);
      })
      .catch(() => setLoadError("Failed to load settings"))
      .finally(() => setLoading(false));
  }, [section?.key]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const routeKey = sectionToModelMap[section?.key];
    if (!routeKey || saving) return;

    setSaving(true);
    setSaveError(null);
    setSuccess(false);

    // Prepare data based on section type
    let updateData = { ...settings };
    
    // Handle special cases for nested objects
    if (["branch-settings", "advanced-settings", "footer"].includes(section?.key)) {
      // Flatten nested objects for BranchSetting
      if (settings.logo && typeof settings.logo === 'string') {
        updateData.logo = { url: settings.logo };
      } else if (settings.logo && typeof settings.logo === 'object' && settings.logo !== null) {
        updateData.logo = settings.logo;
      }
      if (settings.socialLinks && typeof settings.socialLinks === 'string') {
        try {
          updateData.socialLinks = JSON.parse(settings.socialLinks);
        } catch (e) {
          updateData.socialLinks = settings.socialLinks;
        }
      } else if (settings.socialLinks && typeof settings.socialLinks === 'object' && settings.socialLinks !== null) {
        updateData.socialLinks = settings.socialLinks;
      }
      if (settings.openingHours && typeof settings.openingHours === 'string') {
        try {
          updateData.openingHours = JSON.parse(settings.openingHours);
        } catch (e) {
          updateData.openingHours = settings.openingHours;
        }
      } else if (settings.openingHours && typeof settings.openingHours === 'object' && settings.openingHours !== null) {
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
      setSaveError(`Invalid JSON: ${jsonError.message}`);
      setSaving(false);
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
        setSaveError(null);
      })
      .catch((err) => setSaveError(err.message || "Failed to save settings"))
      .finally(() => setSaving(false));
  };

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

  let content;
  
  if (loading) {
    content = <div className="resource-card">Loading settings...</div>;
  } else if (loadError) {
    content = <div className="resource-card form-error">{loadError}</div>;
  } else {
    // Generate form fields based on section type
    let formFields = [];

    if (section?.key === "branch-settings" || section?.key === "advanced-settings") {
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
    } else if (section?.key === "footer") {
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
    } else if (section?.key === "delivery-settings") {
      formFields = [
        { label: "Fixed Delivery Fee", name: "fixedDeliveryFee", type: "number", min: 0 },
        { label: "Free Delivery Above (Amount)", name: "freeDeliveryAbove", type: "number", min: 0 },
        { label: "Store Pickup Available", name: "storePickupAvailable", type: "checkbox" },
        { label: "Delivery Areas (JSON)", name: "areas", type: "textarea", placeholder: '[{"name": "Colombo", "city": "Colombo", "fee": 500, "active": true}, ...]' }
      ];
    } else if (section?.key === "loyalty") {
      formFields = [
        { label: "Loyalty Program Enabled", name: "enabled", type: "checkbox" },
        { label: "Earn Points Per Currency", name: "earnPointsPerCurrency", type: "number", min: 0, step: 0.01 },
        { label: "Currency Per Point", name: "currencyPerPoint", type: "number", min: 0 },
        { label: "Allow Redeem for Discount", name: "allowRedeemForDiscount", type: "checkbox" },
        { label: "Minimum Redeem Points", name: "minimumRedeemPoints", type: "number", min: 0 }
      ];
    } else if (section?.key === "upload-policy") {
      formFields = [
        { label: "Max Upload Size (MB)", name: "maxUploadMb", type: "number", min: 1, max: 20 },
        { label: "Allowed MIME Types (JSON)", name: "allowedMimeTypes", type: "textarea", placeholder: '["image/jpeg", "image/png", "image/webp", "application/pdf"]' },
        { label: "Private Upload Purposes (JSON)", name: "privateUploadPurposes", type: "textarea", placeholder: '["prescription", "payment_receipt", "complaint_attachment", "chat_attachment", "review_photo"]' }
      ];
    }

    content = (
      <form className="resource-card form-grid" onSubmit={handleSubmit}>
        {formFields.map((field) => {
          const value = getNestedValue(settings, field.name);
          const fieldId = `setting-${field.name.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
          return (
            <div key={field.name} className={`form-group${field.type === "checkbox" ? " checkbox-setting" : ""}`}>
              {field.type === "checkbox" ? (
                <label className="checkbox-control" htmlFor={fieldId}>
                  <input
                    id={fieldId}
                    type="checkbox"
                    name={field.name}
                    checked={!!value}
                    onChange={(e) => setSettings((prev) => setNestedValue(prev, field.name, e.target.checked))}
                  />
                  <span>{field.label}</span>
                </label>
              ) : field.type === "select" ? (
                <>
                  <label htmlFor={fieldId}>{field.label}</label>
                  <select id={fieldId} name={field.name} value={value || ""} onChange={(e) => setSettings((prev) => setNestedValue(prev, field.name, e.target.value))}>
                  {field.options.map(option => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                  </select>
                </>
              ) : field.type === "textarea" ? (
                <>
                  <label htmlFor={fieldId}>{field.label}</label>
                  {JSON_FIELDS.includes(field.name) ? (
                    <JsonFieldEditor
                      name={field.name}
                      value={value}
                      onChange={(val) => setSettings((prev) => setNestedValue(prev, field.name, val))}
                      placeholder={field.placeholder}
                    />
                  ) : (
                    <textarea
                      id={fieldId}
                      name={field.name}
                      value={formatTextareaValue(value)}
                      placeholder={field.placeholder}
                      onChange={(e) => setSettings((prev) => setNestedValue(prev, field.name, e.target.value))}
                    />
                  )}
                </>
              ) : (
                <>
                  <label htmlFor={fieldId}>{field.label}</label>
                  <input
                    id={fieldId}
                    type={field.type}
                    name={field.name}
                    value={value ?? ""}
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    placeholder={field.placeholder}
                    onChange={(e) => setSettings((prev) => setNestedValue(prev, field.name, e.target.value))}
                  />
                </>
              )}
            </div>
          );
        })}
        
        {saveError && <div className="form-error">{saveError}</div>}
        {success && <div className="form-success">Settings saved successfully!</div>}
        <button className="button primary wide" type="submit" disabled={saving}>
          {saving ? "Saving..." : "Save Settings"}
        </button>
      </form>
    );
  }

  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">{section?.key || "settings"}</span>
        <h1>{section?.label || "Settings"}</h1>
        <p>{section?.description || "Manage configuration options."}</p>
      </div>
      {content}
    </section>
  );
}
