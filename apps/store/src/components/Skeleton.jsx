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
    <div className="home-skeleton animate-pulse">
      {/* Hero skeleton */}
      <div className="home-skeleton__hero">
        <div className="skeleton-line skeleton-line--title" />
        <div className="skeleton-line skeleton-line--subtitle" />
        <div className="skeleton-line skeleton-line--cta" />
      </div>

      {/* Rail skeletons */}
      <div className="home-skeleton__rail">
        <div className="skeleton-line skeleton-line--section-title" />
        <div className="home-skeleton__grid">
          <ProductSkeletons count={4} />
        </div>
      </div>
    </div>
  );
}

export function ProductDetailsSkeleton() {
  return (
    <div className="product-details-skeleton animate-pulse">
      <div className="product-details-skeleton__grid">
        {/* Left column: image */}
        <div className="product-details-skeleton__image" />
        {/* Right column: details */}
        <div>
          <div className="skeleton-line skeleton-line--name" />
          <div className="skeleton-line skeleton-line--category" />
          <div className="skeleton-line skeleton-line--price" />
          <div className="skeleton-line skeleton-line--desc" />
          <div className="product-details-skeleton__actions">
            <div className="skeleton-line" />
            <div className="skeleton-line" />
          </div>
        </div>
      </div>
    </div>
  );
}
