import { formatOrderDate, getPendingOrders, getPickupSchedule, orderPickupEstimateText, pendingUnitCounts, pickupEstimateText } from './pendingOrders';

const item = (id, name, quantity, overrides = {}) => ({
  _id: id,
  name,
  type: 'Wine',
  bought: true,
  pickupStatus: false,
  quantityBought: quantity,
  importMetadata: { id: `takeout:bakbookim:${id}:0` },
  ...overrides,
});

test('groups outstanding order lines while counting units separately', () => {
  const orders = getPendingOrders([
    item('a', 'Red wine', 2, { importMetadata: { id: 'takeout:bakbookim:42:0' } }),
    item('b', 'White wine', 1, { importMetadata: { id: 'takeout:bakbookim:42:1' } }),
    item('c', 'Collected', 1, { pickupStatus: true }),
  ]);
  expect(orders).toHaveLength(1);
  expect(orders[0].number).toBe('42');
  expect(orders[0].items).toHaveLength(2);
  expect(pendingUnitCounts(orders)).toEqual({ physical: 3, event: 0, unknown: 0, unknownPhysical: 0 });
});

test('includes confirmed pending events but excludes old events without a status', () => {
  const orders = getPendingOrders([
    item('old', 'סדנת יין', 2, { type: 'Other' }),
    item('new', 'פסטיבל קוקטיילים', 3, {
      type: 'Other',
      importMetadata: { id: 'takeout:bakbookim:100:0', orderStatus: 'ממתין לסיום מכירה', orderStatusUpdatedAt: '2026-10-28', orderStatusSource: 'screenshot' },
    }),
  ]);
  expect(orders).toHaveLength(1);
  expect(orders[0].status.text).toBe('ממתין לסיום מכירה');
  expect(pendingUnitCounts(orders)).toEqual({ physical: 0, event: 3, unknown: 0, unknownPhysical: 0 });
});

test('uses the latest order status and does not invent missing quantities', () => {
  const orders = getPendingOrders([
    item('a', 'One', undefined, { importMetadata: { id: 'takeout:bakbookim:42:0', orderStatus: 'בדרך', orderStatusUpdatedAt: '2026-10-28' } }),
    item('b', 'Two', 1, { importMetadata: { id: 'takeout:bakbookim:42:1', orderStatus: 'מוכן לאיסוף', orderStatusUpdatedAt: '2026-10-29' } }),
  ]);
  expect(orders[0].status.text).toBe('מוכן לאיסוף');
  expect(pendingUnitCounts(orders)).toEqual({ physical: 1, event: 0, unknown: 1, unknownPhysical: 1 });
});

test('unknown event quantities do not make the physical pickup total incomplete', () => {
  const orders = getPendingOrders([
    item('physical', 'Wine', 2),
    item('event', 'פסטיבל קוקטיילים', undefined, { type: 'Other', importMetadata: { orderStatus: 'ממתין' } }),
  ]);
  expect(pendingUnitCounts(orders)).toEqual({ physical: 2, event: 0, unknown: 1, unknownPhysical: 0 });
});

test('keeps date-only evidence dates and displays timestamps in the local timezone', () => {
  expect(formatOrderDate('2026-10-28')).toBe('28.10.26');
  const value = '2026-10-29T22:30:00.000Z';
  const local = new Date(value);
  const expected = `${String(local.getDate()).padStart(2, '0')}.${String(local.getMonth() + 1).padStart(2, '0')}.${String(local.getFullYear()).slice(-2)}`;
  expect(formatOrderDate(value)).toBe(expected);
});

test('a manually entered pickup date takes precedence over older and calculated estimates', () => {
  const product = { estimatedPickupDate: '2026-12-15', pickupRange: 'סביב ינואר', pickupEstimate: { start: '2026-11-01', end: '2026-12-01' } };
  expect(pickupEstimateText(product)).toBe('צפי איסוף שהוזן: 15.12.26');
  expect(pickupEstimateText({ ...product, estimatedPickupDate: null })).toBe('צפי איסוף: סביב ינואר');
  expect(pickupEstimateText({ ...product, estimatedPickupDate: null, pickupRange: null })).toContain('01.11.26 – 01.12.26');
  expect(pickupEstimateText({ ...product, estimatedPickupDate: null, pickupRange: null }, { hideCalculated: true })).toBe('');
  expect(pickupEstimateText(product, { hideCalculated: true })).toBe('צפי איסוף שהוזן: 15.12.26');
});

test('only combines an order estimate when it applies to every item', () => {
  const first = item('a', 'One', 1, { estimatedPickupDate: '2026-12-15' });
  const second = item('b', 'Two', 1, { estimatedPickupDate: '2026-12-15' });
  const order = { items: [{ product: first }, { product: second }] };
  expect(orderPickupEstimateText(order)).toBe('צפי איסוף שהוזן: 15.12.26');
  order.items[1].product.estimatedPickupDate = '2026-12-20';
  expect(orderPickupEstimateText(order)).toBe('');
  expect(pickupEstimateText(order.items[1].product)).toBe('צפי איסוף שהוזן: 20.12.26');
});

test('sorts pickup dates and highlights all orders sharing the nearest future date', () => {
  const orders = getPendingOrders([
    item('1', 'Later', 1, { estimatedPickupDate: '2026-12-10' }),
    item('2', 'Nearest', 1, { estimatedPickupDate: '2026-11-10', pickupEstimate: { start: '2026-10-01', end: '2026-11-01' } }),
    item('3', 'Same nearest', 1, { pickupEstimate: { start: '2026-11-10', end: '2026-12-10' } }),
  ]);
  const schedule = getPickupSchedule(orders, '2026-11-06');
  expect(schedule.map(entry => entry.order.number)).toEqual(['2', '3', '1']);
  expect(schedule.map(entry => entry.nearest)).toEqual([true, true, false]);
  expect(schedule[0]).toMatchObject({ source: 'manual', start: '2026-11-10', end: '2026-11-10' });
});

test('distinguishes ready, passed, current, future and undated estimates without changing orders', () => {
  const orders = getPendingOrders([
    item('1', 'Ready', 1, { importMetadata: { orderStatus: 'מוכן לאיסוף' }, pickupEstimate: { start: '2026-01-01', end: '2026-02-01' } }),
    item('2', 'Passed', 1, { estimatedPickupDate: '2026-11-05' }),
    item('3', 'Current range', 1, { pickupEstimate: { start: '2026-11-01', end: '2026-11-30' } }),
    item('4', 'Unknown', 1),
    item('5', 'Future', 1, { estimatedPickupDate: '2026-11-07' }),
  ]);
  const before = JSON.stringify(orders);
  const schedule = getPickupSchedule(orders, '2026-11-06');
  expect(schedule.map(entry => entry.state)).toEqual(['ready', 'overdue', 'current', 'upcoming', 'unknown']);
  expect(schedule.filter(entry => entry.nearest).map(entry => entry.order.number)).toEqual(['5']);
  expect(schedule[0].start).toBe('');
  expect(JSON.stringify(orders)).toBe(before);
});

test('groups matching estimates within an order but preserves different item dates', () => {
  const shared = { importMetadata: { id: 'takeout:bakbookim:42:0' }, estimatedPickupDate: '2026-11-10' };
  const orders = getPendingOrders([
    item('a', 'One', 1, shared), item('b', 'Two', 2, shared),
    item('c', 'Three', 1, { ...shared, estimatedPickupDate: '2026-11-12' }),
  ]);
  const schedule = getPickupSchedule(orders, '2026-11-06');
  expect(schedule).toHaveLength(2);
  expect(schedule[0].products).toHaveLength(2);
  expect(schedule[1].products[0].name).toBe('Three');
});

test('keeps free-text and invalid estimates undated, and excludes events from pickup dates', () => {
  const orders = getPendingOrders([
    item('1', 'Free text', 1, { pickupRange: 'סביב ינואר', pickupEstimate: { start: '2026-11-01', end: '2026-12-01' } }),
    item('2', 'Invalid date', 1, { estimatedPickupDate: '2026-02-30' }),
    item('3', 'Reversed range', 1, { pickupEstimate: { start: '2026-12-01', end: '2026-11-01' } }),
    item('4', 'פסטיבל קוקטיילים', 1, { type: 'Other', estimatedPickupDate: '2026-11-07', importMetadata: { orderStatus: 'ההרשמה נקלטה' } }),
  ]);
  const schedule = getPickupSchedule(orders, '2026-11-06');
  expect(schedule).toHaveLength(3);
  expect(schedule.every(entry => entry.state === 'unknown' && !entry.nearest)).toBe(true);
  expect(schedule.find(entry => entry.source === 'range').text).toContain('סביב ינואר');
});

test('current shipping statuses supersede expired automatic estimates without inventing new dates', () => {
  for (const status of ['הגיע לישראל', 'ממתין למשלוח לישראל']) {
    const product = item('1', 'Bottle', 1, {
      importMetadata: { id: 'takeout:bakbookim:57755:0', orderStatus: status },
      pickupEstimate: { start: '2026-07-18', end: '2026-08-18' },
    });
    const order = getPendingOrders([product])[0];
    const [entry] = getPickupSchedule([order], '2026-11-11');
    expect(entry).toMatchObject({ source: 'status', state: 'waiting', start: '', end: '', nearest: false });
    expect(entry.order.status.text).toBe(status);
    expect(pickupEstimateText(product, { today: '2026-11-11' })).toBe('');
    expect(orderPickupEstimateText(order, '2026-11-11')).toBe('');
    expect(product.pickupEstimate.end).toBe('2026-08-18');
  }
});

test('shipping updates retain explicit estimates and do not suppress future automatic ranges', () => {
  const product = item('1', 'Bottle', 1, {
    importMetadata: { id: 'takeout:bakbookim:42:0', orderStatus: 'הגיע לישראל' },
    estimatedPickupDate: '2026-11-10',
    pickupEstimate: { start: '2026-07-18', end: '2026-08-18' },
  });
  expect(getPickupSchedule(getPendingOrders([product]), '2026-11-11')[0]).toMatchObject({ source: 'manual', state: 'overdue', start: '2026-11-10' });
  expect(pickupEstimateText(product, { today: '2026-11-11' })).toContain('10.11.26');
  const future = { ...product, estimatedPickupDate: null, pickupEstimate: { start: '2026-12-01', end: '2027-01-01' } };
  expect(getPickupSchedule(getPendingOrders([future]), '2026-11-11')[0]).toMatchObject({ source: 'calculated', state: 'upcoming', nearest: true });
  expect(pickupEstimateText(future, { today: '2026-11-11' })).toContain('01.12.26');
  const supplier = { ...product, estimatedPickupDate: null, pickupRange: 'סביב דצמבר' };
  expect(getPickupSchedule(getPendingOrders([supplier]), '2026-11-11')[0].source).toBe('range');
  expect(pickupEstimateText(supplier, { today: '2026-11-11' })).toContain('סביב דצמבר');
});
