import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Clock, MessageCircle, ShieldCheck, Package } from "lucide-react";
import { api } from "../lib/api.js";

function formatOpeningHours(value) {
  if (typeof value === "string" && value.trim()) return value;
  if (!Array.isArray(value) || value.length === 0) return "Mon-Sat 8.30 AM - 8.00 PM";

  const activeDays = value.filter((item) => item && !item.closed && item.opensAt && item.closesAt);
  if (activeDays.length === 0) return "Hours updating";

  const first = activeDays[0];
  const last = activeDays[activeDays.length - 1];
  const dayRange = activeDays.length > 1 ? `${first.day || "Mon"}-${last.day || "Sat"}` : first.day || "Today";
  return `${dayRange} ${first.opensAt} - ${first.closesAt}`;
}

export function Footer() {
  const [settings, setSettings] = useState(null);
  const [home, setHome] = useState(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api("/settings").catch(() => null),
      api("/home").catch(() => null)
    ]).then(([settingsData, homeData]) => {
      if (cancelled) return;
      setSettings(settingsData);
      setHome(homeData);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const branch = settings?.branch || {};
  const openingHoursBlock = home?.blocks?.find((block) => block.type === "opening_hours");
  const openingHoursText = openingHoursBlock?.body || formatOpeningHours(branch.openingHours);
  const storeName = branch.storeName || "Premium Pharmacy";
  const socialLinks = branch.socialLinks || {};
  const socials = [
    ["Facebook", socialLinks.facebook, "Fb"],
    ["Instagram", socialLinks.instagram, "Ig"],
    ["TikTok", socialLinks.tiktok, "Tk"],
    ["YouTube", socialLinks.youtube, "Yt"],
    ["WhatsApp", socialLinks.whatsapp ? (socialLinks.whatsapp.startsWith("http") ? socialLinks.whatsapp : `https://wa.me/${socialLinks.whatsapp}`) : "", "Wa"],
    ["LinkedIn", socialLinks.linkedin, "In"]
  ].filter(([, href]) => Boolean(href));

  // Dynamic Column Links
  const shopLinks = branch.footerShopLinks && branch.footerShopLinks.length > 0 ? branch.footerShopLinks : [
    { label: "Products", href: "/shop" },
    { label: "Prescription Upload", href: "/prescription" },
    { label: "Health Tips", href: "/health-tips" }
  ];

  const supportLinks = branch.footerSupportLinks && branch.footerSupportLinks.length > 0 ? branch.footerSupportLinks : [
    { label: "Chat Support", href: "/chat" },
    { label: "FAQ", href: "/faq" },
    { label: "Contact", href: "/contact" }
  ];

  const policyLinks = branch.footerPolicyLinks && branch.footerPolicyLinks.length > 0 ? branch.footerPolicyLinks : [
    { label: "Privacy Policy", href: "/privacy" },
    { label: "Terms", href: "/terms" }
  ];

  return (
    <footer className="footer">
      <div className="section-shell footer-topline">
        <span><ShieldCheck size={18} /> {branch.footerTagline1 || "Secure prescription upload"}</span>
        <span><MessageCircle size={18} /> {branch.footerTagline2 || "Pharmacist review"}</span>
        <span><Package size={18} /> {branch.footerTagline3 || "Delivery or pickup"}</span>
        <span><Clock size={18} /> {branch.footerTagline4 || "Fast support"}</span>
      </div>
      <div className="section-shell footer-grid">
        <div className="footer-brand-block">
          <Link className="brand footer-brand" to="/" aria-label="Premium Pharmacy home">
            <span className="brand-mark">+</span>
            <span>
              <strong>{storeName}</strong>
            </span>
          </Link>
          <p className="footer-description">
            {branch.footerDescription || "Image-rich shopping, reviewed prescriptions, verified bills, and human-first pharmacy support."}
          </p>
          {(branch.address || branch.phone || branch.email) && (
            <p className="footer-contact-lines">
              {branch.branchName && <><strong>{branch.branchName}</strong><br /></>}
              {branch.address && <><span>{branch.address}</span><br /></>}
              {branch.phone && <><span>{branch.phone}</span><br /></>}
              {branch.email && <span>{branch.email}</span>}
            </p>
          )}
        </div>
        <div>
          <h3>Shop</h3>
          {shopLinks.map((link, idx) => (
            <Link key={idx} to={link.href}>{link.label}</Link>
          ))}
        </div>
        <div>
          <h3>Support</h3>
          {supportLinks.map((link, idx) => (
            <Link key={idx} to={link.href}>{link.label}</Link>
          ))}
        </div>
        <div>
          <h3>Policies</h3>
          {policyLinks.map((link, idx) => (
            <Link key={idx} to={link.href}>{link.label}</Link>
          ))}
        </div>
      </div>
      <div className="section-shell footer-bottom">
        <div className="social-links">
          <h4>Follow Us</h4>
          <div className="social-icons">
            {socials.length ? socials.map(([label, href, short]) => (
              <a key={label} href={href} target="_blank" rel="noopener noreferrer" aria-label={label}>
                {short}
              </a>
            )) : (
              <span className="muted-line">Social links update from admin settings.</span>
            )}
          </div>
        </div>
        <div className="footer-info">
          <p>&copy; {new Date().getFullYear()} {storeName}. All rights reserved.</p>
          <p>Opening hours: {openingHoursText}</p>
        </div>
      </div>
    </footer>
  );
}
