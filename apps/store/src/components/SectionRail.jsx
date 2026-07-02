import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

export function SectionRail({ eyebrow, title, subtitle, to = "/shop", children }) {
  return (
    <section className="content-section section-shell">
      <div className="section-heading">
        <div>
          {eyebrow && <span className="eyebrow">{eyebrow}</span>}
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <Link className="button ghost desktop-inline" to={to}>
          View All <ArrowRight size={16} />
        </Link>
      </div>
      <div className="rail">{children}</div>
    </section>
  );
}
