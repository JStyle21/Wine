const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Product = require('../dist/models/Product').default;

test('order status fields survive alongside imported order metadata', () => {
  const product = new Product({
    name: 'Example',
    user: new mongoose.Types.ObjectId(),
    importMetadata: {
      id: 'takeout:bakbookim:42:0',
      notes: 'Original order evidence',
      orderStatus: 'מוכן לאיסוף',
      orderStatusUpdatedAt: '2026-10-28',
      orderStatusSource: 'screenshot',
    },
  });
  assert.equal(product.validateSync(), undefined);
  assert.equal(product.importMetadata.orderStatus, 'מוכן לאיסוף');
  product.set('importMetadata.orderStatus', 'הגיע לישראל');
  assert.equal(product.importMetadata.orderStatus, 'הגיע לישראל');
  assert.equal(product.importMetadata.notes, 'Original order evidence');
});

test('unreasonably long order statuses are rejected', () => {
  const product = new Product({
    name: 'Example',
    user: new mongoose.Types.ObjectId(),
    importMetadata: { orderStatus: 'x'.repeat(121) },
  });
  assert.ok(product.validateSync()?.errors['importMetadata.orderStatus']);
});

test('estimated pickup dates must be real calendar dates and can be cleared', () => {
  const product = new Product({ name: 'Example', user: new mongoose.Types.ObjectId(), estimatedPickupDate: '2026-12-15' });
  assert.equal(product.validateSync(), undefined);
  product.estimatedPickupDate = '2026-02-30';
  assert.ok(product.validateSync()?.errors.estimatedPickupDate);
  product.estimatedPickupDate = null;
  assert.equal(product.validateSync(), undefined);
});
