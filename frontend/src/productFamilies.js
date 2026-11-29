export const vintageLabel = product => product.vintageYear ? `בציר ${product.vintageYear}` : 'בציר לא ידוע';
export function familyName(product) {
  return (product.wineIdentityName || product.name).replace(/\b(?:18|19|20)\d{2}\b/g, '').replace(/בציר\s*$/, '').replace(/\s+/g, ' ').trim();
}
function compatible(a, b) {
  const grapes = p => (p.grapeType || []).map(value => value.toLowerCase().trim());
  const left = grapes(a), right = grapes(b);
  return !(left.length && right.length && !left.some(value => right.includes(value))) && !['type', 'wineType', 'country'].some(field => a[field] && b[field] && a[field] !== b[field]) && Boolean(a.nonAlcoholic) === Boolean(b.nonAlcoholic);
}
export function groupProductRecords(products) {
  const groups = [], buckets = new Map();
  for (const product of products) {
    const key = String(product.wineIdentityId || product._id);
    const candidates = buckets.get(key) || [];
    let group = candidates.find(candidate => candidate.records.every(record => compatible(record, product)));
    if (!group) { group = { key: `${key}:${candidates.length}`, records: [] }; candidates.push(group); buckets.set(key, candidates); groups.push(group); }
    group.records.push(product);
  }
  return groups;
}
export function familySummary(records) {
  const representative = records.find(p => p.bought && (p.hasPicture || p.picture)) || records.find(p => p.hasPicture || p.picture) || records.find(p => p.bought) || records[0];
  if (records.length === 1) return representative;
  const purchases = records.filter(p => p.bought), received = purchases.filter(p => p.pickupStatus !== false);
  const stock = records.filter(p => !(p.bought && p.pickupStatus === false) && Number.isFinite(p.stock));
  return { ...representative, name: familyName(representative), vintageYear: undefined, dateOfPurchase: undefined,
    price: purchases.length ? purchases.reduce((sum, p) => sum + (p.price || 0), 0) : undefined,
    quantityBought: purchases.length ? purchases.reduce((sum, p) => sum + (p.quantityBought ?? 1), 0) : undefined,
    stock: stock.length ? stock.reduce((sum, p) => sum + p.stock, 0) : undefined,
    pickupStatus: purchases.length > 0 && purchases.every(p => p.pickupStatus === true), pickupEstimate: undefined, estimatedPickupDate: undefined,
    liked: records.some(p => p.liked), interested: records.some(p => p.interested), reviewed: records.some(p => p.reviewed), bought: purchases.length > 0,
    familyRecords: records, familyUnknownStock: received.some(p => !Number.isFinite(p.stock)),
  };
}
