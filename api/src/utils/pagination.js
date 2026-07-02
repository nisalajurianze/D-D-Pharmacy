export function getPagination(query) {
  const page = positiveInteger(query.page, 1);
  const limit = Math.min(positiveInteger(query.limit, 12), 100);
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

export function paginatedResponse({ docs, total, page, limit }) {
  const pages = Math.ceil(total / limit) || 1;
  return {
    docs,
    meta: {
      total,
      page,
      limit,
      pages,
      hasNextPage: page < pages,
      hasPrevPage: page > 1
    }
  };
}

function positiveInteger(value, fallback) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
