export function Skeleton({ type = "line", count = 1, className = "" }) {
  const renderSkeleton = () => {
    switch (type) {
      case "line":
        return <div className={`skeleton-line ${className}`} />;
      case "circle":
        return <div className={`skeleton-circle ${className}`} />;
      case "image":
        return <div className={`skeleton-image ${className}`} />;
      case "card":
        return (
          <div className={`skeleton-card ${className}`}>
            <div className="skeleton-image" />
            <div className="skeleton-line" />
            <div className="skeleton-line short" />
          </div>
        );
      case "table-row":
        return (
          <tr>
            {Array.from({ length: 6 }).map((_, i) => (
              <td key={i}><div className="skeleton-line" /></td>
            ))}
          </tr>
        );
      default:
        return <div className={`skeleton-line ${className}`} />;
    }
  };

  if (count > 1) {
    return (
      <>
        {Array.from({ length: count }).map((_, i) => {
          if (type === "table-row") {
            return (
              <tr key={i}>
                {Array.from({ length: 6 }).map((__, colIdx) => (
                  <td key={colIdx}><div className="skeleton-line" /></td>
                ))}
              </tr>
            );
          }
          return <span key={i}>{renderSkeleton()}</span>;
        })}
      </>
    );
  }

  return renderSkeleton();
}

export function TableSkeleton({ rows = 4, columns = 6 }) {
  return (
    <div className="table-skeleton">
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div key={rowIndex} className="skeleton-table-row">
          {Array.from({ length: columns }).map((_, colIndex) => (
            <div key={colIndex} className="skeleton-line" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function CardSkeleton({ count = 1 }) {
  return (
    <div className="card-skeleton-grid">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton-card">
          <div className="skeleton-image" />
          <div className="skeleton-line" />
          <div className="skeleton-line short" />
        </div>
      ))}
    </div>
  );
}
