export function ListCard({ 
  item, 
  columns = [],
  onAction,
  actions = [],
  renderMobile,
  className = ""
}) {
  return (
    <div className={`list-card ${className}`}>
      {columns.map((col) => {
        const value = typeof col.accessor === "function" ? col.accessor(item) : item[col.key];
        const content = col.render ? col.render(value, item) : value;
        return (
          <div 
            key={col.key} 
            className={`card-field ${col.className || ""}`} 
            data-label={col.label}
          >
            {content}
          </div>
        );
      })}
      {actions.length > 0 && (
        <div className="card-actions">
          {actions.map((action) => (
            <button
              key={action.key}
              className={`button ${action.variant || "ghost"} small`}
              onClick={() => action.onClick(item)}
            >
              {action.icon && <action.icon size={14} />}
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ResponsiveList({ 
  data = [],
  columns = [],
  actions = [],
  loading = false,
  emptyMessage = "No data found",
  renderEmpty,
  rowKey = "_id"
}) {
  if (loading) {
    return (
      <div className="responsive-list">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="list-card skeleton-card">
            <div className="skeleton-line" />
            <div className="skeleton-line short" />
          </div>
        ))}
      </div>
    );
  }

  if (!data.length) {
    return renderEmpty ? renderEmpty() : (
      <div className="empty-state compact">
        <span>{emptyMessage}</span>
      </div>
    );
  }

  return (
    <div className="responsive-list">
      {data.map((item) => (
        <ListCard
          key={item[rowKey] || item.id}
          item={item}
          columns={columns}
          actions={actions}
        />
      ))}
    </div>
  );
}
