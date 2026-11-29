import { familySummary, groupProductRecords } from './productFamilies';
const wine = (id, name, extra = {}) => ({ _id: id, name, type: 'Wine', wineType: 'Red', ...extra });
test('same named wine has one card across vintages, while types, colors and cuvees stay separate', () => {
  const rows = [wine('a', 'Estate Reserve Merlot 2022', { wineIdentityId: 'estate' }), wine('b', 'Merlot Estate Reserve 2023', { wineIdentityId: 'estate' }),
    wine('c', 'Estate Reserve Merlot 2023', { wineType: 'White', wineIdentityId: 'estate' }), wine('d', 'Estate Reserve Merlot 2023', { type: 'Whisky', wineIdentityId: 'estate' }),
    wine('e', 'Estate Special Merlot 2023'), wine('f', 'Merlot 2023'), wine('g', 'Merlot 2024')];
  expect(groupProductRecords(rows).map(group => group.records.length)).toEqual([2, 1, 1, 1, 1, 1]);
});
test('reviewed Boccantino names group all three records without sharing vintage markings or changing purchases', () => {
  const rows = [wine('6adea576e5ed20cd8db638b9', 'פרימיטיבו אפסיטו 2023', { vintageYear: 2023, bought: true, reviewed: true, price: 94, quantityBought: 2, stock: 0, pickupStatus: true }),
    wine('6adea576e5ed20cd8db638eb', 'פרימיטיבו אפסיטו בוקאנטינו', { bought: true, liked: true, price: 192, quantityBought: 4, stock: 1, pickupStatus: true }),
    wine('383f4afdd851e2b5bac86e30', 'בוקאנטינו, פרימיטיבו אפסיטו 2025', { vintageYear: 2025, price: 999 })].map(p => ({ ...p, wineIdentityId: 'boccantino' }));
  const before = JSON.stringify(rows), groups = groupProductRecords(rows);
  expect(groups).toHaveLength(1);
  const summary = familySummary(groups[0].records);
  expect(summary.price).toBe(286); expect(summary.quantityBought).toBe(6); expect(summary.stock).toBe(1);
  expect(summary.liked).toBe(true); expect(summary.reviewed).toBe(true);
  expect(summary.familyRecords[2].liked).toBeUndefined();
  expect(JSON.stringify(rows)).toBe(before);
});
test('pending stock and historical offer prices never inflate purchase summaries; unknown inventory remains explicit', () => {
  const summary = familySummary([
    wine('one', 'Estate Reserve Merlot', { bought: true, price: 50, quantityBought: 1, pickupStatus: false, stock: 8 }),
    wine('two', 'Estate Reserve Merlot 2023', { bought: true, price: 60, quantityBought: 1, pickupStatus: true }),
    wine('three', 'Estate Reserve Merlot 2024', { price: 999 }),
  ]);
  expect(summary.price).toBe(110); expect(summary.stock).toBeUndefined(); expect(summary.familyUnknownStock).toBe(true);
});
