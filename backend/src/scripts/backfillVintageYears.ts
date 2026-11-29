import mongoose from 'mongoose';
import { writeFile } from 'fs/promises';
import Product from '../models/Product';
import { inferVintageYear } from '../utils/vintageYear';

async function main() {
  const apply = process.argv.includes('--apply');
  const reportPath = process.argv.find(value => value.startsWith('--report='))?.slice('--report='.length);
  if (!reportPath) throw new Error('Provide --report=/path/to/new-report.json');
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is required');
  await mongoose.connect(process.env.MONGO_URI);
  const plan: any[] = [];
  let scanned = 0;
  const cursor = Product.find().select('_id user name description type vintageYear').lean().cursor();
  for await (const product of cursor) {
    scanned += 1;
    if (product.vintageYear != null) continue;
    const year = inferVintageYear(product);
    if (year != null) plan.push({ id: product._id, user: product.user, name: product.name, description: product.description, type: product.type, previous: product.vintageYear ?? null, year });
  }
  // The report is written before any mutations and refuses to overwrite earlier evidence.
  await writeFile(reportPath, JSON.stringify({ apply, scanned, plan }, null, 2), { flag: 'wx', mode: 0o600 });
  let changed = 0;
  for (const item of apply ? plan : []) {
    const result = await Product.collection.updateOne(
      { _id: item.id, user: item.user, name: item.name, description: item.description ?? null, type: item.type, vintageYear: null },
      { $set: { vintageYear: item.year } },
    );
    if (result.modifiedCount !== 1) throw new Error(`Record changed during migration: ${item.id}; rerun with a new report to resume`);
    changed += 1;
  }
  console.log(JSON.stringify({ apply, scanned, eligible: plan.length, changed, reportPath }));
}

main().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
