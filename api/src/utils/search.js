export function escapeRegex(value = "") {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function buildTextSearch(search, fields, useNativeTextIndex = false) {
  if (!search || !String(search).trim()) return {};
  const normalizedSearch = String(search).trim().slice(0, 160);

  if (useNativeTextIndex) {
    return { $text: { $search: normalizedSearch } };
  }

  const tokens = normalizedSearch
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6);

  if (!tokens.length) return {};

  return {
    $or: fields.flatMap((field) =>
      tokens.map((token) => ({
        [field]: { $regex: escapeRegex(token), $options: "i" }
      }))
    )
  };
}

export function didYouMean(query, candidates = []) {
  if (!query || !candidates.length) return null;
  const normalized = query.toLowerCase().replace(/\s+/g, "");
  let best = null;
  let bestScore = Infinity;

  for (const candidate of candidates) {
    const text = String(candidate).toLowerCase().replace(/\s+/g, "");
    const score = levenshtein(normalized, text);
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  return bestScore <= Math.max(2, Math.floor(normalized.length * 0.35)) ? best : null;
}

function levenshtein(a, b) {
  const matrix = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j += 1) matrix[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[a.length][b.length];
}
