import { inferVintageYear } from './vintageYear';
import { projectImageSource } from './projectOfferImages';
import { bottleIdentity, compatibleBottles } from './bottleIdentity';
import { WineProfile, wineNameKey, profileCompatible } from './wineIdentities';

export function projectSlug(value: unknown): string {
  if (typeof value !== 'string' || value.length > 600) throw new Error('invalid_url');
  const url = new URL(value.trim());
  if (url.protocol !== 'https:' || !['www.bakbookim.co.il', 'bakbookim.co.il'].includes(url.hostname) || url.port || url.username || url.password) throw new Error('invalid_url');
  const path = decodeURIComponent(url.pathname).match(/^\/projects\/([\p{L}\p{N}_-]{1,150})\/?$/u);
  if (!path) throw new Error('invalid_url');
  return path[1];
}

function text(value: unknown, limit = 5000): string {
  return typeof value === 'string' ? value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit) : '';
}

export function bottleName(value: string): string {
  return value.replace(/^(?:[a-z]{3,5}\d+|(?:ינו|פבר|מרץ|אפר|מאי|יוני|יולי|אוג|ספט|אוק|נוב|דצמ)[\d\s׳']*)\s*[-–:]\s*/i, '')
    .replace(/^(?:שלישיית|שישיית|רביעיית|זוג|שלושה בקבוקי|שני בקבוקי|בקבוק של|בקבוק)\s+/, '')
    .replace(/\s*[-–:]?\s*(?:שלישייה|שישייה|רביעייה|זוג בקבוקים|\d+\s*בקבוקים)\s*$/, '').trim();
}

function normalize(value: string): string {
  return bottleName(value).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/ואלפוליצ|ולפוליצ/g, 'ואלפוליצ')
    .replace(/['"׳״’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function baseName(value: string): string {
  return normalize(value).replace(/\b(?:18|19|20)\d{2}\b/g, '').split(' ')
    .filter(word => word && !['יקב', 'בציר', 'doc', 'docg', 'igt'].includes(word)).sort().join(' ');
}

export interface ComparedProduct {
  _id: unknown; name: string; vintageYear?: number; liked?: boolean; interested?: boolean;
  bought?: boolean; reviewed?: boolean; stock?: number; type?: string; wineType?: string;
  description?: string; grapeType?: string[]; nonAlcoholic?: boolean;
  pickupStatus?: boolean;
  wineStyle?: string;
  aliases?: string[];
  wineIdentityId?: string;
  importMetadata?: { id?: string; notes?: string };
}

function aliases(product: ComparedProduct): string[] {
  const names = [product.name, ...(product.aliases || [])];
  for (const line of (product.importMetadata?.notes || '').replace(/\\n/g, '\n').split('\n')) {
    const match = line.match(/^(?:פריט במקור|שם התשורה במקור):\s*(.+)/);
    if (match) names.push(match[1].replace(/\.$/, ''));
  }
  return [...new Set(names.map(normalize).filter(Boolean))];
}

function similarity(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 5 || b.length < 5) return 0;
  const pairs = (s: string) => { const map = new Map<string, number>(); for (let i = 0; i < s.length - 1; i++) { const p = s.slice(i, i + 2); map.set(p, (map.get(p) || 0) + 1); } return map; };
  const left = pairs(a), right = pairs(b);
  let overlap = 0;
  for (const [p, n] of left) overlap += Math.min(n, right.get(p) || 0);
  return 2 * overlap / (a.length + b.length - 2);
}

export function parseProject(payload: any, slug: string) {
  const project = payload?.project;
  if (!project || typeof project.name !== 'string' || !Array.isArray(project.products) || project.products.length > 1000) throw new Error('invalid_project');
  const offers: { id: string; name: string; description: string; price: number | null; imageUrl?: string; vintageYear?: number; type?: string; wineType?: string; grapeType?: string[]; nonAlcoholic?: boolean; bundle: boolean; soldOut: boolean }[] = [];
  for (const product of project.products) {
    if (typeof product?.id !== 'string' || !product.id.trim() || typeof product?.name !== 'string' || !text(product.name, 500)) throw new Error('invalid_project');
    const description = text(product.description);
    offers.push({ id: product.id.slice(0, 150), name: text(product.name, 500), description, imageUrl: projectImageSource(product.imageUrl),
      type: typeof product.type === 'string' ? product.type : undefined,
      wineType: typeof product.wineType === 'string' ? product.wineType : undefined,
      grapeType: Array.isArray(product.grapeType) ? product.grapeType.filter((value: unknown) => typeof value === 'string').slice(0, 30) : undefined,
      nonAlcoholic: typeof product.nonAlcoholic === 'boolean' ? product.nonAlcoholic : undefined,
      price: product.price != null && product.price !== '' && Number.isFinite(Number(product.price)) && Number(product.price) >= 0 ? Number(product.price) : null,
      vintageYear: inferVintageYear({ name: product.name, description, type: 'Wine' }),
      bundle: Boolean(product.isBundle), soldOut: Boolean(product.soldOut),
    });
  }
  return { name: text(project.title || project.name, 500), url: `https://www.bakbookim.co.il/projects/${encodeURIComponent(slug)}`, offers };
}

export function compareOffers(offers: ReturnType<typeof parseProject>['offers'], products: ComparedProduct[], profiles: WineProfile[] = []) {
  const byId = new Map(profiles.map(profile => [String(profile._id), profile]));
  const entries = products.map(product => {
    const profile = product.wineIdentityId ? byId.get(product.wineIdentityId) : undefined;
    return { product, names: [...new Set([...aliases(product), ...(profile?.aliases || []).map(normalize)])], identity: bottleIdentity({ ...product, type: product.type || (profile ? 'Wine' : undefined), wineType: product.wineType || profile?.wineType }) };
  });
  const scanned = new Map(products.filter(p => p.importMetadata?.id?.startsWith('project-scan:')).map(p => [p.importMetadata!.id, p]));
  return offers.map(offer => {
    const saved = scanned.get(`project-scan:${offer.id}`);
    if (saved && !saved.wineIdentityId) {
      const { importMetadata, ...record } = saved;
      return { ...offer, kind: 'exact', liked: Boolean(record.liked), interested: Boolean(record.interested),
        type: record.type, wineType: record.wineType, matchCount: 1,
        stockSummary: { units: record.stock ?? (record.bought ? null : 0), unknownCount: Number(record.bought && record.stock == null) || 0, records: 1 },
        matches: [{ product: record, exact: true, reason: 'source', score: 1 }] };
    }
    const key = wineNameKey(offer.name);
    const knownProfiles = saved?.wineIdentityId && byId.has(saved.wineIdentityId) ? [byId.get(saved.wineIdentityId)!] : profiles.filter(profile => profile.aliasKeys.includes(key) && profileCompatible(profile, offer));
    const knownIds = new Set(knownProfiles.map(profile => String(profile._id)));
    const family = products.filter(product => product.wineIdentityId && knownIds.has(product.wineIdentityId));
    if (knownProfiles.length === 1 && family.length) return compareWineFamily(offer, family, knownProfiles[0]);
    if (knownProfiles.length > 1 && family.length) return {
      ...offer, kind: 'possible', liked: false, interested: false, stockSummary: { units: null, unknownCount: 0, records: 0 },
      type: bottleIdentity(offer).type, wineType: bottleIdentity(offer).color || offer.wineType,
      matchCount: family.length, matches: family.slice(0, 8).map(({ importMetadata, description, grapeType, ...product }) => ({ product, exact: false, reason: 'identity', score: 1 })),
    };
    const name = normalize(offer.name), base = baseName(offer.name);
    const identity = bottleIdentity(offer);
    const matches: { product: Omit<ComparedProduct, 'importMetadata'>; reason: string; score: number; exact: boolean }[] = [];
    for (const entry of entries) {
      const { product, names } = entry;
      if (!compatibleBottles(identity, entry.identity)) continue;
      const source = product.importMetadata?.id?.split(':').includes(offer.id) || (product.importMetadata?.notes || '').includes(offer.id);
      const year = product.vintageYear || inferVintageYear({ name: product.name, type: product.type });
      const differentVintage = Boolean(offer.vintageYear && year && offer.vintageYear !== year);
      const equalName = names.includes(name) || (base.length >= 5 && names.some(n => baseName(n) === base));
      const sameBase = base.length >= 5 && names.some(n => baseName(n) === base);
      const score = Math.max(0, ...names.map(n => similarity(name, n)));
      if (!source && !equalName && !sameBase && score < 0.68) continue;
      // Name similarity and a different vintage always require human review.
      const knownType = Boolean(identity.type && identity.type === entry.identity.type);
      const knownColor = identity.type !== 'Wine' || Boolean(identity.color && identity.color === entry.identity.color);
      const positiveStyle = [identity.style, entry.identity.style].some(style => style && style !== 'Still');
      const knownStyle = !positiveStyle || identity.style === entry.identity.style;
      if (!knownType && !source && !equalName && !sameBase) continue;
      const exact = Boolean(knownType && knownStyle && (knownColor || source) && !differentVintage && (source || equalName));
      const { importMetadata, description, grapeType, ...summary } = product;
      matches.push({ product: { ...summary, type: entry.identity.type, wineType: entry.identity.color || product.wineType, wineStyle: entry.identity.style }, reason: !knownType || !knownStyle || (!knownColor && !source) ? 'identity' : differentVintage ? 'vintage' : source ? 'source' : equalName ? 'name' : 'similar', score, exact });
    }
    matches.sort((a, b) => Number(b.exact) - Number(a.exact) || (a.exact ? Number(Boolean(b.product.liked)) - Number(Boolean(a.product.liked)) || Number(Boolean(b.product.interested)) - Number(Boolean(a.product.interested)) : 0) || b.score - a.score || String(a.product._id).localeCompare(String(b.product._id)));
    const exact = matches.filter(match => match.exact);
    const inventoryRecords = exact.filter(match => match.product.bought || typeof match.product.stock === 'number');
    const pending = (product: ComparedProduct) => product.bought && product.pickupStatus === false;
    const stockRecords = inventoryRecords.filter(match => pending(match.product) || (typeof match.product.stock === 'number' && Number.isFinite(match.product.stock)));
    const stockSummary = {
      units: stockRecords.length ? stockRecords.reduce((sum, match) => sum + (pending(match.product) ? 0 : Math.max(0, match.product.stock!)), 0) : inventoryRecords.length ? null : exact.length ? 0 : null,
      unknownCount: inventoryRecords.length - stockRecords.length, records: exact.length,
    };
    return { ...offer, kind: exact.length ? 'exact' : matches.length ? 'possible' : 'new',
      liked: exact.some(match => match.product.liked), interested: exact.some(match => match.product.interested),
      stockSummary, type: identity.type, wineType: identity.color || offer.wineType, wineStyle: identity.style,
      matchCount: matches.length, matches: matches.slice(0, 8),
    };
  });
}

export async function fetchProject(slug: string, fetcher: typeof fetch = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    // The caller supplies only a validated slug, never a fetch destination.
    const response = await fetcher(`https://www.bakbookim.co.il/api/public/store/${encodeURIComponent(slug)}`, { redirect: 'error', signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!response.ok || !response.body) throw new Error(response.status === 404 ? 'not_found' : 'source_unavailable');
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = []; let size = 0;
    try {
      for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > 4 * 1024 * 1024) throw new Error('project_too_large'); chunks.push(value); }
    } finally { await reader.cancel().catch(() => {}); }
    return parseProject(JSON.parse(Buffer.concat(chunks).toString('utf8')), slug);
  } finally { clearTimeout(timer); }
}

function compareWineFamily(offer: ReturnType<typeof parseProject>['offers'][number], family: ComparedProduct[], profile: WineProfile) {
  const year = (p: ComparedProduct) => p.vintageYear === null ? undefined : p.vintageYear || inferVintageYear({ name: p.name, type: 'Wine' });
  const eligible = family.filter(p => !offer.vintageYear || year(p) === offer.vintageYear);
  const owned = eligible.filter(p => p.bought || typeof p.stock === 'number');
  const pending = (p: ComparedProduct) => p.bought && p.pickupStatus === false;
  const known = owned.filter(p => pending(p) || Number.isFinite(p.stock));
  const history = new Map<number | null, { vintageYear: number | null; liked: boolean; interested: boolean; bought: boolean; reviewed: boolean }>();
  for (const p of family) {
    const vintageYear = year(p) || null;
    const row = history.get(vintageYear) || { vintageYear, liked: false, interested: false, bought: false, reviewed: false };
    for (const flag of ['liked', 'interested', 'bought', 'reviewed'] as const) row[flag] ||= Boolean(p[flag]);
    history.set(vintageYear, row);
  }
  const matches = [...family].sort((a, b) => Number(!offer.vintageYear || year(b) === offer.vintageYear) - Number(!offer.vintageYear || year(a) === offer.vintageYear) || Number(Boolean(b.bought)) - Number(Boolean(a.bought)) || Number(Boolean(b.liked)) - Number(Boolean(a.liked)) || String(a._id).localeCompare(String(b._id))).map(p => {
    const { importMetadata, description, grapeType, ...summary } = p;
    return { product: { ...summary, vintageYear: year(p), type: 'Wine', wineType: profile.wineType || p.wineType }, exact: !offer.vintageYear || year(p) === offer.vintageYear,
      reason: offer.vintageYear && year(p) !== offer.vintageYear ? 'vintage' : 'wine-identity', score: 1, sameWine: true };
  });
  return { ...offer, kind: 'exact', wineIdentityId: profile._id, type: 'Wine', wineType: profile.wineType || offer.wineType,
    liked: family.some(p => p.liked), interested: family.some(p => p.interested), history: [...history.values()],
    stockSummary: { units: known.length ? known.reduce((sum, p) => sum + (pending(p) ? 0 : Math.max(0, p.stock!)), 0) : owned.length ? null : 0,
      unknownCount: owned.length - known.length, records: family.length, scope: offer.vintageYear ? 'vintage' : 'wine',
      unverifiedVintageCount: offer.vintageYear ? family.filter(p => p.bought && !year(p)).length : 0 },
    matchCount: family.length, matches: matches.slice(0, 8) };
}
