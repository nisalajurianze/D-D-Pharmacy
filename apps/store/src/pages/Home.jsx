import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MessageCircle, ShieldCheck, Sparkles, Upload, Zap } from "lucide-react";
import { api } from "../lib/api.js";
import { ProductCard } from "../components/ProductCard.jsx";
import { SectionRail } from "../components/SectionRail.jsx";
import { HomeSkeleton } from "../components/Skeleton.jsx";
import { getRecentlyViewedProducts } from "../lib/recentlyViewed.js";
import { useAuth } from "../context/AuthContext.jsx";

/* ── Default hero slides (used when API has no images) ── */
const defaultSlides = [
  {
    url: "/hero-vitamin-c.jpg",
    alt: "Premium pharmacy wellness products",
    tint: "rgba(212,160,23,0.08)"
  },
  {
    url: "/hero-vitamin-c.jpg",
    alt: "Pharmacy delivery and care essentials",
    tint: "rgba(99,102,241,0.08)"
  },
  {
    url: "/hero-vitamin-c.jpg",
    alt: "Vitamin and pharmacy essentials",
    tint: "rgba(16,185,129,0.08)"
  }
];

const defaultHeroProduct = {
  url: "/hero-vitamin-c.jpg",
  alt: "Vitamin C supplement bottle",
  link: "/shop"
};

function localDemoImage(url) {
  if (!url) return "";
  if (url === "/placeholder.jpg") return "/hero-vitamin-c.jpg";
  return url.includes("images.unsplash.com") ? "/hero-vitamin-c.jpg" : url;
}

export function Home() {
  const { isAuthenticated } = useAuth();
  const [home, setHome] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeSlide, setActiveSlide] = useState(0);
  const [recentlyViewed, setRecentlyViewed] = useState([]);
  const [buyAgainProducts, setBuyAgainProducts] = useState([]);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api("/home").catch(() => null),
      api("/settings").catch(() => null)
    ])
      .then(([homeData, settingsData]) => {
        setHome(homeData);
        setSettings(settingsData);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setRecentlyViewed(getRecentlyViewedProducts());
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setBuyAgainProducts([]);
      return;
    }

    let active = true;
    api("/orders?limit=8")
      .then((data) => {
        if (!active) return;
        setBuyAgainProducts(orderItemsToProducts(data?.docs || []));
      })
      .catch(() => active && setBuyAgainProducts([]));

    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  /* ── Extract slide data unconditionally for hooks ── */
  const hero = home?.blocks?.find((block) => block.type === "home_hero");
  const slides = (hero?.images && hero.images.length > 0)
    ? hero.images.map((img, i) => ({
        url: localDemoImage(img.url),
        alt: img.alt || `Slide ${i + 1}`,
        tint: img.tint || defaultSlides[i % defaultSlides.length]?.tint || "transparent"
      }))
    : (hero?.image?.url)
      ? [{ url: localDemoImage(hero.image.url), alt: hero.image.alt || "Hero", tint: "transparent" }, ...defaultSlides.slice(1)]
      : defaultSlides;

  /* ── Auto-rotate slides ── */
  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slides.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [slides.length]);

  if (loading) {
    return <HomeSkeleton />;
  }

  // Extract dynamic content with fallbacks
  const announcement = home?.blocks?.find((block) => block.type === "announcement");
  const branch = settings?.branch || {};
  const whatsappUrl = branch.socialLinks?.whatsapp
    ? (branch.socialLinks.whatsapp.startsWith("http") ? branch.socialLinks.whatsapp : `https://wa.me/${branch.socialLinks.whatsapp}`)
    : "";

  const foregroundProduct = typeof hero?.foregroundProduct === "object" ? hero.foregroundProduct : null;
  const foregroundImage =
    hero?.foregroundImage?.url ? hero.foregroundImage :
    hero?.data?.foregroundImage?.url ? hero.data.foregroundImage :
    foregroundProduct?.images?.[0]?.url ? foregroundProduct.images[0] :
    hero?.productImage?.url ? hero.productImage :
    defaultHeroProduct;
  const heroProduct = {
    ...foregroundImage,
    url: localDemoImage(foregroundImage.url) || defaultHeroProduct.url,
    link:
      hero?.foregroundLink ||
      hero?.data?.foregroundLink ||
      (foregroundProduct?.slug ? `/products/${foregroundProduct.slug}` : foregroundImage.link) ||
      defaultHeroProduct.link
  };

  const products = {
    bestSelling: home?.sections?.bestSelling || [],
    featured: home?.sections?.featured || [],
    offers: home?.sections?.offers || [],
    wellness: home?.sections?.wellness || [],
    babyCare: home?.sections?.babyCare || [],
    personalCare: home?.sections?.personalCare || [],
    firstAid: home?.sections?.firstAid || [],
    categories: home?.sections?.categories || [],
    tips: home?.sections?.healthTips || []
  };

  const faq = home?.sections?.faq || [];
  const promo = home?.ads?.[0] || null;
  const promoCountdown = getCountdown(promo?.endsAt, now);
  const sectionOrderBlock = home?.blocks?.find((block) => block.type === "section_order");
  const defaultProductSectionOrder = ["bestSelling", "featured", "offers", "wellness", "babyCare", "personalCare", "firstAid"];
  const productSectionMeta = {
    bestSelling: { eyebrow: "Fast Picks", title: "Best Selling Items", subtitle: "Horizontal scroll with CSS snap for smooth mobile browsing." },
    featured: { eyebrow: "Featured", title: "Featured Products" },
    offers: { eyebrow: "Value", title: "Special Offers", to: "/shop?offers=true" },
    wellness: { eyebrow: "Daily Wellness", title: "Wellness Essentials", to: "/shop?category=cat-wellness" },
    babyCare: { eyebrow: "Baby & Mother", title: "Baby Care", to: "/shop?category=cat-baby" },
    personalCare: { eyebrow: "Hygiene & Beauty", title: "Personal Care", to: "/shop?category=cat-personal" },
    firstAid: { eyebrow: "Emergency Prep", title: "First Aid", to: "/shop?category=cat-first-aid" }
  };
  const orderedProductSections = (
    Array.isArray(sectionOrderBlock?.data?.order) && sectionOrderBlock.data.order.length
      ? sectionOrderBlock.data.order
      : defaultProductSectionOrder
  )
    .filter((key) => productSectionMeta[key])
    .map((key) => ({ key, ...productSectionMeta[key], items: products[key] || [] }))
    .filter((section) => section.items.length > 0);

  return (
    <>
      {/* Hero Section with Image Slideshow */}
      <section className="hero">
        {/* Slideshow Background Images */}
        <div className="hero-slideshow">
          {slides.map((slide, index) => (
            <div
              key={index}
              className={`hero-slide ${index === activeSlide ? "active" : ""}`}
              style={{ backgroundImage: `url(${slide.url})` }}
            >
              <div className="hero-slide-tint" style={{ background: slide.tint }} />
            </div>
          ))}
        </div>
        <div className="hero-bg-overlay"></div>

        <div className="section-shell hero-content">
          <div className="hero-text-content">
            <span className="eyebrow"><Sparkles size={12} /> Premium Pharmacy</span>
            <h1>{hero?.title || "Premium care, reviewed by pharmacists"}</h1>
            <p>{hero?.subtitle || "Shop trusted essentials, upload prescriptions securely, and choose delivery or store pickup."}</p>
            <div className="hero-status-row">
              <span className={`store-status-dot ${branch.status === "Open" ? "open" : ""}`} />
              <strong>{branch.storeName || "Premium Pharmacy"}</strong>
              <span>{branch.status || "Store status updating"}</span>
            </div>
            <div className="hero-actions">
              <Link className="button ghost" to="/shop">
                Shop Products
              </Link>
            </div>
          </div>

          <div className="hero-visual">
            <div className="hero-feature-cards">
              <div className="hero-card hero-card-1">
                <ShieldCheck size={22} />
                <div>
                  <strong>Verified Pharmacy</strong>
                  <small>All prescriptions reviewed by licensed pharmacists</small>
                </div>
              </div>
              <div className="hero-card hero-card-2">
                <Zap size={22} />
                <div>
                  <strong>Fast Delivery</strong>
                  <small>Same-day delivery &amp; store pickup available</small>
                </div>
              </div>
              <div className="hero-card hero-card-3">
                <Upload size={22} />
                <div>
                  <strong>Easy Upload</strong>
                  <small>Upload prescriptions securely in seconds</small>
                </div>
              </div>
            </div>

            <Link className="hero-product-slider hero-product-link" to={heroProduct.link} aria-label="View featured hero product">
              <img
                src={heroProduct.url}
                alt={heroProduct.alt || "Featured pharmacy product"}
                className="hero-product-img active"
                loading="eager"
                decoding="async"
                fetchPriority="high"
                onError={(event) => {
                  if (!event.currentTarget.src.endsWith("/hero-vitamin-c.jpg")) {
                    event.currentTarget.src = "/hero-vitamin-c.jpg";
                  }
                }}
              />
            </Link>
          </div>
        </div>
      </section>

      {/* Notice Bar / Announcement */}
      {announcement && announcement.status === "Active" && (
        <section className="section-shell announcement-bar">
          <div className="announcement-content">
            <span className="eyebrow">Announcement</span>
            <h3>{announcement.title}</h3>
            <p>{announcement.subtitle || announcement.body}</p>
            {announcement.cta?.text && announcement.cta?.link && (
              <Link className="button secondary" to={announcement.cta.link}>
                {announcement.cta.text}
              </Link>
            )}
          </div>
        </section>
      )}

      {/* Promotional Banner Ads Section */}
      {promo && (
        <section className="section-shell promo-band">
          {promo.image?.url && <img src={promo.image.url} alt={promo.image.alt || ""} loading="lazy" />}
          <div>
            <span className="eyebrow">Current Promotion</span>
            <h2>{promo.title}</h2>
            <p>{promo.subtitle}</p>
            {promoCountdown && (
              <div className="promo-countdown" aria-label="Promotion countdown">
                <span><strong>{promoCountdown.days}</strong>Days</span>
                <span><strong>{promoCountdown.hours}</strong>Hours</span>
                <span><strong>{promoCountdown.minutes}</strong>Min</span>
              </div>
            )}
            <Link className="button primary" to={promo.ctaLink || "/shop?offers=true"}>
              {promo.ctaText || "Shop Offers"}
            </Link>
          </div>
        </section>
      )}

      {/* Trust Badges Section */}
      <section className="section-shell trust-row">
        <span><ShieldCheck size={18} /> Secure uploads</span>
        <span><Sparkles size={18} /> Pharmacist review</span>
        <span><Zap size={18} /> Fast mobile shopping</span>
        <span><MessageCircle size={18} /> Chat support</span>
      </section>

      {recentlyViewed.length > 0 && (
        <SectionRail eyebrow="Continue" title="Recently Viewed" subtitle="Pick up where you left off." to="/shop">
          {recentlyViewed.map((product) => <ProductCard key={product._id} product={product} />)}
        </SectionRail>
      )}

      {buyAgainProducts.length > 0 && (
        <SectionRail eyebrow="Personalized" title="Buy Again" subtitle="Quick picks from your recent orders." to="/profile">
          {buyAgainProducts.map((product) => <ProductCard key={product._id} product={product} />)}
        </SectionRail>
      )}

      {/* Product Sections */}
      {orderedProductSections.map((section) => (
        <SectionRail key={section.key} eyebrow={section.eyebrow} title={section.title} subtitle={section.subtitle} to={section.to}>
          {section.items.map((product) => <ProductCard key={product._id} product={product} />)}
        </SectionRail>
      ))}

      {/* Categories Section */}
      {products.categories.length > 0 && (
        <section className="content-section section-shell">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Departments</span>
              <h2>Popular Categories</h2>
            </div>
            <Link className="button ghost" to="/shop">View Categories</Link>
          </div>
          <div className="category-quick-chips">
            {products.categories.slice(0, 8).map((category) => (
              <Link className="chip outlined" to={`/shop?category=${category._id}`} key={`chip-${category._id}`}>
                {category.name}
              </Link>
            ))}
          </div>
          <div className="category-grid">
            {products.categories.map((category) => (
              <Link className="category-tile" to={`/shop?category=${category._id}`} key={category._id}>
                {category.image?.url && (
                  <img
                    src={category.image.url}
                    alt={category.name}
                    loading="lazy"
                    onError={(e) => { e.currentTarget.style.display = "none"; }}
                  />
                )}
                <strong>{category.name}</strong>
                <small>{category.section || "Shop now"}</small>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Prescription Workflow Section */}
      <section className="section-shell cta-split">
        <div>
          <span className="eyebrow">Prescription Workflow</span>
          <h2>Upload now. Confirmation comes after human review.</h2>
          <p>Prescription-related requests are reviewed by admin/pharmacist staff. The system never auto-approves prescription medicine or provides dosage advice.</p>
          <Link className="button primary" to="/prescription"><Upload size={17} style={{ marginRight: '6px' }} /> Upload Prescription</Link>
        </div>
        <div>
          <span className="eyebrow">Support</span>
          <h2>Need quick help?</h2>
          <p>Chat handles FAQs, pickup/delivery guidance, and order support. Medical questions are escalated for pharmacist/admin review.</p>
          <Link className="button ghost" to="/chat"><MessageCircle size={17} style={{ marginRight: '6px' }} /> Chat Support</Link>
        </div>
      </section>

      {/* WhatsApp / Contact CTA Billboard */}
      {whatsappUrl && (
        <section className="section-shell whatsapp-billboard">
          <div className="whatsapp-billboard-inner">
            <div className="whatsapp-icon-pulse">
              <MessageCircle size={28} />
            </div>
            <div className="whatsapp-billboard-content">
              <span className="eyebrow">Direct Contact</span>
              <h2>Chat Directly on WhatsApp</h2>
              <p>Have questions about availability, your pickup orders, or opening hours? Connect with our pharmacy support team instantly for real-time human assistance.</p>
            </div>
            <div className="whatsapp-billboard-action">
              <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="button primary whatsapp-btn">
                <MessageCircle size={16} style={{ marginRight: '6px' }} /> Message Us
              </a>
            </div>
          </div>
        </section>
      )}

      {/* Health Tips Section */}
      {products.tips.length > 0 && (
        <section className="content-section section-shell">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Learn</span>
              <h2>Health Tips</h2>
            </div>
            <Link className="button ghost" to="/health-tips">View All</Link>
          </div>
          <div className="article-grid">
            {products.tips.map((tip) => (
              <Link className="article-card" key={tip._id} to="/health-tips" style={{ textDecoration: "none", color: "inherit" }}>
                {tip.image?.url && (
                  <img
                    src={tip.image.url}
                    alt={tip.title || ""}
                    loading="lazy"
                    onError={(e) => { e.currentTarget.style.display = "none"; }}
                  />
                )}
                <h3>{tip.title}</h3>
                <p>{tip.excerpt}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* FAQ Section */}
      {faq.length > 0 && (
        <section className="section-shell faq-preview">
          <span className="eyebrow">FAQ</span>
          {faq.map((item) => (
            <details key={item._id}>
              <summary>{item.question}</summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </section>
      )}

    </>
  );
}

function getCountdown(endsAt, now) {
  if (!endsAt) return null;
  const remaining = new Date(endsAt).getTime() - now;
  if (!Number.isFinite(remaining) || remaining <= 0) return null;
  const minutesTotal = Math.floor(remaining / 60000);
  return {
    days: Math.floor(minutesTotal / 1440),
    hours: Math.floor((minutesTotal % 1440) / 60),
    minutes: minutesTotal % 60
  };
}

function orderItemsToProducts(orders) {
  const byId = new Map();
  for (const order of orders) {
    for (const item of order.items || []) {
      const rawProduct = item.product;
      const productId = typeof rawProduct === "object" ? rawProduct?._id : rawProduct;
      const key = productId || item.name;
      if (!key || byId.has(String(key))) continue;
      byId.set(String(key), {
        _id: productId || item._id,
        name: item.name,
        slug: typeof rawProduct === "object" ? rawProduct?.slug : undefined,
        images: item.image ? [{ url: item.image, alt: item.name }] : [],
        price: item.price,
        compareAtPrice: item.compareAtPrice,
        stockStatus: "Available",
        isPrescriptionRequired: item.requiresPrescription,
        category: { name: "Purchased before" }
      });
    }
  }
  return Array.from(byId.values()).slice(0, 8);
}
