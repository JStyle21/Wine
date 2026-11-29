import { api } from './api';

const originalFetch = global.fetch;

test('project comparison sends only the URL to the authenticated application API', async () => {
  localStorage.setItem('token', 'test-token');
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ items: [] }) });
  const url = 'https://www.bakbookim.co.il/projects/test';
  await expect(api.compareProject(url)).resolves.toEqual({ items: [] });
  expect(global.fetch).toHaveBeenCalledWith('/api/projects/compare', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ url }), headers: expect.objectContaining({ Authorization: 'Bearer test-token' }),
  }));
});

test('project comparison retains source errors for a useful retry message', async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 400, json: async () => ({ code: 'invalid_url' }) });
  await expect(api.compareProject('https://invalid.test')).rejects.toMatchObject({ code: 'invalid_url' });
});

afterEach(() => {
  global.fetch = originalFetch;
  localStorage.clear();
});

test('an expired image request signs out the active session', async () => {
  localStorage.setItem('token', 'current-token');
  global.fetch = jest.fn().mockResolvedValue({ status: 401, ok: false });
  const expired = jest.fn();
  window.addEventListener('wine-session-expired', expired);
  await expect(api.getProductImage('item')).rejects.toThrow('Unable to load image');
  expect(localStorage.getItem('token')).toBeNull();
  expect(expired).toHaveBeenCalledTimes(1);
  window.removeEventListener('wine-session-expired', expired);
});

test('a delayed response from an old session cannot sign out a new session', async () => {
  localStorage.setItem('token', 'old-token');
  let resolveFetch;
  global.fetch = jest.fn(() => new Promise(resolve => { resolveFetch = resolve; }));
  const expired = jest.fn();
  window.addEventListener('wine-session-expired', expired);
  const request = api.getProductImage('item');
  localStorage.setItem('token', 'new-token');
  resolveFetch({ status: 401, ok: false });
  await expect(request).rejects.toThrow('Unable to load image');
  expect(localStorage.getItem('token')).toBe('new-token');
  expect(expired).not.toHaveBeenCalled();
  window.removeEventListener('wine-session-expired', expired);
});

test('account loading upgrades a valid session without reviving a signed-out session', async () => {
  localStorage.setItem('token', 'legacy-token');
  global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ username: 'admin', token: 'persistent-token' }) });
  expect(await api.getMe()).toEqual({ username: 'admin' });
  expect(localStorage.getItem('token')).toBe('persistent-token');
  let resolve;
  global.fetch = jest.fn(() => new Promise(r => { resolve = r; }));
  const request = api.getMe();
  localStorage.removeItem('token');
  resolve({ ok: true, status: 200, json: async () => ({ username: 'admin', token: 'delayed-token' }) });
  await request;
  expect(localStorage.getItem('token')).toBeNull();
});
