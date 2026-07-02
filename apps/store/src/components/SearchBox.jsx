import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import PharmacyIcon from "./PharmacyIcon.jsx";

export function SearchBox({ onSelect, value = "", onChange }) {
  const [query, setQuery] = useState(value || "");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState({ products: [], categories: [], didYouMean: null });

  useEffect(() => {
    if (!query.trim()) {
      setResults({ products: [], categories: [], didYouMean: null });
      return undefined;
    }

    const id = window.setTimeout(async () => {
      setLoading(true);
      try {
        const data = await api(`/search?q=${encodeURIComponent(query)}`);
        setResults(data);
      } catch {
        setResults({ products: [], categories: [], didYouMean: null });
      } finally {
        setLoading(false);
      }
    }, 260);

    return () => window.clearTimeout(id);
  }, [query]);

  const products = results.products || [];

  return (
    <div className="search-box">
      <PharmacyIcon name="search" size={18} />
      <input 
        value={query} 
        onChange={(event) => {
          const newValue = event.target.value;
          setQuery(newValue);
          if (onChange) onChange(newValue);
        }} 
        placeholder="Search products, brands, categories..."
      />
      {query && (
        <button type="button" aria-label="Clear search" onClick={() => {
          setQuery("");
          if (onChange) onChange("");
        }}>
          <PharmacyIcon name="x" size={17} />
        </button>
      )}
      {query && (
        <div className="search-panel">
          {loading && <div className="skeleton-line" />}
          {results.didYouMean && <p className="did-you-mean">Did you mean: {results.didYouMean}?</p>}
          {products.map((product) => (
            <button className="search-result" key={product._id} type="button" onClick={() => {
              onSelect?.(product);
            }}>
              <img src={product.images?.[0]?.url} alt="" loading="lazy" />
              <span>
                <strong>{product.name}</strong>
                <small>{product.category?.name} · {product.stockStatus}</small>
              </span>
              <b>Rs. {product.price?.toLocaleString()}</b>
            </button>
          ))}
          {!loading && !products.length && <div className="empty-state compact">No close matches yet.</div>}
        </div>
      )}
    </div>
  );
}
