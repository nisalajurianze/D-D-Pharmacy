import { useState, useEffect } from "react";
import { api } from "../lib/api.js";

function formatTextareaValue(value) {
  if (Array.isArray(value) || (value && typeof value === "object")) {
    return JSON.stringify(value, null, 2);
  }
  return value || "";
}

export function SettingsPage({ section }) {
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
    const routeKey = sectionToModelMap[section?.key];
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
  }, [section?.key]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const routeKey = sectionToModelMap[section?.key];
    if (!routeKey) return;

    setLoading(true);
    setError(null);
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
  } else if (error) {
    content = <div className="resource-card error">{error}</div>;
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
