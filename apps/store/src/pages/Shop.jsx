import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Grid2X2, List, SlidersHorizontal, X } from "lucide-react";
import { api } from "../lib/api.js";
import { ProductCard } from "../components/ProductCard.jsx";
import { ProductSkeletons } from "../components/Skeleton.jsx";
import { SearchBox } from "../components/SearchBox.jsx";
import { useAuth } from "../context/AuthContext.jsx";

function getBranchId(branch) {
  if (!branch) return "";
  return typeof branch === "string" ? branch : branch._id || branch.id || "";
}

const defaultFilters = {
  search: "",
  category: "",
  brand: "",
  tag: "",
  minPrice: "",
  maxPrice: "",
  availability: "",
  offers: false,
  sort: "newest",
  inStockOnly: false,
  view: "grid"
};

const validSorts = new Set(["newest", "price_asc", "price_desc", "best_selling", "offers", "rating"]);
const validViews = new Set(["grid", "list"]);

function filtersFromSearchParams(searchParams) {
  const sort = searchParams.get("sort") || defaultFilters.sort;
  const view = searchParams.get("view") || defaultFilters.view;
  return {
    ...defaultFilters,
    search: searchParams.get("search") || "",
    category: searchParams.get("category") || "",
    brand: searchParams.get("brand") || "",
    tag: searchParams.get("tag") || "",
    minPrice: searchParams.get("minPrice") || "",
    maxPrice: searchParams.get("maxPrice") || "",
    availability: searchParams.get("stockStatus") || "",
    offers: searchParams.get("offers") === "true",
    inStockOnly: searchParams.get("available") === "true",
    sort: validSorts.has(sort) ? sort : defaultFilters.sort,
    view: validViews.has(view) ? view : defaultFilters.view
  };
}

function filtersToSearchParams(filters) {
  const params = new URLSearchParams();
  if (filters.search) params.set("search", filters.search);
  if (filters.category) params.set("category", filters.category);
  if (filters.brand) params.set("brand", filters.brand);
  if (filters.tag) params.set("tag", filters.tag);
  if (filters.minPrice) params.set("minPrice", filters.minPrice);
  if (filters.maxPrice) params.set("maxPrice", filters.maxPrice);
  if (filters.availability) params.set("stockStatus", filters.availability);
  if (filters.offers) params.set("offers", "true");
  if (filters.inStockOnly) params.set("available", "true");
  if (filters.sort !== defaultFilters.sort) params.set("sort", filters.sort);
  if (filters.view !== defaultFilters.view) params.set("view", filters.view);
  return params;
}

function sameFilters(a, b) {
  return Object.keys(defaultFilters).every((key) => a[key] === b[key]);
}

export function Shop() {
  const { user } = useAuth();
  const selectedBranch = getBranchId(user?.selectedBranch);
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [filterMeta, setFilterMeta] = useState({ brands: [], tags: [], priceRange: { min: 0, max: 0 } });
  const [savedSearches, setSavedSearches] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  
  const [filters, setFilters] = useState(() => filtersFromSearchParams(searchParams));
  
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalResults, setTotalResults] = useState(0);

  // Sync state if searchParams changes from navigation
  useEffect(() => {
    const nextFilters = filtersFromSearchParams(searchParams);
    const catParam = nextFilters.category;
    
    // Map friendly slug to actual category ID if categories are loaded
    let resolvedCat = catParam;
    if (catParam && categories.length > 0) {
      const friendlyMap = {
        "cat-wellness": "Wellness Essentials",
        "cat-baby": "Baby Care",
        "cat-personal": "Personal Care",
        "cat-first-aid": "First Aid"
      };
      const targetName = friendlyMap[catParam] || catParam;
      const matched = categories.find(c => 
        c.name.toLowerCase() === targetName.toLowerCase() || 
        c._id === targetName
      );
      if (matched) {
        resolvedCat = matched._id;
      }
    }

    const hydratedFilters = { ...nextFilters, category: resolvedCat };
    setFilters((prev) => (sameFilters(prev, hydratedFilters) ? prev : hydratedFilters));
  }, [searchParams, categories]);

  useEffect(() => {
    const nextParams = filtersToSearchParams(filters);
    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, { replace: true });
    }
  }, [filters, searchParams, setSearchParams]);

  useEffect(() => {
    try {
      setSavedSearches(JSON.parse(localStorage.getItem("premium-pharmacy-saved-searches") || "[]").slice(0, 8));
    } catch {
      setSavedSearches([]);
    }
  }, []);

  function persistSavedSearches(nextSearches) {
    const trimmed = nextSearches.slice(0, 8);
    setSavedSearches(trimmed);
    localStorage.setItem("premium-pharmacy-saved-searches", JSON.stringify(trimmed));
  }

  function saveCurrentSearch() {
    const searchState = { ...filters, savedAt: Date.now() };
    const query = filtersToSearchParams(filters).toString();
    if (!query) return;
    const labelParts = [
      filters.search,
      filters.brand && `Brand: ${filters.brand}`,
      filters.tag && `Tag: ${filters.tag}`,
      filters.category && "Category",
      filters.offers && "Offers",
      filters.inStockOnly && "In stock"
    ].filter(Boolean);
    const label = labelParts.slice(0, 3).join(" | ") || "Saved pharmacy search";
    const nextSearches = [
      { id: query, label, filters: searchState },
      ...savedSearches.filter((item) => item.id !== query)
    ];
    persistSavedSearches(nextSearches);
  }

  function applySavedSearch(item) {
    setFilters({ ...defaultFilters, ...(item.filters || {}), savedAt: undefined });
    setFiltersOpen(false);
  }

  function removeSavedSearch(id) {
    persistSavedSearches(savedSearches.filter((item) => item.id !== id));
  }

  useEffect(() => {
    Promise.all([
      api("/categories"),
      api("/products/filters").catch(() => ({ brands: [], tags: [], priceRange: { min: 0, max: 0 } }))
    ])
      .then(([categoriesRes, meta]) => {
        setCategories(categoriesRes?.docs || []);
        setFilterMeta(meta || { brands: [], tags: [], priceRange: { min: 0, max: 0 } });
      })
      .catch(() => {
        setCategories([]);
      });
  }, []);

  useEffect(() => {
    setPage(1);
  }, [filters]);

  useEffect(() => {
    const controller = new AbortController();
    const isInitialPage = page === 1;
    if (isInitialPage) setLoading(true);
    else setLoadingMore(true);

    const id = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams();
        if (filters.search) params.set("search", filters.search);
        if (filters.category) params.set("category", filters.category);
        if (filters.brand) params.set("brand", filters.brand);
        if (filters.tag) params.set("tag", filters.tag);
        if (filters.minPrice) params.set("minPrice", filters.minPrice);
        if (filters.maxPrice) params.set("maxPrice", filters.maxPrice);
        if (filters.availability) params.set("stockStatus", filters.availability);
        if (filters.offers) params.set("offers", "true");
        if (filters.inStockOnly) params.set("available", "true");
        if (selectedBranch) params.set("branch", selectedBranch);
        params.set("sort", filters.sort);
        params.set("page", String(page));
        params.set("limit", "12");

        const data = await api(`/products?${params.toString()}`, { signal: controller.signal });
        const docs = data.docs || [];
        if (isInitialPage) {
          setProducts(docs);
        } else {
          setProducts((prev) => [...prev, ...docs]);
        }
        setTotalPages(data.pages || 1);
        setTotalResults(data.total || docs.length);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
        if (isInitialPage) {
          setProducts([]);
          setTotalPages(1);
          setTotalResults(0);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    }, 280);
    return () => {
      window.clearTimeout(id);
      controller.abort();
    };
  }, [filters, page, selectedBranch]);

  const handleSearchSelect = (selectedItem) => {
    // When a search result is selected, update the search filter
    setFilters({ ...filters, search: selectedItem.name || "" });
    // Close the search panel after selection (this would need to be handled in SearchBox)
  };

  const resetFilters = () => setFilters({ ...defaultFilters, view: filters.view });

  const activeChips = useMemo(() => Object.entries(filters).filter(([key, value]) => value && value !== "newest" && value !== false && key !== "view"), [filters]);
  const priceMin = Math.floor(filterMeta.priceRange?.min || 0);
  const priceMax = Math.ceil(filterMeta.priceRange?.max || 0);

  return (
    <section className="page section-shell">
      <div className="page-header">
        <span className="eyebrow">Shop</span>
        <h1>Products</h1>
        <p>Premium pharmacy products with advanced search and filtering.</p>
      </div>

      <div className="shop-layout">
        <div className={`filters-overlay ${filtersOpen ? "is-open" : ""}`} onClick={() => setFiltersOpen(false)} />
        
        <aside className={`filters-panel ${filtersOpen ? "is-open" : ""}`}>
          <div className="filters-panel-inner">
            <div className="filter-title">
              <span>Filters</span>
              <button className="icon-button filter-close-button" onClick={() => setFiltersOpen(false)} type="button" aria-label="Close filters"><X size={20} /></button>
            </div>
            
            <div className="filter-group">
              <SearchBox 
                onSelect={handleSearchSelect}
                value={filters.search}
                onChange={(value) => setFilters({ ...filters, search: value })}
              />
            </div>

            <div className="filter-group saved-searches">
              <div className="saved-searches-head">
                <label>Saved searches</label>
                <button className="button ghost small" type="button" onClick={saveCurrentSearch} disabled={!filtersToSearchParams(filters).toString()}>
                  Save
                </button>
              </div>
              {savedSearches.length > 0 ? (
                <div className="saved-search-list">
                  {savedSearches.map((item) => (
                    <span className="saved-search-pill" key={item.id}>
                      <button type="button" onClick={() => applySavedSearch(item)}>{item.label}</button>
                      <button type="button" aria-label={`Remove ${item.label}`} onClick={() => removeSavedSearch(item.id)}>x</button>
                    </span>
                  ))}
                </div>
              ) : (
                <small className="text-muted">Save useful searches for quick repeat shopping.</small>
              )}
            </div>

            <div className="filter-group">
              <label htmlFor="shop-category">Category</label>
              <select id="shop-category" value={filters.category} onChange={(e) => setFilters({ ...filters, category: e.target.value })}>
                <option value="">All categories</option>
                {categories.map((category) => <option key={category._id} value={category._id}>{category.name}</option>)}
              </select>
            </div>

            <div className="filter-group">
              <label htmlFor="shop-brand">Brand</label>
              <select id="shop-brand" value={filters.brand} onChange={(e) => setFilters({ ...filters, brand: e.target.value })}>
                <option value="">All brands</option>
                {filterMeta.brands?.map((brand) => <option key={brand} value={brand}>{brand}</option>)}
              </select>
            </div>

            {filterMeta.tags?.length > 0 && (
              <div className="filter-group">
                <label htmlFor="shop-tag">Tag / Need</label>
                <select id="shop-tag" value={filters.tag} onChange={(e) => setFilters({ ...filters, tag: e.target.value })}>
                  <option value="">All tags</option>
                  {filterMeta.tags.map((tag) => <option key={tag} value={tag}>{tag}</option>)}
                </select>
              </div>
            )}

            {priceMax > 0 && (
              <div className="filter-group price-filter">
                <label>Price range</label>
                <div className="price-input-row">
                  <input
                    aria-label="Minimum price"
                    type="number"
                    min={priceMin}
                    max={priceMax}
                    value={filters.minPrice}
                    onChange={(e) => {
                      const val = e.target.value;
                      const currentMax = Number(filters.maxPrice || priceMax);
                      const nextMin = val !== "" && Number(val) > currentMax ? String(currentMax) : val;
                      setFilters({ ...filters, minPrice: nextMin });
                    }}
                    placeholder={`Min ${priceMin}`}
                  />
                  <input
                    aria-label="Maximum price"
                    type="number"
                    min={priceMin}
                    max={priceMax}
                    value={filters.maxPrice}
                    onChange={(e) => {
                      const val = e.target.value;
                      const currentMin = Number(filters.minPrice || priceMin);
                      const nextMax = val !== "" && Number(val) < currentMin ? String(currentMin) : val;
                      setFilters({ ...filters, maxPrice: nextMax });
                    }}
                    placeholder={`Max ${priceMax}`}
                  />
                </div>
                <input
                  aria-label="Minimum price slider"
                  type="range"
                  min={priceMin}
                  max={priceMax}
                  value={Math.min(Number(filters.minPrice || priceMin), Number(filters.maxPrice || priceMax))}
                  onChange={(e) => {
                    const currentMax = Number(filters.maxPrice || priceMax);
                    setFilters({ ...filters, minPrice: String(Math.min(Number(e.target.value), currentMax)) });
                  }}
                />
                <input
                  aria-label="Maximum price slider"
                  type="range"
                  min={priceMin}
                  max={priceMax}
                  value={Math.max(Number(filters.maxPrice || priceMax), Number(filters.minPrice || priceMin))}
                  onChange={(e) => {
                    const currentMin = Number(filters.minPrice || priceMin);
                    setFilters({ ...filters, maxPrice: String(Math.max(Number(e.target.value), currentMin)) });
                  }}
                />
              </div>
            )}

            <div className="filter-group">
              <label htmlFor="shop-availability">Availability</label>
              <select id="shop-availability" value={filters.availability} onChange={(e) => setFilters({ ...filters, availability: e.target.value })}>
                <option value="">Any</option>
                <option>Available</option>
                <option>Low Stock</option>
                <option>Out of Stock</option>
              </select>
            </div>

            <div className="filter-group" style={{marginTop: 8, marginBottom: 8}}>
              <label className="filter-checkbox">
                <input type="checkbox" checked={filters.offers} onChange={(e) => setFilters({ ...filters, offers: e.target.checked })} /> 
                Offers only
              </label>
              <label className="filter-checkbox">
                <input type="checkbox" checked={filters.inStockOnly} onChange={(e) => setFilters({ ...filters, inStockOnly: e.target.checked })} /> 
                In stock only
              </label>
            </div>

            <div className="filter-group">
              <label htmlFor="shop-sort">Sort</label>
              <select id="shop-sort" value={filters.sort} onChange={(e) => setFilters({ ...filters, sort: e.target.value })}>
                <option value="newest">Newest</option>
                <option value="price_asc">Price low to high</option>
                <option value="price_desc">Price high to low</option>
                <option value="best_selling">Best selling</option>
                <option value="offers">Special offers</option>
                <option value="rating">Rating</option>
              </select>
            </div>

            <button className="button ghost" style={{marginTop: 16}} type="button" onClick={resetFilters}>Reset Filters</button>
          </div>
        </aside>

        <div className="shop-main">
          <div className="filter-header-row">
            <button className="button ghost filter-mobile-trigger" type="button" onClick={() => setFiltersOpen(true)}>
              <SlidersHorizontal size={18} /> Filters
            </button>
            <div className="shop-view-actions">
              <span>{totalResults} results</span>
              <button className={`icon-button ${filters.view === "grid" ? "active" : ""}`} type="button" onClick={() => setFilters({ ...filters, view: "grid" })} aria-label="Grid view">
                <Grid2X2 size={17} />
              </button>
              <button className={`icon-button ${filters.view === "list" ? "active" : ""}`} type="button" onClick={() => setFilters({ ...filters, view: "list" })} aria-label="List view">
                <List size={18} />
              </button>
            </div>
          </div>
          <div className="chips-row">
            {activeChips.map(([key, value]) => {
              const displayValue = key === "category"
                ? (categories.find((c) => c._id === value || c.slug === value)?.name || value)
                : String(value);
              return (
                <button key={key} className="chip" onClick={() => setFilters({ ...filters, [key]: key === "offers" || key === "inStockOnly" ? false : "" })}>
                  {key}: {displayValue}
                </button>
              );
            })}
          </div>
          <div className={`product-grid ${filters.view === "list" ? "list-view" : ""}`}>
            {loading && page === 1 ? <ProductSkeletons count={6} /> : products.map((product) => <ProductCard key={product._id} product={product} />)}
          </div>
          {!loading && products.length === 0 && <div className="empty-state">No products found. Try resetting filters.</div>}
          {!loading && products.length > 0 && page < totalPages && (
            <div style={{ display: "flex", justifyContent: "center", marginTop: "32px" }}>
              <button
                type="button"
                className="button primary"
                onClick={() => setPage((p) => p + 1)}
                disabled={loadingMore}
                style={{ minWidth: "160px" }}
              >
                {loadingMore ? "Loading..." : "Load More"}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
