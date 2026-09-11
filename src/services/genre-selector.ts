import { sql } from "../db/index.js";
import { GENRE_CATALOG, Genre } from "../data/genre-catalog.js";

const recentGenreCache = new Map<number, string[]>();

/**
 * Log a picked genre to the database usage log (fire-and-forget).
 */
export async function logGenreUsage(chatId: number, genreId: string) {
  // Update in-memory cache immediately
  const existing = recentGenreCache.get(chatId) || [];
  recentGenreCache.set(chatId, [genreId, ...existing.filter(id => id !== genreId)].slice(0, 10));

  try {
    sql`
      INSERT INTO genre_usage_log (chat_id, genre_id)
      VALUES (${chatId}, ${genreId})
    `.catch(() => {});
  } catch (err) {
    console.error("[DB] logGenreUsage error:", err);
  }
}

/**
 * Gets the list of genre IDs used in the current chat recently.
 */
function getRecentGenreIds(chatId: number): string[] {
  return recentGenreCache.get(chatId) || [];
}

/**
 * Weighted random selector that boosts weights of genres matching chat memories and user message keywords.
 * Runs 100% in-memory for zero latency.
 */
export async function selectGenre(chatId: number, targetUserId?: number, userMessage?: string): Promise<Genre> {
  const recentIds = getRecentGenreIds(chatId);

  // Filter out recent 10 genres to avoid quick repetition
  let candidates = GENRE_CATALOG.filter((g) => !recentIds.includes(g.id));

  // Fallback if catalog is completely exhausted by exclusions
  if (candidates.length === 0) {
    candidates = GENRE_CATALOG;
  }

  // Extract keywords from the active user message
  let messageKeywords: string[] = [];
  if (userMessage) {
    messageKeywords = userMessage
      .toLowerCase()
      .replace(/[^\w\s]/g, "")
      .split(/\s+/)
      .filter((w) => w.length > 2); // Exclude very short connector words
  }

  // Compute weights
  const candidatesWithWeights = candidates.map((g) => {
    let weight = 1.0;
    // High boost (+1.5) if candidate tags match the user's active message topics
    const hasMessageOverlap = g.tags.some((tag) => messageKeywords.includes(tag.toLowerCase()));
    if (hasMessageOverlap) {
      weight += 1.5;
    }
    return { genre: g, weight };
  });

  // Weighted random pick
  const totalWeight = candidatesWithWeights.reduce((sum, item) => sum + item.weight, 0);
  let randomVal = Math.random() * totalWeight;

  let selectedItem = candidatesWithWeights[0];
  for (const item of candidatesWithWeights) {
    randomVal -= item.weight;
    if (randomVal <= 0) {
      selectedItem = item;
      break;
    }
  }

  // Log picked genre asynchronously (fire-and-forget)
  logGenreUsage(chatId, selectedItem.genre.id).catch(() => {});

  return selectedItem.genre;
}
