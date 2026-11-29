import mongoose from 'mongoose';
import { readFile, writeFile } from 'fs/promises';
import { createHash } from 'crypto';
import { bottleIdentity } from '../utils/bottleIdentity';
import { distinctiveWineName, profileAliases, profileCompatible, wineNameKey, wineProfileId } from '../utils/wineIdentities';

async function main() {
  const arg = (key: string) => process.argv.find(value => value.startsWith(`--${key}=`))?.slice(key.length + 3);
  const review = arg('review'), backup = arg('backup');
  if (!review || !backup || !process.env.MONGO_URI) throw Error('Provide --review=, --backup= and MONGO_URI');
  await mongoose.connect(process.env.MONGO_URI);
  const db = mongoose.connection.db!, products = db.collection('products'), identities = db.collection('wineIdentities');
  const owner = await db.collection('users').findOne({ username: process.env.ADMIN_USERNAME || 'admin' });
  if (!owner) throw Error('Owner not found');
  const { EJSON } = mongoose.mongo.BSON;
  const serial = (v: any) => JSON.stringify(EJSON.serialize(v, { relaxed: false }));
  const hash = (v: any) => createHash('sha256').update(serial(v)).digest('hex');
  const snapshot = (): Promise<any[]> => products.find({ user: owner._id }, { projection: { picture: 0 } }).sort({ _id: 1 }).toArray();
  if (!process.argv.includes('--apply')) {
    if (await identities.countDocuments({ user: owner._id })) throw Error('Wine identities already initialized; use a reviewed incremental update');
    const before = await snapshot();
    if (before.some(p => p.wineIdentityId)) throw Error('Existing identity links require review');
    const byId = new Map(before.map(p => [String(p._id), p]));
    const plan = JSON.parse(await readFile(review, 'utf8'));
    const profiles: any[] = [], links: any[] = [], assigned = new Set<string>();
    for (const group of plan.identities) {
      const profile = { _id: wineProfileId(owner._id, `review:${group.key}`), user: owner._id, key: `review:${group.key}`, name: group.name,
        aliases: group.aliases, aliasKeys: [...new Set<string>((group.aliases as string[]).map(wineNameKey))], wineType: group.wineType, style: group.style, reviewed: true };
      for (const id of group.productIds) {
        const product = byId.get(id);
        if (!product || assigned.has(id) || !profileCompatible(profile, product)) throw Error(`Invalid reviewed identity: ${id}`);
        assigned.add(id); links.push({ id: product._id, wineIdentityId: profile._id });
      }
      profiles.push(profile);
    }
    const buckets = new Map<string, any[]>();
    for (const product of before) {
      if (assigned.has(String(product._id)) || product.nonAlcoholic || bottleIdentity(product).type !== 'Wine') continue;
      const base = distinctiveWineName(product.name) ? `name:${wineNameKey(product.name)}` : `record:${product._id}`;
      const options = buckets.get(base) || [];
      let profile = options.find(p => profileCompatible(p, product) && (!p.country || !product.country || p.country === product.country));
      if (!profile) {
        const identity = bottleIdentity(product), key = `${base}:${options.length}`;
        profile = { _id: wineProfileId(owner._id, key), user: owner._id, key, name: product.name.replace(/\b(?:18|19|20)\d{2}\b/g, '').trim(),
          aliases: [], aliasKeys: [], wineType: identity.color, style: identity.style, country: product.country, reviewed: false };
        options.push(profile); buckets.set(base, options); profiles.push(profile);
      }
      profile.aliases = [...new Set([...profile.aliases, ...profileAliases(product)])];
      profile.aliasKeys = [...new Set(profile.aliases.map(wineNameKey))];
      if (!profile.wineType) profile.wineType = bottleIdentity(product).color;
      if (!profile.style) profile.style = bottleIdentity(product).style;
      if (!profile.country && product.country) profile.country = product.country;
      links.push({ id: product._id, wineIdentityId: profile._id });
    }
    await writeFile(backup, serial({ owner: owner._id, before, beforeHash: hash(before), profiles, links }), { flag: 'wx', mode: 0o600 });
    console.log(JSON.stringify({ preparedIdentities: profiles.length, linkedRecords: links.length, totalProducts: before.length, reviewedIdentities: plan.identities.length, backup }));
    return;
  }
  const report: any = EJSON.deserialize(JSON.parse(await readFile(backup, 'utf8')));
  if (String(report.owner) !== String(owner._id) || hash(await snapshot()) !== report.beforeHash) throw Error('Catalog changed since backup');
  if (await identities.countDocuments({ user: owner._id })) throw Error('Identity collection changed since backup');
  await identities.createIndex({ user: 1, key: 1 }, { unique: true });
  await identities.createIndex({ user: 1, aliasKeys: 1 });
  await identities.insertMany(report.profiles, { ordered: true });
  for (let offset = 0; offset < report.links.length; offset += 100) {
    const batch = report.links.slice(offset, offset + 100);
    const result = await products.bulkWrite(batch.map((link: any) => ({ updateOne: {
      filter: { _id: link.id, user: owner._id, wineIdentityId: { $exists: false } }, update: { $set: { wineIdentityId: link.wineIdentityId } },
    } })), { ordered: true });
    if (result.modifiedCount !== batch.length) throw Error('Concurrent identity change; recovery backup retained');
  }
  const after = await snapshot();
  for (const product of after) delete product.wineIdentityId;
  if (hash(after) !== report.beforeHash) throw Error('Non-identity product data changed during migration');
  console.log(JSON.stringify({ identities: report.profiles.length, linkedRecords: report.links.length, productsUnchangedExceptIdentityLinks: true }));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
