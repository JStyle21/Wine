import { getInactiveReason, isOutOfStockProduct } from './collectionState';

const received = { name: 'Bottle', type: 'Wine', bought: true, pickupStatus: true };
test('received products with zero or unknown stock are inactive; pending, stocked and wishlist items stay active', () => {
  for (const stock of [undefined, null, 0]) {
    expect(isOutOfStockProduct({ ...received, stock })).toBe(true);
    expect(getInactiveReason({ ...received, stock })).toBe('לא במלאי');
  }
  for (const item of [{ ...received, stock: 2 }, { ...received, pickupStatus: false }, { ...received, bought: false }]) {
    expect(isOutOfStockProduct(item)).toBe(false);
    expect(getInactiveReason(item)).toBe('');
  }
});
test('events use completion or their actual date, and never physical stock or purchase dates', () => {
  const event = { ...received, type: 'Other', name: 'פסטיבל קוקטיילים', dateOfPurchase: '2024-01-01', eventDate: '2026-11-05' };
  expect(isOutOfStockProduct(event)).toBe(false);
  expect(getInactiveReason(event, '2026-11-01')).toBe('');
  expect(getInactiveReason(event, '2026-11-05')).toBe('');
  expect(getInactiveReason(event, '2026-11-06')).toBe('האירוע התקיים');
  expect(getInactiveReason({ ...event, eventDate: null }, '2026-11-06')).toBe('');
  expect(getInactiveReason({ ...event, eventCompleted: true }, '2026-11-01')).toBe('האירוע התקיים');
});
