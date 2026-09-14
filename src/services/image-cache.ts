/**
 * In-memory image buffer cache to avoid re-downloading images
 * for sticker conversion. Max 50 entries, 10-minute TTL.
 */

interface CacheEntry {
  buffer: Buffer;
  timestamp: number;
  mediaType?: "photo" | "sticker";
}

const cache = new Map<number, CacheEntry>();
const MAX_ENTRIES = 50;
const TTL_MS = 10 * 60 * 1000; // 10 minutes

function evictExpired() {
  const now = Date.now();
  for (const [key, entry] of cache) {
    if (now - entry.timestamp > TTL_MS) {
      cache.delete(key);
    }
  }
}

function evictOldest() {
  if (cache.size < MAX_ENTRIES) return;
  // Delete the oldest entry
  const firstKey = cache.keys().next().value;
  if (firstKey !== undefined) {
    cache.delete(firstKey);
  }
}

/**
 * Store an image buffer for a user (by telegram_id).
 */
export function setCachedImage(telegramId: number, buffer: Buffer, mediaType?: "photo" | "sticker"): void {
  evictExpired();
  evictOldest();
  cache.set(telegramId, { buffer, timestamp: Date.now(), mediaType });
}

/**
 * Get cached image buffer for a user. Returns null if expired or missing.
 */
export function getCachedImage(telegramId: number): Buffer | null {
  const entry = getCachedImageEntry(telegramId);
  return entry ? entry.buffer : null;
}

/**
 * Get cached image entry for a user, including mediaType. Returns null if expired or missing.
 */
export function getCachedImageEntry(telegramId: number): CacheEntry | null {
  const entry = cache.get(telegramId);
  if (!entry) return null;

  if (Date.now() - entry.timestamp > TTL_MS) {
    cache.delete(telegramId);
    return null;
  }

  return entry;
}

/**
 * Clear cached image for a user.
 */
export function clearCachedImage(telegramId: number): void {
  cache.delete(telegramId);
}
