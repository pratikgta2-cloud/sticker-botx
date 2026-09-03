import { sql, writeAll } from "../db/index.js";
import { isOwner } from "../config.js";

// In-memory cache for fast, zero-latency checks on serverless/long-polling
const userFloodLimits = new Map<number, number>();
const userLastCommandTime = new Map<number, number>();
let isInitialized = false;

/**
 * Initializes the user_flood_limits table and pre-loads active limits into memory.
 */
export async function initFloodControl(): Promise<void> {
  if (isInitialized) return;
  try {
    await writeAll(async (db) => {
      await db`
        CREATE TABLE IF NOT EXISTS user_flood_limits (
          user_id BIGINT PRIMARY KEY,
          username TEXT,
          cooldown_sec INT NOT NULL DEFAULT 0,
          updated_by BIGINT,
          updated_at TIMESTAMPTZ DEFAULT NOW()
        )
      `.catch(() => {});
    });

    const rows = await sql`SELECT user_id, cooldown_sec FROM user_flood_limits WHERE cooldown_sec > 0`.catch(() => []);
    for (const r of rows) {
      userFloodLimits.set(Number(r.user_id), Number(r.cooldown_sec));
    }
    isInitialized = true;
  } catch (err: any) {
    console.warn("[FloodControl] Init warning:", err?.message || err);
  }
}

/**
 * Resolves a username (e.g. "@aniket" or "aniket") to a user_id from chat history or database.
 */
export async function resolveUserId(identifier: string): Promise<{ userId: number; username?: string } | null> {
  const clean = identifier.replace(/^@/, "").trim().toLowerCase();

  // If numeric ID
  if (/^\d{5,15}$/.test(clean)) {
    const numId = Number(clean);
    return { userId: numId };
  }

  // Look up username from chat_messages table
  try {
    const rows = await sql`
      SELECT user_id, username 
      FROM chat_messages 
      WHERE LOWER(username) = ${clean} 
      ORDER BY id DESC 
      LIMIT 1
    `.catch(() => []);

    if (rows.length > 0) {
      return {
        userId: Number(rows[0].user_id),
        username: rows[0].username,
      };
    }
  } catch {}

  // Look up username from user_flood_limits table
  try {
    const rows = await sql`
      SELECT user_id, username 
      FROM user_flood_limits 
      WHERE LOWER(username) = ${clean} 
      LIMIT 1
    `.catch(() => []);

    if (rows.length > 0) {
      return {
        userId: Number(rows[0].user_id),
        username: rows[0].username,
      };
    }
  } catch {}

  return null;
}

/**
 * Sets or removes a flood limit for a specific user.
 * - cooldownSec > 0: enforces 1 command per cooldownSec seconds.
 * - cooldownSec <= 0: resets/removes the flood limit.
 */
export async function setUserFloodLimit(
  userId: number,
  cooldownSec: number,
  username?: string,
  updatedBy?: number
): Promise<void> {
  await initFloodControl();

  if (cooldownSec <= 0) {
    userFloodLimits.delete(userId);
    userLastCommandTime.delete(userId);
    await writeAll(async (db) => {
      await db`DELETE FROM user_flood_limits WHERE user_id = ${userId}`.catch(() => {});
    });
  } else {
    userFloodLimits.set(userId, cooldownSec);
    await writeAll(async (db) => {
      await db`
        INSERT INTO user_flood_limits (user_id, username, cooldown_sec, updated_by, updated_at)
        VALUES (${userId}, ${username || null}, ${cooldownSec}, ${updatedBy || null}, NOW())
        ON CONFLICT (user_id) DO UPDATE 
        SET cooldown_sec = ${cooldownSec}, 
            username = COALESCE(EXCLUDED.username, user_flood_limits.username),
            updated_by = ${updatedBy || null},
            updated_at = NOW()
      `.catch(() => {});
    });
  }
}

/**
 * Checks if a user is currently throttled by /fflood.
 * Returns true if throttled (command should be SILENTLY DROPPED).
 * Returns false if allowed.
 */
export async function isUserFloodThrottled(userId: number): Promise<boolean> {
  if (isOwner(userId)) return false; // Owners are never throttled

  if (!isInitialized) {
    isInitialized = true;
    initFloodControl().catch(() => {});
  }

  const limitSec = userFloodLimits.get(userId);
  if (!limitSec || limitSec <= 0) {
    return false; // No limit active
  }

  const now = Date.now();
  const lastTime = userLastCommandTime.get(userId) || 0;
  const cooldownMs = limitSec * 1000;

  if (now - lastTime < cooldownMs) {
    // Throttled! Silently ignore command
    return true;
  }

  // Allowed! Update timestamp
  userLastCommandTime.set(userId, now);
  return false;
}

/**
 * Returns current cooldown in seconds for a user (0 if none).
 */
export function getUserFloodCooldown(userId: number): number {
  return userFloodLimits.get(userId) || 0;
}
