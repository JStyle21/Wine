import { bottleIdentity, compatibleBottles } from './bottleIdentity';

export function productYear(product: any): number | undefined {
  if (product.vintageYear != null) return product.vintageYear;
  const years = [...new Set((String(product.name || '').match(/\b(?:18|19|20)\d{2}\b/g) || []))];
  return years.length === 1 ? Number(years[0]) : undefined;
}

export function mergeProducts(records: any[], preferredId?: string): any {
  if (records.length < 2 || new Set(records.map(p => String(p._id))).size !== records.length) throw Error('Provide distinct duplicate records');
  if (new Set(records.map(p => String(p.user))).size !== 1) throw Error('Different owners');
  const years = records.map(productYear);
  if (new Set(years).size !== 1) throw Error('Different or unverified vintages');
  const identities = records.map(bottleIdentity);
  for (let i = 0; i < identities.length; i++) for (let j = i + 1; j < identities.length; j++) {
    if (!compatibleBottles(identities[i], identities[j])) throw Error('Conflicting bottle identities');
  }
  const purchases = records.filter(p => p.bought);
  if (purchases.length > 1) throw Error('Separate purchases must retain their transaction history');
  const inventory = records.filter(p => typeof p.stock === 'number' && p.stock > 0);
  if (inventory.length > 1 || (purchases.length && inventory.some(p => String(p._id) !== String(purchases[0]._id)))) throw Error('Separate inventory records require review');
  const score = (p: any) => Number(Boolean(p.liked || p.interested || p.reviewed)) * 100 + Number(Boolean(p.picture || p.hasStoredPicture)) * 10 + Number(Boolean(p.description)) + Number(Boolean(p.type));
  const target = purchases[0] || inventory[0] || records.find(p => String(p._id) === preferredId) || [...records].sort((a, b) => score(b) - score(a))[0];
  const merged = { ...target };
  merged.aliases = [...new Set(records.flatMap(p => [p.name, ...(p.aliases || [])]).filter(name => typeof name === 'string' && name !== target.name))];
  merged.mergedProductIds = [...new Set(records.flatMap(p => [String(p._id), ...(p.mergedProductIds || []).map(String)]).filter(id => id !== String(target._id)))];
  for (const flag of ['liked', 'interested', 'reviewed', 'bought']) merged[flag] = records.some(p => p[flag] === true);
  for (const field of ['type', 'country', 'wineType', 'alcoholPercent', 'url']) {
    if (merged[field] == null || merged[field] === '') {
      const donor = records.find(p => p[field] != null && p[field] !== '');
      if (donor) merged[field] = donor[field];
    }
  }
  if (merged.vintageYear == null && years[0] != null) merged.vintageYear = years[0];
  merged.grapeType = [...new Set(records.flatMap(p => p.grapeType || []))];
  merged.tags = [...new Set(records.flatMap(p => p.tags || []))];
  if (!merged.description || /^יין[.\s]*(?:בציר \d{4}[.\s]*)?$/.test(merged.description)) {
    const donor = [...records].sort((a, b) => (b.description || '').length - (a.description || '').length)[0];
    if (donor.description) merged.description = donor.description;
  }
  const notes = [...new Set(records.map(p => p.importMetadata?.notes).filter(Boolean))];
  const references = records.map(p => ({ id: String(p._id), name: p.name, importId: p.importMetadata?.id }));
  merged.importMetadata = { ...target.importMetadata, notes: `${notes.join('\n\n')}\nMerged original references: ${JSON.stringify(references)}`.trim() };
  // Financial, stock and pickup fields remain those of the chosen personal record.
  merged.updatedAt = new Date();
  return merged;
}
