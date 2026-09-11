import { sql, getSql2, getAllReadDbs, writeAll } from "../db/index.js";
import { callAIRace, PROVIDERS } from "./ai-client.js";
import { isGameText, isCricketFact } from "../utils/game-filter.js";

export interface ExtractedFact {
  type: string;
  text: string;
}

export interface ExtractedUserFact extends ExtractedFact {
  user_id: number;
}

export interface ExtractionResult {
  group_facts: ExtractedFact[];
  user_facts: ExtractedUserFact[];
}

const MEMORY_EXTRACTOR_SYSTEM = `You are an advanced Group Learning Mode database analyzer. Your goal is to build a temporary knowledge and preference profile of THIS specific group chat from its recent conversations.

You MUST reply with ONLY a valid, parseable JSON object. Do not wrap in markdown block. Do not add explanation. Format:
{
  "group_facts": [
    {"type": "topic|joke|slang|faq|project|culture", "text": "<concise statement about this group's topics, jokes, memes, slang, writing style, FAQs, or ongoing projects>"}
  ],
  "user_facts": [
    {"user_id": <number>, "type": "interest|trait|joke|relationship", "text": "<statement about the user's specific interests, catchphrases, hobbies, or preferred style in this chat>"}
  ]
}

## STRICT RULES:
1. STRICT LOCAL GROUP CONTEXT: Only extract facts and traits that apply specifically to THIS group chat and its active participants. NEVER invent, reference, or cross-contaminate people or memories from other chats.
2. ABSOLUTE PRIVACY: NEVER extract or store passwords, OTPs, banking/financial data, private messages, personal secrets, or sensitive personal data.
3. NEVER EXTRACT GAME / CRICKET SPAM: NEVER extract cricket game moves, hand cricket numbers (e.g. 6, 4, 3, 64, 46), scoreboards, bowling/batting turns, or bot commands/interactions from CricketManiaBot, UNO bot, Briscola, etc.
4. Ignore spam, pure numbers, repeated messages, trolling, and obvious misinformation.
5. Keep facts descriptive but concise (10-20 words).
6. Extract user_id as a numeric integer. If message format is "Name (ID: 12345): message", user_id is 12345.
7. If nothing worth extracting, return empty arrays.`;

/**
 * Normalizes text for comparison.
 */
function normalizeText(text: string): string {
  return text.toLowerCase().replace(/[^\w\s]/g, "").trim();
}

/**
 * Trigram-based string similarity calculation.
 */
function getTrigramSimilarity(str1: string, str2: string): number {
  const s1 = normalizeText(str1);
  const s2 = normalizeText(str2);
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1.0;

  const getTrigrams = (str: string) => {
    const trigrams = new Set<string>();
    for (let i = 0; i <= str.length - 3; i++) {
      trigrams.add(str.slice(i, i + 3));
    }
    return trigrams;
  };

  const t1 = getTrigrams(s1);
  const t2 = getTrigrams(s2);
  if (t1.size === 0 || t2.size === 0) return 0;

  let matches = 0;
  for (const tri of t1) {
    if (t2.has(tri)) matches++;
  }

  return (2.0 * matches) / (t1.size + t2.size);
}

/**
 * Merges a group fact into group_memory table, reinforcing it if similar.
 */
async function mergeGroupFact(chatId: number, type: string, text: string) {
  if (!chatId || !text) return;
  if (isGameText(text) || isCricketFact(text)) return;
  await writeAll(async (db) => {
    const existing = await db`
      SELECT id, fact_text, confidence, reinforce_count FROM group_memory
      WHERE chat_id = ${chatId} AND is_active = TRUE
    `.catch(() => []);

    let matched = false;
    for (const row of existing) {
      if (getTrigramSimilarity(row.fact_text, text) > 0.5) {
        // Similar fact found: reinforce it
        await db`
          UPDATE group_memory
          SET reinforce_count = reinforce_count + 1,
              confidence = LEAST(1.0, confidence + 0.1),
              last_reinforced = now()
          WHERE id = ${row.id}
        `.catch(() => {});
        matched = true;
        break;
      }
    }

    if (!matched) {
      // New fact: insert
      await db`
        INSERT INTO group_memory (chat_id, fact_type, fact_text, confidence)
        VALUES (${chatId}, ${type}, ${text}, 0.5)
      `.catch(() => {});
    }
  });
}

/**
 * Merges a user fact into both user_memory and user_learning_insights tables, reinforcing it if similar.
 */
async function mergeUserFact(chatId: number, userId: number, type: string, text: string, userName?: string) {
  if (!chatId || !userId || !text) return;
  if (isGameText(text) || isCricketFact(text)) return;
  await writeAll(async (db) => {
    const existing = await db`
      SELECT id, fact_text, confidence, reinforce_count FROM user_memory
      WHERE chat_id = ${chatId} AND user_id = ${userId} AND is_active = TRUE
    `.catch(() => []);

    let matched = false;
    for (const row of existing) {
      if (getTrigramSimilarity(row.fact_text, text) > 0.5) {
        // Similar fact found: reinforce it
        await db`
          UPDATE user_memory
          SET reinforce_count = reinforce_count + 1,
              confidence = LEAST(1.0, confidence + 0.1),
              last_reinforced = now()
          WHERE id = ${row.id}
        `.catch(() => {});
        await db`
          UPDATE user_learning_insights
          SET reinforce_count = reinforce_count + 1,
              confidence = LEAST(1.0, confidence + 0.1),
              last_updated = now()
          WHERE chat_id = ${chatId} AND user_id = ${userId} AND insight_text = ${row.fact_text}
        `.catch(() => {});
        matched = true;
        break;
      }
    }

    if (!matched) {
      // New fact: insert into user_memory
      await db`
        INSERT INTO user_memory (chat_id, user_id, user_name, fact_type, fact_text, confidence)
        VALUES (${chatId}, ${userId}, ${userName || null}, ${type}, ${text}, 0.5)
      `.catch(() => {});

      // Insert into user_learning_insights for Web Admin & Persona Tracking
      await db`
        INSERT INTO user_learning_insights (chat_id, user_id, user_name, insight_category, insight_text, applied_status, confidence)
        VALUES (${chatId}, ${userId}, ${userName || null}, ${type}, ${text}, 'ACTIVE_IN_PERSONA', 0.5)
      `.catch(() => {});
    }
  });
}

// Active extraction locks to avoid duplicate concurrent extractions on the same chat
const activeExtractionChats = new Set<number>();

/**
 * Extracts and learns facts from recent chat messages in the background.
 */
export async function triggerMemoryExtraction(chatId: number): Promise<void> {
  if (activeExtractionChats.has(chatId)) return;
  activeExtractionChats.add(chatId);

  try {
    // Fetch last 40 non-bot text messages
    const rows = await sql`
      SELECT user_id, first_name, username, message
      FROM chat_messages
      WHERE group_id = ${chatId} AND is_from_bot = FALSE AND message IS NOT NULL AND LENGTH(message) > 5
      ORDER BY id DESC
      LIMIT 40
    `.catch(() => []);

    if (!rows || rows.length < 5) return;

    // Filter out game moves, cricket spam, bot spam, numbers, and cards
    const validRows = rows.filter((r) => r.message && !isGameText(r.message) && !isCricketFact(r.message));
    if (!validRows || validRows.length < 5) return;

    // Build conversation text for extractor
    const convoSnippet = validRows.reverse().map((r) => {
      const name = r.first_name || r.username || "User";
      return `${name} (ID: ${r.user_id}): ${r.message}`;
    }).join("\n");

    const messages = [
      { role: "system", content: MEMORY_EXTRACTOR_SYSTEM },
      { role: "user", content: `Please extract facts from the following chat log:\n\n${convoSnippet}` },
    ];

    const rawResponse = await callAIRace(
      [PROVIDERS.mistral(), PROVIDERS.groq(), PROVIDERS.cerebras()],
      messages,
      { temperature: 0.2, maxTokens: 800 },
      "MemoryExtractor"
    );

    if (!rawResponse) return;

    // Parse JSON
    let parsed: ExtractionResult | null = null;
    try {
      const cleaned = rawResponse.replace(/```json/g, "").replace(/```/g, "").trim();
      parsed = JSON.parse(cleaned);
    } catch {
      // Try regex extract
      const match = rawResponse.match(/\{[\s\S]*\}/);
      if (match) {
        try { parsed = JSON.parse(match[0]); } catch {}
      }
    }

    if (!parsed) return;

    // Map user names for insights
    const userNameMap = new Map<number, string>();
    for (const r of rows) {
      if (r.user_id && (r.first_name || r.username)) {
        userNameMap.set(Number(r.user_id), r.first_name || r.username);
      }
    }

    // Save group facts
    if (Array.isArray(parsed.group_facts)) {
      for (const gf of parsed.group_facts) {
        if (gf.type && gf.text && typeof gf.text === "string" && gf.text.length >= 5 && !isCricketFact(gf.text) && !isGameText(gf.text)) {
          await mergeGroupFact(chatId, gf.type, gf.text);
        }
      }
    }

    // Save user facts
    if (Array.isArray(parsed.user_facts)) {
      for (const uf of parsed.user_facts) {
        if (uf.user_id && uf.type && uf.text && typeof uf.text === "string" && uf.text.length >= 5 && !isCricketFact(uf.text) && !isGameText(uf.text)) {
          const uName = userNameMap.get(Number(uf.user_id));
          await mergeUserFact(chatId, Number(uf.user_id), uf.type, uf.text, uName);
        }
      }
    }
  } catch (err) {
    console.error("[Memory] Extraction task error:", err);
  } finally {
    activeExtractionChats.delete(chatId);
  }
}

export const runMemoryExtraction = triggerMemoryExtraction;

/**
 * Fetch top group facts for prompt injection.
 */
export async function getGroupMemoriesForPrompt(chatId: number, limit = 5): Promise<string[]> {
  if (!chatId) return [];
  for (const db of getAllReadDbs()) {
    try {
      const rows = await db`
        SELECT fact_text FROM group_memory
        WHERE chat_id = ${chatId} AND is_active = TRUE
        ORDER BY confidence DESC, last_reinforced DESC
        LIMIT ${limit}
      `;
      if (rows && rows.length > 0) {
        return rows.map((r: any) => r.fact_text);
      }
    } catch {}
  }
  return [];
}

/**
 * Fetch top user facts for prompt injection.
 */
export async function getUserMemoriesForPrompt(chatId: number, userId: number, limit = 5): Promise<string[]> {
  if (!chatId || !userId) return [];
  for (const db of getAllReadDbs()) {
    try {
      const rows = await db`
        SELECT fact_text FROM user_memory
        WHERE chat_id = ${chatId} AND user_id = ${userId} AND is_active = TRUE
        ORDER BY confidence DESC, last_reinforced DESC
        LIMIT ${limit}
      `;
      if (rows && rows.length > 0) {
        return rows.map((r: any) => r.fact_text);
      }
    } catch {}
  }
  return [];
}

/**
 * Look up memories for any mentioned user in this chat by their @username or handle.
 */
export async function getUserMemoriesByUsername(
  chatId: number,
  rawUsername: string,
  limit = 5
): Promise<{ username: string; firstName?: string; userId: number; memories: string[] } | null> {
  const cleanUsername = rawUsername.replace(/^@/, "").trim().toLowerCase();
  if (!cleanUsername) return null;

  for (const db of getAllReadDbs()) {
    try {
      const userRows = await db`
        SELECT user_id, first_name, username FROM chat_messages
        WHERE chat_id = ${chatId} AND LOWER(username) = ${cleanUsername}
        ORDER BY id DESC LIMIT 1
      `;
      if (!userRows || userRows.length === 0) continue;
      const targetUserId = Number(userRows[0].user_id);
      const firstName = userRows[0].first_name;

      const rows = await db`
        SELECT fact_text FROM user_memory
        WHERE chat_id = ${chatId} AND user_id = ${targetUserId} AND is_active = TRUE
        ORDER BY confidence DESC, last_reinforced DESC
        LIMIT ${limit}
      `;
      const memories = rows.map((r: any) => r.fact_text);
      return {
        username: cleanUsername,
        firstName,
        userId: targetUserId,
        memories,
      };
    } catch {}
  }
  return null;
}

/**
 * Fetch group stats & active chatter dossier for group awareness prompt injection.
 */
export async function getGroupDossierForPrompt(chatId: number): Promise<{
  activeChatters: { name: string; username?: string; messageCount: number }[];
  totalToday: number;
  recentTopics: string[];
} | null> {
  for (const db of getAllReadDbs()) {
    try {
      const topRows = await db`
        SELECT first_name, username, COUNT(id) as count
        FROM chat_messages
        WHERE chat_id = ${chatId} AND created_at >= NOW() - INTERVAL '24 hours' AND is_from_bot = FALSE
        GROUP BY user_id, first_name, username
        ORDER BY count DESC LIMIT 15
      `;
      const activeChatters = (topRows || []).map((r: any) => ({
        name: r.first_name || r.username || "Member",
        username: r.username,
        messageCount: Number(r.count),
      }));

      const totalRows = await db`
        SELECT COUNT(id) as count FROM chat_messages
        WHERE chat_id = ${chatId} AND created_at >= NOW() - INTERVAL '24 hours' AND is_from_bot = FALSE
      `;
      const totalToday = Number(totalRows?.[0]?.count || 0);

      const memRows = await db`
        SELECT fact_text FROM group_memory
        WHERE chat_id = ${chatId} AND is_active = TRUE
        ORDER BY confidence DESC LIMIT 5
      `;
      const recentTopics = (memRows || []).map((r: any) => r.fact_text);

      return { activeChatters, totalToday, recentTopics };
    } catch {}
  }
  return null;
}

/**
 * Clear memory records (privacy).
 */
export async function clearUserMemoryDb(chatId: number, userId: number) {
  await writeAll(async (db) => {
    await db`
      UPDATE user_memory SET is_active = FALSE
      WHERE chat_id = ${chatId} AND user_id = ${userId}
    `;
  });
}

/**
 * Soft deletes all group memory facts.
 */
export async function clearGroupMemoryDb(chatId: number) {
  await writeAll(async (db) => {
    await db`
      UPDATE group_memory SET is_active = FALSE
      WHERE chat_id = ${chatId}
    `;
  });
}

// ═══════════════════════════════════════════════════════
//  USER-FACING MEMORY COMMANDS
// ═══════════════════════════════════════════════════════

/**
 * Manually save a user memory via /remember command.
 */
export async function saveUserMemory(chatId: number, userId: number, text: string): Promise<boolean> {
  if (!text || isGameText(text) || isCricketFact(text)) return false;
  try {
    let memorySaved = false;
    await writeAll(async (db) => {
      // Check for duplicates via trigram similarity
      const existing = await db`
        SELECT id, fact_text FROM user_memory
        WHERE chat_id = ${chatId} AND user_id = ${userId} AND is_active = TRUE
      `.catch(() => []);

      for (const row of existing) {
        if (getTrigramSimilarity(row.fact_text, text) > 0.6) {
          // Very similar memory exists — reinforce instead
          await db`
            UPDATE user_memory
            SET fact_text = ${text},
                reinforce_count = reinforce_count + 1,
                confidence = LEAST(1.0, confidence + 0.15),
                last_reinforced = now()
            WHERE id = ${row.id}
          `;
          memorySaved = true;
          return;
        }
      }

      // New memory
      await db`
        INSERT INTO user_memory (chat_id, user_id, fact_type, fact_text, confidence)
        VALUES (${chatId}, ${userId}, 'manual', ${text}, 0.9)
      `;
      memorySaved = true;
    });
    return memorySaved;
  } catch (err) {
    console.error("[Memory] saveUserMemory error:", err);
    return false;
  }
}

/**
 * Delete matching user memories via /forget command.
 */
export async function deleteUserMemory(chatId: number, userId: number, searchText: string): Promise<number> {
  try {
    let deletedCount = 0;
    const searchLower = searchText.toLowerCase();

    for (const db of getAllReadDbs()) {
      const existing = await db`
        SELECT id, fact_text FROM user_memory
        WHERE chat_id = ${chatId} AND user_id = ${userId} AND is_active = TRUE
      `.catch(() => []);

      const matchingIds: number[] = [];
      for (const row of existing) {
        const factLower = row.fact_text.toLowerCase();
        if (factLower.includes(searchLower) || searchLower.includes(factLower) || getTrigramSimilarity(row.fact_text, searchText) > 0.4) {
          matchingIds.push(Number(row.id));
        }
      }

      if (matchingIds.length > 0) {
        await writeAll(async (wdb) => {
          await wdb`UPDATE user_memory SET is_active = FALSE WHERE id = ANY(${matchingIds})`;
        });
        deletedCount = matchingIds.length;
        break;
      }
    }

    return deletedCount;
  } catch (err) {
    console.error("[Memory] deleteUserMemory error:", err);
    return 0;
  }
}

/**
 * Get all active user memories for display via /memories command.
 */
export async function getUserMemoriesList(chatId: number, userId: number): Promise<{ type: string; text: string; confidence: number }[]> {
  for (const db of getAllReadDbs()) {
    try {
      const rows = await db`
        SELECT fact_type, fact_text, confidence FROM user_memory
        WHERE chat_id = ${chatId} AND user_id = ${userId} AND is_active = TRUE
        ORDER BY confidence DESC, last_reinforced DESC
        LIMIT 30
      `;
      if (rows && rows.length > 0) {
        return rows.map((r: any) => ({ type: r.fact_type, text: r.fact_text, confidence: Number(r.confidence) }));
      }
    } catch {}
  }
  return [];
}

/**
 * Clear ALL memories for a specific user via /clear_memory command.
 */
export async function clearAllUserMemory(chatId: number, userId: number): Promise<number> {
  try {
    let count = 0;
    await writeAll(async (db) => {
      const res = await db`
        UPDATE user_memory SET is_active = FALSE
        WHERE chat_id = ${chatId} AND user_id = ${userId} AND is_active = TRUE
      `;
      if (res?.count) count = res.count;
    });
    return count;
  } catch (err) {
    console.error("[Memory] clearAllUserMemory error:", err);
    return 0;
  }
}

/**
 * Fetch full group memory profile for admin inspection (/groupmemory).
 */
export async function getGroupMemorySummaryForAdmin(chatId: number): Promise<{ type: string; text: string; confidence: number }[]> {
  for (const db of getAllReadDbs()) {
    try {
      const rows = await db`
        SELECT fact_type, fact_text, confidence FROM group_memory
        WHERE chat_id = ${chatId} AND is_active = TRUE
        ORDER BY confidence DESC, last_reinforced DESC
        LIMIT 30
      `;
      if (rows && rows.length > 0) {
        return rows.map((r: any) => ({ type: r.fact_type, text: r.fact_text, confidence: Number(r.confidence) }));
      }
    } catch {}
  }
  return [];
}
