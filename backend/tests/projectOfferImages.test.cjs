const test = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { projectImageSource, projectImageId, downloadProjectImage } = require('../dist/utils/projectOfferImages');

test('image sources are restricted to approved HTTPS hosts and identity includes the owner', () => {
  assert.equal(projectImageSource('https://cdn.shopify.com/s/files/bottle.png'), 'https://cdn.shopify.com/s/files/bottle.png');
  for (const url of ['http://cdn.shopify.com/a.png', 'https://cdn.shopify.com.evil.com/a.png', 'https://localhost/a.png', 'https://user@cdn.shopify.com/a.png', 'https://cdn.shopify.com:8080/a.png', 'data:image/png;base64,test']) assert.equal(projectImageSource(url), undefined);
  assert.notEqual(projectImageId('one', 'url'), projectImageId('two', 'url'));
});

test('downloads preserve original image bytes and reject redirects, excessive data and non-images', async () => {
  const bytes = await sharp({ create: { width: 2, height: 3, channels: 3, background: '#fff' } }).png().toBuffer();
  const picture = await downloadProjectImage('https://cdn.shopify.com/a.png', async (_url, options) => {
    assert.equal(options.redirect, 'error'); assert.ok(options.signal);
    return new Response(bytes);
  });
  assert.deepEqual(Buffer.from(picture.split(',')[1], 'base64'), bytes);
  await assert.rejects(() => downloadProjectImage('http://localhost/private'), /Invalid image source/);
  await assert.rejects(() => downloadProjectImage('https://cdn.shopify.com/a.png', async () => new Response('x'.repeat(6 * 1024 * 1024 + 1))), /too large/);
  await assert.rejects(() => downloadProjectImage('https://cdn.shopify.com/a.png', async () => new Response('<html>not an image</html>')));
});

test('project photos are saved once, served from owned storage and denied to other owners', async () => {
  const Model = require('../dist/models/ProjectOfferImage').default;
  const { getProjectOfferImage } = require('../dist/controllers/projectController');
  const previous = { findOne: Model.findOne, updateOne: Model.updateOne, fetch: global.fetch };
  const bytes = await sharp({ create: { width: 3, height: 4, channels: 3, background: '#abc' } }).png().toBuffer();
  let stored = { sourceUrl: 'https://cdn.shopify.com/a.png' }, fetches = 0, writes = 0;
  const id = 'a'.repeat(64), owner = '507f1f77bcf86cd799439011';
  try {
    Model.findOne = query => ({ lean: async () => { assert.equal(query._id, id); return query.user === owner ? stored : null; } });
    Model.updateOne = async (query, update) => { assert.equal(query.user, owner); writes++; stored = { ...stored, ...update.$set }; };
    global.fetch = async () => { fetches++; return new Response(bytes); };
    let output, status;
    const res = { headersSent: false, sendStatus: value => { status = value; }, set: () => res, type: () => res, send: value => { output = value; } };
    await getProjectOfferImage({ userId: owner, params: { id } }, res);
    assert.equal((await sharp(output).metadata()).format, 'webp');
    await getProjectOfferImage({ userId: owner, params: { id } }, res);
    assert.equal(fetches, 1); assert.equal(writes, 1);
    await getProjectOfferImage({ userId: 'different-owner', params: { id } }, res);
    assert.equal(status, 404); assert.equal(fetches, 1);
  } finally { Model.findOne = previous.findOne; Model.updateOne = previous.updateOne; global.fetch = previous.fetch; }
});

test('comparison registers owned image references and returns local IDs instead of remote URLs', async () => {
  const Product = require('../dist/models/Product').default;
  const Image = require('../dist/models/ProjectOfferImage').default;
  const { compareProject } = require('../dist/controllers/projectController');
  const WineIdentity = require('../dist/models/WineIdentity').default;
  const previousWineFind = WineIdentity.find;
  const previous = { find: Product.find, findOne: Product.findOne, updateOne: Product.updateOne, bulkWrite: Image.bulkWrite, fetch: global.fetch };
  const owner = '507f1f77bcf86cd799439011'; let writes, result;
  try {
    WineIdentity.find = () => ({ limit: () => ({ lean: async () => [] }) });
    const catalog = [];
    Product.find = () => ({ select: () => ({ limit: () => ({ lean: async () => catalog }) }) });
    Product.updateOne = async (filter, update) => {
      assert.equal(filter.user, owner);
      catalog.push({ ...update.$setOnInsert, _id: 'saved' });
      return { upsertedCount: 1 };
    };
    Product.findOne = () => ({ select: () => ({ lean: async () => catalog[0] }) });
    Image.bulkWrite = async operations => { writes = operations; };
    global.fetch = async () => Response.json({ project: { name: 'Project', products: [{ id: 'one', name: 'Bottle', imageUrl: 'https://cdn.shopify.com/a.png' }] } });
    const res = { json: value => { result = value; }, status: () => res };
    await compareProject({ userId: owner, body: { url: 'https://www.bakbookim.co.il/projects/test' } }, res);
    assert.equal(result.items[0].imageId, projectImageId(owner, 'https://cdn.shopify.com/a.png'));
    assert.equal(result.items[0].imageUrl, undefined);
    assert.equal(result.items[0].kind, 'new');
    assert.equal(result.items[0].catalogId, 'saved');
    catalog[0].name = 'Manually renamed';
    catalog[0].interested = true;
    await compareProject({ userId: owner, body: { url: 'https://www.bakbookim.co.il/projects/test' } }, res);
    assert.equal(result.items[0].kind, 'exact');
    assert.equal(result.items[0].interested, true);
    assert.equal(catalog.length, 1);
    assert.equal(String(writes[0].updateOne.filter.user), owner);
    assert.equal(writes[0].updateOne.upsert, true);
    assert.equal(writes[0].updateOne.update.$setOnInsert.picture, undefined);
  } finally { Product.findOne = previous.findOne; Product.updateOne = previous.updateOne; Product.find = previous.find; WineIdentity.find = previousWineFind; Image.bulkWrite = previous.bulkWrite; global.fetch = previous.fetch; }
});
