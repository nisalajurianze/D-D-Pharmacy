import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import { useTheme } from "../context/ThemeContext.jsx";
import { useCart } from "../context/CartContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { SearchBox } from "./SearchBox.jsx";
import PharmacyIcon from "./PharmacyIcon.jsx";
import { Minus, Plus as PlusIcon, Upload, X } from "lucide-react";
import { api } from "../lib/api.js";
import { formatCurrency } from "../lib/formatters.js";

const links = [
  ["Home", "/"],
  ["Products", "/shop"],
  ["Prescription Upload", "/prescription"],
  ["About", "/about"],
  ["Contact", "/contact"]
];

const desktopLeftLinks = [
  ["Home", "/"],
  ["Products", "/shop"]
];

const desktopRightLinks = [
  ["About", "/about"],
  ["Contact", "/contact"]
];

export function Navbar() {
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [settings, setSettings] = useState(null);
  const [announcement, setAnnouncement] = useState(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const { theme, toggleTheme } = useTheme();
  const { items, updateQuantity, removeItem, getItemSubtotal, cartDrawerOpen, setCartDrawerOpen } = useCart();
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const count = useMemo(() => items.reduce((sum, item) => sum + item.quantity, 0), [items]);
  const subtotal = useMemo(() => items.reduce((sum, item) => sum + getItemSubtotal(item), 0), [items, getItemSubtotal]);
  const freeDeliveryAbove = settings?.delivery?.freeDeliveryAbove || 0;
  const freeDeliveryGap = freeDeliveryAbove > 0 ? Math.max(0, freeDeliveryAbove - subtotal) : 0;
  const freeDeliveryProgress = freeDeliveryAbove > 0 ? Math.min(100, Math.round((subtotal / freeDeliveryAbove) * 100)) : 100;
  const isHome = location.pathname === "/";
  const isAuthRoute = ["/login", "/forgot-password", "/reset-password"].some((path) => location.pathname.startsWith(path));
  const showNavUpload = true; // Always enabled for smooth desktop docking animation

  useEffect(() => {
    setOpen(false);
    setSearchOpen(false);
    setCartDrawerOpen(false);
  }, [location]);

  useEffect(() => {
    if (!cartDrawerOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setCartDrawerOpen(false);
    };
    document.body.classList.add("drawer-locked");
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.classList.remove("drawer-locked");
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [cartDrawerOpen]);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      api("/settings"),
      api("/content?type=announcement&limit=1")
    ]).then(([settingsResult, announcementResult]) => {
      if (!active) return;
      if (settingsResult.status === "fulfilled") setSettings(settingsResult.value);
      if (announcementResult.status === "fulfilled") {
        setAnnouncement(announcementResult.value?.docs?.[0] || null);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setUnreadNotifications(0);
      return undefined;
    }
    let active = true;
    const loadUnread = () => {
      api("/customer/notifications/unread-count")
        .then((data) => {
          if (active) setUnreadNotifications(data?.unreadCount || 0);
        })
        .catch(() => {
          if (active) setUnreadNotifications(0);
        });
    };
    loadUnread();
    const timer = window.setInterval(loadUnread, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [isAuthenticated]);

  /* ── Scroll detection for sticky Upload Prescription button ── */
  useEffect(() => {
    let frame = 0;
    const handleScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        setScrolled(window.scrollY > 88);
      });
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  const branch = settings?.branch || {};
  const noticeText = announcement?.subtitle || announcement?.body || "Prescription uploads require pharmacist/admin review.";
  const socialLinks = branch.socialLinks || {};
  const socials = [
    ["Facebook", socialLinks.facebook, (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>
    )],
    ["Instagram", socialLinks.instagram, (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>
    )],
    ["TikTok", socialLinks.tiktok, (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5"/></svg>
    )],
    ["YouTube", socialLinks.youtube, (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33z"/><polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02"/></svg>
    )],
    ["WhatsApp", socialLinks.whatsapp ? (socialLinks.whatsapp.startsWith("http") ? socialLinks.whatsapp : `https://wa.me/${socialLinks.whatsapp}`) : "", (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
    )],
    ["LinkedIn", socialLinks.linkedin, (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/><rect x="2" y="9" width="4" height="12"/><circle cx="4" cy="4" r="2"/></svg>
    )]
  ].filter(([, href]) => Boolean(href));

  return (
    <>
      <header className={`site-header ${(scrolled || !isHome) ? "scrolled-past-hero" : "at-top"} has-nav-upload ${isHome ? "is-home-route" : "is-inner-route"}`}>
        <div className="notice-bar">
          <div className="notice-bar__text">
            {noticeText}
          </div>
          {socials.length > 0 && (
            <div className="topbar-socials">
              {socials.map(([label, href, icon]) => (
                <a 
                  key={label} 
                  href={href} 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  title={label}
                >
                  {icon}
                </a>
              ))}
            </div>
          )}
        </div>
        <nav className="navbar">
          <Link className="brand" to="/" aria-label="Premium Pharmacy home">
            <span className="brand-mark">+</span>
            <span>
              <strong>Premium Pharmacy</strong>
            </span>
          </Link>

          <div className="desktop-nav-groups desktop-only">
            <div className="nav-links nav-links-left">
              {desktopLeftLinks.map(([label, href]) => (
                <NavLink key={href} to={href}>
                  {label}
                </NavLink>
              ))}
            </div>

            {/* Empty spacer to reserve layout gap on desktop */}
            <div className="nav-center-action"></div>

            <div className="nav-links nav-links-right">
              {desktopRightLinks.map(([label, href]) => (
                <NavLink key={href} to={href}>
                  {label}
                </NavLink>
              ))}
            </div>
          </div>

          <div className="nav-actions">

            <button className="icon-button" type="button" aria-label="Search" aria-expanded={searchOpen} onClick={() => setSearchOpen((value) => !value)}>
              <PharmacyIcon name="search" size={19} />
            </button>
            <button className="icon-button" type="button" aria-label="Toggle theme" onClick={toggleTheme}>
              {theme === "light" ? <PharmacyIcon name="moon" size={19} /> : <PharmacyIcon name="sun" size={19} />}
            </button>
            <button className="icon-button cart-icon" type="button" aria-label="Open mini cart" aria-expanded={cartDrawerOpen} onClick={() => setCartDrawerOpen(true)}>
              <PharmacyIcon name="cart" size={19} />
              {count > 0 && <span>{count}</span>}
            </button>
            
            {isAuthenticated ? (
              <Link className="user-pill" to="/profile">
                <PharmacyIcon name="profile" size={16} />
                <span className="desktop-only">{user?.name?.split(" ")[0] || "Profile"}</span>
                {unreadNotifications > 0 && <span className="badge-count">{unreadNotifications > 9 ? "9+" : unreadNotifications}</span>}
              </Link>
            ) : (
              <Link className="nav-login-link" to="/login">
                Login
              </Link>
            )}

            <button className="icon-button mobile-only" type="button" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
              {open ? <PharmacyIcon name="x" size={20} /> : <PharmacyIcon name="menu" size={20} />}
            </button>
          </div>
        </nav>

        {searchOpen && (
          <div className="section-shell nav-search">
            <SearchBox onSelect={(product) => navigate(`/products/${product.slug || product._id}`)} />
          </div>
        )}

        <div className={`mobile-menu ${open ? "is-open" : ""}`}>
          <div className="section-shell mobile-menu-inner">
            {links.map(([label, href]) => (
              <NavLink key={href} to={href}>
                {label}
              </NavLink>
            ))}
            <button className="mobile-menu-theme-toggle" type="button" onClick={toggleTheme}>
              {theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
            </button>
            {isAuthenticated ? (
              <NavLink to="/profile">Profile</NavLink>
            ) : (
              <NavLink to="/login">Login</NavLink>
            )}
            <NavLink to="/cart">Cart</NavLink>
          </div>
        </div>
      </header>

      {/* Floating & Docking Upload Prescription Button - Desktop-Only */}
      {!isAuthRoute && (
        <Link
          className={`button primary nav-upload-btn desktop-only ${(scrolled || !isHome) ? "scrolled-past-hero" : "at-top"} ${isHome ? "is-home-route" : "is-inner-route"}`}
          to="/prescription"
        >
          <Upload size={15} style={{marginRight: 6}} /> Upload Prescription
        </Link>
      )}

      <div className={`mini-cart-overlay ${cartDrawerOpen ? "is-open" : ""}`} onClick={() => setCartDrawerOpen(false)} aria-hidden={!cartDrawerOpen}>
        <aside className="mini-cart-drawer" onClick={(event) => event.stopPropagation()} aria-label="Mini cart drawer">
          <div className="mini-cart-header">
            <div>
              <span className="eyebrow">Cart</span>
              <h2>{count} item{count === 1 ? "" : "s"}</h2>
            </div>
            <button className="icon-button" type="button" aria-label="Close mini cart" onClick={() => setCartDrawerOpen(false)}>
              <X size={20} />
            </button>
          </div>

          {items.length === 0 ? (
            <div className="mini-cart-empty">
              <PharmacyIcon name="cart" size={30} />
              <strong>Your cart is empty</strong>
              <p>Add pharmacy essentials, wellness products, or upload a prescription for review.</p>
              <Link className="button primary full" to="/shop">Shop Products</Link>
            </div>
          ) : (
            <>
              {freeDeliveryAbove > 0 && (
                <div className="mini-cart-shipping-bar">
                  <div className="shipping-bar-text">
                    {freeDeliveryGap === 0 ? (
                      <span>🎉 You have unlocked <strong>FREE Delivery</strong>!</span>
                    ) : (
                      <span>Add <strong>{formatCurrency(freeDeliveryGap)}</strong> more for <strong>FREE Delivery</strong></span>
                    )}
                    <span>{freeDeliveryProgress}%</span>
                  </div>
                  <div className="shipping-progress-track">
                    <div className="shipping-progress-fill" style={{ width: `${freeDeliveryProgress}%` }} />
                  </div>
                </div>
              )}
              <div className="mini-cart-items">
                {items.map((item) => (
                  <article className="mini-cart-item" key={`${item._id}:${item.selectedVariant?._id || "base"}`}>
                    <img
                      src={item.images?.[0]?.url || item.image || "/placeholder.jpg"}
                      alt=""
                      onError={(event) => {
                        event.currentTarget.src = "/placeholder.jpg";
                      }}
                    />
                    <div>
                      <strong>{item.name}</strong>
                      {item.selectedVariant?.label && <span>{item.selectedVariant.label}</span>}
                      <span>{formatCurrency(item.price)}</span>
                      <div className="mini-qty-control" aria-label={`Quantity for ${item.name}`}>
                        <button type="button" onClick={() => updateQuantity(`${item._id}:${item.selectedVariant?._id || "base"}`, item.quantity - 1)} disabled={item.quantity <= 1}>
                          <Minus size={13} />
                        </button>
                        <b>{item.quantity}</b>
                        <button type="button" onClick={() => updateQuantity(`${item._id}:${item.selectedVariant?._id || "base"}`, item.quantity + 1)}>
                          <PlusIcon size={13} />
                        </button>
                      </div>
                    </div>
                    <button className="mini-remove" type="button" onClick={() => removeItem(`${item._id}:${item.selectedVariant?._id || "base"}`)} aria-label={`Remove ${item.name}`}>
                      <X size={15} />
                    </button>
                  </article>
                ))}
              </div>
              <div className="mini-cart-footer">
                <span>Subtotal <b>{formatCurrency(subtotal)}</b></span>
                <Link className="button primary full" to="/checkout">Checkout</Link>
                <Link className="button ghost full" to="/cart">Open Full Cart</Link>
              </div>
            </>
          )}
        </aside>
      </div>

      {/* Bottom Tab Bar for Mobile */}
      {!isAuthRoute && <nav className="bottom-tab-bar">
        <NavLink 
          className={`tab-item ${location.pathname === "/" || location.pathname === "" ? "active" : ""}`} 
          to="/" 
          aria-label="Home"
        >
          <PharmacyIcon name="home" size={24} />
          <span className="tab-label">Home</span>
          {(location.pathname === "/" || location.pathname === "") && <span className="tab-indicator" />}
        </NavLink>
        
        <NavLink 
          className={`tab-item ${location.pathname.includes("/shop") ? "active" : ""}`} 
          to="/shop" 
          aria-label="Shop"
        >
          <PharmacyIcon name="shop" size={24} />
          <span className="tab-label">Shop</span>
          {location.pathname.includes("/shop") && <span className="tab-indicator" />}
        </NavLink>

        <NavLink 
          className={`tab-item rx-upload-tab ${location.pathname === "/prescription" ? "active" : ""}`} 
          to="/prescription" 
          aria-label="Upload Prescription"
        >
          <div className="rx-upload-circle">
            <Upload size={22} />
          </div>
          <span className="rx-upload-label">Upload Rx</span>
        </NavLink>
        
        <NavLink 
          className={`tab-item ${location.pathname === "/cart" ? "active" : ""}`} 
          to="/cart" 
          aria-label="Cart"
        >
          <PharmacyIcon name="cart" size={24} />
          <span className="tab-label">Cart</span>
          {location.pathname === "/cart" && <span className="tab-indicator" />}
          {count > 0 && <span className="badge-count">{count}</span>}
        </NavLink>
        
        <NavLink 
          className={`tab-item ${location.pathname === "/profile" ? "active" : ""}`} 
          to="/profile" 
          aria-label="Profile"
        >
          <PharmacyIcon name="profile" size={24} />
          <span className="tab-label">Profile</span>
          {location.pathname === "/profile" && <span className="tab-indicator" />}
          {unreadNotifications > 0 && <span className="badge-count">{unreadNotifications > 9 ? "9+" : unreadNotifications}</span>}
        </NavLink>
      </nav>}
    </>
  );
}
