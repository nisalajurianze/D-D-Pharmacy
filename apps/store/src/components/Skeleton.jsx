export function ProductSkeletons({ count = 4 }) {
  return Array.from({ length: count }).map((_, index) => (
    <div className="product-card skeleton-card" key={index}>
      <div className="skeleton-image" />
      <div className="skeleton-line" />
      <div className="skeleton-line short" />
    </div>
  ));
}

export function HomeSkeleton() {
  return (
    <div className="home-skeleton animate-pulse" style={{ padding: "24px 0" }}>
      {/* Hero skeleton */}
      <div style={{
        height: "420px",
        background: "var(--bg-2)",
        borderRadius: "16px",
        margin: "0 24px 40px 24px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "48px"
      }}>
        <div className="skeleton-line" style={{ height: "40px", width: "40%", marginBottom: "16px" }} />
        <div className="skeleton-line" style={{ height: "20px", width: "60%", marginBottom: "32px" }} />
        <div className="skeleton-line" style={{ height: "48px", width: "180px", borderRadius: "24px" }} />
      </div>

      {/* Rail skeletons */}
      <div style={{ padding: "0 24px" }}>
        <div className="skeleton-line" style={{ height: "30px", width: "200px", marginBottom: "20px" }} />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "24px", marginBottom: "40px" }}>
          <ProductSkeletons count={4} />
        </div>
      </div>
    </div>
  );
}

export function ProductDetailsSkeleton() {
  return (
    <div className="product-details-skeleton animate-pulse" style={{ padding: "40px 24px", maxWidth: "1200px", margin: "0 auto" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "48px" }}>
        {/* Left column: image */}
        <div style={{ height: "400px", background: "var(--bg-2)", borderRadius: "16px" }} />
        {/* Right column: details */}
        <div>
          <div className="skeleton-line" style={{ height: "36px", width: "70%", marginBottom: "16px" }} />
          <div className="skeleton-line" style={{ height: "20px", width: "40%", marginBottom: "24px" }} />
          <div className="skeleton-line" style={{ height: "28px", width: "30%", marginBottom: "32px" }} />
          <div className="skeleton-line" style={{ height: "60px", width: "100%", marginBottom: "32px" }} />
          <div style={{ display: "flex", gap: "16px" }}>
            <div className="skeleton-line" style={{ height: "48px", width: "160px", borderRadius: "24px" }} />
            <div className="skeleton-line" style={{ height: "48px", width: "160px", borderRadius: "24px" }} />
          </div>
        </div>
      </div>
    </div>
  );
}
