const test = require('node:test');
const assert = require('node:assert/strict');
const { projectSlug, parseProject, compareOffers, fetchProject } = require('../dist/utils/projectComparison');
const offer = (name, extra = {}) => ({ id: 'source-one', name, description: '', type: 'Wine', wineType: 'Red', price: 50, bundle: false, soldOut: false, ...extra });
const product = (name, extra = {}) => ({ _id: 'one', name, type: 'Wine', wineType: 'Red', ...extra });

test('project links allow only HTTPS Bakbookim project paths', () => {
  assert.equal(projectSlug('https://www.bakbookim.co.il/projects/nov1226?tracking=yes'), 'nov1226');
  assert.equal(projectSlug('https://bakbookim.co.il/projects/אוג10/'), 'אוג10');
  for (const url of ['http://www.bakbookim.co.il/projects/nov12', 'https://localhost/projects/test', 'https://www.bakbookim.co.il.evil.com/projects/test', 'https://user@www.bakbookim.co.il/projects/test', 'https://www.bakbookim.co.il:8080/projects/test', 'https://www.bakbookim.co.il/projects/..%2Ftest', 'https://www.bakbookim.co.il/api/test', null]) assert.throws(() => projectSlug(url));
});

test('comparison uses aliases and source references, without changing product markings', () => {
  const products = [product('Estate', { liked: true, bought: true, stock: 2 }), product('Renamed bottle', { _id: 'two', interested: true, importMetadata: { notes: 'פריט במקור: Other estate.' } }), product('Source bottle', { _id: 'three', importMetadata: { id: 'historical:source-one' } })];
  const before = JSON.stringify(products);
  const rows = compareOffers([offer('נוב12 - זוג Estate'), offer('Other estate', { id: 'other' })], products);
  assert.equal(rows[0].kind, 'exact');
  assert.equal(rows[0].liked, true);
  assert.equal(rows[1].interested, true);
  assert.equal(JSON.stringify(products), before);
  assert.equal(rows[0].matches[0].product.importMetadata, undefined);
});

test('merged names resolve once to the canonical personal record', () => {
  const row = compareOffers([offer('Old label')], [product('Canonical name', { aliases: ['Old label'], liked: true, reviewed: true, bought: true, stock: 2 })])[0];
  assert.equal(row.matches.length, 1); assert.equal(row.matches[0].product.name, 'Canonical name');
  assert.equal(row.liked, true); assert.equal(row.matches[0].product.reviewed, true); assert.equal(row.stockSummary.units, 2);
});

test('Gabbia Ripasso spelling aliases confirm the wine without borrowing another producer markings', () => {
  const row = compareOffers([offer("גאביה ד'אורו, ואלפוליצ'לה ריפאסו")], [
    product("ולפוליצ'לה ריפאסו יקב גאביה ד'אורו", { wineType: undefined }),
    product('Cantine di Ora Valpolicella Ripasso 2021', { _id: 'personal', bought: true, reviewed: true, liked: true }),
  ])[0];
  assert.equal(row.kind, 'exact');
  assert.equal(row.matches[0].product._id, 'one');
  assert.equal(row.matches[0].product.wineType, 'Red');
  assert.equal(row.liked, false);
  assert.equal(row.matches.some(match => match.product._id === 'personal'), false);
});

test('different vintages and similar names never inherit favorites as a confirmed match', () => {
  const rows = compareOffers([offer('Estate Reserva 2023', { vintageYear: 2023 })], [product('Estate Reserva 2021', { vintageYear: 2021, liked: true })]);
  assert.equal(rows[0].kind, 'possible');
  assert.equal(rows[0].liked, false);
  assert.equal(rows[0].matches[0].reason, 'vintage');
  assert.equal(rows[0].matches[0].product.liked, true);
  const similar = compareOffers([offer('Chateau Sample Merlot')], [product('Chateau Samples Merlot', { liked: true })])[0];
  assert.equal(similar.kind, 'possible');
  assert.equal(similar.liked, false);
  assert.equal(compareOffers([offer('Completely unrelated')], [product('Estate Reserva')])[0].kind, 'new');
});

test('word order, winery prefixes and certification do not hide an existing favorite', () => {
  const row = compareOffers([offer('Winery, Merlot')], [product('Merlot Winery DOCG 2023', { liked: true, vintageYear: 2023 })])[0];
  assert.equal(row.kind, 'exact');
  assert.equal(row.liked, true);
  assert.equal(compareOffers([offer('Winery Chardonnay')], [product('Winery Merlot')])[0].kind === 'exact', false);
});

test('drink types, wine colors and distinct grape varieties must agree, even with the same name or source', () => {
  const red = offer('Estate Classic', { wineType: 'Red' });
  assert.equal(compareOffers([red], [product('Estate Classic', { type: 'Whisky', stock: 8 })])[0].kind, 'new');
  assert.equal(compareOffers([red], [product('Estate Classic', { wineType: 'White', importMetadata: { id: 'source-one' } })])[0].kind, 'new');
  assert.equal(compareOffers([offer('Estate Chardonnay', { wineType: 'White' })], [product('Estate Primitivo')])[0].matches.length, 0);
  assert.equal(compareOffers([offer('Estate Rosato', { wineType: undefined })], [product('Estate Rosso', { wineType: 'Red' })])[0].matches.length, 0);
  const matching = compareOffers([red], [product('Estate Classic', { wineType: 'Red', stock: 2 })])[0];
  assert.equal(matching.kind, 'exact'); assert.equal(matching.stockSummary.units, 2);
  const unknownColor = compareOffers([red], [product('Estate Classic', { wineType: undefined, stock: 7 })])[0];
  assert.equal(unknownColor.kind, 'possible'); assert.equal(unknownColor.stockSummary.units, null);
});

test('stock sums all confirmed records before truncating matches and excludes pending orders and unpurchased offers', () => {
  const products = Array.from({ length: 10 }, (_, i) => product('Estate', { _id: String(i), bought: true, pickupStatus: true, stock: 1 }));
  products.push(product('Estate', { _id: 'pending', bought: true, pickupStatus: false, stock: 8 }));
  products.push(product('Estate', { _id: 'offer', bought: false }));
  const result = compareOffers([offer('Estate')], products)[0];
  assert.equal(result.matches.length, 8);
  assert.equal(result.stockSummary.units, 10);
  assert.equal(result.stockSummary.unknownCount, 0);
  assert.equal(compareOffers([offer('Estate')], [product('Estate', { bought: false })])[0].stockSummary.units, 0);
});

test('unknown stock is not zero and uncertain or different-vintage matches never contribute inventory', () => {
  const row = compareOffers([offer('Estate 2023', { vintageYear: 2023 })], [
    product('Estate 2023', { vintageYear: 2023, bought: true, pickupStatus: true, stock: 2 }),
    product('Estate 2023', { _id: 'unknown', vintageYear: 2023, bought: true, pickupStatus: true }),
    product('Estate 2021', { _id: 'old', vintageYear: 2021, bought: true, stock: 30 }),
  ])[0];
  assert.equal(row.stockSummary.units, 2); assert.equal(row.stockSummary.unknownCount, 1);
  assert.equal(compareOffers([offer('Estate')], [product('Estate', { bought: true })])[0].stockSummary.units, null);
  assert.equal(compareOffers([offer('Estate Chardonnay')], [product('Estate Chardonnays', { stock: 8 })])[0].stockSummary.units, null);
});

test('project parsing preserves offer price and bundle information and rejects unsafe image sources', () => {
  const project = parseProject({ project: { name: 'Project', products: [{ id: 'one', name: 'Estate 2023', price: '53.75', description: '<p>Wine</p>', imageUrl: 'http://localhost/private', isBundle: true }] } }, 'nov12');
  assert.equal(project.offers[0].price, 53.75);
  assert.equal(project.offers[0].vintageYear, 2023);
  assert.equal(project.offers[0].bundle, true);
  assert.equal(project.offers[0].imageUrl, undefined);
  assert.throws(() => parseProject({ project: { name: 'Project' } }, 'test'));
});

test('fetch uses a fixed destination, disallows redirects and bounds upstream payloads', async () => {
  await fetchProject('nov12', async (url, options) => {
    assert.equal(url, 'https://www.bakbookim.co.il/api/public/store/nov12');
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal);
    return Response.json({ project: { name: 'Test', products: [] } });
  });
  await assert.rejects(() => fetchProject('missing', async () => new Response('', { status: 404 })), /not_found/);
  await assert.rejects(() => fetchProject('huge', async () => new Response('x'.repeat(4 * 1024 * 1024 + 1))), /project_too_large/);
});

test('comparison endpoint scopes catalog lookup to the authenticated owner', async () => {
  const Product = require('../dist/models/Product').default;
  const { compareProject } = require('../dist/controllers/projectController');
  const WineIdentity = require('../dist/models/WineIdentity').default;
  const previousWineFind = WineIdentity.find;
  const previousFind = Product.find, previousFetch = global.fetch;
  let scope, output;
  try {
    WineIdentity.find = query => { assert.deepEqual(query, { user: 'owner-id' }); return { limit: () => ({ lean: async () => [] }) }; };
    Product.find = query => { scope = query; return { select: () => ({ limit: () => ({ lean: async () => [product('Owner bottle')] }) }) }; };
    global.fetch = async () => Response.json({ project: { name: 'Test', products: [{ id: 'one', name: 'Owner bottle', type: 'Wine', wineType: 'Red' }] } });
    const res = { json: value => { output = value; }, status: () => res };
    await compareProject({ userId: 'owner-id', body: { url: 'https://www.bakbookim.co.il/projects/test' } }, res);
    assert.deepEqual(scope, { user: 'owner-id' });
    assert.equal(output.items[0].kind, 'exact');
  } finally { Product.find = previousFind; WineIdentity.find = previousWineFind; global.fetch = previousFetch; }
});

test('single-product details are also scoped to the owner', async () => {
  const Product = require('../dist/models/Product').default;
  const { getProduct } = require('../dist/controllers/productController');
  const previous = Product.aggregate, previousFind = Product.findOne; let match, status;
  try {
    Product.aggregate = async stages => { match = stages[0].$match; return []; };
    Product.findOne = query => ({ select: () => ({ lean: async () => { assert.equal(query.user, '507f1f77bcf86cd799439011'); return null; } }) });
    const owner = '507f1f77bcf86cd799439011';
    const res = { json: () => {}, status: value => { status = value; return res; } };
    await getProduct({ userId: owner, params: { id: '507f191e810c19729de860ea' } }, res, error => { throw error; });
    assert.equal(String(match.user), owner);
    assert.equal(status, 404);
  } finally { Product.aggregate = previous; Product.findOne = previousFind; }
});
