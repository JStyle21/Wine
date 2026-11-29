import { createHash, randomBytes } from 'crypto';
import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'fs/promises';
import path from 'path';
import sharp from 'sharp';

// Keep thumbnail generation modest on the small production VM.
sharp.concurrency(1);
sharp.cache({ memory: 16, files: 0, items: 25 });

const cacheDir = process.env.IMAGE_CACHE_DIR || '/tmp/wine-image-cache';
const waiters: Array<() => void> = [];
let active = 0;
let writesSincePrune = 99;
let pruning = false;

async function pruneCache(): Promise<void> {
  const names = (await readdir(cacheDir)).filter(name => /^[a-f0-9]{64}-320-v1\.webp$/.test(name));
  const files = await Promise.all(names.map(async name => {
    try {
      const info = await stat(path.join(cacheDir, name));
      return { name, size: info.size, modified: info.mtimeMs };
    } catch {
      return null;
    }
  }));
  const existing = files.filter((file): file is NonNullable<typeof file> => file !== null);
  let size = existing.reduce((total, file) => total + file.size, 0);
  const maxBytes = 256 * 1024 * 1024;
  for (const file of existing.sort((a, b) => a.modified - b.modified)) {
    if (size <= maxBytes) break;
    await unlink(path.join(cacheDir, file.name)).catch(() => {});
    size -= file.size;
  }
}

function schedulePrune(): void {
  writesSincePrune += 1;
  if (writesSincePrune < 100 || pruning) return;
  writesSincePrune = 0;
  pruning = true;
  pruneCache().catch(() => {}).finally(() => { pruning = false; });
}

async function withSlot<T>(work: () => Promise<T>): Promise<T> {
  if (active < 2) active += 1;
  else await new Promise<void>(resolve => waiters.push(resolve));
  try {
    return await work();
  } finally {
    const next = waiters.shift();
    if (next) next();
    else active -= 1;
  }
}

export function decodeProductImage(value: string): { mime: string; data: Buffer } | null {
  const match = /^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/=\r\n]+)$/i.exec(value);
  if (!match) return null;
  const data = Buffer.from(match[2], 'base64');
  return data.length ? { mime: match[1].toLowerCase(), data } : null;
}

export function imageDigest(data: Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

export async function getThumbnail(data: Buffer, digest: string, signal?: AbortSignal): Promise<Buffer> {
  const filename = path.join(cacheDir, `${digest}-320-v1.webp`);
  if (signal?.aborted) throw new Error('Image request cancelled');
  try {
    return await readFile(filename);
  } catch {
    // A missing or unavailable cache must not prevent the image from loading.
  }

  return withSlot(async () => {
    if (signal?.aborted) throw new Error('Image request cancelled');
    try {
      return await readFile(filename);
    } catch {
      // Another request may have filled the cache while this one waited.
    }
    if (signal?.aborted) throw new Error('Image request cancelled');
    const thumbnail = await sharp(data).rotate().resize({ width: 320, height: 320, fit: 'inside', withoutEnlargement: true }).webp({ quality: 80, effort: 3 }).toBuffer();
    let temporary = '';
    try {
      await mkdir(cacheDir, { recursive: true, mode: 0o700 });
      temporary = `${filename}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`;
      await writeFile(temporary, thumbnail, { mode: 0o600 });
      await rename(temporary, filename);
      schedulePrune();
    } catch {
      if (temporary) await unlink(temporary).catch(() => {});
    }
    return thumbnail;
  });
}
