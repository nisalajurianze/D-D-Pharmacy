import { useEffect, useMemo, useState } from "react";
import { api } from "../lib/api.js";
import { EmptyState } from "../components/EmptyState.jsx";

export function HealthTips() {
  const [tips, setTips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTag, setActiveTag] = useState("all");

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
              {tip.image?.url && <img src={tip.image.url} alt="" loading="lazy" />}
              <small className="reading-time">{readingTime(tip)} min read</small>
              <h3>{tip.title}</h3>
              <p>{tip.excerpt}</p>
              <div className="safe-note">For medical concerns, contact pharmacist/admin support.</div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
