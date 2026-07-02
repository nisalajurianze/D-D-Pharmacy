import { useState } from "react";

export function Table({ data, columns, actions, rowClick }) {
  const [sortCol, setSortCol] = useState(null);
  const [sortDir, setSortDir] = useState("asc");

  function handleSort(colKey) {
    if (sortCol === colKey) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortCol(colKey);
      setSortDir("asc");
    }
  }

  function sortedData(rows) {
    if (!sortCol) return rows;
    return [...rows].sort((a, b) => {
      const va = readPath(a, sortCol) ?? "";
      const vb = readPath(b, sortCol) ?? "";
      if (va < vb) return sortDir === "asc" ? -1 : 1;
      if (va > vb) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
  }

  function cellValue(row, col) {
    if (col.render) return col.render(row);
    const raw = readPath(row, col.key);
    if (col.format) return col.format(raw);
    return raw;
  }

  function readPath(row, path) {
    return String(path).split(".").reduce((value, key) => value?.[key], row);
  }

  function statusClass(val) {
    return (val || "").toLowerCase().replace(/\s+/g, "-");
  }

  if (!data || !data.length) return <p style={{ color: "var(--muted)", padding: 16 }}>No records found.</p>;

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map(col => (
              <th key={col.key} onClick={() => handleSort(col.key)} style={{ cursor: "pointer" }}>
                {col.label} {sortCol === col.key && (sortDir === "asc" ? "▲" : "▼")}
              </th>
            ))}
            {actions?.length > 0 && <th>Actions</th>}
          </tr>
        </thead>
        <tbody>
          {sortedData(data).map((row, idx) => (
            <tr key={row._id || idx} onClick={() => rowClick?.(row)} style={{ cursor: rowClick ? "pointer" : "default" }}>
              {columns.map(col => (
                <td key={col.key} data-label={col.label}>
                  {col.key === "status" ? (
                    <span className={`status-chip ${statusClass(cellValue(row, col))}`}>{cellValue(row, col)}</span>
                  ) : (
                    <>{cellValue(row, col)}</>
                  )}
                </td>
              ))}
              {actions?.length > 0 && (
                <td data-label="Actions">
                  <div className="action-buttons">
                    {actions
                      .filter(a => !a.visible || a.visible(row))
                      .map((a, i) => (
                        <button key={i} className="button ghost small" type="button" onClick={(e) => { e.stopPropagation(); a.onClick(row); }}>
                          {a.label}
                        </button>
                      ))}
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
