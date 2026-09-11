import { sql } from "../db/index.js";
import { getChatModeConfig, ChatModeConfig, MODE_CATALOG } from "../data/mode-catalog.js";

const modeCache = new Map<number, { config: ChatModeConfig; expiry: number }>();

/**
 * Retrieves the currently active ChatModeConfig for a group.
 * Auto-reverts to default mode if the active mode has expired.
 * Uses a fast 25-second in-memory cache to eliminate repeated DB roundtrips during active chats.
 */
export async function getActiveChatMode(chatId: number): Promise<ChatModeConfig> {
  const cached = modeCache.get(chatId);
  const now = Date.now();
  if (cached && cached.expiry > now) {
    return cached.config;
  }

  try {
    const [row] = await sql`
      SELECT mode_id, custom_prompt, expires_at FROM chat_modes
      WHERE chat_id = ${chatId}
    `;

    if (!row) {
      const defConfig = getChatModeConfig("default")!;
      modeCache.set(chatId, { config: defConfig, expiry: now + 25000 });
      return defConfig;
    }

    // Check expiry
    if (row.expires_at && new Date(row.expires_at).getTime() < now) {
      console.log(`[Mode-Engine] Active mode ${row.mode_id} expired for chat ${chatId}. Reverting to default.`);
      await sql`
        DELETE FROM chat_modes WHERE chat_id = ${chatId}
      `;
      await sql`
        DELETE FROM chat_mode_votes WHERE chat_id = ${chatId}
      `;
      const defConfig = getChatModeConfig("default")!;
      modeCache.set(chatId, { config: defConfig, expiry: now + 25000 });
      return defConfig;
    }

    let config: ChatModeConfig | undefined;

    if (row.mode_id === "custom" && row.custom_prompt) {
      config = {
        id: "custom",
        name: "Custom Persona",
        emoji: "🛠️",
        description: "Admin-defined custom chatbot persona",
        core_prompt: row.custom_prompt,
        max_reply_length: 250,
        genre_enabled: false,
        allow_roast: true,
      };
    } else if (row.mode_id === "random") {
      const candidates = MODE_CATALOG.filter((m) => m.id !== "random" && m.id !== "default");
      const picked = candidates[Math.floor(Math.random() * candidates.length)];
      config = {
        ...picked,
        id: "random",
        name: `🎲 Random (${picked.name})`,
      };
    } else {
      config = getChatModeConfig(row.mode_id);
    }

    const resolved = config || getChatModeConfig("default")!;
    modeCache.set(chatId, { config: resolved, expiry: now + 25000 });
    return resolved;
  } catch (err) {
    console.error("[Mode-Engine] Error loading active mode:", err);
    return getChatModeConfig("default")!;
  }
}

/**
 * Updates the active chat mode, optionally setting an expiration.
 */
export async function setActiveChatMode(
  chatId: number,
  modeId: string,
  setBy: number,
  customPrompt?: string,
  durationMinutes?: number
) {
  try {
    const expiresAt = durationMinutes ? new Date(Date.now() + durationMinutes * 60 * 1000) : null;

    await sql`
      INSERT INTO chat_modes (chat_id, mode_id, custom_prompt, set_by, expires_at, updated_at)
      VALUES (${chatId}, ${modeId}, ${customPrompt ?? null}, ${setBy}, ${expiresAt}, now())
      ON CONFLICT (chat_id) DO UPDATE
      SET mode_id = ${modeId},
          custom_prompt = ${customPrompt ?? null},
          set_by = ${setBy},
          expires_at = ${expiresAt},
          updated_at = now()
    `;

    // Clear old votes whenever mode is manually updated
    await sql`
      DELETE FROM chat_mode_votes WHERE chat_id = ${chatId}
    `;

    modeCache.delete(chatId);
  } catch (err) {
    console.error("[Mode-Engine] Error setting chat mode:", err);
    throw err;
  }
}

/**
 * Tallies current votes for a chat. If quorum (>= 3 votes) is reached for any mode,
 * updates the active chat mode to that mode and clears the voting table.
 * Returns the winning mode name if updated, otherwise null.
 */
export async function tallyVotesAndCheckQuorum(chatId: number): Promise<string | null> {
  try {
    const tallies = await sql`
      SELECT mode_id, COUNT(*)::integer as vote_count FROM chat_mode_votes
      WHERE chat_id = ${chatId}
      GROUP BY mode_id
      ORDER BY vote_count DESC
    `;

    if (tallies.length === 0) return null;

    const top = tallies[0];
    const QUORUM_REQUIRED = 3;

    if (top.vote_count >= QUORUM_REQUIRED) {
      console.log(`[Mode-Engine] Mode ${top.mode_id} reached quorum (${top.vote_count}/${QUORUM_REQUIRED} votes) in chat ${chatId}`);
      
      // Auto-set the new mode (expires in 60 minutes to prevent permanent lockouts)
      const SYSTEM_SENDER_ID = 0;
      await setActiveChatMode(chatId, top.mode_id, SYSTEM_SENDER_ID, undefined, 60);

      // Clear votes
      await sql`
        DELETE FROM chat_mode_votes WHERE chat_id = ${chatId}
      `;

      const config = getChatModeConfig(top.mode_id);
      return config ? config.name : top.mode_id;
    }

    return null;
  } catch (err) {
    console.error("[Mode-Engine] Error tallying votes:", err);
    return null;
  }
}

/**
 * Registers a vote from a user for a specific chat mode.
 * Returns the updated total votes for that mode.
 */
export async function castChatModeVote(chatId: number, userId: number, modeId: string): Promise<number> {
  try {
    // 1. Cast/Upsert vote
    await sql`
      INSERT INTO chat_mode_votes (chat_id, mode_id, user_id)
      VALUES (${chatId}, ${modeId}, ${userId})
      ON CONFLICT (chat_id, user_id, mode_id) DO NOTHING
    `;

    // 2. Count total votes for this specific mode
    const [row] = await sql`
      SELECT COUNT(*)::integer as count FROM chat_mode_votes
      WHERE chat_id = ${chatId} AND mode_id = ${modeId}
    `;

    return row ? row.count : 0;
  } catch (err) {
    console.error("[Mode-Engine] Error casting vote:", err);
    throw err;
  }
}

/**
 * Retrieves the count of current votes per mode for display.
 */
export async function getVoteTally(chatId: number): Promise<Record<string, number>> {
  try {
    const rows = await sql`
      SELECT mode_id, COUNT(*)::integer as count FROM chat_mode_votes
      WHERE chat_id = ${chatId}
      GROUP BY mode_id
    `;
    const tally: Record<string, number> = {};
    for (const r of rows) {
      tally[r.mode_id] = r.count;
    }
    return tally;
  } catch (err) {
    console.error("[Mode-Engine] Error getting vote tally:", err);
    return {};
  }
}
