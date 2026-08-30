import sharp from "sharp";

const cache = new Map<string, Buffer>();
const CACHE_MAX = 250;

/**
 * Fetch a color emoji as a PNG buffer from the Twemoji CDN and cache it.
 * Returns null if the emoji has no Twemoji glyph (fallback: skip).
 */
export async function getEmojiImage(emoji: string, size: number): Promise<Buffer | null> {
  if (!emoji) return null;
  const key = `${emoji}|${size}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const codePoints = [...emoji]
    .map((c) => c.codePointAt(0)!.toString(16))
    .filter((h) => h !== "fe0f")
    .join("-");
  const url = `https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/72x72/${codePoints}.png`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    let buf = Buffer.from(await res.arrayBuffer());
    if (size > 0 && Math.abs(size - 72) > 4) {
      try {
        buf = await sharp(buf).resize(size, size, { fit: "fill" }).png().toBuffer();
      } catch {
        // keep original 72px
      }
    }
    if (cache.size >= CACHE_MAX) {
      const first = cache.keys().next().value;
      if (first) cache.delete(first);
    }
    cache.set(key, buf);
    return buf;
  } catch {
    return null;
  }
}