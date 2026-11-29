const test = require('node:test');
const assert = require('node:assert/strict');
const { mergeProducts } = require('../dist/utils/mergeProducts');
const item = (id, extra = {}) => ({ _id: id, user: 'owner', name: 'Estate 2022', type: 'Wine', wineType: 'Red', vintageYear: 2022, ...extra });

test('merge retains the personal record, money, stock and markings while keeping aliases and all source evidence', () => {
  const purchase = item('personal', { bought: true, price: 53.75, quantityBought: 2, stock: 1, pickupStatus: true, liked: true, reviewed: false, importMetadata: { id: 'order', orderStatus: 'received', notes: 'Purchase evidence' } });
  const sale = item('sale', { name: 'Alternate estate 2022', bought: false, reviewed: true, interested: true, country: 'Italy', price: 999, importMetadata: { id: 'sale-id', notes: 'Sale evidence' } });
  const before = JSON.stringify([purchase, sale]);
  const merged = mergeProducts([sale, purchase], 'sale');
  assert.equal(merged._id, 'personal'); assert.equal(merged.price, 53.75); assert.equal(merged.stock, 1); assert.equal(merged.quantityBought, 2);
  assert.equal(merged.liked, true); assert.equal(merged.reviewed, true); assert.equal(merged.interested, true);
  assert.equal(merged.importMetadata.id, 'order'); assert.equal(merged.importMetadata.orderStatus, 'received');
  assert.ok(merged.importMetadata.notes.includes('Sale evidence')); assert.ok(merged.importMetadata.notes.includes('sale-id'));
  assert.ok(merged.aliases.includes('Alternate estate 2022')); assert.ok(merged.mergedProductIds.includes('sale'));
  assert.equal(JSON.stringify([purchase, sale]), before);
});

test('merge refuses foreign owners, different/unknown vintages, conflicting wines and separate purchases', () => {
  for (const pair of [
    [item('a'), item('b', { user: 'other' })], [item('a'), item('b', { vintageYear: 2023 })],
    [item('a'), item('b', { name: 'Estate', vintageYear: undefined })],
    [item('a'), item('b', { wineType: 'White' })], [item('a'), item('b', { type: 'Whisky' })],
    [item('a', { bought: true }), item('b', { bought: true })],
    [item('a', { stock: 1 }), item('b', { stock: 2 })],
  ]) assert.throws(() => mergeProducts(pair));
});

test('aliases survive successive merges and blank reference data can be completed', () => {
  const merged = mergeProducts([item('a', { aliases: ['Old name'], mergedProductIds: ['previous'], country: '' }), item('b', { name: 'Another name 2022', country: 'Italy' })], 'a');
  assert.equal(merged.country, 'Italy'); assert.ok(merged.aliases.includes('Old name')); assert.ok(merged.mergedProductIds.includes('previous'));
});
