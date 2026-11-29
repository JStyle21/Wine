import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import ProductForm from './ProductForm';
import { api } from '../services/api';

jest.mock('../services/api', () => ({ api: { getGrapeTypes: jest.fn() } }));
jest.mock('./ProductImage', () => function ProductImageStub() { return <span>תמונה קיימת</span>; });

let root;
let container;
let submit;

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  api.getGrapeTypes.mockResolvedValue([]);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  submit = jest.fn();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function render(product, options = {}) {
  await act(async () => root.render(<ProductForm product={product} onSubmit={submit} onClose={() => {}} {...options} />));
}

function change(name, value) {
  const input = document.querySelector(`input[name="${name}"]`);
  act(() => Simulate.change(input, { target: { name, value } }));
}

function check(name, checked) {
  const input = document.querySelector(`input[name="${name}"]`);
  act(() => Simulate.change(input, { target: { name, type: 'checkbox', checked } }));
}

function save() {
  act(() => Simulate.submit(document.querySelector('form')));
  return submit.mock.calls[0]?.[0];
}

test('editing preserves unknown stock, purchased quantity and alcohol strength', async () => {
  await render({ name: 'Example', quantityBought: 2, alcoholPercent: 14.5, price: 78 });
  const result = save();
  expect(result.stock).toBeUndefined();
  expect(result.quantityBought).toBe(2);
  expect(result.alcoholPercent).toBe(14.5);
  expect(result.price).toBe(78);
});

test('editing a lightweight product preserves its existing original image', async () => {
  await render({ _id: 'one', name: 'Example', hasPicture: true });
  expect(document.body.textContent).toContain('תמונה קיימת');
  expect(save()).not.toHaveProperty('picture');
});

test('removing an existing image explicitly clears it', async () => {
  await render({ _id: 'one', name: 'Example', hasPicture: true });
  act(() => Simulate.click(document.querySelector('[aria-label="הסר תמונה"]')));
  expect(save().picture).toBe('');
});

test('zero stock remains visible and can be cleared back to unknown', async () => {
  await render({ name: 'Example', stock: 0 });
  expect(document.querySelector('input[name="stock"]').value).toBe('0');
  expect(save().stock).toBe(0);
  submit.mockClear();
  change('stock', '');
  expect(save().stock).toBeNull();
});

test('editing purchased quantity does not reset the remaining stock', async () => {
  await render({ name: 'Example', stock: 2, quantityBought: 4 });
  change('quantityBought', '5');
  expect(save()).toMatchObject({ quantityBought: 5, stock: 2 });
  submit.mockClear();
  change('stock', '1');
  expect(save()).toMatchObject({ quantityBought: 5, stock: 1 });
});

test('a new purchase starts stock at the entered quantity and uses the purchase date', async () => {
  await render(null);
  expect(document.querySelector('input[name="stock"]')).toBeNull();
  expect(document.querySelector('input[name="projectDate"]')).toBeNull();
  change('name', 'New wine');
  change('quantityBought', '4');
  change('alcoholPercent', '13.5');
  change('dateOfPurchase', '2026-09-28');
  expect(document.querySelector('input[name="bought"]')).toBeNull();
  const result = save();
  expect(result).toMatchObject({
    name: 'New wine', stock: 4, quantityBought: 4, alcoholPercent: 13.5,
    dateOfPurchase: '2026-09-28', bought: true,
  });
});

test('a new purchased item defaults to one unit while an unpurchased item stays unknown', async () => {
  await render(null);
  change('name', 'New wine');
  expect(save()).toMatchObject({ quantityBought: undefined, stock: undefined });
  submit.mockClear();
  change('dateOfPurchase', '2026-09-28');
  expect(save()).toMatchObject({ quantityBought: 1, stock: 1 });
});

test('changing a purchase date does not overwrite imported project details', async () => {
  await render({ name: 'Example', importMetadata: { id: 'order-1', notes: 'original notes', projectDate: '2026-01-01' } });
  change('dateOfPurchase', '2026-02-01');
  expect(save().dateOfPurchase).toBe('2026-02-01');
  expect(save()).not.toHaveProperty('importMetadata');
});

test('an estimated pickup date does not overwrite imported details or mark the item received', async () => {
  await render({ name: 'Example', pickupStatus: false, url: 'https://example.com', tags: ['original'], importMetadata: { id: 'order-1', orderStatus: 'מוכן לאיסוף' } });
  change('estimatedPickupDate', '2026-12-15');
  const result = save();
  expect(result.estimatedPickupDate).toBe('2026-12-15');
  expect(result.pickupStatus).toBe(false);
  expect(result).not.toHaveProperty('importMetadata');
  expect(result).not.toHaveProperty('url');
  expect(result).not.toHaveProperty('tags');
});

test('clearing an entered pickup estimate removes only that date', async () => {
  await render({ name: 'Example', estimatedPickupDate: '2026-12-15', pickupStatus: false });
  change('estimatedPickupDate', '');
  expect(save()).toMatchObject({ estimatedPickupDate: null, pickupStatus: false });
});

test('editing keeps the existing grape varieties', async () => {
  await render({ name: 'Example', grapeType: ['Malbec', 'Merlot'] });
  expect(save().grapeType).toEqual(['Malbec', 'Merlot']);
});

test('events can record their actual date and completion without changing pickup status', async () => {
  await render({ name: 'פסטיבל קוקטיילים', type: 'Other', pickupStatus: false, dateOfPurchase: '2026-10-12', eventDate: '2026-11-05' });
  expect(save()).toMatchObject({ eventDate: '2026-11-05', eventCompleted: false, dateOfPurchase: '2026-10-12', pickupStatus: false });
  submit.mockClear();
  check('eventCompleted', true);
  change('eventDate', '2026-11-06');
  expect(save()).toMatchObject({ eventDate: '2026-11-06', eventCompleted: true, pickupStatus: false });
});

test('year can be entered, edited and cleared without changing purchase dates', async () => {
  await render({ name: 'Example', vintageYear: 2021, dateOfPurchase: '2026-01-01' });
  expect(save().vintageYear).toBe(2021);
  submit.mockClear();
  change('vintageYear', '2023');
  expect(save()).toMatchObject({ vintageYear: 2023, dateOfPurchase: '2026-01-01' });
  submit.mockClear();
  change('vintageYear', '');
  expect(save().vintageYear).toBeNull();
});

test('an invalid year blocks saving', async () => {
  await render({ name: 'Example' });
  change('vintageYear', '2023.5');
  save();
  expect(submit).not.toHaveBeenCalled();
  expect(document.body.textContent).toContain('יש להזין שנה שלמה');
});

test('a new grape variety can be added with Enter', async () => {
  await render({ name: 'Example', grapeType: ['Malbec'] });
  const input = document.querySelector('input[role="combobox"]');
  await act(async () => Simulate.change(input, { target: { value: 'New Variety' } }));
  await act(async () => Simulate.keyDown(input, { key: 'Enter', keyCode: 13, which: 13 }));
  expect(save().grapeType).toEqual(['Malbec', 'New Variety']);
});

test('saving includes a typed grape even without pressing Add grape', async () => {
  await render({ name: 'Example', grapeType: ['Malbec'] });
  const input = document.querySelector('input[role="combobox"]');
  await act(async () => Simulate.change(input, { target: { value: ' Syrah ' } }));
  expect(save().grapeType).toEqual(['Malbec', 'Syrah']);
});

test('a typed grape triggers the unsaved-changes confirmation', async () => {
  const onClose = jest.fn();
  await render({ name: 'Example' }, { onClose });
  const input = document.querySelector('input[role="combobox"]');
  await act(async () => Simulate.change(input, { target: { value: 'Syrah' } }));
  act(() => Simulate.click(document.querySelector('button[aria-label="סגור"]')));
  expect(onClose).not.toHaveBeenCalled();
  expect(document.body.textContent).toContain('שינויים לא נשמרו');
});

test('the add dialog has a name and persistent labels associated with inputs', async () => {
  await render(null);
  const dialog = document.querySelector('[role="dialog"]');
  expect(document.getElementById(dialog.getAttribute('aria-labelledby')).textContent).toContain('הוספת פריט חדש');
  for (const name of ['name', 'description', 'price', 'quantityBought', 'alcoholPercent', 'dateOfPurchase', 'estimatedPickupDate']) {
    const input = document.querySelector(`[name="${name}"]`);
    expect(document.querySelector(`label[for="${input.id}"]`)).not.toBeNull();
  }
});

test('a grape can be added by tapping a button without submitting or creating duplicates', async () => {
  await render({ name: 'Example', grapeType: ['Malbec'] });
  const input = document.querySelector('input[role="combobox"]');
  const add = [...document.querySelectorAll('button')].find(button => button.textContent === 'הוסף זן');
  expect(add.disabled).toBe(true);
  await act(async () => Simulate.change(input, { target: { value: ' New Variety ' } }));
  act(() => Simulate.click(add));
  expect(submit).not.toHaveBeenCalled();
  expect(input.value).toBe('');
  expect(save().grapeType).toEqual(['Malbec', 'New Variety']);
  await act(async () => Simulate.change(input, { target: { value: 'Malbec' } }));
  act(() => Simulate.click(add));
  expect(save().grapeType).toEqual(['Malbec', 'New Variety']);
});

test('a save error leaves the entered data and retry button available', async () => {
  await render({ name: 'Example' }, { formError: 'לא ניתן לשמור את הפריט. יש לנסות שוב.' });
  expect(document.querySelector('input[name="name"]').value).toBe('Example');
  expect(document.querySelector('[role="alert"]').textContent).toContain('לא ניתן לשמור');
  expect(document.querySelector('button[type="submit"]').disabled).toBe(false);
});

test('saving disables the submit button to prevent duplicate purchases', async () => {
  await render({ name: 'Example' }, { saving: true });
  expect(document.querySelector('button[type="submit"]').disabled).toBe(true);
});

test('Other items can be marked non-alcoholic without carrying that flag into a wine', async () => {
  await render({ name: 'Glasses', type: 'Other', nonAlcoholic: true });
  expect(document.querySelector('input[name="nonAlcoholic"]').checked).toBe(true);
  expect(save().nonAlcoholic).toBe(true);
  submit.mockClear();
  change('type', 'Wine');
  expect(document.querySelector('input[name="nonAlcoholic"]')).toBeNull();
  expect(save().nonAlcoholic).toBe(false);
});
