export function StatusChip({ status, size = "default" }) {
  const statusClasses = {
    confirmed: "status-confirmed",
    "under-review": "status-warning",
    "low-stock": "status-warning",
    pending: "status-warning",
    active: "status-confirmed",
    completed: "status-confirmed",
    cancelled: "status-danger",
    rejected: "status-danger",
    paid: "status-confirmed",
    unpaid: "status-warning",
    draft: "status-default",
  };

  const normalizedStatus = String(status).toLowerCase().replace(/\s+/g, "-");
  const chipClass = statusClasses[normalizedStatus] || "status-default";

  return <span className={`status-chip ${chipClass} ${size}`}>{status}</span>;
}

export function PriorityChip({ priority }) {
  return <span className={`priority-chip priority-${priority?.toLowerCase() || "normal"}`}>{priority || "Normal"}</span>;
}

export function CountChip({ count, max = 99 }) {
  const displayCount = count > max ? `${max}+` : count;
  return <span className="count-chip">{displayCount}</span>;
}
