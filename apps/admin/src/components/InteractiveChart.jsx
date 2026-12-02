import { useState, useRef, useId } from "react";

export function InteractiveChart({ data = [], height = 250, prefix = "", suffix = "", ariaLabel = "Performance trend chart" }) {
  const [hoveredIndex, setHoveredIndex] = useState(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });
  const containerRef = useRef(null);
  const gradientId = useId().replace(/:/g, "");

  if (!data || data.length === 0) {
    return (
      <div className="interactive-chart-empty" style={{ height }}>
        No data available
      </div>
    );
  }

  const values = data.map((d) => Number(d.value ?? d.revenue ?? d.orders ?? d.sold ?? d.count ?? 0) || 0);
  const maxVal = Math.max(...values, 1);
  const minVal = Math.min(...values, 0);
  const range = Math.max(maxVal - minVal, 1);

  const width = 600;
  const paddingX = 45;
  const paddingY = 30;
  const chartHeight = height - paddingY * 2;
  const chartWidth = width - paddingX * 2;

  const points = data.map((d, i) => {
    const val = Number(d.value ?? d.revenue ?? d.orders ?? d.sold ?? d.count ?? 0) || 0;
    const x = paddingX + (i / Math.max(data.length - 1, 1)) * chartWidth;
    const y = paddingY + chartHeight - ((val - minVal) / range) * chartHeight;
    return { x, y, val, label: d.label ?? d.name ?? d._id ?? `Point ${i + 1}` };
  });

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(" ");

  const fillPoints = points.length
    ? `${paddingX},${paddingY + chartHeight} ${polylinePoints} ${paddingX + chartWidth},${paddingY + chartHeight}`
    : "";

  const setActivePoint = (idx) => {
    if (!containerRef.current || !points[idx]) return;
    const rect = containerRef.current.getBoundingClientRect();
    const pt = points[idx];
    const rawX = (pt.x / width) * rect.width;
    const clampedX = Math.max(64, Math.min(rect.width - 64, rawX));
    const rawY = (pt.y / height) * rect.height - 45;
    const clampedY = Math.max(8, rawY);
    setHoveredIndex(idx);
    setTooltipPos({ x: clampedX, y: clampedY });
  };

  const findClosestByClientX = (clientX) => {
    if (!containerRef.current || points.length === 0) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (!rect.width) return;
    const xRatio = width / rect.width;
    const mouseX = (clientX - rect.left) * xRatio;
    let closestIdx = 0;
    let minDiff = Infinity;
    points.forEach((p, idx) => {
      const diff = Math.abs(p.x - mouseX);
      if (diff < minDiff) {
        minDiff = diff;
        closestIdx = idx;
      }
    });
    setActivePoint(closestIdx);
  };

  const handleMouseMove = (e) => findClosestByClientX(e.clientX);
  const handleTouchStart = (e) => {
    if (e.touches?.[0]) findClosestByClientX(e.touches[0].clientX);
  };
  const handleKeyDown = (e) => {
    if (points.length === 0) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setActivePoint(hoveredIndex === null ? 0 : Math.min(points.length - 1, hoveredIndex + 1));
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setActivePoint(hoveredIndex === null ? points.length - 1 : Math.max(0, hoveredIndex - 1));
    } else if (e.key === "Escape") {
      setHoveredIndex(null);
    }
  };

  const handleMouseLeave = () => {
    setHoveredIndex(null);
  };

  return (
    <div
      className="interactive-chart-container"
      ref={containerRef}
      tabIndex={0}
      role="img"
      aria-label={ariaLabel}
      onMouseMove={handleMouseMove}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchStart}
      onKeyDown={handleKeyDown}
      onMouseLeave={handleMouseLeave}
      onBlur={handleMouseLeave}
    >
      <svg viewBox={`0 0 ${width} ${height}`} className="interactive-chart-svg">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.25" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {/* Grid lines */}
        {[0, 0.25, 0.5, 0.75, 1].map((r, i) => {
          const y = paddingY + chartHeight * r;
          const val = maxVal - r * range;
          return (
            <g key={i}>
              <line x1={paddingX} y1={y} x2={width - paddingX} y2={y} stroke="var(--line)" strokeDasharray="4 4" opacity="0.5" />
              <text x={paddingX - 8} y={y + 4} textAnchor="end" fill="var(--muted)" fontSize="9">
                {prefix}{Math.round(val).toLocaleString()}{suffix}
              </text>
            </g>
          );
        })}

        {/* Gradient fill */}
        {fillPoints && <polygon points={fillPoints} fill={`url(#${gradientId})`} />}

        {/* Line */}
        {polylinePoints && (
          <polyline
            points={polylinePoints}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Data points */}
        {points.map((pt, i) => (
          <circle
            key={i}
            cx={pt.x}
            cy={pt.y}
            r={i === hoveredIndex ? 6 : 3.5}
            fill={i === hoveredIndex ? "var(--bg-1)" : "var(--accent)"}
            stroke="var(--accent)"
            strokeWidth={i === hoveredIndex ? 3 : 1}
          />
        ))}

        {/* Hover vertical line */}
        {hoveredIndex !== null && (
          <line
            x1={points[hoveredIndex].x}
            y1={paddingY}
            x2={points[hoveredIndex].x}
            y2={paddingY + chartHeight}
            stroke="var(--accent)"
            strokeWidth="1.5"
            strokeDasharray="2 2"
          />
        )}
      </svg>

      {/* HTML Tooltip overlay */}
      {hoveredIndex !== null && (
        <div
          className="chart-tooltip"
          style={{
            left: `${tooltipPos.x}px`,
            top: `${tooltipPos.y}px`
          }}
        >
          <div className="chart-tooltip__label">
            {points[hoveredIndex].label}
          </div>
          <div className="chart-tooltip__val">
            {prefix}{Number(points[hoveredIndex].val).toLocaleString()}{suffix}
          </div>
        </div>
      )}
    </div>
  );
}
