import { useState, useEffect } from "react";
import { X } from "lucide-react";
import { api } from "../lib/api.js";
import { ResourceTable } from "../components/ResourceTable.jsx";

export function ContentCmsPage({ section }) {
  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">{section?.key || "content"}</span>
        <h1>{section?.label || "Content / CMS"}</h1>
        <p>{section?.description || "Hero, announcements, homepage order, pages, CTA content."}</p>
      </div>
      <div className="settings-stack">
        <HeroContentEditor />
        <ResourceTable section={section} />
      </div>
    </section>
  );
}

function HeroContentEditor() {
  const [heroId, setHeroId] = useState("");
  const [products, setProducts] = useState([]);
  const [productSearch, setProductSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({
    title: "",
    subtitle: "",
    ctaText: "Upload Prescription",
    ctaLink: "/prescription",
    foregroundProduct: "",
    foregroundImageUrl: "",
    foregroundImageAlt: "",
    foregroundLink: "",
    status: "Active"
  });

  useEffect(() => {
    api("/admin/content?type=home_hero&limit=1")
      .then((data) => {
        const hero = data.docs?.[0];
        if (!hero) return;
        const productId = typeof hero.foregroundProduct === "object" ? hero.foregroundProduct?._id : hero.foregroundProduct;
        setHeroId(hero._id);
        setForm({
          title: hero.title || "",
          subtitle: hero.subtitle || "",
          ctaText: hero.cta?.text || "Upload Prescription",
          ctaLink: hero.cta?.link || "/prescription",
          foregroundProduct: productId || "",
          foregroundImageUrl: hero.foregroundImage?.url || hero.data?.foregroundImage?.url || "",
          foregroundImageAlt: hero.foregroundImage?.alt || hero.data?.foregroundImage?.alt || "",
          foregroundLink: hero.foregroundLink || hero.data?.foregroundLink || "",
          status: hero.status || "Active"
        });
        if (hero.foregroundProduct && typeof hero.foregroundProduct === "object") {
          setProducts([hero.foregroundProduct]);
        }
      })
      .catch(() => setMessage("Could not load home hero content."));
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      api(`/admin/products?search=${encodeURIComponent(productSearch)}&limit=12`)
        .then((data) => setProducts(data.docs || []))
        .catch(() => {});
    }, 260);
    return () => window.clearTimeout(id);
  }, [productSearch]);

  const selectedProduct = products.find((product) => product._id === form.foregroundProduct);
  const selectedProductLink = selectedProduct?.slug ? `/products/${selectedProduct.slug}` : "";

  const update = (field, value) => setForm((current) => ({ ...current, [field]: value }));

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSaving(true);
    setMessage("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("purpose", "banner_image");
      formData.append("access", "public");

      const responseData = await api("/uploads", {
        method: "POST",
        body: formData
      });
      
      const url = responseData.url;
      update("foregroundImageUrl", url);
      setMessage("Hero image uploaded to Cloudinary successfully.");
    } catch (err) {
      console.error(err);
      setMessage(err.message || "Failed to upload image.");
    } finally {
      setSaving(false);
    }
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    const payload = {
      key: "home-hero",
      type: "home_hero",
      title: form.title,
      subtitle: form.subtitle,
      cta: { text: form.ctaText, link: form.ctaLink },
      foregroundProduct: form.foregroundProduct || null,
      foregroundImage: {
        url: form.foregroundImageUrl || selectedProduct?.images?.[0]?.url || "",
        alt: form.foregroundImageAlt || selectedProduct?.name || "Featured pharmacy product"
      },
      foregroundLink: form.foregroundLink || selectedProductLink || "/shop",
      status: form.status,
      displayOrder: 1
    };

    try {
      const saved = heroId
        ? await api(`/admin/content/${heroId}`, { method: "PATCH", body: JSON.stringify(payload) })
        : await api("/admin/content", { method: "POST", body: JSON.stringify(payload) });
      setHeroId(saved._id);
      setMessage("Home hero product saved. Storefront updates from API content.");
    } catch (error) {
      setMessage(error.message || "Failed to save home hero product.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="resource-card form-grid" onSubmit={save}>
      <div className="wide">
        <span className="eyebrow">Homepage Hero</span>
        <h2>Featured product image and link</h2>
        <p>Choose the product shown in the store hero. Customers can click the image to open that product page.</p>
      </div>
      <label>Hero title
        <input value={form.title} onChange={(e) => update("title", e.target.value)} />
      </label>
      <label>Hero subtitle
        <input value={form.subtitle} onChange={(e) => update("subtitle", e.target.value)} />
      </label>
      <label>CTA text
        <input value={form.ctaText} onChange={(e) => update("ctaText", e.target.value)} />
      </label>
      <label>CTA link
        <input value={form.ctaLink} onChange={(e) => update("ctaLink", e.target.value)} />
      </label>
      <label>Search hero product
        <input value={productSearch} onChange={(e) => setProductSearch(e.target.value)} placeholder="Search products by name, SKU, brand..." />
      </label>
      <label>Selected hero product
        <select value={form.foregroundProduct} onChange={(e) => update("foregroundProduct", e.target.value)}>
          <option value="">No product selected</option>
          {products.map((product) => (
            <option key={product._id} value={product._id}>{product.name}</option>
          ))}
        </select>
      </label>

      <div className="wide image-upload-area" style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '20px', alignItems: 'center' }}>
        <div>
          <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '8px' }}>Hero Image Upload</label>
          <div className="image-upload-instructions">
            <p style={{ margin: 0 }}>Select or drag a transparent/clean product photo for the homepage hero section.</p>
            <input 
              type="file" 
              aria-label="Upload homepage hero image"
              accept="image/*" 
              className="file-input" 
              style={{ display: 'block', marginTop: '10px' }} 
              onChange={handleUpload} 
              disabled={saving}
            />
          </div>
        </div>
        <div>
          {form.foregroundImageUrl ? (
            <div className="image-preview-grid">
              <div className="image-preview-item" style={{ position: 'relative' }}>
                <img src={form.foregroundImageUrl} alt="Preview" />
                <div className="image-overlay">
                  <button 
                    type="button" 
                    className="image-remove-btn" 
                    onClick={() => update("foregroundImageUrl", "")}
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="empty-preview" style={{ width: '112px', height: '112px', display: 'grid', placeItems: 'center', border: '1px dashed var(--line)', borderRadius: '15px', color: 'var(--muted)', fontSize: '0.8rem' }}>
              No image
            </div>
          )}
        </div>
      </div>

      <label className="wide">Override image URL
        <input value={form.foregroundImageUrl} onChange={(e) => update("foregroundImageUrl", e.target.value)} placeholder="Optional Cloudinary/product image URL" />
      </label>
      <label>Image alt text
        <input value={form.foregroundImageAlt} onChange={(e) => update("foregroundImageAlt", e.target.value)} />
      </label>
      <label>Override click link
        <input value={form.foregroundLink} onChange={(e) => update("foregroundLink", e.target.value)} placeholder={selectedProductLink || "/shop"} />
      </label>
      <label>Status
        <select value={form.status} onChange={(e) => update("status", e.target.value)}>
          <option>Active</option>
          <option>Draft</option>
          <option>Hidden</option>
        </select>
      </label>
      {message && <p className="wide" style={{ fontWeight: 800, color: 'var(--accent)' }}>{message}</p>}
      <button className="button primary wide" type="submit" disabled={saving}>
        {saving ? "Saving..." : "Save hero product"}
      </button>
    </form>
  );
}
