import mongoose from 'mongoose';
import { readFile } from 'fs/promises';
async function main() {
  const backup = process.argv.find(value => value.startsWith('--backup='))?.slice(9);
  if (!backup || !process.env.MONGO_URI || !process.argv.includes('--apply')) throw Error('Provide MONGO_URI, --backup= and --apply');
  await mongoose.connect(process.env.MONGO_URI);
  const db = mongoose.connection.db!, { EJSON } = mongoose.mongo.BSON;
  const report: any = EJSON.deserialize(JSON.parse(await readFile(backup, 'utf8')));
  const owner = await db.collection('users').findOne({ username: process.env.ADMIN_USERNAME || 'admin' });
  if (!owner || String(owner._id) !== String(report.owner)) throw Error('Owner mismatch');
  const products = db.collection('products'), profiles = db.collection('wineIdentities');
  const ids = report.profiles.map((p: any) => p._id), links = report.links.map((p: any) => p.id);
  if (await products.countDocuments({ user: owner._id, wineIdentityId: { $in: ids }, _id: { $nin: links } })) throw Error('New records use these identities; review before rollback');
  const serial = (v: any) => JSON.stringify(EJSON.serialize(v, { relaxed: false }));
  for (const profile of report.profiles) {
    if (serial(await profiles.findOne({ _id: profile._id, user: owner._id })) !== serial(profile)) throw Error('An identity changed; review before rollback');
  }
  for (const link of report.links) {
    if (!await products.findOne({ _id: link.id, user: owner._id, wineIdentityId: link.wineIdentityId }, { projection: { _id: 1 } })) throw Error('An identity link changed; review before rollback');
  }
  for (let offset = 0; offset < report.links.length; offset += 100) {
    const batch = report.links.slice(offset, offset + 100);
    const result = await products.bulkWrite(batch.map((link: any) => ({ updateOne: {
      filter: { _id: link.id, user: owner._id, wineIdentityId: link.wineIdentityId }, update: { $unset: { wineIdentityId: '' } },
    } })));
    if (result.modifiedCount !== batch.length) throw Error('Concurrent link change during rollback');
  }
  await profiles.deleteMany({ user: owner._id, _id: { $in: ids } });
  console.log(JSON.stringify({ removedIdentityLinks: links.length, businessRecordsPreserved: true }));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
