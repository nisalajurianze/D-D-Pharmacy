import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { api } from "../lib/api.js";
import { EmptyState } from "../components/EmptyState.jsx";

export function HealthTips() {
  const [tips, setTips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTag, setActiveTag] = useState("all");
  const [selectedTip, setSelectedTip] = useState(null);

  useEffect(() => {
    api("/health-tips?limit=60")
      .then((res) => {
        setTips(res?.docs || []);
      })
      .catch(() => {
        setTips([]);
      })
      .finally(() => setLoading(false));
  }, []);

  const tags = useMemo(() => {
    const values = new Set();
    tips.forEach((tip) => (tip.tags || []).forEach((tag) => values.add(tag)));
    return ["all", ...Array.from(values).slice(0, 10)];
  }, [tips]);

  const filteredTips = useMemo(() => (
    activeTag === "all" ? tips : tips.filter((tip) => (tip.tags || []).includes(activeTag))
  ), [tips, activeTag]);

  function readingTime(tip) {
    const words = `${tip.title || ""} ${tip.excerpt || ""} ${tip.body || ""}`.trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.ceil(words / 180));
  }

  if (loading) {
    return (
      <section className="page section-shell">
        <div className="page-header"><span className="eyebrow">Blog</span><h1>Health Tips</h1><p>General education only. Not diagnosis, dosage advice, or symptom-based medicine recommendation.</p></div>
        <div className="article-grid">
          <div className="loading-article">Loading health tips...</div>
          <div className="loading-article">Loading health tips...</div>
          <div className="loading-article">Loading health tips...</div>
        </div>
      </section>
    );
  }

  return (
    <section className="page section-shell">
      <div className="page-header"><span className="eyebrow">Blog</span><h1>Health Tips</h1><p>General education only. Not diagnosis, dosage advice, or symptom-based medicine recommendation.</p></div>
      {tags.length > 1 && (
        <div className="category-quick-chips health-tip-filters">
          {tags.map((tag) => (
            <button key={tag} className={activeTag === tag ? "active" : ""} type="button" onClick={() => setActiveTag(tag)}>
              {tag === "all" ? "All Tips" : tag}
            </button>
          ))}
        </div>
      )}
      {tips.length === 0 ? (
        <EmptyState
          title="No Health Tips Published Yet"
          description="The pharmacy team has not published educational articles yet. Please check back soon."
          illustrationType="box"
        />
      ) : (
        <div className="article-grid">
          {filteredTips.map((tip) => (
            <article className="article-card" key={tip._id}>
              {tip.image?.url && (
                <img
                  src={tip.image.url}
                  alt={`${tip.title} health education`}
                  loading="lazy"
                  onError={(event) => {
                    event.currentTarget.style.display = "none";
                  }}
                />
              )}
              <small className="reading-time">{readingTime(tip)} min read</small>
              <h3>{tip.title}</h3>
              <p>{tip.excerpt}</p>
              <button type="button" className="button ghost small" onClick={() => setSelectedTip(tip)} style={{ marginTop: "auto" }}>
                Read Full Guide
              </button>
            </article>
          ))}
        </div>
      )}
      {selectedTip && (
        <div className="modal-overlay active" onClick={() => setSelectedTip(null)} role="dialog" aria-modal="true" aria-label={selectedTip.title}>
          <div className="modal-container" onClick={(e) => e.stopPropagation()} style={{ maxWidth: "640px", maxHeight: "86vh", display: "flex", flexDirection: "column" }}>
            <div className="modal-header">
              <h3>{selectedTip.title}</h3>
              <button type="button" className="modal-close" onClick={() => setSelectedTip(null)} aria-label="Close guide">
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ overflowY: "auto" }}>
              {selectedTip.image?.url && (
                <img
                  src={selectedTip.image.url}
                  alt={selectedTip.title}
                  style={{ width: "100%", maxHeight: "240px", objectFit: "cover", borderRadius: "14px", marginBottom: "14px" }}
                  onError={(event) => { event.currentTarget.style.display = "none"; }}
                />
              )}
              <p style={{ fontWeight: 600, color: "var(--ink)" }}>{selectedTip.excerpt}</p>
              {selectedTip.body ? (
                <div style={{ whiteSpace: "pre-line", color: "var(--muted)", lineHeight: 1.75 }}>{selectedTip.body}</div>
              ) : null}
              <div className="safe-note" style={{ marginTop: "16px" }}>
                General educational guide only. Contact a qualified pharmacist or doctor for personal medical advice.
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
