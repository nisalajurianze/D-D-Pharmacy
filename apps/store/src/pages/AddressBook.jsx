import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { useToast } from "../context/ToastContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";

export function AddressBook() {
  const [addresses, setAddresses] = useState([]);
  const [areas, setAreas] = useState([]);
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();
  const { updateUser, user } = useAuth();

  // Form states
  const [editingId, setEditingId] = useState(null); // null means adding new
  const [label, setLabel] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [phone, setPhone] = useState("");
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [city, setCity] = useState("");
  const [area, setArea] = useState("");
  const [mapLink, setMapLink] = useState("");
  const [notes, setNotes] = useState("");
  const [isDefault, setIsDefault] = useState(false);
  const [formVisible, setFormVisible] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);

  async function loadData() {
    try {
      const [addrRes, settingsRes] = await Promise.all([
        api("/customer/addresses"),
        api("/settings")
      ]);
      setAddresses(addrRes || []);
      setAreas(settingsRes?.delivery?.areas?.filter((a) => a.active !== false) || []);
    } catch (err) {
      console.error("Failed to load address book data:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function startEdit(addr) {
    setEditingId(addr._id);
    setLabel(addr.label || "");
    setRecipientName(addr.recipientName || "");
    setPhone(addr.phone || "");
    setLine1(addr.line1 || "");
    setLine2(addr.line2 || "");
    setCity(addr.city || "");
    setArea(addr.area || "");
    setMapLink(addr.mapLink || "");
    setNotes(addr.notes || "");
    setIsDefault(addr.isDefault || false);
    setFormVisible(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetForm() {
    setEditingId(null);
    setLabel("");
    setRecipientName("");
    setPhone("");
    setLine1("");
    setLine2("");
    setCity("");
    setArea("");
    setMapLink("");
    setNotes("");
    setIsDefault(false);
    setFormVisible(false);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!recipientName || !phone || !line1 || !city || !area) {
      showToast("Please fill in all required address fields", "warning");
      return;
    }

    const payload = { label, recipientName, phone, line1, line2, city, area, mapLink, notes, isDefault };

    try {
      let updatedList;
      if (editingId) {
        updatedList = await api(`/customer/addresses/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload)
        });
        showToast("Address updated successfully", "success");
      } else {
        updatedList = await api("/customer/addresses", {
          method: "POST",
          body: JSON.stringify(payload)
        });
        showToast("Address added successfully", "success");
      }
      setAddresses(updatedList || []);
      // Update local storage user details to keep address cache synced
      updateUser({ ...user, addresses: updatedList });
      resetForm();
    } catch (err) {
      showToast(err.message || "Failed to save address", "error");
    }
  }

  async function handleDelete(id) {
    try {
      const updatedList = await api(`/customer/addresses/${id}`, {
        method: "DELETE"
      });
      setAddresses(updatedList || []);
      updateUser({ ...user, addresses: updatedList });
      setDeleteConfirmId(null);
      showToast("Address removed from profile", "info");
    } catch (err) {
      showToast(err.message || "Failed to delete address", "error");
    }
  }

  // Auto-fill city/area selection matching
  function handleAreaChange(areaName) {
    setArea(areaName);
    const matched = areas.find((a) => a.name === areaName);
    if (matched && matched.city) {
      setCity(matched.city);
    }
  }

  function openMapSearch() {
    const query = [line1, line2, area, city, "Sri Lanka"].filter(Boolean).join(", ");
    const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query || "Sri Lanka")}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  if (loading) {
    return (
      <section className="page section-shell narrow">
        <div className="page-heading">
          <span className="eyebrow">Profile</span>
          <h1>Address Book</h1>
        </div>
        <div className="skeleton-line" style={{ height: 200 }} />
      </section>
    );
  }

  return (
    <section className="page section-shell narrow">
      <div className="page-heading">
        <span className="eyebrow">Profile</span>
        <h1>Address Book</h1>
      </div>

      <div style={{ marginBottom: "24px" }}>
        {!formVisible ? (
          <button className="button primary" onClick={() => { resetForm(); setFormVisible(true); }}>
            + Add New Address
          </button>
        ) : (
          <button className="button ghost" onClick={resetForm}>
            Cancel Add/Edit
          </button>
        )}
      </div>

      {formVisible && (
        <form className="form-card" onSubmit={handleSubmit} style={{ gap: "16px", display: "flex", flexDirection: "column", marginBottom: "32px" }}>
          <h3>{editingId ? "Edit Address" : "Add Address"}</h3>
          
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
            <div className="form-group">
              <label>Address Label (e.g. Home, Office)</label>
              <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Home" />
            </div>
            <div className="form-group">
              <label>Recipient Name *</label>
              <input value={recipientName} onChange={(e) => setRecipientName(e.target.value)} placeholder="Name" required />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
            <div className="form-group">
              <label>Phone Number *</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="e.g. +94..." required />
            </div>
            <div className="form-group">
              <label>Delivery Area *</label>
              <select value={area} onChange={(e) => handleAreaChange(e.target.value)} required>
                <option value="">Select Delivery Area</option>
                {areas.map((a) => (
                  <option key={a._id} value={a.name}>
                    {a.name} (Rs. {a.fee})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
            <div className="form-group">
              <label>Address Line 1 *</label>
              <input value={line1} onChange={(e) => setLine1(e.target.value)} placeholder="House No, Street Name" required />
            </div>
            <div className="form-group">
              <label>Address Line 2 (Optional)</label>
              <input value={line2} onChange={(e) => setLine2(e.target.value)} placeholder="Apartment, suite, unit etc." />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
            <div className="form-group">
              <label>City *</label>
              <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" required />
            </div>
            <div className="form-group" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
              <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", marginTop: "24px" }}>
                <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
                Set as Default Address
              </label>
            </div>
          </div>

          <div className="form-group">
            <label>Delivery Instructions / Notes</label>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Gate code, leave near front door..." rows={2} />
          </div>

          <div className="form-group">
            <label>Map Location Link (Optional)</label>
            <div className="map-assist-row">
              <input value={mapLink} onChange={(e) => setMapLink(e.target.value)} placeholder="Paste https:// maps share link" />
              <button className="button ghost" type="button" onClick={openMapSearch}>
                Open map search
              </button>
            </div>
            <small style={{ color: "var(--muted)" }}>Use the map search to find the location, then paste the share link here for delivery staff.</small>
          </div>

          <div className="form-actions" style={{ display: "flex", gap: "12px", marginTop: "12px" }}>
            <button className="button primary" type="submit">
              {editingId ? "Update Address" : "Save Address"}
            </button>
            <button className="button ghost" type="button" onClick={resetForm}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Address cards list */}
      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {addresses.length === 0 ? (
          <div className="empty-state">No saved addresses. Add one to speed up checkout.</div>
        ) : (
          addresses.map((addr) => (
            <div
              key={addr._id}
              className="form-card"
              style={{
                padding: "20px",
                border: addr.isDefault ? "2px solid var(--accent)" : "1px solid var(--border)",
                display: "flex",
                flexDirection: "column",
                gap: "8px"
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <h3 style={{ margin: 0 }}>{addr.label || "Address"}</h3>
                  {addr.isDefault && (
                    <span
                      style={{
                        background: "var(--accent)",
                        color: "var(--surface)",
                        fontSize: "0.75rem",
                        padding: "2px 8px",
                        borderRadius: "12px",
                        fontWeight: 600
                      }}
                    >
                      Default
                    </span>
                  )}
                </div>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button className="button ghost small" onClick={() => startEdit(addr)}>
                    Edit
                  </button>
                  {deleteConfirmId === addr._id ? (
                    <>
                      <button className="button ghost small" onClick={() => setDeleteConfirmId(null)}>
                        Cancel
                      </button>
                      <button className="button ghost small" style={{ color: "var(--danger)" }} onClick={() => handleDelete(addr._id)}>
                        Confirm
                      </button>
                    </>
                  ) : (
                    <button className="button ghost small" style={{ color: "var(--danger)" }} onClick={() => setDeleteConfirmId(addr._id)}>
                      Delete
                    </button>
                  )}
                </div>
              </div>

              <div style={{ fontSize: "0.95rem", color: "var(--muted)" }}>
                <p style={{ margin: "2px 0" }}>
                  <strong>Recipient:</strong> {addr.recipientName} ({addr.phone})
                </p>
                <p style={{ margin: "2px 0" }}>
                  {addr.line1}
                  {addr.line2 ? `, ${addr.line2}` : ""}
                </p>
                <p style={{ margin: "2px 0" }}>
                  {addr.area}, {addr.city}
                </p>
                {addr.notes && (
                  <p style={{ margin: "6px 0 0", fontStyle: "italic", fontSize: "0.85rem" }}>
                    <strong>Note:</strong> {addr.notes}
                  </p>
                )}
                {addr.mapLink && (
                  <p style={{ margin: "8px 0 0" }}>
                    <a className="button ghost small" href={addr.mapLink} target="_blank" rel="noreferrer">Open map location</a>
                  </p>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
