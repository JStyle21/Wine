const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const sharp = require('sharp');

const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-image-test-'));
process.env.IMAGE_CACHE_DIR = cacheDir;
const { decodeProductImage, imageDigest, getThumbnail } = require('../dist/utils/productImages');

test('thumbnails are derived from the original, bounded, and cached', async () => {
  const original = await sharp({ create: { width: 640, height: 480, channels: 3, background: '#722f37' } }).png().toBuffer();
  const saved = Buffer.from(original);
  const dataUrl = `data:image/png;base64,${original.toString('base64')}`;
  const decoded = decodeProductImage(dataUrl);
  assert.equal(decoded.mime, 'image/png');
  assert.deepEqual(decoded.data, original);
  const digest = imageDigest(original);
  const [first, concurrent] = await Promise.all([getThumbnail(original, digest), getThumbnail(original, digest)]);
  assert.deepEqual(first, concurrent);
  assert.deepEqual(original, saved);
  const metadata = await sharp(first).metadata();
  assert.equal(metadata.format, 'webp');
  assert.equal(metadata.width, 320);
  assert.equal(metadata.height, 240);
  assert.deepEqual(await getThumbnail(original, digest), first);
  assert.ok(fs.existsSync(path.join(cacheDir, `${digest}-320-v1.webp`)));
});

test('only embedded image data is accepted', () => {
  assert.equal(decodeProductImage('https://example.com/image.png'), null);
  assert.equal(decodeProductImage('data:text/html;base64,SGVsbG8='), null);
  assert.equal(decodeProductImage('data:image/png;base64,'), null);
});

test('a cancelled image request does not start thumbnail work', async () => {
  const controller = new AbortController();
  controller.abort();
  const data = Buffer.from('unused');
  await assert.rejects(getThumbnail(data, imageDigest(data), controller.signal), /cancelled/);
});

test.after(() => fs.rmSync(cacheDir, { recursive: true, force: true }));
