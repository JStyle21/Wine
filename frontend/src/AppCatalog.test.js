import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import App from './App';
import { api } from './services/api';

jest.mock('./services/api', () => ({ api: { getMe: jest.fn(), getProducts: jest.fn(), updateProduct: jest.fn() } }));
jest.mock('./components', () => ({
  AuthForm: () => null,
  ProductForm: () => null,
  ProductDetailsDialog: () => null,
  PendingOrders: () => null,
  FilterPanel: () => null,
  WindowedProductGrid: ({ products, onToggleField }) => <><div data-testid="catalog">{products.map(product => <span key={product._id}>{product.name}</span>)}</div>{products.map(product => <span key={product._id}><button onClick={() => onToggleField(product, 'liked')}>Test favorite</button><button onClick={() => onToggleField(product, 'reviewed')}>Test tasted</button></span>)}</>,
}));

beforeEach(() => jest.clearAllMocks());

test('defaults to purchases while keeping unpurchased favorites and historical offers accessible', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.setItem('token', 'test-token');
  api.getMe.mockResolvedValue({ username: 'test' });
  const data = {
    products: [
      { _id: 'purchase', name: 'Purchased bottle', bought: true, pickupStatus: true, stock: 0 },
      { _id: 'stock', name: 'Stock bottle', bought: true, pickupStatus: true, stock: 2 },
      { _id: 'favorite', name: 'Favorite bottle', bought: false, liked: true },
      { _id: 'history', name: 'Historical offer', bought: false, liked: false },
      { _id: 'gift', name: 'Unpurchased stock', bought: false, stock: 1 },
    ],
    totalCount: 5,
    inStockCount: 2,
    yearlyStats: [{ _id: 2026, count: 2, spent: 10 }, { _id: 2025, count: 1, spent: 5 }],
  };
  api.getProducts.mockImplementation(async filters => ({ ...data, products: filters.purchased ? data.products.filter(product => product.bought) : data.products }));
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const catalog = () => container.querySelector('[data-testid="catalog"]').textContent;
  const button = prefix => [...container.querySelectorAll('button')].find(element => element.textContent.startsWith(prefix));
  try {
    await act(async () => root.render(<App />));
    expect([...container.querySelectorAll('button[aria-pressed]')].map(element => element.textContent.split(' (')[0])).toEqual(['כל המוצרים', 'המוצרים שרכשתי', 'במלאי', 'הזמנות ממתינות']);
    expect(button('המוצרים שרכשתי').getAttribute('aria-pressed')).toBe('true');
    expect(button('במלאי').textContent).toBe('במלאי (2)');
    expect(catalog()).toContain('Purchased bottle');
    expect(catalog()).toContain('Stock bottle');
    expect(catalog()).not.toContain('Favorite bottle');
    expect(catalog()).not.toContain('Historical offer');
    expect(api.getProducts).toHaveBeenLastCalledWith({ compact: true, purchased: true }, expect.any(Object));
    await act(async () => Simulate.click(button('כל המוצרים')));
    expect(button('במלאי').textContent).toBe('במלאי (2)');
    expect(catalog()).toContain('Favorite bottle');
    expect(catalog()).toContain('Historical offer');
    act(() => Simulate.click(button('במלאי')));
    expect(catalog()).toBe('Stock bottleUnpurchased stock');
    act(() => Simulate.click(button('המוצרים שרכשתי')));
    expect(catalog()).not.toContain('Historical offer');
    expect(api.getProducts).toHaveBeenCalledTimes(2);
    expect(api.getProducts).toHaveBeenLastCalledWith({ compact: true }, expect.any(Object));
  } finally {
    act(() => root.unmount());
    container.remove();
    localStorage.clear();
  }
});


test('returning to purchases cancels a history load and ignores its late result', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.setItem('token', 'test-token');
  api.getMe.mockResolvedValue({ username: 'test' });
  const purchased = { _id: 'owned', name: 'Owned bottle', bought: true, pickupStatus: true };
  const offered = { _id: 'offer', name: 'Unpurchased offer', bought: false };
  let resolveHistory;
  let historySignal;
  let historyRequests = 0;
  api.getProducts.mockImplementation((filters, { signal }) => {
    if (filters.purchased) return Promise.resolve({ products: [purchased], totalCount: 2 });
    historyRequests += 1;
    if (historyRequests > 1) return Promise.resolve({ products: [purchased, offered], totalCount: 2 });
    historySignal = signal;
    return new Promise(resolve => { resolveHistory = resolve; });
  });
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const button = prefix => [...container.querySelectorAll('button')].find(element => element.textContent.startsWith(prefix));
  try {
    await act(async () => root.render(<App />));
    act(() => Simulate.click(button('כל המוצרים')));
    await act(async () => Simulate.click(button('המוצרים שרכשתי')));
    expect(historySignal.aborted).toBe(true);
    await act(async () => resolveHistory({ products: [purchased, offered], totalCount: 2 }));
    expect(container.querySelector('[data-testid="catalog"]').textContent).toBe('Owned bottle');
    await act(async () => Simulate.click(button('כל המוצרים')));
    expect(historyRequests).toBe(2);
    expect(container.querySelector('[data-testid="catalog"]').textContent).toContain('Unpurchased offer');
  } finally {
    act(() => root.unmount());
    container.remove();
    localStorage.clear();
  }
});


test('a failed history request keeps the purchase view available', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.setItem('token', 'test-token');
  api.getMe.mockResolvedValue({ username: 'test' });
  const product = { _id: 'owned', name: 'Owned bottle', bought: true, pickupStatus: true };
  api.getProducts.mockImplementation(async filters => {
    if (!filters.purchased) throw new Error('History unavailable');
    return { products: [product], totalCount: 2 };
  });
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const button = prefix => [...container.querySelectorAll('button')].find(element => element.textContent.startsWith(prefix));
  try {
    await act(async () => root.render(<App />));
    await act(async () => Simulate.click(button('כל המוצרים')));
    expect(container.textContent).toContain('לא ניתן לטעון');
    expect(button('המוצרים שרכשתי')).toBeDefined();
    await act(async () => Simulate.click(button('המוצרים שרכשתי')));
    expect(container.querySelector('[data-testid="catalog"]').textContent).toBe('Owned bottle');
    expect(container.textContent).not.toContain('לא ניתן לטעון');
  } finally {
    act(() => root.unmount());
    container.remove();
    localStorage.clear();
  }
});

test('global favorite and tasted totals refresh when item markings change', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.setItem('token', 'test-token');
  api.getMe.mockResolvedValue({ username: 'test' });
  let product = { _id: 'one', name: 'Bottle', bought: true, liked: false, reviewed: false };
  api.getProducts.mockImplementation(async () => ({ products: [product], totalCount: 10, totalLiked: product.liked ? 8 : 7, totalReviewed: product.reviewed ? 6 : 5 }));
  api.updateProduct.mockImplementation(async (_, patch) => { product = { ...product, ...patch }; return product; });
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const value = label => [...container.querySelectorAll('p')].find(element => element.textContent === label)?.previousElementSibling.textContent;
  try {
    await act(async () => root.render(<App />));
    expect(value('סה״כ מועדפים')).toBe('7');
    expect(value('סה״כ מוצרים שנטעמו')).toBe('5');
    await act(async () => Simulate.click([...container.querySelectorAll('button')].find(element => element.textContent === 'Test favorite')));
    expect(value('סה״כ מועדפים')).toBe('8');
    await act(async () => Simulate.click([...container.querySelectorAll('button')].find(element => element.textContent === 'Test tasted')));
    expect(value('סה״כ מוצרים שנטעמו')).toBe('6');
    expect(api.getProducts).toHaveBeenLastCalledWith({ limit: 0 });
  } finally {
    act(() => root.unmount());
    container.remove();
    localStorage.clear();
  }
});
