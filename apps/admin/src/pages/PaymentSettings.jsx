import { useEffect, useState } from "react";
import { Save, Shield, CreditCard, Banknote, Store } from "lucide-react";
import { api } from "../lib/api.js";

export function PaymentSettings() {
  const [settings, setSettings] = useState({
    bankTransferEnabled: true,
    paymentGatewayEnabled: false,
    storePickupPaymentEnabled: true,
    bankDetails: {
      bankName: "",
      accountName: "",
      accountNumber: "",
      branch: "",
      instructions: ""
    }
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    api("/admin/settings/branch").then((data) => {
      const pm = data?.paymentMethods;
      if (pm) {
        setSettings((prev) => ({
          bankTransferEnabled: pm.bankTransferEnabled ?? prev.bankTransferEnabled,
          paymentGatewayEnabled: pm.paymentGatewayEnabled ?? prev.paymentGatewayEnabled,
          storePickupPaymentEnabled: pm.storePickupPaymentEnabled ?? prev.storePickupPaymentEnabled,
          bankDetails: pm.bankDetails || prev.bankDetails
        }));
      }
    }).catch((err) => {
      setError(err.message || "Unable to load payment settings.");
    }).finally(() => setLoading(false));
  }, []);

  async function save() {
    if (saving) return;
    if (settings.bankTransferEnabled && (!settings.bankDetails?.bankName?.trim() || !settings.bankDetails?.accountNumber?.trim())) {
      setError("Enter both Bank Name and Account Number when Bank Transfer is enabled.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await api("/admin/settings/branch", { method: "PUT", body: JSON.stringify({ paymentMethods: settings }) });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (saveError) {
      setError(saveError.message || "Unable to save payment settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">Payment Settings</span>
        <h1>Payment Methods & Bank Details</h1>
        <p>Configure available payment methods and bank transfer details. Payment gateway is optional.</p>
      </div>
      <div className="resource-card form-grid" style={{ maxWidth: "600px" }}>
        <fieldset>
          <legend><Shield size={17} /> Payment Method Toggles</legend>
          <label className="checkbox-field">
            <input type="checkbox" checked={settings.bankTransferEnabled} onChange={(e) => setSettings({ ...settings, bankTransferEnabled: e.target.checked })} />
            <span className="checkbox-check"></span>
            Bank Transfer (enabled by default)
          </label>
          <label className="checkbox-field">
            <input type="checkbox" checked={settings.paymentGatewayEnabled} onChange={(e) => setSettings({ ...settings, paymentGatewayEnabled: e.target.checked })} />
            <span className="checkbox-check"></span>
            Payment Gateway (optional - raw card data never stored)
          </label>
          <label className="checkbox-field">
            <input type="checkbox" checked={settings.storePickupPaymentEnabled} onChange={(e) => setSettings({ ...settings, storePickupPaymentEnabled: e.target.checked })} />
            <span className="checkbox-check"></span>
            Pay at Pickup (Cash/Card on delivery)
          </label>
        </fieldset>
        {settings.bankTransferEnabled && (
          <fieldset>
            <legend><Banknote size={17} /> Bank Transfer Details</legend>
            <label>Bank Name<input value={settings.bankDetails.bankName || ""} onChange={(e) => setSettings({ ...settings, bankDetails: { ...settings.bankDetails, bankName: e.target.value } })} placeholder="Bank of Ceylon" /></label>
            <label>Account Name<input value={settings.bankDetails.accountName || ""} onChange={(e) => setSettings({ ...settings, bankDetails: { ...settings.bankDetails, accountName: e.target.value } })} placeholder="Premium Pharmacy Pvt Ltd" /></label>
            <label>Account Number<input value={settings.bankDetails.accountNumber || ""} onChange={(e) => setSettings({ ...settings, bankDetails: { ...settings.bankDetails, accountNumber: e.target.value } })} placeholder="1234567890" /></label>
            <label>Branch<input value={settings.bankDetails.branch || ""} onChange={(e) => setSettings({ ...settings, bankDetails: { ...settings.bankDetails, branch: e.target.value } })} placeholder="Main Street Branch" /></label>
            <label>Instructions<textarea value={settings.bankDetails.instructions || ""} onChange={(e) => setSettings({ ...settings, bankDetails: { ...settings.bankDetails, instructions: e.target.value } })} placeholder="Add reference number, transfer within 24 hours..." /></label>
          </fieldset>
        )}
        <button className="button primary" onClick={save} disabled={loading || saving}>
          {loading ? "Loading..." : saving ? "Saving..." : saved ? <><Shield size={17} /> Saved!</> : <><Save size={17} /> Save Settings</>}
        </button>
        {error && <div className="form-error">{error}</div>}
      </div>
    </section>
  );
}
