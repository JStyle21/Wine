const { test } = require('node:test');
const assert = require('node:assert/strict');
const { estimatePickup } = require('../dist/utils/pickupEstimate');

test('uses the purchase date even when a historical project date exists', () => {
  assert.deepEqual(estimatePickup({ bought: true, dateOfPurchase: '2026-06-01', importMetadata: { projectDate: '2026-05-18' } }), {
    start: '2026-08-01', end: '2026-09-01', basisDate: '2026-06-01', basis: 'purchase',
  });
});

test('clamps calendar month ends and crosses years', () => {
  const estimate = estimatePickup({ bought: true, dateOfPurchase: '2025-12-31T22:00:00Z' });
  assert.equal(estimate.start, '2026-02-28');
  assert.equal(estimate.end, '2026-03-31');
  assert.equal(estimatePickup({ bought: true, dateOfPurchase: '2023-12-31' }).start, '2024-02-29');
});

test('invalid or missing purchase dates do not produce an estimate', () => {
  assert.equal(estimatePickup({ bought: true, dateOfPurchase: '2026-05-18', importMetadata: { projectDate: '2026-02-30' } }).basis, 'purchase');
  assert.equal(estimatePickup({ bought: true, dateOfPurchase: '2026-02-30' }), undefined);
  assert.equal(estimatePickup({ bought: true, importMetadata: { projectDate: '2026-05-18' } }), undefined);
  assert.equal(estimatePickup({ bought: true }), undefined);
});

test('only estimates uncollected physical purchases', () => {
  const purchase = { bought: true, dateOfPurchase: '2026-05-18' };
  assert.equal(estimatePickup({ ...purchase, bought: false }), undefined);
  assert.equal(estimatePickup({ ...purchase, pickupStatus: true }), undefined);
  for (const name of ['סדנת יין אדום מהעולם', 'פסטיבל קוקטיילים בל בוי', 'כרטיס כניסה להפנינג', 'Wine workshop']) {
    assert.equal(estimatePickup({ ...purchase, name }), undefined);
  }
  assert.ok(estimatePickup({ ...purchase, name: 'מארז טעימות ויסקי' }));
});
