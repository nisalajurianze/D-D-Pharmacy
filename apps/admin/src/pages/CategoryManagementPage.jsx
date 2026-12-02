import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, GripVertical, Plus, Save, Search } from "lucide-react";
import { api } from "../lib/api.js";
import { CategoryForm } from "../components/CategoryForm.jsx";
import { TableSkeleton } from "../components/Skeleton.jsx";
import { showToast } from "../components/ToastProvider.jsx";

export function CategoryManagementPage() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [orderDirty, setOrderDirty] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  const [draggingId, setDraggingId] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadCategories();
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchQuery, statusFilter]);

  const loadCategories = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.set("search", searchQuery);
      params.set("limit", "100");
      if (statusFilter) params.set("status", statusFilter);
      params.set("sort", "displayOrder name");
      
      const data = await api(`/admin/categories?${params.toString()}`);
      setCategories(data.docs || []);
      setOrderDirty(false);
    } catch (error) {
      console.error("Failed to load categories:", error);
      setCategories([]);
      showToast(error.message || "Failed to load categories.", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleSearchChange = (e) => {
    setSearchQuery(e.target.value);
  };

  const handleCreateCategory = () => {
    setSelectedCategory(null);
    setIsEditing(false);
    setFormOpen(true);
  };

  const handleEditCategory = (category) => {
    setSelectedCategory(category);
    setIsEditing(true);
    setFormOpen(true);
  };

  const handleDeleteCategory = async (categoryId) => {
    setDeletingId(categoryId);
    try {
      await api(`/admin/categories/${categoryId}`, { method: "DELETE" });
      setCategories(prev => prev.filter(c => c._id !== categoryId));
      setDeleteConfirmId(null);
      showToast("Category deleted.", "success");
    } catch (error) {
      console.error("Failed to delete category:", error);
      showToast(error.message || "Failed to delete category.", "error");
    } finally {
      setDeletingId(null);
    }
  };

  const moveCategory = (index, direction) => {
    setCategories((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next.map((category, orderIndex) => ({ ...category, displayOrder: orderIndex + 1 }));
    });
    setOrderDirty(true);
  };

  const dropCategory = (targetId) => {
    if (!draggingId || draggingId === targetId) return setDraggingId("");
    setCategories((current) => {
      const sourceIndex = current.findIndex((category) => category._id === draggingId);
      const targetIndex = current.findIndex((category) => category._id === targetId);
      if (sourceIndex < 0 || targetIndex < 0) return current;
      const next = [...current];
      const [moved] = next.splice(sourceIndex, 1);
      next.splice(targetIndex, 0, moved);
      return next.map((category, index) => ({ ...category, displayOrder: index + 1 }));
    });
    setDraggingId("");
    setOrderDirty(true);
  };

  const saveCategoryOrder = async () => {
    setSavingOrder(true);
    try {
      await api("/admin/categories/reorder", {
        method: "PATCH",
        body: JSON.stringify({
          items: categories.map((category, index) => ({ id: category._id, displayOrder: index + 1 }))
        })
      });
      setOrderDirty(false);
      showToast("Category display order saved.", "success");
      loadCategories();
    } catch (error) {
      showToast(error.message || "Failed to save category order.", "error");
    } finally {
      setSavingOrder(false);
    }
  };

  const handleCategorySaved = () => {
    setFormOpen(false);
    setSelectedCategory(null);
    showToast(isEditing ? "Category updated." : "Category created.", "success");
    loadCategories(); // Refresh list
  };

  const handleCancel = () => {
    setFormOpen(false);
    setSelectedCategory(null);
  };

  return (
    <div className="admin-page">
      <div className="page-header">
        <span className="eyebrow">Categories</span>
        <h1>Category Management</h1>
        <p>Organize products into categories and subcategories for better navigation.</p>
      </div>

      <div className="resource-toolbar">
        <div className="search-field">
          <Search size={17} />
          <input
            value={searchQuery}
            onChange={handleSearchChange}
            placeholder="Search categories by name, section..."
            aria-label="Search categories by name or section"
          />
        </div>
        <select aria-label="Filter categories by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All statuses</option>
          <option value="Active">Active</option>
          <option value="Hidden">Hidden</option>
        </select>
        <button 
          className="button primary" 
          type="button" 
          onClick={handleCreateCategory}
        >
          <Plus size={16} /> New Category
        </button>
        <button className="button ghost" type="button" onClick={saveCategoryOrder} disabled={!orderDirty || savingOrder}>
          <Save size={16} /> {savingOrder ? "Saving..." : "Save Order"}
        </button>
      </div>

      {formOpen && (
        <CategoryForm
          category={selectedCategory}
          onSave={handleCategorySaved}
          onCancel={handleCancel}
        />
      )}

      <div className="table-wrap">
        {loading ? (
          <TableSkeleton rows={5} />
        ) : (
          <table>
            <thead>
              <tr>
                <th>Category Image</th>
                <th>Category Name</th>
                <th>Section</th>
                <th>Parent</th>
                <th>Order</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {categories.length === 0 ? (
                <tr>
                  <td colSpan="7" className="empty-state">
                    No categories found. Try creating a new category or adjusting search filters.
                  </td>
                </tr>
              ) : (
                categories.map((category, index) => (
                  <tr
                    key={category._id}
                    className={draggingId === category._id ? "category-row-dragging" : ""}
                    draggable
                    onDragStart={() => setDraggingId(category._id)}
                    onDragEnd={() => setDraggingId("")}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={() => dropCategory(category._id)}
                  >
                    <td data-label="Category Image">
                      {category.image?.url ? (
                        <img 
                          src={category.image.url} 
                          alt={category.name} 
                          className="category-list-image"
                        />
                      ) : (
                        <div className="placeholder-image">No Image</div>
                      )}
                    </td>
                    <td data-label="Category Name">
                      <div className="category-info">
                        <strong>{category.name}</strong>
                        {category.slug && <small>Slug: {category.slug}</small>}
                        {category.section && <div className="category-section">{category.section}</div>}
                      </div>
                    </td>
                    <td data-label="Section">
                      {category.section || <span className="text-muted">Not specified</span>}
                    </td>
                    <td data-label="Parent">
                      {category.parent ? (
                        <span>{category.parent.name}</span>
                      ) : (
                        <span className="text-muted">Top Level</span>
                      )}
                    </td>
                    <td data-label="Order">
                      <div className="order-controls">
                        <GripVertical size={15} aria-label={`Drag ${category.name} to reorder`} />
                        <span>{category.displayOrder ?? index + 1}</span>
                        <button className="button ghost small" type="button" onClick={() => moveCategory(index, -1)} disabled={index === 0}>
                          <ChevronUp size={14} />
                        </button>
                        <button className="button ghost small" type="button" onClick={() => moveCategory(index, 1)} disabled={index === categories.length - 1}>
                          <ChevronDown size={14} />
                        </button>
                      </div>
                    </td>
                    <td data-label="Status">
                      <span className={`status-chip ${category.status?.toLowerCase().replace(/\s+/g, "-")}`}>
                        {category.status}
                      </span>
                    </td>
                    <td data-label="Actions">
                      <div className="action-buttons">
                        <button 
                          className="button ghost small" 
                          onClick={() => handleEditCategory(category)}
                        >
                          Edit
                        </button>
                        {deletingId === category._id ? (
                          <button className="button ghost small" disabled>
                            Deleting...
                          </button>
                        ) : deleteConfirmId === category._id ? (
                          <>
                            <button className="button ghost small" onClick={() => setDeleteConfirmId(null)}>
                              Cancel
                            </button>
                            <button className="button ghost small danger" onClick={() => handleDeleteCategory(category._id)}>
                              Confirm
                            </button>
                          </>
                        ) : (
                          <button 
                            className="button ghost small danger" 
                            onClick={() => setDeleteConfirmId(category._id)}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
