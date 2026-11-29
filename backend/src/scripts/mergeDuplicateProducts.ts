import mongoose from 'mongoose';
import { readFile, writeFile } from 'fs/promises';
import { createHash } from 'crypto';
import { mergeProducts } from '../utils/mergeProducts';

async function main() {
  const arg = (name: string) => process.argv.find(value => value.startsWith(`--${name}=`))?.slice(name.length + 3);
  const planPath = arg('plan'), backupPath = arg('backup');
  const apply = process.argv.includes('--apply');
  if (!process.env.MONGO_URI || !planPath || !backupPath) throw Error('Provide MONGO_URI, --plan= and --backup=');
  await mongoose.connect(process.env.MONGO_URI);
  const db = mongoose.connection.db!;
  const owner = await db.collection('users').findOne({ username: process.env.ADMIN_USERNAME || 'admin' });
  if (!owner) throw Error('Owner not found');
  const { EJSON } = mongoose.mongo.BSON;
  const canonical = (value: any) => JSON.stringify(EJSON.serialize(value, { relaxed: false }));
  const hash = (value: any) => createHash('sha256').update(canonical(value)).digest('hex');
  const products = db.collection('products'), images = db.collection('productImages');
  const exact = (before: any) => ({ _id: before._id, user: owner._id, $expr: { $eq: ['$$ROOT', { $literal: before }] } });
  if (!apply) {
    const plan = JSON.parse(await readFile(planPath, 'utf8'));
    if (!Array.isArray(plan.groups) || !plan.groups.length || plan.groups.length > 100) throw Error('Invalid merge plan');
    const seen = new Set<string>(); const groups: any[] = [];
    for (const group of plan.groups) {
      if (!Array.isArray(group.ids) || group.ids.length < 2 || !group.reason) throw Error('Unreviewed merge group');
      for (const id of group.ids) { if (!mongoose.Types.ObjectId.isValid(id) || seen.has(id)) throw Error('Invalid or repeated target'); seen.add(id); }
      const ids = group.ids.map((id: string) => new mongoose.Types.ObjectId(id));
      const before = await products.find({ _id: { $in: ids }, user: owner._id }).sort({ _id: 1 }).toArray();
      if (before.length !== ids.length) throw Error('Missing or foreign target');
      const stored = await images.find({ _id: { $in: ids }, user: owner._id }).toArray();
      // Check the real photo reference before choosing the canonical record.
      const available = before.map(p => ({ ...p, hasStoredPicture: Boolean(p.hasStoredPicture && stored.some(image => String(image._id) === String(p._id) && image.picture)) }));
      const merged = mergeProducts(available, group.preferredId);
      let image = stored.find(value => String(value._id) === String(merged._id));
      if (!merged.picture && !image?.picture) image = stored.find(value => value.picture);
      if (!merged.picture && !image?.picture) {
        const inline = before.find(value => value.picture);
        if (inline) merged.picture = inline.picture;
      }
      if (merged.picture) { merged.hasStoredPicture = false; merged.storedPictureSignature = ''; }
      else if (image?.picture) {
        merged.hasStoredPicture = true;
        const picture = String(image.picture);
        merged.storedPictureSignature = `${picture.length}:${picture.slice(-64)}`;
      }
      groups.push({ reason: group.reason, before, stored, merged, image: image?.picture ? { ...image, _id: merged._id } : null });
    }
    const ids = [...seen].map(id => new mongoose.Types.ObjectId(id));
    const outside = await products.find({ user: owner._id, _id: { $nin: ids } }, { projection: { picture: 0 } }).sort({ _id: 1 }).toArray();
    const report = { user: owner._id, groups, outsideHash: hash(outside), job: `merge-${new Date().toISOString()}` };
    await writeFile(backupPath, canonical(report), { flag: 'wx', mode: 0o600 });
    console.log(JSON.stringify({ prepared: groups.length, records: seen.size, removed: seen.size - groups.length, backupPath }));
    return;
  }
  const report: any = EJSON.deserialize(JSON.parse(await readFile(backupPath, 'utf8')));
  if (String(report.user) !== String(owner._id)) throw Error('Owner mismatch');
  // All originals are archived before any live record changes.
  for (const group of report.groups) for (const before of group.before) {
    const existing = await products.findOne({ _id: before._id, user: owner._id });
    if (canonical(existing) !== canonical(before)) throw Error('A target changed; prepare a new backup');
    await db.collection('productMergeArchive').updateOne({ _id: `${report.job}:${before._id}` } as any, { $setOnInsert: {
      user: owner._id, job: report.job, canonicalId: group.merged._id, product: before,
      image: group.stored.find((image: any) => String(image._id) === String(before._id)) || null,
    } }, { upsert: true });
  }
  let removed = 0;
  for (const group of report.groups) {
    const target = group.before.find((p: any) => String(p._id) === String(group.merged._id));
    const result = await products.replaceOne(exact(target) as any, group.merged);
    if (result.matchedCount !== 1) throw Error('Concurrent canonical edit; stopped with originals archived');
    if (group.image) await images.replaceOne({ _id: group.merged._id, user: owner._id }, group.image, { upsert: true });
    for (const donor of group.before.filter((p: any) => String(p._id) !== String(group.merged._id))) {
      const result = await products.deleteOne(exact(donor) as any);
      if (result.deletedCount !== 1) throw Error('Concurrent donor edit; stopped with originals archived');
      await images.deleteOne({ _id: donor._id, user: owner._id });
      removed++;
    }
    const current = await products.findOne({ _id: group.merged._id, user: owner._id });
    if (canonical(current) !== canonical(group.merged)) throw Error('Canonical verification failed');
  }
  const allIds = report.groups.flatMap((g: any) => g.before.map((p: any) => p._id));
  const outside = await products.find({ user: owner._id, _id: { $nin: allIds } }, { projection: { picture: 0 } }).sort({ _id: 1 }).toArray();
  if (hash(outside) !== report.outsideHash) throw Error('Non-target records changed during migration');
  console.log(JSON.stringify({ mergedGroups: report.groups.length, removed, unrelatedRecordsUnchanged: true, archive: 'productMergeArchive' }));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
