import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import ProjectComparisonDialog, { visibleComparisonItems, comparisonStockText } from './ProjectComparisonDialog';
import { api } from '../services/api';

jest.mock('../services/api', () => ({ api: { compareProject: jest.fn(), getProduct: jest.fn(), getProductFamily: jest.fn() } }));
jest.mock('./ProductDetailsDialog', () => function Details({ product, products }) { return product ? <div data-testid="details" data-records={products?.length}>{product.name}</div> : null; });
const items = [
  { id: 'fav', name: 'Favorite offer', kind: 'exact', liked: true, stockSummary: { units: 2, unknownCount: 0, records: 1 }, matches: [{ product: { _id: 'db', name: 'Owned favorite', liked: true, stock: 2 }, exact: true }] },
  { id: 'known', name: 'Unmarked offer', kind: 'exact', matches: [] },
  { id: 'new', name: 'New offer', kind: 'new', matches: [] },
  { id: 'maybe', name: 'Maybe offer', kind: 'possible', matches: [] },
];

test('stock labels distinguish verified units, zero, partial data and uncertain matches', () => {
  expect(comparisonStockText({ kind: 'exact', stockSummary: { units: 3, unknownCount: 0 } })).toBe('במלאי שהוזן: 3');
  expect(comparisonStockText({ kind: 'exact', stockSummary: { units: 0, unknownCount: 0 } })).toBe('לא נרכש');
  expect(comparisonStockText({ kind: 'exact', stockSummary: { units: 3, unknownCount: 1 } })).toBe('במלאי שהוזן: 3');
  expect(comparisonStockText({ kind: 'exact', history: [{bought:true}], stockSummary: { units: null } })).toBe('המלאי לא עודכן');
  expect(comparisonStockText({ kind: 'possible', stockSummary: { units: 3 } })).toBe('');
  expect(comparisonStockText({kind:'exact',history:[{bought:true}],stockSummary:{units:0,unknownCount:0}})).toBe('אין במלאי');
  expect(comparisonStockText({kind:'exact',history:[{bought:true}],stockSummary:{units:0,unknownCount:1}})).toBe('המלאי לא עודכן');
});

test('all offers are shown by default and selected categories combine with OR', () => {
  const next = { id: 'next', kind: 'exact', interested: true };
  expect(visibleComparisonItems([...items, next]).map(item => item.id)).toEqual(['fav', 'next', 'new', 'known', 'maybe']);
  expect(visibleComparisonItems(items, ['liked']).map(item => item.id)).toEqual(['fav']);
  expect(visibleComparisonItems(items, ['liked', 'new']).map(item => item.id)).toEqual(['fav', 'new']);
  expect(visibleComparisonItems(items, ['existing']).map(item => item.id)).toEqual(['fav', 'known']);
  expect(visibleComparisonItems(items, ['possible']).map(item => item.id)).toEqual(['maybe']);
  expect(visibleComparisonItems(items, ['interested'])).toEqual([]);
});

test('compares, reveals hidden offers and opens owned full details without creating products', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  api.compareProject.mockResolvedValue({ name: 'Test project', url: 'https://www.bakbookim.co.il/projects/test', items });
  api.getProduct.mockResolvedValue({ _id: 'db', name: 'Full product' });
  const container = document.createElement('div'); document.body.appendChild(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(<ProjectComparisonDialog open onClose={() => {}} />));
    expect(document.querySelectorAll('#project-comparison-title')).toHaveLength(1);
    expect(document.getElementById('project-comparison-title').textContent).toBe('השוואת פרויקט');
    const input = document.querySelector('input[type="url"]');
    act(() => Simulate.change(input, { target: { value: 'https://www.bakbookim.co.il/projects/test' } }));
    await act(async () => Simulate.submit(document.querySelector('form')));
    expect(api.compareProject).toHaveBeenCalledWith('https://www.bakbookim.co.il/projects/test', expect.objectContaining({ signal: expect.any(AbortSignal) }));
    expect(document.body.textContent).toContain('Favorite offer');
    expect(document.body.textContent).toContain('במלאי שהוזן: 2');
    expect(document.body.textContent).toContain('Unmarked offer');
    expect(document.querySelector('input[type="checkbox"]')).toBeNull();
    expect(document.querySelector('a')).toBeNull();
    const filter = label => [...document.querySelectorAll('button')].find(button => button.textContent.startsWith(label));
    expect(filter('הכל').getAttribute('aria-pressed')).toBe('true');
    act(() => Simulate.click(filter('מועדף')));
    expect(document.body.textContent).not.toContain('Unmarked offer');
    expect(document.body.textContent).not.toContain('New offer');
    act(() => Simulate.click(filter('חדשים באוסף')));
    expect(document.body.textContent).toContain('New offer');
    expect(document.body.textContent).toContain('Favorite offer');
    act(() => Simulate.click(filter('הכל')));
    expect(document.body.textContent).toContain('Unmarked offer');
    const button = [...document.querySelectorAll('button')].find(e => e.textContent === 'פתיחת הפריט באוסף');
    await act(async () => Simulate.click(button));
    expect(api.getProduct).toHaveBeenCalledWith('db', expect.any(Object));
    expect(document.body.textContent).toContain('Full product');
  } finally { act(() => root.unmount()); container.remove(); }
});

test('a failed comparison presents a retryable message', async () => {
  api.compareProject.mockRejectedValue(Object.assign(new Error(), { code: 'invalid_url' }));
  const container = document.createElement('div'); document.body.appendChild(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(<ProjectComparisonDialog open onClose={() => {}} />));
    await act(async () => Simulate.submit(document.querySelector('form')));
    expect(document.querySelector('[role="alert"]').textContent).toContain('HTTPS');
    expect(document.querySelector('button[type="submit"]').disabled).toBe(false);
  } finally { act(() => root.unmount()); container.remove(); }
});

test('possible matches stay collapsed until requested', async () => {
  api.compareProject.mockResolvedValue({ name: 'Test project', url: 'https://www.bakbookim.co.il/projects/test', items: [{
    id: 'possible', name: 'Offer', kind: 'possible', description: 'Source description', matches: [
      { product: { _id: 'first', name: 'First candidate' } }, { product: { _id: 'second', name: 'Second candidate' } },
    ],
  }] });
  const container = document.createElement('div'); document.body.appendChild(container); const root = createRoot(container);
  try {
    await act(async () => root.render(<ProjectComparisonDialog open onClose={() => {}} />));
    await act(async () => Simulate.submit(document.querySelector('form')));
    expect(document.body.textContent).not.toContain('First candidate');
    const button = [...document.querySelectorAll('button')].find(e => e.textContent === 'בדיקת התאמות (2)');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    act(() => Simulate.click(button));
    expect(document.body.textContent).toContain('First candidate');
    expect(document.body.textContent).toContain('Second candidate');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    const details = [...document.querySelectorAll('button')].find(e => e.textContent === 'פרטי מוצר');
    expect(document.body.textContent).not.toContain('Source description');
    act(() => Simulate.click(details));
    expect(document.body.textContent).toContain('Source description');
  } finally { act(() => root.unmount()); container.remove(); }
});

test('result cards show purchased and tasted markings only from confirmed records', async () => {
  api.compareProject.mockResolvedValue({ name: 'Project', items: [
    { id: 'marked', name: 'Purchased tasted bottle', kind: 'exact', matches: [{ exact: true, product: { _id: 'owned', bought: true, reviewed: true } }] },
    { id: 'history', name: 'Historical only', kind: 'exact', matches: [{ exact: true, product: { _id: 'history' } }] },
    { id: 'uncertain', name: 'Unverified bottle', kind: 'possible', matches: [{ exact: false, product: { _id: 'other-vintage', bought: true, reviewed: true } }] },
  ] });
  const container = document.createElement('div'); document.body.appendChild(container); const root = createRoot(container);
  try {
    await act(async () => root.render(<ProjectComparisonDialog open onClose={() => {}} />));
    await act(async () => Simulate.submit(document.querySelector('form')));
    const cards = [...document.querySelectorAll('article')];
    expect(cards[0].textContent).toContain('נרכש'); expect(cards[0].textContent).toContain('נטעם');
    expect(cards[1].textContent).toContain('לא נרכש');
    expect(cards[2].textContent).not.toContain('נרכש'); expect(cards[2].textContent).not.toContain('נטעם');
  } finally { act(() => root.unmount()); container.remove(); }
});

test('one wine result opens all its vintages inside details rather than listing them as other products', async () => {
  const records = [
    { _id: '6adea576e5ed20cd8db638eb', name: 'פרימיטיבו אפסיטו בוקאנטינו', type: 'Wine', bought: true },
    { _id: '383f4afdd851e2b5bac86e30', name: 'בוקאנטינו, פרימיטיבו אפסיטו 2025', type: 'Wine', vintageYear: 2025 },
    { _id: '6adea576e5ed20cd8db638b9', name: 'פרימיטיבו אפסיטו 2023', type: 'Wine', vintageYear: 2023, bought: true },
  ].map(p => ({ ...p, wineIdentityId: 'boccantino' }));
  api.compareProject.mockResolvedValue({ name: 'Project', items: [{ id: 'wine', name: 'Boccantino', kind: 'exact', matches: records.map((product, index) => ({ product, exact: index === 0 })) }] });
  api.getProduct.mockImplementation(async id => records.find(record => record._id === id));
  api.getProductFamily.mockResolvedValue(records);
  const container = document.createElement('div'); document.body.appendChild(container); const root = createRoot(container);
  try {
    await act(async () => root.render(<ProjectComparisonDialog open onClose={() => {}} />));
    await act(async () => Simulate.submit(document.querySelector('form')));
    expect(document.querySelectorAll('article')).toHaveLength(1);
    expect(document.body.textContent).not.toContain('עוד התאמות');
    const open = [...document.querySelectorAll('button')].find(button => button.textContent === 'פתיחת הפריט באוסף');
    await act(async () => Simulate.click(open));
    expect(document.querySelector('[data-testid="details"]').getAttribute('data-records')).toBe('3');
  } finally { act(() => root.unmount()); container.remove(); }
});

test('summary markings appear once while vintage-specific saved history stays in details',async()=>{
 api.compareProject.mockResolvedValue({name:'Project',items:[{id:'wine',name:'Estate 2025',kind:'exact',wineIdentityId:'estate',vintageYear:2025,liked:true,
 stockSummary:{units:1,unknownCount:1},history:[{vintageYear:2023,liked:true,bought:true,reviewed:true},{vintageYear:2025,liked:false,bought:false,reviewed:false},{vintageYear:null,liked:true,bought:true,reviewed:true}],
 matches:[{exact:true,product:{_id:'v25',name:'Estate 2025',vintageYear:2025,wineIdentityId:'estate'}}]}]});
 const container=document.createElement('div');document.body.appendChild(container);const root=createRoot(container);
 try{await act(async()=>root.render(<ProjectComparisonDialog open onClose={()=>{}}/>));await act(async()=>Simulate.submit(document.querySelector('form')));
 const card=document.querySelector('article');expect(card.textContent).toContain('מועדף');expect(card.textContent).toContain('נטעם');expect(card.textContent).not.toContain('בציר 2023');expect(card.textContent).not.toContain('בציר לא ידוע');expect(card.textContent).toContain('במלאי שהוזן: 1');expect([...card.querySelectorAll('.MuiChip-label')].filter(chip=>chip.textContent==='מועדף')).toHaveLength(1);
 }finally{act(()=>root.unmount());container.remove()}
});
