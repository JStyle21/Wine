import sharp from 'sharp';
import { createHash } from 'crypto';

export function projectImageSource(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 2000) return;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !['cdn.shopify.com', 'static.wixstatic.com', 'images.vivino.com', 'www.bakbookim.co.il'].includes(url.hostname)) return;
    return url.href;
  } catch { return; }
}

export function projectImageId(owner: string, source: string): string {
  return createHash('sha256').update(`${owner}\n${source}`).digest('hex');
}

export async function downloadProjectImage(source: string, fetcher: typeof fetch = fetch): Promise<string> {
  const url = projectImageSource(source);
  if (!url) throw new Error('Invalid image source');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetcher(url, { signal: controller.signal, redirect: 'error', headers: { Accept: 'image/*' } });
    if (!response.ok || !response.body) throw new Error('Image unavailable');
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = []; let size = 0;
    try {
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        size += value.byteLength; if (size > 6 * 1024 * 1024) throw new Error('Image too large');
        chunks.push(value);
      }
    } finally { await reader.cancel().catch(() => {}); }
    const bytes = Buffer.concat(chunks);
    const metadata = await sharp(bytes, { limitInputPixels: 20000000 }).metadata();
    const formats: Record<string, string> = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heif: 'image/avif' };
    const mime = formats[metadata.format || ''];
    if (!mime) throw new Error('Unsupported image format');
    return `data:${mime};base64,${bytes.toString('base64')}`;
  } finally { clearTimeout(timer); }
}
