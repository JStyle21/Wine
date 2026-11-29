export function inferVintageYear(product: { name?: string; description?: string; type?: string }): number | undefined {
  if (!['Wine', 'Whisky', 'Brandy', 'Rum'].includes(product.type || '')) return undefined;
  const pattern = /\b(?:18|19|20)\d{2}\b/g;
  const nameYears = [...new Set((product.name || '').match(pattern) || [])];
  const description = product.description || '';
  const explicit = [...description.matchAll(/(?:בציר|וינטג[׳']?|vintage|זיקוק משנת)\s*((?:18|19|20)\d{2})/gi)].map(match => match[1]);
  const candidates = [...new Set([...nameYears, ...explicit])];
  if (candidates.length !== 1) return undefined;
  const year = Number(candidates[0]);
  const descriptionYears = description.match(pattern) || [];
  if (descriptionYears.some(value => Number(value) !== year)) return undefined;
  return year <= new Date().getFullYear() + 1 ? year : undefined;
}
