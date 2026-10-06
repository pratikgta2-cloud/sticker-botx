import https from "https";
import sharp from "sharp";
import fs from "fs";
import { join } from "path";
import { tmpdir } from "os";

/**
 * Emoji Atlas — runtime Twemoji-based emoji sprite engine.
 *
 * How it works:
 *   1. User requests emoji particle, e.g. "🔥" or "🏀"
 *   2. We compute the codepoint string (e.g. "1f525")
 *   3. Fetch the SVG from Twemoji CDN (jsDelivr)
 *   4. Render via sharp to an RGBA PNG buffer at the requested size
 *   5. Cache in-memory (LRU, max 200) and on-disk (tmp)
 *
 * This works for virtually every emoji in Unicode 15.1 that has a
 * Twemoji glyph, which covers the entire phone keyboard.
 *
 * Node-canvas cannot render color emoji on Linux — this is the workaround.
 */

// In-memory LRU: codepoint:size → PNG Buffer
const MEM_CACHE = new Map<string, Buffer>();
const MEM_MAX = 200;

// On-disk cache dir
const DISK_DIR = join(tmpdir(), "emoji_atlas_cache");
try { fs.mkdirSync(DISK_DIR, { recursive: true }); } catch {}

// ─── Codepoint conversion ─────────────────────────────────────────

/**
 * Convert an emoji string to its Twemoji filename stem.
 * Handles multi-codepoint sequences (ZWJ sequences, flags, etc.)
 */
export function emojiToCodepoint(emoji: string): string {
  // Get codepoints, skip VS16 (U+FE0F variation selector)
  const points: string[] = [];
  for (const codePoint of emoji) {
    const cp = codePoint.codePointAt(0);
    if (cp === undefined || cp === 0xfe0f) continue;
    points.push(cp.toString(16));
  }
  return points.join("-");
}

/** Check if a string looks like a single emoji (Unicode) */
export function isEmoji(str: string): boolean {
  if (!str) return false;
  const s = str.trim();
  if (s.length > 8) return false; // emoji strings are short
  // Basic check: contains emoji-range codepoints
  const cp = s.codePointAt(0);
  if (!cp) return false;
  // Emoji ranges: misc symbols, dingbats, supplemental symbols, emoticons
  return (
    (cp >= 0x2600 && cp <= 0x27ff) ||   // misc symbols & dingbats
    (cp >= 0x1f000 && cp <= 0x1ffff) ||  // supplemental symbols, emoticons, etc.
    (cp >= 0x2300 && cp <= 0x23ff) ||   // misc technical
    (cp >= 0x1f900 && cp <= 0x1f9ff) ||  // supplemental symbols and pictographs
    (cp >= 0xfe00 && cp <= 0xfe0f)       // variation selectors
  );
}

// ─── HTTP helper ──────────────────────────────────────────────────

function fetchBuffer(url: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { timeout: 5000 }, (res) => {
      if (res.statusCode === 301 || res.statusCode === 302) {
        const loc = res.headers.location;
        if (loc) { fetchBuffer(loc).then(resolve, reject); return; }
      }
      if (res.statusCode !== 200) {
        reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        return;
      }
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => resolve(Buffer.concat(chunks)));
      res.on("error", reject);
    });
    req.on("error", reject);
    req.on("timeout", () => { req.destroy(); reject(new Error("TIMEOUT")); });
  });
}

// ─── Main API ────────────────────────────────────────────────────

const TWEMOJI_CDN = "https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg";

/**
 * Get a PNG buffer for an emoji at the given size.
 * Returns null if the emoji is not in Twemoji (rare for standard emojis).
 */
export async function getEmojiPng(emoji: string, size = 64): Promise<Buffer | null> {
  const codepoint = emojiToCodepoint(emoji);
  if (!codepoint) return null;

  const cacheKey = `${codepoint}:${size}`;

  // Memory cache hit
  const mem = MEM_CACHE.get(cacheKey);
  if (mem) return mem;

  // Disk cache hit
  const diskPath = join(DISK_DIR, `${codepoint}_${size}.png`);
  try {
    if (fs.existsSync(diskPath)) {
      const buf = fs.readFileSync(diskPath);
      if (buf.length > 0) {
        addToMem(cacheKey, buf);
        return buf;
      }
    }
  } catch {}

  // Fetch from Twemoji CDN
  try {
    const svgUrl = `${TWEMOJI_CDN}/${codepoint}.svg`;
    const svgBuf = await fetchBuffer(svgUrl);
    if (!svgBuf || svgBuf.length < 50) return null;

    // Render SVG → RGBA PNG using Sharp
    const pngBuf = await sharp(svgBuf, { density: 144 })
      .resize(size, size, { kernel: "lanczos3", fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .ensureAlpha()
      .png()
      .toBuffer();

    // Cache
    addToMem(cacheKey, pngBuf);
    fs.writeFile(diskPath, pngBuf, () => {}); // async, non-blocking

    return pngBuf;
  } catch (err: any) {
    console.warn(`[EmojiAtlas] Failed to fetch ${emoji} (${codepoint}):`, err?.message || err);
    return null;
  }
}

function addToMem(key: string, buf: Buffer): void {
  if (MEM_CACHE.size >= MEM_MAX) {
    const first = MEM_CACHE.keys().next().value;
    if (first) MEM_CACHE.delete(first);
  }
  MEM_CACHE.set(key, buf);
}

/**
 * Pre-warm the cache for a set of common emojis.
 * Called once at startup (non-blocking fire-and-forget).
 */
export function prewarmEmojiAtlas(emojis: string[]): void {
  setTimeout(async () => {
    for (const em of emojis) {
      try { await getEmojiPng(em, 64); } catch {}
    }
  }, 2000);
}

// Pre-warm the most commonly used ones silently on module load
prewarmEmojiAtlas(["❤️", "🔥", "⭐", "💀", "✨", "💯", "🎉", "👑", "💰", "🌸", "🎃", "🏆", "🎯", "🍕", "⚽", "🏀", "🎵", "🌊", "🌟", "💎"]);
