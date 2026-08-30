import { sql } from "../db/index.js";
import { GENRE_CATALOG, Genre } from "../data/genre-catalog.js";

/**
 * Log a picked genre to the database usage log.
 */
export async function logGenreUsage(chatId: number, genreId: string) {
  try {
    await sql`
      INSERT INTO genre_usage_log (chat_id, genre_id)
      VALUES (${chatId}, ${genreId})
    `;
    // Clean up logs older than 7 days to prevent bloat
    sql`
      DELETE FROM genre_usage_log 
      WHERE chat_id = ${chatId} AND used_at < now() - INTERVAL '7 days'
    `.catch(() => {});
  } catch (err) {
    console.error("[DB] logGenreUsage error:", err);
  }
}

/**
 * Gets the list of genre IDs used in the current chat in the last 10 instances.
 */
async function getRecentGenreIds(chatId: number): Promise<string[]> {
  try {
    const rows = await sql`
      SELECT genre_id FROM genre_usage_log
      WHERE chat_id = ${chatId}
      ORDER BY used_at DESC
      LIMIT 10
    `;
    return rows.map((r) => r.genre_id);
  } catch (err) {
    console.error("[DB] getRecentGenreIds error:", err);
    return [];
  }
}

/**
 * Weighted random selector that boosts weights of genres matching chat memories and user message keywords.
 */
export async function selectGenre(chatId: number, targetUserId?: number, userMessage?: string): Promise<Genre> {
  const recentIds = await getRecentGenreIds(chatId);

  // Filter out recent 10 genres to avoid quick repetition
  let candidates = GENRE_CATALOG.filter((g) => !recentIds.includes(g.id));

  // Fallback if catalog is completely exhausted by exclusions
  if (candidates.length === 0) {
    candidates = GENRE_CATALOG;
  }

  // Fetch memory tags from database to do tag-matching boost
  let memoryTags: string[] = [];
  try {
    const groupMemoryRows = await sql`
      SELECT fact_type FROM group_memory
      WHERE chat_id = ${chatId} AND is_active = TRUE
      LIMIT 15
    `;
    memoryTags.push(...groupMemoryRows.map((r) => r.fact_type.toLowerCase()));

    if (targetUserId) {
      const userMemoryRows = await sql`
        SELECT fact_type FROM user_memory
        WHERE chat_id = ${chatId} AND user_id = ${targetUserId} AND is_active = TRUE
        LIMIT 10
      `;
      memoryTags.push(...userMemoryRows.map((r) => r.fact_type.toLowerCase()));
    }
  } catch (err) {
    console.warn("[Memory] Failed to read memory tags for genre weights:", err);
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
    // Boost weight (+0.5) if candidate tags match any active memory tags
    const hasMemoryOverlap = g.tags.some((tag) => memoryTags.includes(tag.toLowerCase()));
    if (hasMemoryOverlap) {
      weight += 0.5;
    }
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
