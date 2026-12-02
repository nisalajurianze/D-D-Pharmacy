import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api.js";
import { formatCurrency } from "../lib/formatters.js";
import PharmacyIcon from "./PharmacyIcon.jsx";

const STORAGE_KEY = "pharmacy_recent_searches";

function getRecentSearches() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveRecentSearch(term) {
  if (!term || typeof term !== "string") return;
  const cleaned = term.trim();
  if (!cleaned) return;
  try {
    const list = getRecentSearches().filter((s) => s.toLowerCase() !== cleaned.toLowerCase());
    list.unshift(cleaned);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 6)));
  } catch {}
}

export function SearchBox({ onSelect, value = "", onChange }) {
  const [query, setQuery] = useState(value || "");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState({ products: [], categories: [], didYouMean: null });
  const [isFocused, setIsFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [recentSearches, setRecentSearches] = useState(getRecentSearches);
  const containerRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    setQuery(value || "");
  }, [value]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsFocused(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    setQuery(value || "");
  }, [value]);

  useEffect(() => {
    if (!query.trim()) {
      setResults({ products: [], categories: [], didYouMean: null });
      setActiveIndex(-1);
      return undefined;
    }

    const id = window.setTimeout(async () => {
      setLoading(true);
      try {
        const data = await api(`/search?q=${encodeURIComponent(query)}`);
        setResults(data || { products: [], categories: [], didYouMean: null });
      } catch {
        setResults({ products: [], categories: [], didYouMean: null });
      } finally {
        setLoading(false);
      }
    }, 240);

    return () => window.clearTimeout(id);
  }, [query]);

  const products = results.products || [];
  const categories = results.categories || [];
  const hasDropdown = isFocused && (Boolean(query.trim()) || recentSearches.length > 0);

  function handleSelectProduct(product) {
    saveRecentSearch(product.name || query);
    setRecentSearches(getRecentSearches());
    setIsFocused(false);
    if (onSelect) {
      onSelect(product);
    } else {
      navigate(`/products/${product.slug || product._id}`);
    }
  }

  function handleSelectTerm(term) {
    setQuery(term);
    if (onChange) onChange(term);
  }

  function handleClearRecents(e) {
    e.stopPropagation();
    try {
      localStorage.removeItem(STORAGE_KEY);
      setRecentSearches([]);
    } catch {}
  }

  function handleKeyDown(e) {
    if (!hasDropdown) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev < products.length - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev > 0 ? prev - 1 : products.length - 1));
    } else if (e.key === "Enter") {
      if (activeIndex >= 0 && activeIndex < products.length) {
        e.preventDefault();
        handleSelectProduct(products[activeIndex]);
      } else if (query.trim()) {
        saveRecentSearch(query);
        setRecentSearches(getRecentSearches());
        navigate(`/shop?search=${encodeURIComponent(query.trim())}`);
        setIsFocused(false);
      }
    } else if (e.key === "Escape") {
      setIsFocused(false);
    }
  }

  return (
    <div className="search-box" ref={containerRef} onKeyDown={handleKeyDown}>
      <PharmacyIcon name="search" size={18} />
      <input
        value={query}
        onFocus={() => setIsFocused(true)}
        onChange={(event) => {
          const newValue = event.target.value;
          setQuery(newValue);
          setActiveIndex(-1);
          if (onChange) onChange(newValue);
        }}
        placeholder="Search medicines, wellness, brands..."
        aria-label="Search products, brands, and categories"
      />
      {query && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            setQuery("");
            setActiveIndex(-1);
            if (onChange) onChange("");
          }}
        >
          <PharmacyIcon name="x" size={17} />
        </button>
      )}

      {hasDropdown && (
        <div className="search-panel">
          {/* Recent Searches */}
          {!query.trim() && recentSearches.length > 0 && (
            <div className="search-section">
              <div className="search-section-header">
                <span>Recent Searches</span>
                <button type="button" className="search-clear-btn" onClick={handleClearRecents}>
                  Clear
                </button>
              </div>
              <div className="search-chip-group">
                {recentSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    className="search-chip"
                    onClick={() => handleSelectTerm(term)}
                  >
                    <PharmacyIcon name="search" size={12} />
                    <span>{term}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Category Chips */}
          {categories.length > 0 && (
            <div className="search-section">
              <div className="search-section-header">
                <span>Categories</span>
              </div>
              <div className="search-chip-group">
                {categories.map((cat) => (
                  <button
                    key={cat._id}
                    type="button"
                    className="search-chip category"
                    onClick={() => {
                      saveRecentSearch(cat.name);
                      navigate(`/shop?category=${encodeURIComponent(cat.slug || cat.name)}`);
                      setIsFocused(false);
                    }}
                  >
                    <span>{cat.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {loading && <div className="skeleton-line" />}
          {results.didYouMean && (
            <p className="did-you-mean" onClick={() => handleSelectTerm(results.didYouMean)}>
              Did you mean: <u>{results.didYouMean}</u>?
            </p>
          )}

          {/* Products List */}
          {products.length > 0 && (
            <div className="search-products-list">
              {products.map((product, idx) => (
                <button
                  className={`search-result ${idx === activeIndex ? "is-active" : ""}`}
                  key={product._id}
                  type="button"
                  onClick={() => handleSelectProduct(product)}
                >
                  <img
                    src={product.images?.[0]?.url || "/placeholder.jpg"}
                    alt=""
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.src = "/placeholder.jpg";
                    }}
                  />
                  <span>
                    <strong>{product.name}</strong>
                    <small>
                      {product.category?.name || "General"} · {product.stockStatus}
                      {product.isPrescriptionRequired && (
                        <span className="search-rx-tag">Rx</span>
                      )}
                    </small>
                  </span>
                  <b>{formatCurrency(product.price)}</b>
                </button>
              ))}
            </div>
          )}

          {query.trim() && !loading && !products.length && (
            <div className="empty-state compact">No matching products found.</div>
          )}
        </div>
      )}
    </div>
  );
}
