import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import PendingOrders from './PendingOrders';
import ProductDetailsDialog from './ProductDetailsDialog';
import ProductCard from './ProductCard';
import { getPendingOrders } from '../pendingOrders';

let root;
let container;

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const products = [
  { _id: 'one', name: 'First bottle', bought: true, pickupStatus: false, quantityBought: 1, importMetadata: { id: 'takeout:bakbookim:123:1' } },
  { _id: 'two', name: 'Second bottle', bought: true, pickupStatus: false, quantityBought: 2, importMetadata: { id: 'takeout:bakbookim:123:2' } },
];

test('inactive cards explain their state and keep actions available, while pending cards stay active', async () => {
  const onEdit = jest.fn();
  const render = product => root.render(<ProductCard product={product} onEdit={onEdit} onDelete={jest.fn()} onToggleField={jest.fn()} />);
  const bottle = { ...products[0], pickupStatus: true, stock: 0 };
  await act(async () => render(bottle));
  expect(container.querySelector('[data-inactive="true"]')).not.toBeNull();
  expect(container.textContent).toContain('לא במלאי');
  const edit = container.querySelector('[aria-label="ערוך פריט"]');
  expect(edit.disabled).toBe(false);
  act(() => Simulate.click(edit));
  expect(onEdit).toHaveBeenCalledWith(bottle);
  await act(async () => render({ ...bottle, pickupStatus: false }));
  expect(container.querySelector('[data-inactive="false"]')).not.toBeNull();
  expect(container.textContent).not.toContain('לא במלאי');
});

test('each pending item opens its own product while the receive button remains separate', async () => {
  const onOpenProduct = jest.fn();
  const onReceive = jest.fn();
  await act(async () => root.render(
    <PendingOrders orders={getPendingOrders(products)} onOpenProduct={onOpenProduct} onReceive={onReceive} onUpdateStatus={jest.fn()} />
  ));

  const openSecond = document.querySelector('[aria-label="פרטי הפריט: Second bottle"]');
  expect(openSecond.getAttribute('aria-haspopup')).toBe('dialog');
  act(() => Simulate.click(openSecond));
  expect(onOpenProduct).toHaveBeenCalledWith(products[1]);

  onOpenProduct.mockClear();
  act(() => Simulate.click(document.querySelector('[aria-label="סמן שהתקבל: First bottle"]')));
  expect(onOpenProduct).not.toHaveBeenCalled();
  expect(document.querySelector('[role="dialog"]').textContent).toContain('First bottle');
  expect(onReceive).not.toHaveBeenCalled();
});

test('pickup overview highlights the nearest date and links to its order without hiding unknown dates', async () => {
  const dated = [
    { ...products[0], estimatedPickupDate: '2099-11-10' },
    { ...products[1], estimatedPickupDate: '2099-11-12' },
    { ...products[0], _id: 'unknown', name: 'Undated bottle', importMetadata: { id: 'takeout:bakbookim:456:0' } },
  ];
  const onOpenProduct = jest.fn();
  await act(async () => root.render(<PendingOrders orders={getPendingOrders(dated)} onOpenProduct={onOpenProduct} onReceive={jest.fn()} onUpdateStatus={jest.fn()} />));
  const overview = container.querySelector('[aria-label="צפי איסוף לפי תאריך"]');
  const links = [...overview.querySelectorAll('a')];
  expect(links).toHaveLength(3);
  expect(links[0].textContent).toContain('10.11.99');
  expect(links[0].textContent).toContain('הצפי הקרוב');
  expect(links[1].textContent).not.toContain('הצפי הקרוב');
  expect(links[2].textContent).toContain('ללא תאריך משוער');
  expect(document.getElementById(decodeURIComponent(links[0].hash.slice(1)))).not.toBeNull();
  act(() => Simulate.click(container.querySelector('[aria-label="פרטי הפריט: First bottle"]')));
  expect(onOpenProduct).toHaveBeenCalledWith(dated[0]);
});

test('shipping status replaces stale automatic dates in the overview and order details', async () => {
  const product = {
    ...products[0],
    importMetadata: { id: 'takeout:bakbookim:57755:0', orderStatus: 'הגיע לישראל' },
    pickupEstimate: { start: '2000-07-18', end: '2000-08-18' },
  };
  await act(async () => root.render(<PendingOrders orders={getPendingOrders([product])} onOpenProduct={jest.fn()} onReceive={jest.fn()} onUpdateStatus={jest.fn()} />));
  const overview = container.querySelector('[aria-label="צפי איסוף לפי תאריך"]');
  expect(overview.textContent).toContain('הגיע לישראל');
  expect(overview.textContent).toContain('ללא צפי מעודכן');
  expect(container.textContent).not.toContain('הצפי חלף');
  expect(container.textContent).not.toContain('18.08.00');
});

test('product details show the complete description and retain the catalog actions', async () => {
  const description = 'A full description. '.repeat(9);
  const product = { ...products[1], description, picture: 'data:image/png;base64,AA==', price: 78, liked: false };
  const onClose = jest.fn();
  const onEdit = jest.fn();
  const onToggleField = jest.fn();
  const render = item => root.render(<ProductDetailsDialog product={item} onClose={onClose} onEdit={onEdit} onDelete={jest.fn()} onToggleField={onToggleField} />);
  await act(async () => render(product));

  const dialog = document.querySelector('[role="dialog"]');
  expect(dialog.textContent).toContain(description);
  expect(dialog.textContent).not.toContain('הצג את כל התיאור');
  expect(dialog.querySelector('img').getAttribute('alt')).toBe('Second bottle');
  act(() => Simulate.click(dialog.querySelector('[aria-label="מועדף"]')));
  expect(onToggleField).toHaveBeenCalledWith(product, 'liked');
  act(() => Simulate.click(dialog.querySelector('[aria-label="ערוך פריט"]')));
  expect(onEdit).toHaveBeenCalledWith(product);

  await act(async () => render({ ...product, liked: true }));
  expect(document.querySelector('[aria-label="מועדף"]').getAttribute('aria-pressed')).toBe('true');
  act(() => Simulate.click(document.querySelector('[aria-label="סגירת פרטי הפריט"]')));
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('a catalog image opens the product details without triggering edit', async () => {
  const product = { ...products[0], picture: 'data:image/png;base64,AA==' };
  const onOpen = jest.fn();
  const onEdit = jest.fn();
  await act(async () => root.render(<ProductCard product={product} onOpen={onOpen} onEdit={onEdit} onDelete={jest.fn()} onToggleField={jest.fn()} />));
  const imageButton = document.querySelector('[aria-label="פרטי הפריט: First bottle"]');
  act(() => Simulate.click(imageButton));
  expect(onOpen).toHaveBeenCalledWith(product);
  act(() => Simulate.doubleClick(imageButton));
  expect(onEdit).not.toHaveBeenCalled();
});


test('catalog cards leave pickup estimates to the pending-orders view', async () => {
  const product = { ...products[0], dateOfPurchase: '2026-11-23T14:34:00.000Z', estimatedPickupDate: '2099-12-15',
    pickupEstimate: { start: '2027-01-23', end: '2027-02-23', basisDate: '2026-11-23', basis: 'purchase' } };
  await act(async () => root.render(<ProductCard product={product} onEdit={jest.fn()} onDelete={jest.fn()} onToggleField={jest.fn()} />));
  expect(container.textContent).toContain('נרכש');
  expect(container.textContent).not.toContain('צפי');
  await act(async () => root.render(<PendingOrders orders={getPendingOrders([product])} onOpenProduct={jest.fn()} onReceive={jest.fn()} onUpdateStatus={jest.fn()} />));
  expect(document.body.textContent).toContain('צפי');
});

test('card money rounds up without changing saved prices or ABV', async () => {
  const product = { ...products[0], price: 53.75, quantityBought: 2, alcoholPercent: 13.5 };
  await act(async () => root.render(<ProductCard product={product} onEdit={jest.fn()} onDelete={jest.fn()} onToggleField={jest.fn()} />));
  expect(container.textContent).toContain('₪54');
  expect(container.textContent).toContain('₪27 בממוצע ליחידה');
  expect(container.textContent).toContain('13.5% ABV');
  expect(product.price).toBe(53.75);
});

test('one wine header shows purchases together and keeps catalog actions on their own vintage', async () => {
  const onToggleField = jest.fn(), onEdit = jest.fn();
  const records = [
    { _id: 'v2023', name: 'Estate 2023', vintageYear: 2023, bought: true, liked: true, reviewed: true },
    { _id: 'v2025', name: 'Estate 2025', vintageYear: 2025, bought: false, liked: false, reviewed: false },
    { _id: 'unknown', name: 'Estate', bought: true, stock: 1 },
  ];
  await act(async () => root.render(<ProductDetailsDialog product={records[0]} products={records} onClose={jest.fn()} onEdit={onEdit} onDelete={jest.fn()} onToggleField={onToggleField} />));
  const fav = () => document.querySelector('[aria-label="מועדף"]');
  expect(fav().getAttribute('aria-pressed')).toBe('true');
  expect(document.querySelectorAll('h2').length).toBeGreaterThan(0);
  expect(document.querySelector('[aria-label="רכישות"]').children).toHaveLength(2);
  const catalog = document.querySelector('details');
  expect(catalog.querySelector('summary').textContent).toContain('בציר 2025 · לא נרכש');
  catalog.open = true;
  const mark = catalog.querySelector('[aria-label="מועדף"]');
  expect(mark.getAttribute('aria-pressed')).toBe('false');
  act(() => Simulate.click(mark)); expect(onToggleField).toHaveBeenCalledWith(records[1], 'liked');
  act(() => Simulate.click(catalog.querySelector('[aria-label="ערוך פריט"]'))); expect(onEdit).toHaveBeenCalledWith(records[1]);
  const matchedRecords = records.map(record => record._id === 'unknown' ? { ...record, vintageYear: 2025 } : record);
  await act(async () => root.render(<ProductDetailsDialog product={matchedRecords[0]} products={matchedRecords} />));
  expect(document.querySelector('details')).toBeNull();
  expect(document.querySelector('[aria-label="רכישות"] [aria-label="מעניין — לקנות בפעם הבאה"]')).toBeNull();
  expect(document.querySelector('[role="dialog"]').textContent).not.toContain('בציר 2025 · לא נרכש');
  expect(records[0].liked).toBe(true); expect(records[1].liked).toBe(false);
});

test('stock controls initialize a blank count and change the selected purchase by one', async () => {
  const onStockChange = jest.fn();
  const render = async stock => {
    const product = { ...products[0], bought: true, pickupStatus: true, stock };
    await act(async () => root.render(<ProductDetailsDialog product={product} onStockChange={onStockChange} />));
    return product;
  };
  const button = label => document.querySelector(`[aria-label="${label}"]`);
  const unknown = await render(null);
  expect(document.querySelector('[role="dialog"]').textContent).not.toContain('לא במלאי');
  await act(async () => [...document.querySelectorAll('button')].find(b => b.textContent === 'הזנת מלאי').click());
  const input = button('כמות במלאי');
  for (const count of [7, 0]) {
    await act(async () => Simulate.change(input, { target: { value: String(count) } }));
    await act(async () => Simulate.submit(input.closest('form')));
    expect(onStockChange).toHaveBeenLastCalledWith(unknown, count);
  }
  const one = await render(1);
  await act(async () => button('הפחתת יחידה').click());
  expect(onStockChange).toHaveBeenLastCalledWith(one, 0);
  await render(0);
  expect(button('הפחתת יחידה').disabled).toBe(true);
});
