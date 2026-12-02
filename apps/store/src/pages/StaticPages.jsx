import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api.js";
import { EmptyState } from "../components/EmptyState.jsx";
import { TurnstileWidget } from "../components/TurnstileWidget.jsx";
import { ChevronDown, HelpCircle, Phone, Clock, MapPin, ShieldCheck, Mail, Sparkles, Award, Send, CheckCircle, Heart, ShieldAlert } from "lucide-react";

const TURNSTILE_ENABLED = Boolean(import.meta.env.VITE_TURNSTILE_SITE_KEY);

export function About() {
  const [content, setContent] = useState(null);

  useEffect(() => {
    api("/content").then((res) => {
      const docs = res?.docs || [];
      if (docs.length > 0) {
        const aboutContent = docs.find(item => item.type === "about" && item.status === "Active");
        setContent(aboutContent || null);
      }
    }).catch(() => setContent(null));
  }, []);

  const titleText = content?.title || "A Premium Healthcare & Pharmacy Standard";
  const bodyText = content?.body || content?.copy || "Welcome to Premium Pharmacy. We combine pharmaceutical inventory management with human pharmacy support. Prescription orders are privately handled and sent for pharmacist review before confirmation.";

  return (
    <section className="page section-shell">
      <div className="info-page-layout">
        <aside className="info-sidebar">
          {content?.image?.url && <img src={content.image.url} alt={content.image.alt || "Licensed Pharmacist Desk"} className="sidebar-image" />}
          <div className="contact-info" style={{ marginTop: "20px" }}>
            <article className="contact-info-card" style={{ display: "flex", gap: "12px", alignItems: "start" }}>
              <Award className="gold-icon" size={20} style={{ flexShrink: 0, marginTop: "2px" }} />
              <div>
                <h4 style={{ margin: 0, fontSize: "0.9rem" }}>Licensed Pharmacy</h4>
                <p style={{ margin: "4px 0 0 0", fontSize: "0.78rem", color: "var(--muted)" }}>Reg No: SL-PH-2026/894B</p>
              </div>
            </article>
            <article className="contact-info-card" style={{ display: "flex", gap: "12px", alignItems: "start" }}>
              <ShieldCheck className="gold-icon" size={20} style={{ flexShrink: 0, marginTop: "2px" }} />
              <div>
                <h4 style={{ margin: 0, fontSize: "0.9rem" }}>Certified Storage</h4>
                <p style={{ margin: "4px 0 0 0", fontSize: "0.78rem", color: "var(--muted)" }}>Temp-controlled insulin vault</p>
              </div>
            </article>
          </div>
        </aside>
        
        <div className="info-content">
          <span className="eyebrow"><Sparkles size={12} style={{ marginRight: 4 }} /> Brand Promise</span>
          <h1 style={{ marginTop: "12px", marginBottom: "20px" }}>{titleText}</h1>
          <p style={{ lineHeight: "1.7", fontSize: "1.05rem", color: "var(--muted)" }}>{bodyText}</p>
          
          <div className="profile-grid" style={{ marginTop: "32px", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
            <div className="form-card profile-card" style={{ padding: "20px" }}>
              <ShieldCheck size={24} className="gold-icon" />
              <h3 style={{ fontSize: "1rem", margin: "12px 0 6px 0" }}>Patient Safety</h3>
              <p style={{ fontSize: "0.82rem", margin: 0 }}>Every uploaded prescription undergoes multi-point clinical verification by a registered pharmacist before delivery.</p>
            </div>
            <div className="form-card profile-card" style={{ padding: "20px" }}>
              <Clock size={24} className="gold-icon" />
              <h3 style={{ fontSize: "1rem", margin: "12px 0 6px 0" }}>Express Dispatch</h3>
              <p style={{ fontSize: "0.82rem", margin: 0 }}>Temperature-monitored smart distribution for sensitive medicine and daily wellness packs (available for selected items and regions).</p>
            </div>
          </div>
        </div>
      </div>

      {/* Expanded Luxury Section: Process timeline */}
      <section className="content-section" style={{ marginTop: "60px" }}>
        <div className="page-header" style={{ textAlign: "center", marginBottom: "40px" }}>
          <span className="eyebrow">Rigorous Protocols</span>
          <h2>Our 4-Step Safety Audit</h2>
          <p>How we route prescription medicines through careful human review.</p>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "24px" }}>
          <div className="form-card" style={{ padding: "24px", position: "relative" }}>
            <div style={{ position: "absolute", top: "16px", right: "20px", fontSize: "2rem", fontWeight: 900, color: "var(--accent-soft)", opacity: 0.8 }}>01</div>
            <span style={{ fontSize: "0.8rem", color: "var(--gold)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px" }}>Step 01</span>
            <h3 style={{ margin: "8px 0", fontSize: "1.05rem" }}>Secure Prescription Upload</h3>
            <p style={{ fontSize: "0.82rem", color: "var(--muted)", margin: 0 }}>Patients upload doctors' slips into private access-controlled storage. Access is restricted to authorized pharmacy staff.</p>
          </div>
          
          <div className="form-card" style={{ padding: "24px", position: "relative" }}>
            <div style={{ position: "absolute", top: "16px", right: "20px", fontSize: "2rem", fontWeight: 900, color: "var(--accent-soft)", opacity: 0.8 }}>02</div>
            <span style={{ fontSize: "0.8rem", color: "var(--gold)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px" }}>Step 02</span>
            <h3 style={{ margin: "8px 0", fontSize: "1.05rem" }}>Registered Pharmacist Audit</h3>
            <p style={{ fontSize: "0.82rem", color: "var(--muted)", margin: 0 }}>A human pharmacist reviews patient notes, matches appropriate drugs, flags drug interactions, and confirms details.</p>
          </div>

          <div className="form-card" style={{ padding: "24px", position: "relative" }}>
            <div style={{ position: "absolute", top: "16px", right: "20px", fontSize: "2rem", fontWeight: 900, color: "var(--accent-soft)", opacity: 0.8 }}>03</div>
            <span style={{ fontSize: "0.8rem", color: "var(--gold)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px" }}>Step 03</span>
            <h3 style={{ margin: "8px 0", fontSize: "1.05rem" }}>Climate-Controlled Prep</h3>
            <p style={{ fontSize: "0.82rem", color: "var(--muted)", margin: 0 }}>Medicines are packed under regulated temperature conditions in sealed containers to preserve clinical efficacy (where required by manufacturer specifications).</p>
          </div>

          <div className="form-card" style={{ padding: "24px", position: "relative" }}>
            <div style={{ position: "absolute", top: "16px", right: "20px", fontSize: "2rem", fontWeight: 900, color: "var(--accent-soft)", opacity: 0.8 }}>04</div>
            <span style={{ fontSize: "0.8rem", color: "var(--gold)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px" }}>Step 04</span>
            <h3 style={{ margin: "8px 0", fontSize: "1.05rem" }}>Sealed Dispatch</h3>
            <p style={{ fontSize: "0.82rem", color: "var(--muted)", margin: 0 }}>Orders are handoff-dispatched via tamper-evident bags to your doorstep or held securely at store pickup counters.</p>
          </div>
        </div>
      </section>

      {/* Expanded Chief Pharmacist Quote Billboard */}
      <section className="content-section" style={{ marginTop: "60px", background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: "24px", padding: "40px 30px" }}>
        <div style={{ display: "flex", gap: "24px", alignItems: "center", flexDirection: "row", flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 300px" }}>
            <span className="eyebrow"><Heart size={12} style={{ color: "var(--red)", marginRight: 4 }} /> Chief Pharmacist Statement</span>
            <h2 style={{ marginTop: "8px" }}>Rigorous, human-reviewed safety standard</h2>
            <blockquote style={{ margin: "16px 0 0 0", fontSize: "1.1rem", fontStyle: "italic", lineHeight: "1.6", color: "var(--ink)" }}>
              "At Premium Pharmacy, we believe that pharmaceutical care is not just about distributing medicines, but about safeguarding lives. Every prescription we review represents a patient who trusts us with their health, and we honor that trust with rigorous, Registered Pharmacist oversight. We do not deal in algorithmic approvals—every dosage and drug is inspected by real clinicians."
            </blockquote>
            <p style={{ marginTop: "16px", fontWeight: 700, fontSize: "0.95rem", margin: "16px 0 0 0" }}>— Dr. Sanduni Perera, Chief Clinical Officer</p>
          </div>
          <div style={{ flex: "0 0 150px", textAlign: "center", display: "flex", justifyContent: "center" }}>
            <div style={{ width: "130px", height: "130px", borderRadius: "50%", background: "var(--accent-soft)", border: "4px solid var(--gold)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
              <img src="/pharmacist-avatar.svg" alt="Dr. Sanduni Perera" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            </div>
          </div>
        </div>
      </section>
    </section>
  );
}

export function Contact() {
  const [content, setContent] = useState(null);
  const [storeSettings, setStoreSettings] = useState(null);
  
  // Custom contact form states
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [inquiryType, setInquiryType] = useState("General Inquiry");
  const [msg, setMsg] = useState("");
  const [sending, setSending] = useState(false);
  const [sentSuccess, setSentSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  useEffect(() => {
    Promise.all([
      api("/content").catch(() => null),
      api("/settings").catch(() => null)
    ]).then(([contentRes, settingsRes]) => {
      const docs = contentRes?.docs || [];
      const contactContent = docs.find((item) => item.type === "contact" && item.status === "Active");
      setContent(contactContent || null);
      if (settingsRes) setStoreSettings(settingsRes);
    });
  }, []);

  const titleText = content?.title || "Connect With Licensed Pharmacists";
  const bodyText = content?.body || content?.copy || "Need assistance with your wellness order, prescription review status, or store pickup details? Our help desk is available to assist you. All critical medical questions are directly escalated to our certified pharmacists on duty.";

  async function handleContactFormSubmit(e) {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !msg.trim()) return;
    if (TURNSTILE_ENABLED && !turnstileToken) {
      setErrorMsg("Complete the security check before submitting your ticket.");
      return;
    }
    setSending(true);
    setErrorMsg("");
    setSentSuccess(false);

    try {
      await api("/contact", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          inquiryType,
          orderNumber: orderNumber.trim() || undefined,
          message: msg.trim(),
          turnstileToken: turnstileToken || undefined
        })
      });
      setSentSuccess(true);
      setName("");
      setPhone("");
      setEmail("");
      setOrderNumber("");
      setMsg("");
      setTurnstileToken("");
      setTurnstileResetKey((value) => value + 1);
    } catch (err) {
      setErrorMsg(err.message || "Failed to submit your support ticket. Please try again.");
      setTurnstileToken("");
      setTurnstileResetKey((value) => value + 1);
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="page section-shell">
      <div className="info-page-layout">
        <aside className="info-sidebar">
          {content?.image?.url && <img src={content.image.url} alt={content.image.alt || "Pharmacy Distribution Hub"} className="sidebar-image" />}
          <div className="contact-info" style={{ marginTop: "20px" }}>
            <div className="contact-info-card" style={{ display: "flex", gap: "12px", alignItems: "start" }}>
              <MapPin className="gold-icon" size={20} style={{ flexShrink: 0, marginTop: "2px" }} />
              <div>
                <h4 style={{ margin: 0, fontSize: "0.9rem" }}>Location</h4>
                <p style={{ margin: "4px 0 0 0", fontSize: "0.78rem", color: "var(--muted)" }}>{storeSettings?.address || "485, Galle Road, Colombo 03, Sri Lanka"}</p>
              </div>
            </div>
          </div>
        </aside>
        
        <div className="info-content">
          <span className="eyebrow"><Phone size={12} style={{ marginRight: 4 }} /> Help Desk</span>
          <h1 style={{ marginTop: "12px", marginBottom: "20px" }}>{titleText}</h1>
          <p style={{ lineHeight: "1.7", fontSize: "1.05rem", color: "var(--muted)" }}>{bodyText}</p>
          
          <div className="contact-grid" style={{ marginTop: "32px", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
            <div className="contact-info-card" style={{ display: "flex", gap: "16px", alignItems: "center" }}>
              <div style={{ background: "var(--accent-soft)", padding: "12px", borderRadius: "12px" }}>
                <Phone className="gold-icon" size={24} />
              </div>
              <div>
                <span style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "1px", color: "var(--muted)", fontWeight: 700 }}>Direct Hotline</span>
                <h3 style={{ margin: "2px 0 0 0", fontSize: "1.15rem" }}>{storeSettings?.phone || "+94 11 222 3344"}</h3>
              </div>
            </div>
            
            <div className="contact-info-card" style={{ display: "flex", gap: "16px", alignItems: "center" }}>
              <div style={{ background: "var(--accent-soft)", padding: "12px", borderRadius: "12px" }}>
                <Clock className="gold-icon" size={24} />
              </div>
              <div>
                <span style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "1px", color: "var(--muted)", fontWeight: 700 }}>Opening Hours</span>
                <h3 style={{ margin: "2px 0 0 0", fontSize: "1.05rem" }}>{storeSettings?.openingHours || "Mon-Sat: 8:30 AM - 8:00 PM"}</h3>
              </div>
            </div>

            <div className="contact-info-card" style={{ display: "flex", gap: "16px", alignItems: "center" }}>
              <div style={{ background: "var(--accent-soft)", padding: "12px", borderRadius: "12px" }}>
                <Mail className="gold-icon" size={24} />
              </div>
              <div>
                <span style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "1px", color: "var(--muted)", fontWeight: 700 }}>Email Support</span>
                <h3 style={{ margin: "2px 0 0 0", fontSize: "1.05rem" }}>{storeSettings?.email || "care@premiumpharmacy.lk"}</h3>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Recreated Contact Form and Support Section */}
      <section className="content-section" style={{ marginTop: "60px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: "32px", alignItems: "start" }}>
          {/* Support Form Column */}
          <form className="form-card" onSubmit={handleContactFormSubmit} style={{ padding: "30px", background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "24px" }}>
            <span className="eyebrow"><Mail size={12} style={{ marginRight: 4 }} /> Patient Portal</span>
            <h2 style={{ marginTop: "8px", marginBottom: "6px" }}>Submit Digital Support Ticket</h2>
            <p style={{ color: "var(--muted)", fontSize: "0.85rem", marginBottom: "20px" }}>Your inquiry goes to our licensed pharmacist desk. We reply within 2 hours during operational times.</p>
            
            <div className="safe-note-premium" style={{ marginBottom: "20px" }}>
              <ShieldAlert size={18} style={{ color: "var(--gold)", flexShrink: 0 }} />
              <div>
                <strong style={{ fontSize: "0.85rem" }}>Critical Clinical Advisory Notice</strong>
                <p style={{ fontSize: "0.78rem", margin: "4px 0 0 0", lineHeight: "1.4" }}>
                  Please do not use this form for urgent medical emergencies. If you are experiencing critical symptoms, contact your nearest emergency center immediately.
                </p>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "16px", marginBottom: "16px" }}>
              <div className="form-group">
                <label style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--ink)", marginBottom: "6px", display: "block" }}>Full Name</label>
                <input 
                  type="text" 
                  value={name} 
                  onChange={(e) => setName(e.target.value)} 
                  placeholder="Enter name" 
                  required 
                  style={{ minHeight: "44px", borderRadius: "10px" }}
                />
              </div>
              <div className="form-group">
                <label style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--ink)", marginBottom: "6px", display: "block" }}>Phone Number</label>
                <input 
                  type="text" 
                  value={phone} 
                  onChange={(e) => setPhone(e.target.value)} 
                  placeholder="e.g. +94..." 
                  required 
                  style={{ minHeight: "44px", borderRadius: "10px" }}
                />
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "16px", marginBottom: "16px" }}>
              <div className="form-group">
                <label style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--ink)", marginBottom: "6px", display: "block" }}>Email Address</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  style={{ minHeight: "44px", borderRadius: "10px" }}
                />
              </div>
              <div className="form-group">
                <label style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--ink)", marginBottom: "6px", display: "block" }}>Order / Reference</label>
                <input
                  type="text"
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value)}
                  placeholder="Optional"
                  style={{ minHeight: "44px", borderRadius: "10px" }}
                />
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: "16px" }}>
              <label style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--ink)", marginBottom: "6px", display: "block" }}>Inquiry Department</label>
              <select 
                value={inquiryType} 
                onChange={(e) => setInquiryType(e.target.value)}
                style={{ width: "100%", minHeight: "44px", borderRadius: "10px", padding: "0 12px" }}
              >
                <option value="General Inquiry">General Pharmacy Inquiry</option>
                <option value="Prescription Inquiry">Prescription Review Status</option>
                <option value="Order Status">Delivery / Pickup Support</option>
                <option value="Product Availability">Product Out-of-Stock Alert</option>
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: "20px" }}>
              <label style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--ink)", marginBottom: "6px", display: "block" }}>Your Message / Description</label>
              <textarea 
                value={msg} 
                onChange={(e) => setMsg(e.target.value)} 
                placeholder="Include any specific brand names, dosage instructions, or order numbers..." 
                rows={4} 
                required 
                style={{ borderRadius: "10px", padding: "12px" }}
              />
            </div>

            <TurnstileWidget onToken={setTurnstileToken} resetKey={turnstileResetKey} />
            {errorMsg && <div style={{ color: "var(--red)", fontSize: "0.85rem", marginBottom: "12px" }}>{errorMsg}</div>}
            {sentSuccess && (
              <div style={{ display: "flex", gap: "10px", alignItems: "center", background: "var(--accent-soft)", padding: "12px 16px", borderRadius: "12px", border: "1px solid var(--line)", marginBottom: "16px" }}>
                <CheckCircle size={18} style={{ color: "var(--green)", flexShrink: 0 }} />
                <span style={{ fontSize: "0.85rem", color: "var(--ink)", fontWeight: 600 }}>Message received successfully! The pharmacy team will contact you shortly.</span>
              </div>
            )}

            <button type="submit" className="button primary full" disabled={sending || (TURNSTILE_ENABLED && !turnstileToken)} style={{ minHeight: "46px", borderRadius: "12px" }}>
              <Send size={15} style={{ marginRight: "6px" }} /> {sending ? "Sending Digital Ticket..." : "Submit Support Ticket"}
            </button>
          </form>

          {/* Right Information Side panel */}
          <aside className="summary-panel" style={{ padding: "26px", border: "1px solid var(--line)", borderRadius: "24px", background: "var(--surface)" }}>
            <h3 style={{ margin: "0 0 16px 0", borderBottom: "1px solid var(--line)", paddingBottom: "12px" }}>Escalation Guidance</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
              <div>
                <strong style={{ display: "block", fontSize: "0.9rem", color: "var(--ink)" }}>1. Prescription Verification</strong>
                <p style={{ margin: "4px 0 0 0", fontSize: "0.8rem", color: "var(--muted)", lineHeight: "1.4" }}>
                  Uploads undergo clinical checkups by active pharmacists. If critical information is unclear, we will contact you directly via phone call.
                </p>
              </div>
              
              <div>
                <strong style={{ display: "block", fontSize: "0.9rem", color: "var(--ink)" }}>2. Custom Formulation Queries</strong>
                <p style={{ margin: "4px 0 0 0", fontSize: "0.8rem", color: "var(--muted)", lineHeight: "1.4" }}>
                  Have complex daily formulation requirements (e.g. combined supplements or specialized dosage)? Reach out with your parameters for custom pharmacy layout packs.
                </p>
              </div>

              <div>
                <strong style={{ display: "block", fontSize: "0.9rem", color: "var(--ink)" }}>3. Temperature-Sensitive Shipments</strong>
                <p style={{ margin: "4px 0 0 0", fontSize: "0.8rem", color: "var(--muted)", lineHeight: "1.4" }}>
                  Insulin vials or high-end biologic serums are delivered inside verified cold-chain thermo packs. Check details upon dispatch with our transport supervisor (cold-chain delivery is currently limited to specific regions and schedules; consult support prior to dispatch).
                </p>
              </div>
            </div>
          </aside>
        </div>
      </section>
    </section>
  );
}

export function FAQ() {
  const [faqs, setFaqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openIndex, setOpenIndex] = useState(null);

  useEffect(() => {
    api("/faqs")
      .then((res) => {
        setFaqs(res?.docs || []);
      })
      .catch(() => {
        setFaqs([]);
      })
      .finally(() => setLoading(false));
  }, []);

  const toggleFaq = (index) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  if (loading) {
    return (
      <section className="page section-shell narrow">
        <div className="page-header">
          <span className="eyebrow">FAQ</span>
          <h1>Frequently Asked Questions</h1>
        </div>
        <div className="faq-preview" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div className="skeleton-card animate-pulse" style={{ height: "64px", borderRadius: "16px" }} />
          <div className="skeleton-card animate-pulse" style={{ height: "64px", borderRadius: "16px" }} />
          <div className="skeleton-card animate-pulse" style={{ height: "64px", borderRadius: "16px" }} />
        </div>
      </section>
    );
  }

  return (
    <section className="page section-shell narrow">
      <div className="page-header">
        <span className="eyebrow"><HelpCircle size={12} style={{ marginRight: 4 }} /> Help Desk</span>
        <h1>Frequently Asked Questions</h1>
        <p>Common patient inquiries regarding prescriptions, order pickup, payments, and safety controls.</p>
      </div>
      {faqs.length === 0 ? (
        <EmptyState
          title="No FAQs Published Yet"
          description="The pharmacy team has not published frequently asked questions yet."
          illustrationType="box"
        />
      ) : (
        <div className="faq-preview" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {faqs.map((faq, index) => {
          const isOpen = openIndex === index;
          return (
            <div 
              key={faq._id || faq.question} 
              className={`faq-accordion-item ${isOpen ? "active" : ""}`}
              style={{
                border: "1px solid var(--line)",
                borderRadius: "16px",
                background: "var(--surface)",
                overflow: "hidden",
                transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)"
              }}
            >
              <button
                onClick={() => toggleFaq(index)}
                style={{
                  width: "100%",
                  padding: "20px 24px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  textAlign: "left",
                  outline: "none"
                }}
              >
                <span style={{ fontSize: "1.02rem", fontWeight: 750, color: "var(--ink)" }}>{faq.question}</span>
                <ChevronDown 
                  size={18} 
                  style={{ 
                    color: "var(--gold)",
                    transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
                    transition: "transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)"
                  }} 
                />
              </button>
              <div 
                style={{
                  maxHeight: isOpen ? "300px" : "0px",
                  opacity: isOpen ? 1 : 0,
                  overflow: "hidden",
                  transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)"
                }}
              >
                <div style={{ padding: "0 24px 20px 24px", color: "var(--muted)", fontSize: "0.92rem", lineHeight: "1.6" }}>
                  {faq.answer}
                </div>
              </div>
            </div>
          );
          })}
        </div>
      )}
    </section>
  );
}

export function Privacy() {
  const [content, setContent] = useState(null);

  useEffect(() => {
    api("/content").then((res) => {
      const docs = res?.docs || [];
      if (docs.length > 0) {
        const privacyContent = docs.find(item => item.type === "privacy" && item.status === "Active");
        setContent(privacyContent || null);
      }
    }).catch(() => setContent(null));
  }, []);

  const bodyText = content?.body || content?.copy || "Customer data, clinical prescriptions, payment receipts, support chats, and address records are protected through standard TLS encryption, access-controlled vault storage, and role-based pharmacist credentials. Your healthcare privacy is our utmost commitment.";

  return (
    <section className="page section-shell narrow">
      <div 
        className="form-card" 
        style={{ 
          padding: "36px", 
          borderRadius: "24px", 
          borderTop: "4px solid var(--accent)",
          background: "var(--surface)" 
        }}
      >
        <span className="eyebrow"><ShieldCheck size={12} style={{ marginRight: 4 }} /> Security Protocols</span>
        <h1 style={{ marginTop: "12px", marginBottom: "16px" }}>{content?.title || "Patient Privacy Policy"}</h1>
        <p style={{ lineHeight: "1.8", color: "var(--muted)", fontSize: "0.98rem", whiteSpace: "pre-line" }}>{bodyText}</p>
      </div>
    </section>
  );
}

export function Terms() {
  const [content, setContent] = useState(null);

  useEffect(() => {
    api("/content").then((res) => {
      const docs = res?.docs || [];
      if (docs.length > 0) {
        const termsContent = docs.find(item => item.type === "terms" && item.status === "Active");
        setContent(termsContent || null);
      }
    }).catch(() => setContent(null));
  }, []);

  const bodyText = content?.body || content?.copy || "All prescription-required medicines listed on this platform are subject to verification and review by licensed pharmacists. We do not provide automated medical advice, clinical diagnosis, dosage guidance, or self-treatment alerts. Card credentials are never stored. Pharmacy safety standards apply to every transaction.";

  return (
    <section className="page section-shell narrow">
      <div 
        className="form-card" 
        style={{ 
          padding: "36px", 
          borderRadius: "24px", 
          borderTop: "4px solid var(--accent)",
          background: "var(--surface)" 
        }}
      >
        <span className="eyebrow"><ShieldCheck size={12} style={{ marginRight: 4 }} /> Clinical Guidelines</span>
        <h1 style={{ marginTop: "12px", marginBottom: "16px" }}>{content?.title || "Pharmacy Terms of Use"}</h1>
        <p style={{ lineHeight: "1.8", color: "var(--muted)", fontSize: "0.98rem", whiteSpace: "pre-line" }}>{bodyText}</p>
      </div>
    </section>
  );
}

export function NotFound() {
  return (
    <section className="page section-shell narrow" style={{ textAlign: "center", padding: "80px 24px" }}>
      <div className="form-card" style={{ padding: "48px 32px", borderRadius: "24px", background: "var(--surface)" }}>
        <h1 style={{ fontSize: "3rem", margin: "0 0 16px 0", color: "var(--gold)" }}>404</h1>
        <h2>Page Not Found</h2>
        <p style={{ color: "var(--muted)", margin: "12px 0 32px 0" }}>The requested healthcare portal page or document could not be found.</p>
        <Link to="/" className="button primary" style={{ display: "inline-flex", minWidth: "160px", justifyContent: "center" }}>Return to Home</Link>
      </div>
    </section>
  );
}
