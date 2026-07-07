import { useState, useEffect } from "react";
import { Search, Filter, X, ChevronDown } from "lucide-react";

export function SearchFilter({ 
  onSearch, 
  onFilter, 
  filters = [], 
  placeholder = "Search...",
  debounceMs = 300 
}) {
  const [query, setQuery] = useState("");
  const [activeFilters, setActiveFilters] = useState({});
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    const handler = setTimeout(() => {
      onSearch?.(query);
    }, debounceMs);
    return () => clearTimeout(handler);
  }, [query, debounceMs, onSearch]);

  const handleFilterChange = (key, value) => {
    const newFilters = { ...activeFilters, [key]: value };
    setActiveFilters(newFilters);
    onFilter?.(newFilters);
  };

  const clearFilters = () => {
    setActiveFilters({});
    onFilter?.({});
  };

  const hasActiveFilters = Object.values(activeFilters).some(v => v);

  return (
    <div className="search-filter-bar">
      <div className="search-field">
        <Search size={16} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
        />
        {query && (
          <button onClick={() => setQuery("")} className="clear-search">
            <X size={14} />
          </button>
        )}
      </div>
      
      {filters.length > 0 && (
        <div className="filter-dropdown">
          <button 
            className={`button ghost ${hasActiveFilters ? "has-active" : ""}`}
            onClick={() => setShowFilters(!showFilters)}
          >
            <Filter size={16} />
            Filters {hasActiveFilters && <span className="filter-count" />}
            <ChevronDown size={14} />
          </button>
          
          {showFilters && (
            <div className="filter-panel">
              {filters.map((filter) => (
                <label key={filter.key} className="filter-item">
                  <span>{filter.label}</span>
                  {filter.type === "select" ? (
                    <select
                      value={activeFilters[filter.key] || ""}
                      onChange={(e) => handleFilterChange(filter.key, e.target.value)}
                    >
                      <option value="">All</option>
                      {filter.options?.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={filter.type || "text"}
                      value={activeFilters[filter.key] || ""}
                      onChange={(e) => handleFilterChange(filter.key, e.target.value)}
                      placeholder={filter.placeholder}
                    />
                  )}
                </label>
              ))}
              {hasActiveFilters && (
                <button className="button ghost small" onClick={clearFilters}>
                  Clear filters
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function SortControl({ options, value, onChange }) {
  return (
    <div className="sort-control">
      <select value={value || ""} onChange={(e) => onChange(e.target.value)}>
        <option value="">Sort by</option>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}
