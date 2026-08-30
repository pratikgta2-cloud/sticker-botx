import { getChatHistoryAsync } from "../services/chat-history.js";
import { getChatMembers } from "../db/index.js";

export interface FunMember {
  userId: number;
  name: string;
  username?: string;
}

/**
 * Get all group members with active members getting priority.
 * Active = chatted recently (from history / DB).
 * All = every user who ever interacted with the bot in this chat (from DB).
 */
export async function getMembersWithPriority(
  chatId: number,
  count: number,
  excludeId?: number
): Promise<FunMember[]> {
  // Active members from chat history
  const history = await getChatHistoryAsync(chatId, 200);
  const activeMap = new Map<number, FunMember>();
  for (const msg of history) {
    if (msg.userId !== excludeId && !activeMap.has(msg.userId)) {
      activeMap.set(msg.userId, {
        userId: msg.userId,
        name: msg.name,
        username: msg.username,
      });
    }
  }
  const active = Array.from(activeMap.values());

  // All known members from DB
  const allDb = await getChatMembers(chatId).catch(() => []);
  const allMap = new Map<number, FunMember>();
  for (const m of allDb) {
    if (m.userId !== excludeId && !allMap.has(m.userId)) {
      allMap.set(m.userId, m);
    }
  }

  // Merge: active first, then remaining from DB
  const result: FunMember[] = [...active];
  const activeIds = new Set(active.map((m) => m.userId));
  for (const m of allMap.values()) {
    if (!activeIds.has(m.userId)) {
      result.push(m);
    }
  }

  return result.slice(0, count);
}

/**
 * Get all known group members (no priority, just everyone).
 */
export async function getAllMembers(
  chatId: number,
  excludeId?: number
): Promise<FunMember[]> {
  const allDb = await getChatMembers(chatId).catch(() => []);
  return allDb.filter((m) => m.userId !== excludeId);
}
