import { useState, useEffect } from "react";
import { UploadCloud, ShieldAlert, CheckCircle, Clock, AlertTriangle, FileText, ArrowRight, X, RefreshCcw } from "lucide-react";
import { api, uploadFile } from "../lib/api.js";
import { Link } from "react-router-dom";
import { TurnstileWidget } from "../components/TurnstileWidget.jsx";
import { DEFAULT_UPLOAD_POLICY, getUploadPolicy, uploadValidationError } from "../lib/uploadPolicy.js";

const TURNSTILE_ENABLED = Boolean(import.meta.env.VITE_TURNSTILE_SITE_KEY);

export function PrescriptionUpload() {
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [repeatDraft, setRepeatDraft] = useState(null);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [uploadPolicy, setUploadPolicy] = useState(DEFAULT_UPLOAD_POLICY);
  
  // Custom multi-file drag and drop states (up to 5 pages/documents)
  const [files, setFiles] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  const [previews, setPreviews] = useState([]);

  useEffect(() => {
    api("/settings")
      .then((settings) => setUploadPolicy(getUploadPolicy(settings)))
      .catch(() => setUploadPolicy(DEFAULT_UPLOAD_POLICY));
    try {
      const draft = JSON.parse(localStorage.getItem("premium-pharmacy-repeat-prescription") || "null");
      if (draft) {
        setRepeatDraft(draft);
        localStorage.removeItem("premium-pharmacy-repeat-prescription");
      }
    } catch {
      setRepeatDraft(null);
    }
  }, []);

  useEffect(() => {
    const newPreviews = files.map((f) => {
      if (f.type.startsWith("image/")) {
        return { file: f, url: URL.createObjectURL(f) };
      }
      return { file: f, url: null };
    });
    setPreviews(newPreviews);

    return () => {
      newPreviews.forEach((p) => {
        if (p.url) URL.revokeObjectURL(p.url);
      });
    };
  }, [files]);

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      addFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleFileInput = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      addFiles(Array.from(e.target.files));
      e.target.value = "";
    }
  };

  const addFiles = (incoming) => {
    setError("");
    if (files.length + incoming.length > 5) {
      setError("You can upload a maximum of 5 prescription pages or attachments per request.");
      return;
    }

    const validated = [];
    for (const f of incoming) {
      const validationError = uploadValidationError(f, uploadPolicy, "prescription file");
      if (validationError) {
        setError(`${f.name}: ${validationError}`);
        return;
      }
      validated.push(f);
    }

    setFiles((prev) => [...prev, ...validated]);
  };

  const handleRemoveFile = (index) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  async function submit(event) {
    event.preventDefault();
    if (files.length === 0) {
      setError("Please upload at least one prescription file to proceed.");
      return;
    }
    if (TURNSTILE_ENABLED && !turnstileToken) {
      setError("Please complete the quick safety verification before submitting your prescription.");
      return;
    }
    setLoading(true);
    setError("");

    const form = new FormData(event.currentTarget);
    try {
      const uploadPromises = files.map((f) => uploadFile(f, "prescription", "private"));
      const uploadedAssets = await Promise.all(uploadPromises);

      const payload = {
        customerName: form.get("customerName"),
        phone: form.get("phone"),
        address: form.get("address"),
        preference: form.get("preference"),
        message: form.get("message"),
        prescriptionReference: form.get("prescriptionReference"),
        doctor: {
          name: form.get("doctorName"),
          clinic: form.get("doctorClinic"),
          licenseNumber: form.get("doctorLicense"),
          phone: form.get("doctorPhone")
        },
        turnstileToken: turnstileToken || undefined,
        uploads: uploadedAssets.map((uploaded, idx) => ({
          publicId: uploaded.publicId,
          originalName: uploaded.originalName || files[idx].name,
          guestClaimToken: uploaded.guestClaimToken
        }))
      };

      await api("/prescriptions", { method: "POST", body: JSON.stringify(payload) });
      setDone(true);
      setFiles([]);
      setTurnstileToken("");
      setTurnstileResetKey((value) => value + 1);
    } catch (err) {
      setError(err.message || "Failed to upload and submit prescription request. Please try again.");
      setTurnstileToken("");
      setTurnstileResetKey((value) => value + 1);
    } finally {
      setLoading(false);
    }
  }

  // Interactive vertical timeline steps definition
  const timelineSteps = [
    { title: "Prescription Received", desc: "Your upload is safely stored in our access-controlled vault.", status: "current" },
    { title: "Pharmacist Review", desc: "A certified human pharmacist reviews authenticity, drug match, and safety.", status: "pending" },
    { title: "Order Creation", desc: "Support maps your items, applies eligible discounts, and sends payment links.", status: "pending" },
    { title: "Direct Confirmation", desc: "Final verification call or message is dispatched for payment confirmation.", status: "pending" },
    { title: "Completed & Dispatched", desc: "Items delivered to your doorstep or ready at store pickup counters.", status: "pending" }
  ];

  return (
    <section className="page section-shell">
      <div className="page-header">
        <span className="eyebrow">Medical Portal</span>
        <h1>Secure Prescription Upload</h1>
        <p>Upload a clear photo or PDF copy of your doctor's prescription. Licensed pharmacists verify all orders.</p>
      </div>

      <div className="two-column-layout" style={{ display: "grid", gridTemplateColumns: "1.2fr 0.8fr", gap: "32px", alignItems: "start" }}>
        
        {/* Left Column: Form / Success state */}
        <div>
          {done ? (
            <div className="success-panel" style={{ padding: "40px", textAlign: "center", background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "24px" }}>
              <CheckCircle size={48} style={{ color: "var(--green)", marginBottom: "16px" }} />
              <h2>Prescription Received Securely</h2>
              <p style={{ color: "var(--muted)", maxWidth: "500px", margin: "8px auto 24px" }}>
                Our licensed pharmacist team has been notified. They will review the prescription dosage, validity, and match it against our warehouse stock.
              </p>
              
              <div style={{ display: "flex", gap: "12px", justifyContent: "center" }}>
                <Link className="button primary" to="/profile">Track in Profile</Link>
                <Link className="button ghost" to="/shop">Continue Shopping</Link>
              </div>
            </div>
          ) : (
            <form className="form-card" onSubmit={submit} onDragEnter={handleDrag} style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "24px", padding: "28px" }}>
              {repeatDraft && (
                <div className="safe-note-premium" style={{ marginBottom: "18px" }}>
                  <RefreshCcw size={18} style={{ color: "var(--gold)", flexShrink: 0 }} />
                  <div>
                    <strong>Repeat / refill draft loaded</strong>
                    <p style={{ margin: "4px 0 0 0", fontSize: "0.82rem", lineHeight: "1.4" }}>
                      Previous non-medical details were copied for convenience. Upload a current prescription copy; pharmacist/admin review is still mandatory.
                    </p>
                  </div>
                </div>
              )}
              
              {/* Premium Safety warning disclaimer */}
              <div className="safe-note-premium" style={{ marginBottom: "24px" }}>
                <ShieldAlert size={20} style={{ color: "var(--gold)", flexShrink: 0 }} />
                <div>
                  <strong>Mandatory Pharmacy Safety Disclaimer</strong>
                  <p style={{ margin: "4px 0 0 0", fontSize: "0.82rem", lineHeight: "1.4" }}>
                    Prescription medicines cannot be automatically sold. A human pharmacist must review all uploads. We do not provide automated medical advice, diagnosis, or recommendations.
                  </p>
                </div>
              </div>

              <div className="form-grid">
                <label>
                  Recipient Name
                  <input name="customerName" required placeholder="Enter patient/recipient full name" defaultValue={repeatDraft?.customerName || ""} />
                </label>
                
                <label>
                  Contact Number
                  <input name="phone" required placeholder="Direct mobile number" defaultValue={repeatDraft?.phone || ""} />
                </label>

                <label>
                  Doctor / Clinic Name
                  <input name="doctorName" placeholder="Doctor or clinic name on prescription" defaultValue={repeatDraft?.doctor?.name || ""} />
                </label>

                <label>
                  Doctor License / SLMC No.
                  <input name="doctorLicense" placeholder="Optional reference number" defaultValue={repeatDraft?.doctor?.licenseNumber || ""} />
                </label>

                <label>
                  Clinic Phone
                  <input name="doctorPhone" placeholder="Clinic contact if available" defaultValue={repeatDraft?.doctor?.phone || ""} />
                </label>

                <label>
                  Prescription Ref / Refill No.
                  <input name="prescriptionReference" placeholder="Optional refill or prescription number" defaultValue={repeatDraft?.prescriptionReference || ""} />
                </label>
                
                <label className="wide">
                  Delivery Address
                  <textarea name="address" placeholder="Enter delivery details (leave empty if opting for store pickup)" rows={2} defaultValue={repeatDraft?.address || ""} />
                </label>

                <label className="wide">
                  Clinic / Hospital Details
                  <input name="doctorClinic" placeholder="Clinic, hospital, or OPD name if shown" defaultValue={repeatDraft?.doctor?.clinic || ""} />
                </label>
                
                <label className="wide">
                  Fulfillment Preference
                  <select name="preference" defaultValue={repeatDraft?.preference || "Delivery"} style={{ width: "100%", marginTop: "4px" }}>
                    <option value="Delivery">Deliver to my address</option>
                    <option value="Store Pickup">Collect at store pickup counter</option>
                    <option value="Not Sure">Call me to decide</option>
                  </select>
                </label>

                {/* Custom premium Drag and Drop file container (Multi-page support) */}
                <div className="wide" style={{ position: "relative" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                    <span style={{ fontSize: "0.9rem", fontWeight: 700, color: "var(--ink)" }}>
                      Prescription Documents ({files.length}/5 pages)
                    </span>
                    <span style={{ fontSize: "0.75rem", color: "var(--muted)" }}>
                      JPG, PNG, WebP, or PDF (Max {uploadPolicy.maxUploadMb}MB per file)
                    </span>
                  </div>
                  
                  {files.length < 5 && (
                    <div
                      className={`custom-upload-zone ${dragActive ? "drag-active" : ""}`}
                      onDragEnter={handleDrag}
                      onDragOver={handleDrag}
                      onDragLeave={handleDrag}
                      onDrop={handleDrop}
                      style={{
                        border: "2px dashed var(--line)",
                        borderRadius: "16px",
                        padding: files.length > 0 ? "20px 16px" : "32px 20px",
                        textAlign: "center",
                        background: dragActive ? "var(--bg-2)" : "var(--surface)",
                        cursor: "pointer",
                        transition: "all 0.2s var(--ease)",
                        position: "relative",
                        marginBottom: files.length > 0 ? "16px" : "0"
                      }}
                    >
                      <input
                        type="file"
                        id="prescription-file-input"
                        name="prescription"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        multiple
                        onChange={handleFileInput}
                        style={{ display: "none" }}
                      />

                      <label htmlFor="prescription-file-input" style={{ cursor: "pointer", display: "block", margin: 0 }}>
                        <UploadCloud size={files.length > 0 ? 28 : 36} style={{ color: "var(--gold)", marginBottom: "8px" }} />
                        <strong style={{ display: "block", fontSize: "0.92rem" }}>
                          {files.length > 0 ? "+ Add another page or doctor note" : "Drag & Drop your prescription here"}
                        </strong>
                        <span style={{ fontSize: "0.78rem", color: "var(--muted)" }}>
                          {files.length > 0 ? `You can add ${5 - files.length} more file(s)` : "or click to browse local files (Supports multi-page documents)"}
                        </span>
                      </label>
                    </div>
                  )}

                  {/* Render uploaded pages grid */}
                  {previews.length > 0 && (
                    <div className="uploaded-pages-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: "12px", marginTop: "12px" }}>
                      {previews.map((p, idx) => (
                        <div
                          key={idx}
                          className="page-preview-card"
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "12px",
                            padding: "10px 12px",
                            borderRadius: "12px",
                            border: "1px solid var(--line)",
                            background: "var(--surface-2)",
                            position: "relative"
                          }}
                        >
                          <span style={{ position: "absolute", top: "-6px", left: "8px", background: "var(--gold)", color: "#000", fontSize: "0.65rem", fontWeight: 800, padding: "1px 6px", borderRadius: "10px" }}>
                            Page {idx + 1}
                          </span>
                          {p.url ? (
                            <img src={p.url} alt={`Page ${idx + 1}`} style={{ width: "44px", height: "44px", objectFit: "cover", borderRadius: "8px", border: "1px solid var(--line)", flexShrink: 0 }} />
                          ) : (
                            <div style={{ width: "44px", height: "44px", background: "var(--bg-2)", borderRadius: "8px", display: "flex", alignItems: "center", justifyContent: "center", border: "1px solid var(--line)", flexShrink: 0 }}>
                              <FileText size={20} style={{ color: "var(--gold)" }} />
                            </div>
                          )}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <strong style={{ fontSize: "0.8rem", display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                              {p.file.name}
                            </strong>
                            <span style={{ fontSize: "0.72rem", color: "var(--muted)" }}>
                              {(p.file.size / (1024 * 1024)).toFixed(2)} MB
                            </span>
                          </div>
                          <button
                            type="button"
                            className="button ghost"
                            onClick={() => handleRemoveFile(idx)}
                            style={{ padding: "4px", minHeight: "auto", borderRadius: "6px", color: "var(--red)", flexShrink: 0 }}
                            aria-label={`Remove page ${idx + 1}`}
                          >
                            <X size={15} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <label className="wide">
                  Special Notes for Pharmacist
                  <textarea name="message" placeholder="Include any dosage instructions, urgent timelines, or queries here..." rows={3} defaultValue={repeatDraft?.message || ""} />
                </label>
              </div>

              {error && <div className="error-msg" style={{ color: "var(--red)", marginTop: "12px", fontSize: "0.85rem" }}>{error}</div>}

              <div className="secure-vault-note" style={{ display: "flex", gap: "8px", alignItems: "center", margin: "16px 0", fontSize: "0.8rem", color: "var(--muted)", background: "var(--surface-2)", padding: "10px 14px", borderRadius: "12px", border: "1px solid var(--line)" }}>
                <ShieldAlert size={14} style={{ color: "var(--muted)", flexShrink: 0 }} />
                <span>Documents use access-controlled private storage. Only authorized pharmacy staff can access your uploads.</span>
              </div>

              <TurnstileWidget onToken={setTurnstileToken} resetKey={turnstileResetKey} />

              <button className="button primary full" type="submit" disabled={loading || files.length === 0 || (TURNSTILE_ENABLED && !turnstileToken)} style={{ minHeight: "46px" }}>
                {loading ? "Uploading Securely..." : files.length > 1 ? `Submit ${files.length} Pages for Review` : "Submit Prescription for Review"}
              </button>
            </form>
          )}
        </div>

        {/* Right Column: Dynamic Process Timeline */}
        <aside className="summary-panel" style={{ padding: "24px", borderRadius: "24px", background: "var(--surface)", border: "1px solid var(--line)", position: "sticky", top: "140px" }}>
          <h3 style={{ margin: "0 0 16px 0", fontSize: "1.1rem", fontWeight: 900, borderBottom: "1px solid var(--line)", paddingBottom: "12px" }}>
            Verification Timeline
          </h3>
          
          <div className="vertical-timeline" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            {timelineSteps.map((step, idx) => {
              const isActive = done ? idx === 0 : false;
              const isCurrent = done ? idx === 1 : false;
              
              return (
                <div key={idx} className="timeline-node" style={{ display: "flex", gap: "16px", position: "relative" }}>
                  {idx < timelineSteps.length - 1 && (
                    <div className="timeline-connector" style={{
                      position: "absolute",
                      left: "14px",
                      top: "28px",
                      bottom: "-20px",
                      width: "2px",
                      background: isActive ? "var(--green)" : "var(--line)",
                      zIndex: 1
                    }} />
                  )}
                  
                  <div className="timeline-indicator" style={{
                    width: "30px",
                    height: "30px",
                    borderRadius: "50%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background: isActive ? "var(--green)" : isCurrent ? "var(--surface)" : "var(--bg-2)",
                    border: isCurrent ? "2px solid var(--gold)" : `2px solid ${isActive ? "var(--green)" : "var(--line)"}`,
                    color: isActive ? "white" : isCurrent ? "var(--gold)" : "var(--muted)",
                    fontSize: "0.85rem",
                    fontWeight: 700,
                    zIndex: 2,
                    flexShrink: 0
                  }}>
                    {isActive ? <CheckCircle size={16} /> : isCurrent ? <Clock size={15} /> : idx + 1}
                  </div>
                  
                  <div style={{ flex: 1 }}>
                    <h4 style={{ 
                      margin: 0, 
                      fontSize: "0.9rem", 
                      fontWeight: 750, 
                      color: isActive ? "var(--green)" : isCurrent ? "var(--gold)" : "var(--ink)" 
                    }}>
                      {step.title}
                    </h4>
                    <p style={{ margin: "4px 0 0 0", fontSize: "0.78rem", color: "var(--muted)", lineHeight: "1.4" }}>
                      {step.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
          
          <div style={{ borderTop: "1px solid var(--line)", marginTop: "24px", paddingTop: "16px", textAlign: "center" }}>
            <p style={{ fontSize: "0.78rem", color: "var(--muted)", margin: 0 }}>
              Need urgent delivery status? Contact pharmacist desk directly:
            </p>
            <Link to="/chat" className="button ghost" style={{ marginTop: "12px", minHeight: "36px", display: "inline-flex", width: "100%" }}>
              Chat Support <ArrowRight size={14} style={{ marginLeft: "6px" }} />
            </Link>
          </div>
        </aside>

      </div>
    </section>
  );
}
