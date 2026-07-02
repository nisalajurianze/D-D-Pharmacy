import { useState, useRef } from "react";

export function InteractiveChart({ data = [], height = 250, prefix = "", suffix = "" }) {
  const [hoveredIndex, setHoveredIndex] = useState(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });
  const containerRef = useRef(null);

  if (!data || data.length === 0) {
    return (
      <div style={{ height, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--muted)" }}>
        No data available
      </div>
    );
  }

  const values = data.map((d) => d.value ?? d.revenue ?? d.orders ?? d.count ?? 0);
  const maxVal = Math.max(...values, 1);
  const minVal = Math.min(...values, 0);
  const range = maxVal - minVal;

  const width = 600;
  const paddingX = 45;
  const paddingY = 30;
  const chartHeight = height - paddingY * 2;
  const chartWidth = width - paddingX * 2;

  const points = data.map((d, i) => {
    const val = d.value ?? d.revenue ?? d.orders ?? d.count ?? 0;
    const x = paddingX + (i / Math.max(data.length - 1, 1)) * chartWidth;
    const y = paddingY + chartHeight - ((val - minVal) / range) * chartHeight;
    return { x, y, val, label: d.label ?? d._id ?? `Day ${i + 1}` };
  });

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(" ");

  const fillPoints = points.length
    ? `${paddingX},${paddingY + chartHeight} ${polylinePoints} ${paddingX + chartWidth},${paddingY + chartHeight}`
    : "";

  const handleMouseMove = (e) => {
    if (!containerRef.current || points.length === 0) return;
    const rect = containerRef.current.getBoundingClientRect();
    const xRatio = width / rect.width;
    const mouseX = (e.clientX - rect.left) * xRatio;

    // Find closest point
    let closestIdx = 0;
    let minDiff = Infinity;
    points.forEach((p, idx) => {
      const diff = Math.abs(p.x - mouseX);
      if (diff < minDiff) {
        minDiff = diff;
        closestIdx = idx;
      }
    });

    setHoveredIndex(closestIdx);
    const pt = points[closestIdx];
    const tooltipX = (pt.x / width) * rect.width;
    const tooltipY = (pt.y / height) * rect.height - 45;
    setTooltipPos({ x: tooltipX, y: tooltipY });
  };

  const handleMouseLeave = () => {
    setHoveredIndex(null);
  };

  return (
    <div 
      className="interactive-chart-container" 
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{ position: "relative", width: "100%" }}
    >
      <svg viewBox={`0 0 ${width} ${height}`} className="interactive-chart-svg">
        <defs>
          <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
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
        {fillPoints && <polygon points={fillPoints} fill="url(#chartGradient)" />}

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
            style={{ transition: "r 150ms var(--ease)" }}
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
            position: "absolute",
            left: `${tooltipPos.x}px`,
            top: `${tooltipPos.y}px`,
            transform: "translateX(-50%)",
            background: "var(--bg-1)",
            border: "1px solid var(--accent)",
            padding: "6px 12px",
            borderRadius: "6px",
            boxShadow: "var(--shadow-md)",
            pointerEvents: "none",
            zIndex: 10,
            whiteSpace: "nowrap",
            textAlign: "center",
            fontSize: "0.78rem"
          }}
        >
          <div style={{ color: "var(--muted)", fontWeight: 500, fontSize: "0.7rem", marginBottom: "2px" }}>
            {points[hoveredIndex].label}
          </div>
          <div style={{ color: "var(--text-1)", fontWeight: 700 }}>
            {prefix}{Number(points[hoveredIndex].val).toLocaleString()}{suffix}
          </div>
        </div>
      )}
    </div>
  );
}
