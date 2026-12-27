/**
 * Normalize text for case-insensitive, diacritic-insensitive search matching.
 */
export function normalizeSearchText(str) {
  if (!str) return '';
  return str
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[&]/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Lightweight bounded Damerau-Levenshtein-like distance for typo tolerance.
 * Returns maxDist + 1 early when strings differ too much.
 */
function editDistance(a, b, maxDist = 2) {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  const lenA = a.length;
  const lenB = b.length;
  let prev = new Array(lenB + 1);
  let curr = new Array(lenB + 1);
  for (let j = 0; j <= lenB; j++) prev[j] = j;

  for (let i = 1; i <= lenA; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= lenB; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > maxDist) return maxDist + 1;
    [prev, curr] = [curr, prev];
  }
  return prev[lenB];
}

/**
 * Precompute a normalized search index for a dataset (states, districts, or cities).
 * Search ranking is strictly target-independent — never influenced by the hidden answer.
 */
export function buildSearchIndex(items) {
  return items.map((item) => {
    const normName = normalizeSearchText(item.name);
    const normAliases = (item.aliases || []).map(normalizeSearchText).filter(Boolean);
    const normState = normalizeSearchText(item.stateName || '');
    const normDistrict = normalizeSearchText(item.districtName || '');
    const words = [normName, ...normAliases].flatMap((s) => s.split(' ')).filter(Boolean);

    return {
      item,
      normName,
      normAliases,
      normState,
      normDistrict,
      words,
      combined: [normName, ...normAliases, normDistrict, normState].filter(Boolean).join(' '),
    };
  });
}

/**
 * Search the precomputed index. Never leaks or uses target location.
 * Returns up to `limit` items sorted purely by lexical match quality and alphabetical order.
 */
export function searchLocations(index, rawQuery, limit = 12) {
  const query = normalizeSearchText(rawQuery);
  if (!query) {
    return [];
  }

  const queryParts = query.split(' ');
  const results = [];

  for (const entry of index) {
    let score = -1;

    if (entry.normName === query) {
      score = 1000;
    } else if (entry.normAliases.some((a) => a === query)) {
      score = 940;
    } else if (entry.normName.startsWith(query)) {
      score = 860 - Math.min(80, entry.normName.length - query.length);
    } else if (entry.normAliases.some((a) => a.startsWith(query))) {
      score = 780;
    } else if (entry.normName.includes(query)) {
      score = 680;
    } else if (entry.normAliases.some((a) => a.includes(query))) {
      score = 620;
    } else if (
      queryParts.length > 1 &&
      queryParts.every((part) => entry.combined.includes(part))
    ) {
      score = 560;
    } else if (entry.normDistrict && entry.normDistrict.startsWith(query)) {
      score = 460;
    } else if (entry.normState && entry.normState.startsWith(query)) {
      score = 380;
    } else if (query.length >= 4) {
      // Gentle fuzzy matching for typos on single-word queries
      const maxDist = query.length >= 7 ? 2 : 1;
      let best = maxDist + 1;
      const distName = editDistance(entry.normName.slice(0, query.length + 1), query, maxDist);
      if (distName < best) best = distName;
      for (const w of entry.words) {
        if (w.length < 3) continue;
        const d = editDistance(w, query, maxDist);
        if (d < best) best = d;
        if (best === 0) break;
      }
      if (best <= maxDist) {
        score = 300 - best * 60;
      }
    }

    if (score >= 0) {
      results.push({ item: entry.item, score });
    }
  }

  const hasExactOrPrefix = results.some((r) => r.score >= 780);
  const filtered = hasExactOrPrefix ? results.filter((r) => r.score >= 460) : results;

  filtered.sort(
    (a, b) =>
      b.score - a.score ||
      a.item.name.localeCompare(b.item.name) ||
      (a.item.stateName || '').localeCompare(b.item.stateName || '') ||
      a.item.id.localeCompare(b.item.id)
  );

  return filtered.slice(0, limit).map((r) => r.item);
}

/**
 * Format secondary disambiguation subtitle for autocomplete and history entries.
 */
export function getDisambiguationSubtitle(item, mode) {
  if (mode === 'statele') {
    return item.type === 'ut' ? 'Union Territory' : 'State';
  }
  if (mode === 'districtle' || mode === 'tamilnadle') {
    return item.stateName || '';
  }
  if (mode === 'cityle') {
    if (item.districtName && item.districtName.toLowerCase() !== item.name.toLowerCase()) {
      return `${item.districtName}, ${item.stateName}`;
    }
    return item.stateName || '';
  }
  return '';
}
