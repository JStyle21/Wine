const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Product = require('../dist/models/Product').default;
const { shouldMarkTasted } = require('../dist/utils/collectionState');

test('only received physical purchases without stock are eligible to be marked tasted', () => {
  const bottle = { type: 'Wine', name: 'Bottle', bought: true, pickupStatus: true };
  for (const stock of [undefined, null, 0]) assert.equal(shouldMarkTasted({ ...bottle, stock }), true);
  for (const item of [
    { ...bottle, stock: 1 }, { ...bottle, pickupStatus: false }, { ...bottle, reviewed: true }, { ...bottle, bought: false },
    { ...bottle, type: 'Other', name: 'פסטיבל קוקטיילים' }, { ...bottle, type: 'Workshop' },
  ]) assert.equal(shouldMarkTasted(item), false);
});
test('event completion and actual event date persist separately from purchase and pickup', () => {
  const product = new Product({ name: 'Event', user: new mongoose.Types.ObjectId(), eventDate: '2026-11-05', eventCompleted: false, pickupStatus: false });
  assert.equal(product.validateSync(), undefined);
  assert.equal(product.eventDate, '2026-11-05');
  assert.equal(product.eventCompleted, false);
  product.eventDate = '2026-02-30';
  assert.ok(product.validateSync()?.errors.eventDate);
  product.eventDate = null;
  assert.equal(product.validateSync(), undefined);
});
