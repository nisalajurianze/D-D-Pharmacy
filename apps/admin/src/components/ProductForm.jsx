import { useState, useEffect } from "react";
import { api } from "../lib/api.js";
import { FormComponents } from "./FormComponents.jsx";
import { ModalDrawer } from "./ModalDrawer.jsx";
import { showToast } from "./ToastProvider.jsx";
import { Plus, Trash2, X } from "lucide-react";

function emptyProductForm() {
  return {
    name: "",
    slug: "",
    brand: "",
    sku: "",
    barcode: "",
    category: "",
    supplier: "",
    tags: "",
    keywords: "",
    description: "",
    safeNotes: "For medicine-related questions, please contact the pharmacist/admin. This product page does not provide diagnosis or dosage advice.",
    price: "",
    compareAtPrice: "",
    discountBadge: "",
    stockQuantity: "",
    lowStockThreshold: "5",
    expiryDate: "",
    batchNumber: "",
    medicineClassification: "OTC",
    isPrescriptionRequired: false,
    isVisible: true,
    isFeatured: false,
    isBestSelling: false,
    isSpecialOffer: false,
    frequentlyBoughtTogether: [],
    variants: [],
    images: []
  };
}

export function ProductForm({ product = null, onSave, onCancel }) {
  const [formData, setFormData] = useState(emptyProductForm);

  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [referenceProducts, setReferenceProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [imagePreview, setImagePreview] = useState([]);

  useEffect(() => {
    const defaults = emptyProductForm();
    if (product) {
      setFormData({
        ...defaults,
        name: product.name || "",
        slug: product.slug || "",
        brand: product.brand || "",
        sku: product.sku || "",
        barcode: product.barcode || "",
        category: product.category?._id || "",
        supplier: product.supplier?._id || "",
        tags: product.tags?.join(", ") || "",
        keywords: product.keywords?.join(", ") || "",
        description: product.description || "",
        safeNotes: product.safeNotes || defaults.safeNotes,
        price: product.price?.toString() || "",
        compareAtPrice: product.compareAtPrice?.toString() || "",
        discountBadge: product.discountBadge || "",
        stockQuantity: product.stockQuantity?.toString() || "",
        lowStockThreshold: product.lowStockThreshold?.toString() || "5",
        expiryDate: product.expiryDate ? new Date(product.expiryDate).toISOString().split('T')[0] : "",
        batchNumber: product.batchNumber || "",
        medicineClassification: product.medicineClassification || (product.isPrescriptionRequired ? "Prescription" : "OTC"),
        isPrescriptionRequired: product.isPrescriptionRequired ?? false,
        isVisible: product.isVisible ?? true,
        isFeatured: product.isFeatured ?? false,
        isBestSelling: product.isBestSelling ?? false,
        isSpecialOffer: product.isSpecialOffer ?? false,
        frequentlyBoughtTogether: (product.frequentlyBoughtTogether || []).map((item) => item?._id || item),
        variants: product.variants || [],
        images: product.images || []
      });
      
      // Set image preview
      setImagePreview((product.images || []).map(img => ({
        url: img.url,
        publicId: img.publicId,
        alt: img.alt || ""
      })));
    } else {
      setFormData(defaults);
      setImagePreview([]);
    }
    
    // Load categories and suppliers
    loadReferenceData();
  }, [product]);

  const loadReferenceData = async () => {
    try {
      const [cats, sups, products] = await Promise.all([
        api("/admin/categories?limit=100"),
        api("/admin/suppliers?limit=100"),
        api("/admin/products?limit=100&sort=name")
      ]);
      
      setCategories(cats.docs || []);
      setSuppliers(sups.docs || []);
      setReferenceProducts(products.docs || []);
    } catch (error) {
      console.error("Failed to load reference data:", error);
    }
  };

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value
    }));
  };

  const handleTagsChange = (e) => {
    setFormData(prev => ({
      ...prev,
      tags: e.target.value
    }));
  };

  const handleKeywordsChange = (e) => {
    setFormData(prev => ({
      ...prev,
      keywords: e.target.value
    }));
  };

  const handleFrequentlyBoughtTogetherChange = (event) => {
    setFormData((prev) => ({
      ...prev,
      frequentlyBoughtTogether: Array.from(event.target.selectedOptions, (option) => option.value).slice(0, 8)
    }));
  };

  const handleImageUpload = async (files) => {
    if (!files || files.length === 0) return;
    const fileList = Array.from(files);
    
    try {
      const response = await Promise.all(fileList.map((file) => {
        const body = new FormData();
        body.append("file", file);
        body.append("purpose", "product_image");
        body.append("access", "public");
        return api("/uploads", { method: "POST", body });
      }));
      
      const newImages = response.map((asset, index) => ({
        url: asset.url,
        publicId: asset.publicId,
        alt: fileList[index].name.split('.')[0],
        width: asset.width,
        height: asset.height,
        displayOrder: index
      }));
      
      setFormData(prev => ({
        ...prev,
        images: [...prev.images, ...newImages]
      }));
      
      setImagePreview(prev => [...prev, ...newImages.map(img => ({
        url: img.url,
        publicId: img.publicId,
        alt: img.alt
      }))]);
    } catch (error) {
      console.error("Image upload failed:", error);
      showToast(error.message || "Image upload failed.", "error");
    }
  };

  const removeImage = (index) => {
    setFormData(prev => {
      const newImages = [...prev.images];
      newImages.splice(index, 1);
      return { ...prev, images: newImages };
    });
    
    setImagePreview(prev => {
      const newPreview = [...prev];
      newPreview.splice(index, 1);
      return newPreview;
    });
  };

  const addVariant = () => {
    setFormData((prev) => ({
      ...prev,
      variants: [...prev.variants, { label: "", sku: "", barcode: "", price: "", compareAtPrice: "", stockQuantity: "0" }]
    }));
  };

  const updateVariant = (index, field, value) => {
    setFormData((prev) => ({
      ...prev,
      variants: prev.variants.map((variant, variantIndex) => variantIndex === index ? { ...variant, [field]: value } : variant)
    }));
  };

  const removeVariant = (index) => {
    setFormData((prev) => ({ ...prev, variants: prev.variants.filter((_, variantIndex) => variantIndex !== index) }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    
    try {
      // Prepare product data
      const isEditing = Boolean(product && product._id);
      const productData = {
        ...formData,
        price: parseFloat(formData.price) || 0,
        compareAtPrice: formData.compareAtPrice !== "" ? parseFloat(formData.compareAtPrice) : (isEditing ? null : undefined),
        stockQuantity: parseInt(formData.stockQuantity) || 0,
        lowStockThreshold: parseInt(formData.lowStockThreshold) || 5,
        expiryDate: formData.expiryDate ? formData.expiryDate : (isEditing ? null : undefined),
        supplier: formData.supplier ? formData.supplier : (isEditing ? null : undefined),
        tags: formData.tags.split(",").map(tag => tag.trim()).filter(tag => tag.length > 0),
        keywords: formData.keywords.split(",").map(keyword => keyword.trim()).filter(keyword => keyword.length > 0),
        variants: formData.variants.map((variant) => ({
          ...variant,
          price: parseFloat(variant.price) || 0,
          compareAtPrice: variant.compareAtPrice !== "" && variant.compareAtPrice != null ? parseFloat(variant.compareAtPrice) : null,
          stockQuantity: parseInt(variant.stockQuantity) || 0
        }))
      };

      if (!isEditing) {
        Object.keys(productData).forEach((key) => {
          if (productData[key] === "" || productData[key] === null || productData[key] === undefined) {
            delete productData[key];
          }
        });
      } else if (!productData.slug) {
        delete productData.slug;
      }
      
      let result;
      if (product && product._id) {
        // Update existing product
        result = await api(`/admin/products/${product._id}`, {
          method: "PATCH",
          body: JSON.stringify(productData),
          headers: { "Content-Type": "application/json" }
        });
      } else {
        // Create new product
        result = await api("/admin/products", {
          method: "POST",
          body: JSON.stringify(productData),
          headers: { "Content-Type": "application/json" }
        });
      }
      
      if (onSave) onSave(result);
    } catch (error) {
      console.error("Failed to save product:", error);
      showToast(error.message || "Failed to save product.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDrawer isOpen={true} onClose={onCancel} title={product ? `Edit ${product.name || "Product"}` : "Add New Product"} size="xl">
      <form onSubmit={handleSubmit} className="form-grid">
        <div className="form-column">
          <h3>Product Information</h3>
          
          <FormComponents.Input
            label="Product Name*"
            name="name"
            value={formData.name}
            onChange={handleInputChange}
            required
          />
          
          <FormComponents.Input
            label="Slug (URL identifier)"
            name="slug"
            value={formData.slug}
            onChange={handleInputChange}
            helperText="Auto-generated from name if left blank"
          />
          
          <FormComponents.Input
            label="Brand"
            name="brand"
            value={formData.brand}
            onChange={handleInputChange}
          />
          
          <FormComponents.Input
            label="SKU (Stock Keeping Unit)"
            name="sku"
            value={formData.sku}
            onChange={handleInputChange}
          />

          <FormComponents.Input
            label="Barcode / QR Lookup Code"
            name="barcode"
            value={formData.barcode}
            onChange={handleInputChange}
            placeholder="Scan or enter the product barcode"
          />
          
          <FormComponents.Select
            label="Category*"
            name="category"
            value={formData.category}
            onChange={handleInputChange}
            options={categories.map(cat => ({ 
              value: cat._id, 
              label: cat.name 
            }))}
            required
            includePlaceholder
          />

          <FormComponents.Select
            label="Medicine Classification (NMRA)"
            name="medicineClassification"
            value={formData.medicineClassification || "OTC"}
            onChange={(e) => {
              const val = e.target.value;
              setFormData((prev) => ({
                ...prev,
                medicineClassification: val,
                isPrescriptionRequired: ["Prescription", "Controlled"].includes(val)
              }));
            }}
            options={[
              { value: "OTC", label: "OTC (Over-The-Counter)" },
              { value: "Pharmacy-Only", label: "Pharmacy-Only (Behind the counter)" },
              { value: "Prescription", label: "Prescription (Rx Doctor Note Required)" },
              { value: "Controlled", label: "Controlled (Dangerous / Scheduled Drug)" }
            ]}
            helperText="Regulates Rx upload requirement and clinical safety checks"
          />
          
          <FormComponents.Select
            label="Supplier"
            name="supplier"
            value={formData.supplier}
            onChange={handleInputChange}
            options={suppliers.map(sup => ({ 
              value: sup._id, 
              label: sup.name 
            }))}
            includePlaceholder
          />
          
          <FormComponents.Textarea
            label="Tags (comma-separated)"
            name="tags"
            value={formData.tags}
            onChange={handleTagsChange}
            placeholder="vitamin, supplement, immunity"
          />
          
          <FormComponents.Textarea
            label="Keywords for search (comma-separated)"
            name="keywords"
            value={formData.keywords}
            onChange={handleKeywordsChange}
            placeholder="vitamin c, ascorbic acid, immune booster"
          />
          
          <FormComponents.Textarea
            label="Description"
            name="description"
            value={formData.description}
            onChange={handleInputChange}
          />
          
          <FormComponents.Textarea
            label="Safety Notes"
            name="safeNotes"
            value={formData.safeNotes}
            onChange={handleInputChange}
          />
        </div>
        
        <div className="form-column">
          <h3>Pricing & Inventory</h3>
          
          <FormComponents.Input
            label="Price*"
            name="price"
            type="number"
            min="0"
            step="0.01"
            value={formData.price}
            onChange={handleInputChange}
            required
            placeholder="0.00"
          />
          
          <FormComponents.Input
            label="Compare At Price (Original Price)"
            name="compareAtPrice"
            type="number"
            min="0"
            step="0.01"
            value={formData.compareAtPrice}
            onChange={handleInputChange}
          />
          
          <FormComponents.Input
            label="Discount Badge"
            name="discountBadge"
            value={formData.discountBadge}
            onChange={handleInputChange}
            placeholder="e.g., 20% OFF, Buy 1 Get 1"
          />
          
          <FormComponents.Input
            label="Stock Quantity*"
            name="stockQuantity"
            type="number"
            min="0"
            value={formData.stockQuantity}
            onChange={handleInputChange}
            required
          />
          
          <FormComponents.Input
            label="Low Stock Threshold*"
            name="lowStockThreshold"
            type="number"
            min="0"
            value={formData.lowStockThreshold}
            onChange={handleInputChange}
            required
            placeholder="5"
          />
          
          <FormComponents.Input
            label="Batch Number"
            name="batchNumber"
            value={formData.batchNumber}
            onChange={handleInputChange}
            placeholder="e.g., BATCH001, LOT202605"
          />
          
          <FormComponents.Input
            label="Expiry Date"
            name="expiryDate"
            type="date"
            value={formData.expiryDate}
            onChange={handleInputChange}
          />
          
          <div className="checkbox-group">
            <div className="checkbox-row">
              <FormComponents.Checkbox
                label="Prescription Required"
                name="isPrescriptionRequired"
                checked={formData.isPrescriptionRequired}
                onChange={handleInputChange}
              />
            </div>
            <div className="checkbox-row">
              <FormComponents.Checkbox
                label="Visible in Store"
                name="isVisible"
                checked={formData.isVisible}
                onChange={handleInputChange}
              />
            </div>
            <div className="checkbox-row">
              <FormComponents.Checkbox
                label="Featured Product"
                name="isFeatured"
                checked={formData.isFeatured}
                onChange={handleInputChange}
              />
            </div>
            <div className="checkbox-row">
              <FormComponents.Checkbox
                label="Best Selling"
                name="isBestSelling"
                checked={formData.isBestSelling}
                onChange={handleInputChange}
              />
            </div>
            <div className="checkbox-row">
              <FormComponents.Checkbox
                label="Special Offer"
                name="isSpecialOffer"
                checked={formData.isSpecialOffer}
                onChange={handleInputChange}
              />
            </div>
          </div>
        </div>
        
        <div className="form-column-full">
          <div className="form-actions form-actions-split">
            <div>
              <h3>Sellable Packs &amp; Variants</h3>
              <p className="text-muted">Optional pack sizes or formulations with their own SKU, barcode, price, and stock.</p>
            </div>
            <button type="button" className="button ghost small" onClick={addVariant}><Plus size={15} /> Add variant</button>
          </div>
          {formData.variants.length > 0 && (
            <div className="variant-editor-grid">
              {formData.variants.map((variant, index) => (
                <div className="variant-editor-row" key={variant._id || index}>
                  <FormComponents.Input label="Label*" value={variant.label} onChange={(event) => updateVariant(index, "label", event.target.value)} placeholder="30 tablets" required />
                  <FormComponents.Input label="SKU*" value={variant.sku} onChange={(event) => updateVariant(index, "sku", event.target.value)} placeholder="VITC-30" required />
                  <FormComponents.Input label="Barcode" value={variant.barcode || ""} onChange={(event) => updateVariant(index, "barcode", event.target.value)} />
                  <FormComponents.Input label="Price*" type="number" min="0" step="0.01" value={variant.price} onChange={(event) => updateVariant(index, "price", event.target.value)} required />
                  <FormComponents.Input label="Compare price" type="number" min="0" step="0.01" value={variant.compareAtPrice || ""} onChange={(event) => updateVariant(index, "compareAtPrice", event.target.value)} />
                  <FormComponents.Input label="Stock*" type="number" min="0" value={variant.stockQuantity} onChange={(event) => updateVariant(index, "stockQuantity", event.target.value)} required />
                  <button type="button" className="icon-button danger" onClick={() => removeVariant(index)} aria-label={`Remove ${variant.label || "variant"}`}><Trash2 size={16} /></button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="form-column-full">
          <h3>Frequently Bought Together</h3>
          <label className="form-field">
            <span>Curated companion products</span>
            <select
              multiple
              size="6"
              value={formData.frequentlyBoughtTogether}
              onChange={handleFrequentlyBoughtTogetherChange}
            >
              {referenceProducts
                .filter((item) => item._id !== product?._id)
                .map((item) => (
                  <option key={item._id} value={item._id}>
                    {item.name}{item.sku ? ` (${item.sku})` : ""}
                  </option>
                ))}
            </select>
            <small className="text-muted">Select up to 8 products. Customers can add the curated group from the product details page.</small>
          </label>
        </div>

        <div className="form-column-full">
          <h3>Product Images</h3>
          <div
            className="image-upload-area"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer?.files?.length) handleImageUpload(e.dataTransfer.files);
            }}
          >
            <div className="image-upload-instructions">
              <p>Drag & drop images here or click to browse</p>
              <p>Supported formats: JPG, PNG, WEBP (policy-controlled size limit)</p>
            </div>
            <input 
              type="file" 
              accept="image/*" 
              multiple
              onChange={(e) => handleImageUpload(e.target.files)}
              className="file-input"
            />
            <div className="image-preview-grid">
              {imagePreview.length > 0 ? (
                imagePreview.map((img, index) => (
                  <div key={img.publicId || img.url || index} className="image-preview-item">
                    <img
                      src={img.url}
                      alt={img.alt || `Product image ${index + 1}`}
                      onError={(e) => { e.currentTarget.style.opacity = "0.25"; }}
                    />
                    <div className="image-overlay">
                      <button 
                        type="button" 
                        onClick={() => removeImage(index)}
                        className="image-remove-btn"
                        aria-label={`Remove product image ${index + 1}`}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="empty-preview">No images uploaded</div>
              )}
            </div>
          </div>
        </div>
        
        <div className="form-actions">
          <button 
            type="button" 
            onClick={onCancel}
            className="button ghost"
          >
            Cancel
          </button>
          <button 
            type="submit" 
            disabled={saving}
            className="button primary"
          >
            {saving ? "Saving..." : product ? "Update Product" : "Create Product"}
          </button>
        </div>
      </form>
    </ModalDrawer>
  );
}
