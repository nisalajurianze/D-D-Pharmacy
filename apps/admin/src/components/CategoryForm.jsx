import { useState, useEffect } from "react";
import { api } from "../lib/api.js";
import { FormComponents } from "./FormComponents.jsx";
import { ModalDrawer } from "./ModalDrawer.jsx";
import { showToast } from "./ToastProvider.jsx";
import { X } from "lucide-react";

function emptyCategoryForm() {
  return {
    name: "",
    slug: "",
    description: "",
    parent: "",
    section: "",
    status: "Active",
    displayOrder: "0",
    seoTitle: "",
    seoDescription: "",
    imageUrl: "",
    imagePublicId: "",
    imageAlt: ""
  };
}

export function CategoryForm({ category = null, onSave, onCancel }) {
  const [formData, setFormData] = useState(emptyCategoryForm);

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [imagePreview, setImagePreview] = useState(null);

  useEffect(() => {
    const defaults = emptyCategoryForm();
    if (category) {
      setFormData({
        ...defaults,
        name: category.name || "",
        slug: category.slug || "",
        description: category.description || "",
        parent: category.parent?._id || (typeof category.parent === "string" ? category.parent : "") || "",
        section: category.section || "",
        status: category.status || "Active",
        displayOrder: category.displayOrder?.toString() || "0",
        seoTitle: category.seoTitle || "",
        seoDescription: category.seoDescription || "",
        imageUrl: category.image?.url || "",
        imagePublicId: category.image?.publicId || "",
        imageAlt: category.image?.alt || ""
      });
      
      // Set image preview
      if (category.image?.url) {
        setImagePreview({
          url: category.image.url,
          publicId: category.image.publicId,
          alt: category.image.alt || ""
        });
      } else {
        setImagePreview(null);
      }
    } else {
      setFormData(defaults);
      setImagePreview(null);
    }
    
    // Load parent categories (excluding self to prevent circular references)
    loadParentCategories();
  }, [category]);

  const loadParentCategories = async () => {
    try {
      const params = new URLSearchParams();
      params.set("limit", "100");
      params.set("status", "Active");
      
      const data = await api(`/admin/categories?${params.toString()}`);
      let allCategories = data.docs || [];
      
      // Filter out the current category to prevent circular reference
      if (category && category._id) {
        allCategories = allCategories.filter(cat => cat._id !== category._id);
      }
      
      setCategories(allCategories);
    } catch (error) {
      console.error("Failed to load parent categories:", error);
    }
  };

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value
    }));
  };

  const handleImageUpload = async (file) => {
    if (!file) return;
    
    const formData = new FormData();
    formData.append("file", file);
    formData.append("purpose", "category_image");
    formData.append("access", "public");
    
    try {
      const response = await api("/uploads", {
        method: "POST",
        body: formData
      });
      
      setFormData(prev => ({
        ...prev,
        imageUrl: response.url,
        imagePublicId: response.publicId,
        imageAlt: file.name.split('.')[0]
      }));
      
      setImagePreview({
        url: response.url,
        publicId: response.publicId,
        alt: file.name.split('.')[0]
      });
    } catch (error) {
      console.error("Image upload failed:", error);
      showToast(error.message || "Image upload failed.", "error");
    }
  };

  const removeImage = () => {
    setFormData(prev => ({
      ...prev,
      imageUrl: "",
      imagePublicId: "",
      imageAlt: ""
    }));
    setImagePreview(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    
    try {
      const isEditing = Boolean(category && category._id);
      const categoryData = {
        ...formData,
        displayOrder: parseInt(formData.displayOrder) || 0,
        parent: formData.parent ? formData.parent : (isEditing ? null : undefined),
        image: formData.imageUrl
          ? {
              url: formData.imageUrl,
              publicId: formData.imagePublicId,
              alt: formData.imageAlt
            }
          : {}
      };
      delete categoryData.imageUrl;
      delete categoryData.imagePublicId;
      delete categoryData.imageAlt;

      if (!isEditing) {
        Object.keys(categoryData).forEach((key) => {
          if (categoryData[key] === "" || categoryData[key] === null || categoryData[key] === undefined) {
            delete categoryData[key];
          }
        });
      } else if (!categoryData.slug) {
        delete categoryData.slug;
      }
      
      let result;
      if (category && category._id) {
        // Update existing category
        result = await api(`/admin/categories/${category._id}`, {
          method: "PATCH",
          body: JSON.stringify(categoryData),
          headers: { "Content-Type": "application/json" }
        });
      } else {
        // Create new category
        result = await api("/admin/categories", {
          method: "POST",
          body: JSON.stringify(categoryData),
          headers: { "Content-Type": "application/json" }
        });
      }
      
      if (onSave) onSave(result);
    } catch (error) {
      console.error("Failed to save category:", error);
      showToast(error.message || "Failed to save category.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDrawer isOpen={true} onClose={onCancel} title={category ? `Edit ${category.name || "Category"}` : "Add New Category"} size="lg">
      <form onSubmit={handleSubmit} className="form-grid">
        <div className="form-column">
          <h3>Category Information</h3>
          
          <FormComponents.Input
            label="Category Name*"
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
          
          <FormComponents.Select
            label="Parent Category"
            name="parent"
            value={formData.parent}
            onChange={handleInputChange}
            options={[
              { value: "", label: "None (Top Level)" },
              ...categories.map(cat => ({ 
                value: cat._id, 
                label: cat.name 
              }))
            ]}
            placeholder="Select parent category"
          />
          
          <FormComponents.Input
            label="Section"
            name="section"
            value={formData.section}
            onChange={handleInputChange}
            placeholder="e.g., Vitamins, Baby Care, Personal Care"
          />
          
          <FormComponents.Select
            label="Status*"
            name="status"
            value={formData.status}
            onChange={handleInputChange}
            options={[
              { value: "Active", label: "Active" },
              { value: "Hidden", label: "Hidden" }
            ]}
            required
          />
          
          <FormComponents.Input
            label="Display Order"
            name="displayOrder"
            type="number"
            min="0"
            value={formData.displayOrder}
            onChange={handleInputChange}
            placeholder="0"
          />
          
          <FormComponents.Textarea
            label="Description"
            name="description"
            value={formData.description}
            onChange={handleInputChange}
          />
          
          <FormComponents.Input
            label="SEO Title"
            name="seoTitle"
            value={formData.seoTitle}
            onChange={handleInputChange}
            placeholder="Optimized title for search engines"
          />
          
          <FormComponents.Textarea
            label="SEO Description"
            name="seoDescription"
            value={formData.seoDescription}
            onChange={handleInputChange}
            placeholder="Optimized description for search engines"
          />
        </div>
        
        <div className="form-column">
          <h3>Category Image</h3>
          <div
            className="image-upload-area"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer?.files?.[0]) handleImageUpload(e.dataTransfer.files[0]);
            }}
          >
            {imagePreview ? (
              <div className="image-preview">
                <img
                  src={imagePreview.url}
                  alt={imagePreview.alt || "Category image"}
                  onError={(e) => { e.currentTarget.style.opacity = "0.25"; }}
                />
                <button 
                  type="button" 
                  onClick={removeImage}
                  className="image-remove-btn"
                  aria-label="Remove category image"
                >
                  <X size={16} />
                </button>
              </div>
            ) : (
              <div className="image-placeholder">
                <p>No image selected</p>
              </div>
            )}
            <div className="image-upload-instructions">
              <p>Drag & drop image here or click to browse</p>
              <p>Supported formats: JPG, PNG, WEBP (policy-controlled size limit)</p>
            </div>
            <input 
              type="file" 
              accept="image/*"
              onChange={(e) => handleImageUpload(e.target.files[0])}
              className="file-input"
            />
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
            {saving ? "Saving..." : category ? "Update Category" : "Create Category"}
          </button>
        </div>
      </form>
    </ModalDrawer>
  );
}
