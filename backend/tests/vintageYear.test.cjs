const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Product = require('../dist/models/Product').default;
const { inferVintageYear } = require('../dist/utils/vintageYear');

test('year is optional, editable, clearable and validated', () => {
  const product = new Product({ name: 'Bottle', user: new mongoose.Types.ObjectId() });
  assert.equal(product.validateSync(), undefined);
  for (const year of [2023, null]) {
    product.vintageYear = year;
    assert.equal(product.validateSync(), undefined);
  }
  for (const year of [12, 2023.5, new Date().getFullYear() + 2]) {
    product.vintageYear = year;
    assert.ok(product.validateSync()?.errors.vintageYear);
  }
});

test('backfill uses clear bottle years and never purchase dates, ages or events', () => {
  assert.equal(inferVintageYear({ type: 'Wine', name: 'Estate 2023', description: 'בציר 2023' }), 2023);
  assert.equal(inferVintageYear({ type: 'Wine', name: 'Banfi 21', description: 'בציר 2021' }), 2021);
  assert.equal(inferVintageYear({ type: 'Whisky', name: 'Glen Garioch 2008', description: 'זיקוק משנת 2008' }), 2008);
  assert.equal(inferVintageYear({ type: 'Brandy', name: 'Hermitage 1995' }), 1995);
  for (const item of [
    { type: 'Wine', name: 'Bottle', description: 'Purchased 2025; winery founded 1900' },
    { type: 'Wine', name: 'Pack 2021 and 2023' },
    { type: 'Wine', name: 'Bottle 2022', description: 'בציר 2023' },
    { type: 'Whisky', name: '18 year old' },
    { type: 'Workshop', name: 'Wine event 2024' },
  ]) assert.equal(inferVintageYear(item), undefined);
});
