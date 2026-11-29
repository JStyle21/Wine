import mongoose from 'mongoose';
import { writeFile } from 'fs/promises';
import Product from '../models/Product';
import User from '../models/User';
import { isEventRecord, shouldMarkTasted } from '../utils/collectionState';

const completedEvents = new Set(['6ae11fec0fe208a55798c4f3', '6ae11fec0fe208a55798c4e3', '6adea576e5ed20cd8db63937', '6adea576e5ed20cd8db638cf']);
const bellboyEvents = new Set(['6adea575e5ed20cd8db6382f', '6adea575e5ed20cd8db6382d']);

async function main() {
  const argument = (name: string) => process.argv.find(value => value.startsWith(`--${name}=`))?.slice(name.length + 3);
  const username = argument('username');
  const reportPath = argument('report');
  const apply = process.argv.includes('--apply');
  if (!username || !reportPath || !process.env.MONGO_URI) throw Error('Provide MONGO_URI, --username= and a new --report= path');
  await mongoose.connect(process.env.MONGO_URI);
  const user = await User.findOne({ username }).select('_id').lean();
  if (!user) throw Error('Account not found');
  const products = await Product.find({ user: user._id }).select('_id user name type bought pickupStatus stock reviewed eventCompleted eventDate').lean();
  const plan: any[] = [];
  for (const product of products) {
    const changes: any = {};
    const id = String(product._id);
    if (shouldMarkTasted(product)) changes.reviewed = true;
    if (isEventRecord(product)) {
      if (completedEvents.has(id) && !product.eventCompleted) changes.eventCompleted = true;
      if (bellboyEvents.has(id)) {
        if (product.eventDate !== '2026-11-05') changes.eventDate = '2026-11-05';
        if (product.eventCompleted) changes.eventCompleted = false;
      }
    }
    if (Object.keys(changes).length) plan.push({ before: product, changes });
  }
  await writeFile(reportPath, JSON.stringify({ apply, username, scanned: products.length, plan }, null, 2), { flag: 'wx', mode: 0o600 });
  let changed = 0;
  for (const item of apply ? plan : []) {
    const filter: any = {};
    for (const key of ['_id', 'user', 'name', 'type', 'bought', 'pickupStatus', 'stock', 'reviewed', 'eventCompleted', 'eventDate']) filter[key] = item.before[key] ?? null;
    const result = await Product.collection.updateOne(filter, { $set: item.changes });
    if (result.modifiedCount !== 1) throw Error(`Record changed during migration: ${item.before._id}; rerun with a new report to resume`);
    changed += 1;
  }
  console.log(JSON.stringify({ apply, scanned: products.length, eligible: plan.length, markTasted: plan.filter(item => item.changes.reviewed).length, completeEvents: plan.filter(item => item.changes.eventCompleted === true).length, dateEvents: plan.filter(item => item.changes.eventDate).length, changed, reportPath }));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
