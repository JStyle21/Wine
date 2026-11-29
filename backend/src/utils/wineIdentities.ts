import { createHash } from 'crypto';
import WineIdentity from '../models/WineIdentity';
import { bottleIdentity, compatibleBottles } from './bottleIdentity';
export interface WineProfile { _id: string; name: string; aliases: string[]; aliasKeys: string[]; wineType?: string; style?: string; country?: string; producerAliases?: string[]; }
export function wineNameKey(value: string): string {
  return String(value || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/ואלפוליצ|ולפוליצ/g, 'ואלפוליצ').replace(/['"׳״’]/g, '')
    .replace(/\b(?:18|19|20)\d{2}\b/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(/\s+/)
    .filter(word => word && !['יקב', 'בציר'].includes(word)).sort().join(' ');
}
export function wineProfileId(owner: unknown, key: string) { return createHash('sha256').update(`${owner}:${key}`).digest('hex'); }
export function profileCompatible(profile: WineProfile, product: any) {
  if (profile.country && product.country && profile.country !== product.country) return false;
  const identity = bottleIdentity(product);
  return compatibleBottles({ type: 'Wine', color: profile.wineType, style: profile.style, grapes: [], nonAlcoholic: false }, identity);
}
export function profileAliases(product: any): string[] { return [...new Set<string>([product.name, ...(product.aliases || [])].filter(Boolean))]; }
export async function resolveProductWineIdentity(owner: string | undefined, product: any): Promise<string | undefined> {
  if (!owner || bottleIdentity(product).type !== 'Wine' || product.nonAlcoholic) return undefined;
  const key = wineNameKey(product.name);
  if (!key) return undefined;
  const profiles = await WineIdentity.find({ user: owner, aliasKeys: key }).lean();
  const matches = profiles.filter(p => profileCompatible(p as unknown as WineProfile, product));
  if (!distinctiveWineName(product.name) && !matches.some(p => p.reviewed)) return undefined;
  if (matches.length === 1) return String(matches[0]._id);
  if (profiles.length) return undefined;
  const identity = bottleIdentity(product), aliases = profileAliases(product);
  // An unseen wine gets a stable profile; ambiguous names are never merged implicitly.
  const profileKey = `name:${key}:${identity.color || ''}:${identity.style || ''}`;
  const id = wineProfileId(owner, profileKey);
  await WineIdentity.updateOne({ _id: id, user: owner }, { $setOnInsert: {
    key: profileKey, name: product.name.replace(/\b(?:18|19|20)\d{2}\b/g, '').trim(),
    aliases, aliasKeys: [...new Set(aliases.map(wineNameKey))], wineType: identity.color, style: identity.style,
  } }, { upsert: true });
  return id;
}

const generic = new Set('יין אדום לבן רוזה יבש חצי מתוק קברנה סוביניון מרלו סירה שיראז מלבק פרימיטיבו שרדונה פינו נואר שנין בלאן נביולו ברברה טרביאנו פיאנו קורבינה ריפאסו wine red white rose dry semi sweet cabernet sauvignon merlot syrah shiraz malbec primitivo chardonnay pinot noir fiano trebbiano nebbiolo barbera corvina'.split(' '));
export function distinctiveWineName(name: string) {
  const words = wineNameKey(name).split(' ');
  return words.length >= 3 && words.filter(word => !generic.has(word)).length >= 2;
}
