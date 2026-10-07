import postgres from "postgres";
import { DATABASE_URL, DATABASE_URL_2, ARCHIVE_DATABASE_URL, OLD_COCKROACH_DATABASE_URL, BLOCKED_UNREG_USER_IDS, isUnregBlocked } from "../config.js";
import { isGameText } from "../utils/game-filter.js";

export const sql = postgres(DATABASE_URL, {
  ssl: "require",
  // Serverless: each lambda instance holds its OWN pool. 10 conns per instance
  // exhausts Neon's connection limit and slows every query down. Keep it small.
  max: 3,
  idle_timeout: 20,
  connect_timeout: 5,
  prepare: false,
  max_lifetime: 60 * 5,
});

// Pending fire-and-forget DB writes the webhook must await before returning,
// so serverless doesn't freeze the process before they flush.
export const pendingDbWrites = new Set<Promise<unknown>>();
export function trackDbWrite(p: Promise<unknown>) {
  pendingDbWrites.add(p);
  p.finally(() => pendingDbWrites.delete(p)).catch(() => { });
}

let _sql2: any = null;
export function getSql2() {
  if (!_sql2 && DATABASE_URL_2) {
    _sql2 = postgres(DATABASE_URL_2, { ssl: "require", max: 3, idle_timeout: 20, connect_timeout: 15, prepare: false });
  }
  return _sql2;
}

let _sqlArchive: any = null;
export function getSqlArchive() {
  if (!_sqlArchive && ARCHIVE_DATABASE_URL) {
    _sqlArchive = postgres(ARCHIVE_DATABASE_URL, { ssl: "require", max: 3, idle_timeout: 20, connect_timeout: 15, prepare: false });
  }
  return _sqlArchive;
}

let _sqlOldCockroach: any = null;
export function getSqlOldCockroach() {
  if (!_sqlOldCockroach && OLD_COCKROACH_DATABASE_URL) {
    _sqlOldCockroach = postgres(OLD_COCKROACH_DATABASE_URL, { ssl: "require", max: 1, idle_timeout: 10, connect_timeout: 3, prepare: false });
  }
  return _sqlOldCockroach;
}

export function getAllDbs() {
  // New records are written ONLY to the primary DB (no dual-writing or duplication)
  return [sql];
}

export function getAllReadDbs() {
  const dbs = [sql];
  try {
    const s2 = getSql2();
    if (s2) dbs.push(s2);
  } catch { }
  try {
    const arc = getSqlArchive();
    if (arc) dbs.push(arc);
  } catch { }
  return dbs;
}

export async function writeAll<T>(fn: (db: any) => Promise<T>): Promise<T | null> {
  // Direct single write to primary database with safe fallback on error
  try {
    return await fn(sql);
  } catch (err: any) {
    console.error("[DB-WRITE-PRIMARY-ERR]:", err?.message || err);
    try {
      const s2 = getSql2();
      if (s2) return await fn(s2);
    } catch { }
    return null;
  }
}

let hasInitRun = false;
let isMigrating = false;
let hasSchemaChecked = false;

export async function ensureColumns() {
  if (hasSchemaChecked) return;
  hasSchemaChecked = true;
  const dbs = getAllDbs();

  for (const db of dbs) {
    try {
      // FAST PATH: Check if the latest columns exist to skip expensive ALTER TABLE queries
      const [colCheck] = await db`
        SELECT EXISTS (
          SELECT FROM information_schema.columns 
          WHERE table_name = 'afk_status' AND column_name = 'mentions_count'
        ) as exists
      `.catch(() => [{ exists: false }]);

      if (colCheck?.exists) continue; // Skip expensive DDL if schema is up-to-date

      // Ensure performance indexes exist (fast if already exists)
      await db`CREATE INDEX IF NOT EXISTS idx_chat_messages_group_date ON chat_messages(group_id, created_at)`.catch(() => { });
      await db`CREATE INDEX IF NOT EXISTS idx_chat_messages_user_date ON chat_messages(user_id, created_at)`.catch(() => { });
      await db`CREATE INDEX IF NOT EXISTS idx_chat_messages_group_id_desc ON chat_messages(group_id, id DESC)`.catch(() => { });
      await db`CREATE INDEX IF NOT EXISTS idx_chat_messages_group_id_asc ON chat_messages(group_id, id ASC)`.catch(() => { });
      await db`CREATE INDEX IF NOT EXISTS idx_chat_messages_user_id_desc ON chat_messages(user_id, id DESC)`.catch(() => { });
      await db`CREATE INDEX IF NOT EXISTS idx_chat_messages_id_desc ON chat_messages(id DESC)`.catch(() => { });
      await db`CREATE INDEX IF NOT EXISTS idx_generations_user ON generations(user_id, created_at)`.catch(() => { });
      await db`CREATE INDEX IF NOT EXISTS idx_generations_chat ON generations(chat_id, created_at)`.catch(() => { });

      await db`
        CREATE TABLE IF NOT EXISTS saved_quotes (
          id SERIAL PRIMARY KEY,
          group_id BIGINT NOT NULL,
          user_id BIGINT NOT NULL,
          author_name TEXT NOT NULL,
          text TEXT NOT NULL,
          color TEXT,
          created_at TIMESTAMPTZ DEFAULT NOW()
        )
      `.catch(() => { });
      // Ensure bot_sent_messages table exists for /rem
      await db`
        CREATE TABLE IF NOT EXISTS bot_sent_messages (
          chat_id BIGINT NOT NULL,
          message_id BIGINT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT now(),
          PRIMARY KEY (chat_id, message_id)
        )
      `.catch(() => { });
      await db`CREATE INDEX IF NOT EXISTS idx_bot_sent_messages_chat_id ON bot_sent_messages (chat_id, message_id DESC)`.catch(() => { });

      // Engagement tables
      await db`
        CREATE TABLE IF NOT EXISTS message_counts (
          chat_id BIGINT NOT NULL,
          user_id BIGINT NOT NULL,
          username TEXT,
          first_name TEXT,
          count INTEGER DEFAULT 1,
          updated_at TIMESTAMPTZ DEFAULT now(),
          PRIMARY KEY (chat_id, user_id)
        )
      `.catch(() => { });
      await db`CREATE INDEX IF NOT EXISTS idx_message_counts_chat_count ON message_counts(chat_id, count DESC)`.catch(() => { });

      await db`
        CREATE TABLE IF NOT EXISTS group_settings (
          chat_id BIGINT PRIMARY KEY,
          welcome_enabled BOOLEAN DEFAULT TRUE,
          goodbye_enabled BOOLEAN DEFAULT TRUE,
          roulette_mode TEXT DEFAULT 'off',
          chatbot_enabled BOOLEAN DEFAULT FALSE,
          last_proactive_at TIMESTAMPTZ,
          insta_enabled BOOLEAN DEFAULT TRUE,
          lang TEXT DEFAULT 'hi',
          genre_mode BOOLEAN DEFAULT FALSE,
          updated_at TIMESTAMPTZ DEFAULT now()
        )
      `.catch(() => { });
      await db`ALTER TABLE group_settings ADD COLUMN IF NOT EXISTS insta_enabled BOOLEAN DEFAULT TRUE`.catch(() => { });
      await db`ALTER TABLE group_settings ADD COLUMN IF NOT EXISTS lang TEXT DEFAULT 'hi'`.catch(() => { });
      await db`ALTER TABLE group_settings ADD COLUMN IF NOT EXISTS genre_mode BOOLEAN DEFAULT FALSE`.catch(() => { });
      await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS lang TEXT DEFAULT 'hi'`.catch(() => { });
      await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS last_name TEXT`.catch(() => { });
      await db`
        CREATE TABLE IF NOT EXISTS user_name_history (
          id BIGSERIAL PRIMARY KEY,
          telegram_id BIGINT NOT NULL,
          first_name TEXT,
          last_name TEXT,
          username TEXT,
          changed_at TIMESTAMPTZ DEFAULT now()
        )
      `.catch(() => { });
      await db`CREATE INDEX IF NOT EXISTS idx_user_name_history_user_date ON user_name_history(telegram_id, changed_at DESC)`.catch(() => { });

      await db`
        CREATE TABLE IF NOT EXISTS tag_opt_outs (
          chat_id BIGINT NOT NULL,
          user_id BIGINT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT now(),
          PRIMARY KEY (chat_id, user_id)
        )
      `.catch(() => { });

      await db`
        CREATE TABLE IF NOT EXISTS chat_messages (
          id BIGSERIAL PRIMARY KEY,
          group_id BIGINT NOT NULL,
          user_id BIGINT NOT NULL,
          username TEXT,
          first_name TEXT,
          chat_title TEXT,
          message TEXT,
          reply_to TEXT,
          lang_detected TEXT,
          is_from_bot BOOLEAN DEFAULT FALSE,
          created_at TIMESTAMPTZ DEFAULT now()
        )
      `.catch(() => { });

      await db`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS first_name TEXT`.catch(() => { });
      await db`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS chat_title TEXT`.catch(() => { });
      await db`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS is_from_bot BOOLEAN DEFAULT FALSE`.catch(() => { });
      await db`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS sticker_file_id TEXT`.catch(() => { });
      await db`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS photo_file_id TEXT`.catch(() => { });
      await db`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS media_url TEXT`.catch(() => { });
      await db`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS telegram_msg_id BIGINT`.catch(() => { });
      await db`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS reply_to_msg_id BIGINT`.catch(() => { });
      await db`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS reply_to_name TEXT`.catch(() => { });

      // Ensure column data types are BIGINT to avoid integer out of range errors
      await db`ALTER TABLE chat_messages ALTER COLUMN group_id TYPE BIGINT`.catch(() => { });
      await db`ALTER TABLE chat_messages ALTER COLUMN user_id TYPE BIGINT`.catch(() => { });
      await db`ALTER TABLE chat_messages ALTER COLUMN telegram_msg_id TYPE BIGINT`.catch(() => { });
      await db`ALTER TABLE chat_messages ALTER COLUMN reply_to_msg_id TYPE BIGINT`.catch(() => { });

      // Broadcast logs schema upgrades for media and recall/delete support
      await db`ALTER TABLE broadcast_logs ADD COLUMN IF NOT EXISTS message_id BIGINT`.catch(() => { });
      await db`ALTER TABLE broadcast_logs ADD COLUMN IF NOT EXISTS media_type TEXT`.catch(() => { });
      await db`ALTER TABLE broadcast_logs ADD COLUMN IF NOT EXISTS caption TEXT`.catch(() => { });
      await db`CREATE INDEX IF NOT EXISTS idx_broadcast_logs_bid ON broadcast_logs (broadcast_id)`.catch(() => { });

      // One-time cleanup for cricket game number spam & cricket bot memories
      await cleanCricketAndNumberSpamFromDb(db).catch(() => { });

      // Ensure pack_jobs queue table exists
      await initPackQueueTable(db).catch(() => { });

      // Ensure AFK status table and dynamic columns
      await db`
        CREATE TABLE IF NOT EXISTS afk_status (
          telegram_id BIGINT NOT NULL PRIMARY KEY,
          reason TEXT DEFAULT '',
          set_at TIMESTAMPTZ DEFAULT now()
        )
      `.catch(() => { });
      await db`ALTER TABLE afk_status ADD COLUMN IF NOT EXISTS media_file_id TEXT`.catch(() => {});
      await db`ALTER TABLE afk_status ADD COLUMN IF NOT EXISTS media_type TEXT`.catch(() => {});
      await db`ALTER TABLE afk_status ADD COLUMN IF NOT EXISTS username TEXT`.catch(() => {});
      await db`ALTER TABLE afk_status ADD COLUMN IF NOT EXISTS first_name TEXT`.catch(() => {});
      await db`ALTER TABLE afk_status ADD COLUMN IF NOT EXISTS mentions_count INTEGER DEFAULT 0`.catch(() => {});
      await db`ALTER TABLE tag_opt_outs ADD COLUMN IF NOT EXISTS user_id BIGINT`.catch(() => {});
    } catch (err: any) {
      console.error("[DB] ensureColumns error:", err?.message || err);
    }
  }
}

export async function initDB() {
  if (hasInitRun) return;
  if (isMigrating) return;
  hasInitRun = true;
  isMigrating = true;
  const initStart = Date.now();
  const dbs = getAllDbs();

  for (const db of dbs) {
    try {
      const [tableCheck] = await db`
        SELECT to_regclass('public.users') as has_users
      `.catch(() => [{ has_users: null }]);

      console.log(`[DB] Connection check in ${Date.now() - initStart}ms, has_users=${tableCheck?.has_users}`);
      if (!tableCheck?.has_users) {
        console.log("[DB] Initializing full migrations for database...");
        await runFullMigrations(db).catch((err) => console.error("[DB] Full migration error:", err));
      }
    } catch (err) {
      console.error("[DB] DB init check error:", err);
    }
  }

  ensureColumns().catch((err) => console.warn("[DB] Background ensureColumns warning:", err?.message || err));
  isMigrating = false;
}

export async function runFullMigrations(db: any = sql) {
  await db`
    CREATE TABLE IF NOT EXISTS users (
      id BIGSERIAL PRIMARY KEY,
      telegram_id BIGINT UNIQUE NOT NULL,
      username TEXT,
      first_name TEXT,
      last_name TEXT,
      is_active BOOLEAN DEFAULT TRUE,
      last_image_url TEXT,
      last_enhanced_prompt TEXT,
      created_at TIMESTAMPTZ DEFAULT now()
    )
  `;

  await db`
    CREATE TABLE IF NOT EXISTS user_name_history (
      id BIGSERIAL PRIMARY KEY,
      telegram_id BIGINT NOT NULL,
      first_name TEXT,
      last_name TEXT,
      username TEXT,
      changed_at TIMESTAMPTZ DEFAULT now()
    )
  `;
  await db`CREATE INDEX IF NOT EXISTS idx_user_name_history_user_date ON user_name_history(telegram_id, changed_at DESC)`.catch(() => { });

  await db`
    CREATE TABLE IF NOT EXISTS generations (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT REFERENCES users(id),
      chat_id BIGINT NOT NULL,
      prompt TEXT,
      image_url TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT now()
    )
  `;

  await db`
    CREATE TABLE IF NOT EXISTS command_logs (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT REFERENCES users(id),
      chat_id BIGINT NOT NULL,
      command TEXT NOT NULL,
      details TEXT,
      created_at TIMESTAMPTZ DEFAULT now()
    )
  `;

  await db`
    CREATE TABLE IF NOT EXISTS user_chats (
      telegram_id BIGINT NOT NULL,
      chat_id BIGINT NOT NULL,
      PRIMARY KEY (telegram_id, chat_id)
    )
  `;

  await db`
    CREATE TABLE IF NOT EXISTS broadcast_logs (
      id BIGSERIAL PRIMARY KEY,
      broadcast_id TEXT NOT NULL,
      telegram_id BIGINT NOT NULL,
      first_name TEXT,
      username TEXT,
      status TEXT NOT NULL,
      error_reason TEXT,
      created_at TIMESTAMPTZ DEFAULT now()
    )
  `;

  await db`
    CREATE TABLE IF NOT EXISTS afk_status (
      telegram_id BIGINT NOT NULL PRIMARY KEY,
      reason TEXT DEFAULT '',
      set_at TIMESTAMPTZ DEFAULT now()
    )
  `;
  await db`ALTER TABLE afk_status ADD COLUMN IF NOT EXISTS media_file_id TEXT`.catch(() => {});
  await db`ALTER TABLE afk_status ADD COLUMN IF NOT EXISTS media_type TEXT`.catch(() => {});
  await db`ALTER TABLE afk_status ADD COLUMN IF NOT EXISTS username TEXT`.catch(() => {});
  await db`ALTER TABLE afk_status ADD COLUMN IF NOT EXISTS first_name TEXT`.catch(() => {});
  await db`ALTER TABLE afk_status ADD COLUMN IF NOT EXISTS mentions_count INTEGER DEFAULT 0`.catch(() => {});

  await db`
    CREATE TABLE IF NOT EXISTS bot_state (
      id BIGINT PRIMARY KEY DEFAULT 1,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      updated_at TIMESTAMPTZ DEFAULT now(),
      CONSTRAINT single_row CHECK (id = 1)
    )
  `;

  await db`
    CREATE TABLE IF NOT EXISTS meme_sessions (
      user_id BIGINT PRIMARY KEY,
      chat_id BIGINT NOT NULL,
      sticker_msg_id BIGINT NOT NULL,
      control_msg_id BIGINT,
      image_base64 TEXT NOT NULL,
      is_video BOOLEAN DEFAULT FALSE,
      top_text TEXT DEFAULT '',
      bottom_text TEXT DEFAULT '',
      options_json JSONB DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ DEFAULT now()
    )
  `;
  await db`
    CREATE TABLE IF NOT EXISTS support_tickets (
      id SERIAL PRIMARY KEY,
      ticket_code TEXT UNIQUE NOT NULL,
      user_id BIGINT NOT NULL,
      user_name TEXT,
      username TEXT,
      chat_id BIGINT,
      chat_title TEXT,
      issue_text TEXT NOT NULL,
      status TEXT DEFAULT 'OPEN',
      admin_reply TEXT,
      created_at TIMESTAMPTZ DEFAULT now()
    )
  `;

  await db`
    CREATE TABLE IF NOT EXISTS group_warns (
      chat_id BIGINT NOT NULL,
      user_id BIGINT NOT NULL,
      user_name TEXT,
      warn_count INT DEFAULT 0,
      reasons TEXT[] DEFAULT '{}',
      updated_at TIMESTAMPTZ DEFAULT now(),
      PRIMARY KEY (chat_id, user_id)
    )
  `;

  await db`
    CREATE TABLE IF NOT EXISTS group_notes (
      chat_id BIGINT NOT NULL,
      note_name TEXT NOT NULL,
      note_text TEXT NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT now(),
      PRIMARY KEY (chat_id, note_name)
    )
  `;

  await db`
    CREATE TABLE IF NOT EXISTS group_rules (
      chat_id BIGINT PRIMARY KEY,
      rules_text TEXT NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT now()
    )
  `;

  await db`
    CREATE TABLE IF NOT EXISTS group_locks (
      chat_id BIGINT PRIMARY KEY,
      locked_types TEXT[] DEFAULT '{}',
      updated_at TIMESTAMPTZ DEFAULT now()
    )
  `;

  await db`
    CREATE TABLE IF NOT EXISTS group_ai_moderation (
      chat_id BIGINT PRIMARY KEY,
      ai_mode TEXT DEFAULT 'chill',
      sensitivity INT DEFAULT 3,
      tox_enabled BOOLEAN DEFAULT TRUE,
      vision_enabled BOOLEAN DEFAULT TRUE,
      scam_enabled BOOLEAN DEFAULT TRUE,
      antiraid_enabled BOOLEAN DEFAULT TRUE,
      appeals_enabled BOOLEAN DEFAULT TRUE,
      trust_enabled BOOLEAN DEFAULT TRUE,
      pacifier_enabled BOOLEAN DEFAULT TRUE,
      natural_rules TEXT DEFAULT '',
      slow_mode_seconds INT DEFAULT 0,
      flood_protection_enabled BOOLEAN DEFAULT FALSE,
      flood_threshold INT DEFAULT 5,
      mass_delete_protection BOOLEAN DEFAULT FALSE,
      mass_invite_protection BOOLEAN DEFAULT FALSE,
      link_scanner_enabled BOOLEAN DEFAULT FALSE,
      link_whitelist TEXT[] DEFAULT '{}',
      updated_at TIMESTAMPTZ DEFAULT now()
    )
  `;

  await db`ALTER TABLE group_ai_moderation ADD COLUMN IF NOT EXISTS slow_mode_seconds INT DEFAULT 0`.catch(() => { });
  await db`ALTER TABLE group_ai_moderation ADD COLUMN IF NOT EXISTS flood_protection_enabled BOOLEAN DEFAULT FALSE`.catch(() => { });
  await db`ALTER TABLE group_ai_moderation ADD COLUMN IF NOT EXISTS flood_threshold INT DEFAULT 5`.catch(() => { });
  await db`ALTER TABLE group_ai_moderation ADD COLUMN IF NOT EXISTS mass_delete_protection BOOLEAN DEFAULT FALSE`.catch(() => { });
  await db`ALTER TABLE group_ai_moderation ADD COLUMN IF NOT EXISTS mass_invite_protection BOOLEAN DEFAULT FALSE`.catch(() => { });
  await db`ALTER TABLE group_ai_moderation ADD COLUMN IF NOT EXISTS link_scanner_enabled BOOLEAN DEFAULT FALSE`.catch(() => { });
  await db`ALTER TABLE group_ai_moderation ADD COLUMN IF NOT EXISTS link_whitelist TEXT[] DEFAULT '{}'`.catch(() => { });

  await db`
    CREATE TABLE IF NOT EXISTS ai_user_trust (
      chat_id BIGINT NOT NULL,
      user_id BIGINT NOT NULL,
      trust_score INT DEFAULT 50,
      total_messages INT DEFAULT 0,
      warnings_received INT DEFAULT 0,
      appeals_won INT DEFAULT 0,
      updated_at TIMESTAMPTZ DEFAULT now(),
      PRIMARY KEY (chat_id, user_id)
    )
  `;

  await db`
    CREATE TABLE IF NOT EXISTS ai_mod_logs (
      id SERIAL PRIMARY KEY,
      chat_id BIGINT NOT NULL,
      user_id BIGINT NOT NULL,
      user_name TEXT,
      flagged_type TEXT NOT NULL,
      action_taken TEXT NOT NULL,
      reason TEXT NOT NULL,
      appealed BOOLEAN DEFAULT FALSE,
      appeal_result TEXT,
      created_at TIMESTAMPTZ DEFAULT now()
    )
  `;

  await db`
    INSERT INTO bot_state (id, is_active)
    VALUES (1, TRUE)
    ON CONFLICT (id) DO NOTHING
  `.catch(() => { });

  // Couple table — stores current couple with user data
  await db`
    CREATE TABLE IF NOT EXISTS daily_couple_log (
      chat_id BIGINT PRIMARY KEY,
      sent_at TIMESTAMPTZ DEFAULT now(),
      user1_id BIGINT,
      user1_name TEXT,
      user2_id BIGINT,
      user2_name TEXT
    )
  `;
  // Migration: add columns if table existed with old schema
  await db`ALTER TABLE daily_couple_log ADD COLUMN IF NOT EXISTS user1_id BIGINT`.catch(() => { });
  await db`ALTER TABLE daily_couple_log ADD COLUMN IF NOT EXISTS user1_name TEXT`.catch(() => { });
  await db`ALTER TABLE daily_couple_log ADD COLUMN IF NOT EXISTS user2_id BIGINT`.catch(() => { });
  await db`ALTER TABLE daily_couple_log ADD COLUMN IF NOT EXISTS user2_name TEXT`.catch(() => { });
  await db`ALTER TABLE daily_couple_log DROP COLUMN IF EXISTS sent_date`.catch(() => { });

  // Init engagement tables
  await initMessageCountTable(db);
  await initGroupSettingsTable(db);
  await initBotSentMessagesTable(db);
  await initMoodAndThreadTables(db);
  await initMemoryAndGenreTables(db);
  await initPackQueueTable(db);

  await db`
    CREATE TABLE IF NOT EXISTS group_metadata (
      chat_id BIGINT PRIMARY KEY,
      title TEXT,
      members_count INTEGER DEFAULT 0,
      admin_name TEXT,
      admin_username TEXT,
      invite_link TEXT,
      last_updated TIMESTAMPTZ DEFAULT now()
    )
  `;

  await db`
    CREATE TABLE IF NOT EXISTS group_events (
      id BIGSERIAL PRIMARY KEY,
      chat_id BIGINT,
      chat_title TEXT,
      event_type TEXT NOT NULL,
      user_id BIGINT,
      user_name TEXT,
      username TEXT,
      actor_name TEXT,
      created_at TIMESTAMPTZ DEFAULT now()
    )
  `;
  await db`CREATE INDEX IF NOT EXISTS idx_group_events_chat ON group_events (chat_id, created_at DESC)`.catch(() => { });
  await db`CREATE INDEX IF NOT EXISTS idx_group_events_type ON group_events (event_type, created_at DESC)`.catch(() => { });


  await db`
    CREATE TABLE IF NOT EXISTS bot_group_memory (
      chat_id BIGINT PRIMARY KEY,
      memory TEXT DEFAULT '',
      updated_at TIMESTAMPTZ DEFAULT now()
    )
  `;

  await db`
    CREATE TABLE IF NOT EXISTS chat_messages (
      id BIGSERIAL PRIMARY KEY,
      group_id BIGINT NOT NULL,
      user_id BIGINT NOT NULL,
      username TEXT,
      first_name TEXT,
      chat_title TEXT,
      message TEXT,
      reply_to TEXT,
      lang_detected TEXT,
      is_from_bot BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT now()
    )
  `;
  await db`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS first_name TEXT`.catch(() => { });
  await db`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS chat_title TEXT`.catch(() => { });
  await db`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS is_from_bot BOOLEAN DEFAULT FALSE`.catch(() => { });
  await db`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS sticker_file_id TEXT`.catch(() => { });
  await db`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS photo_file_id TEXT`.catch(() => { });
  await db`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS media_url TEXT`.catch(() => { });
  await db`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS telegram_msg_id BIGINT`.catch(() => { });
  await db`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS reply_to_msg_id BIGINT`.catch(() => { });
  await db`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS reply_to_name TEXT`.catch(() => { });
  await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT`.catch(() => { });

  await db`
    CREATE TABLE IF NOT EXISTS user_style (
      user_id BIGINT NOT NULL,
      group_id BIGINT NOT NULL,
      tone TEXT,
      common_slang TEXT[],
      emoji_pattern TEXT[],
      formality_score FLOAT,
      topics_of_interest TEXT[],
      last_updated TIMESTAMPTZ,
      PRIMARY KEY (user_id, group_id)
    )
  `;

  await db`
    CREATE TABLE IF NOT EXISTS group_style (
      group_id BIGINT PRIMARY KEY,
      overall_tone TEXT,
      trending_slang TEXT[],
      active_hours TEXT,
      meme_references TEXT[],
      last_updated TIMESTAMPTZ
    )
  `;

  await db`
    CREATE TABLE IF NOT EXISTS processed_updates (
      update_id BIGINT PRIMARY KEY,
      created_at TIMESTAMPTZ DEFAULT now()
    )
  `;

  await db`
    CREATE TABLE IF NOT EXISTS extracted_links (
      id BIGSERIAL PRIMARY KEY,
      group_id BIGINT NOT NULL,
      url TEXT NOT NULL,
      sender TEXT,
      created_at TIMESTAMPTZ DEFAULT now()
    )
  `;

  await db`
    CREATE INDEX IF NOT EXISTS idx_chat_messages_group_date ON chat_messages(group_id, created_at)
  `.catch(() => { });
  await db`
    CREATE INDEX IF NOT EXISTS idx_chat_messages_user_date ON chat_messages(user_id, created_at)
  `.catch(() => { });
  await db`
    CREATE INDEX IF NOT EXISTS idx_generations_user ON generations(user_id, created_at)
  `.catch(() => { });
  await db`
    CREATE INDEX IF NOT EXISTS idx_generations_chat ON generations(chat_id, created_at)
  `.catch(() => { });

  console.log("[DB] Database full migrations completed successfully");
}

// ═══════════════════════════════════════
//  MESSAGE COUNTER — Leaderboard
// ═══════════════════════════════════════
export async function initMessageCountTable(db: any = sql) {
  await db`
    CREATE TABLE IF NOT EXISTS message_counts (
      id BIGSERIAL PRIMARY KEY,
      telegram_id BIGINT NOT NULL,
      chat_id BIGINT NOT NULL,
      username TEXT,
      first_name TEXT,
      daily_count INTEGER DEFAULT 1,
      total_count INTEGER DEFAULT 1,
      count_date TEXT NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT now(),
      UNIQUE(telegram_id, chat_id, count_date)
    )
  `.catch(() => { });
  await db`
    CREATE INDEX IF NOT EXISTS idx_message_counts_chat_date
    ON message_counts (chat_id, count_date)
  `.catch(() => { });
}

export async function incrementMessageCount(
  telegramId: number,
  chatId: number,
  username?: string,
  firstName?: string
) {
  const today = new Date().toISOString().slice(0, 10);
  await writeAll(async (db) => {
    await db`
      INSERT INTO message_counts (telegram_id, chat_id, username, first_name, daily_count, total_count, count_date)
      VALUES (${telegramId}, ${chatId}, ${username ?? null}, ${firstName ?? null}, 1, 1, ${today})
      ON CONFLICT (telegram_id, chat_id, count_date) DO UPDATE SET
        daily_count = message_counts.daily_count + 1,
        total_count = message_counts.total_count + 1,
        username = COALESCE(${username ?? null}, message_counts.username),
        first_name = COALESCE(${firstName ?? null}, message_counts.first_name),
        updated_at = now()
    `;
  });
}

export async function getLeaderboard(chatId: number, date: string, limit = 10) {
  for (const db of getAllReadDbs()) {
    try {
      const rows = await db`
        SELECT telegram_id, username, first_name, daily_count, total_count
        FROM message_counts
        WHERE chat_id = ${chatId} AND count_date = ${date}
        ORDER BY daily_count DESC
        LIMIT ${limit}
      `;
      if (rows && rows.length > 0) return rows;
    } catch { }
  }
  return [];
}

export async function getUserMessageCount(telegramId: number, chatId: number, date: string) {
  for (const db of getAllReadDbs()) {
    try {
      const [row] = await db`
        SELECT daily_count, total_count
        FROM message_counts
        WHERE telegram_id = ${telegramId} AND chat_id = ${chatId} AND count_date = ${date}
      `;
      if (row) return row;
    } catch { }
  }
  return { daily_count: 0, total_count: 0 };
}

export async function resetDailyCounts() {
  const today = new Date().toISOString().slice(0, 10);
  await writeAll(async (db) => {
    // Delete old entries older than 7 days to keep DB clean
    await db`DELETE FROM message_counts WHERE count_date < (${today}::date - INTERVAL '7 days')::text`.catch(() => { });
    // Clean bot response logs older than 30 days
    await db`DELETE FROM bot_response_log WHERE created_at < now() - INTERVAL '30 days'`.catch(() => { });
    // Fade out stale memories not reinforced in 90 days
    await db`UPDATE user_memory SET is_active = FALSE WHERE last_reinforced < now() - INTERVAL '90 days' AND is_active = TRUE`.catch(() => { });
    await db`UPDATE group_memory SET is_active = FALSE WHERE last_reinforced < now() - INTERVAL '90 days' AND is_active = TRUE`.catch(() => { });
  });
}

// ═══════════════════════════════════════
//  GROUP SETTINGS — Welcome, Roulette
// ═══════════════════════════════════════
export async function initGroupSettingsTable(db: any = sql) {
  await db`
    CREATE TABLE IF NOT EXISTS group_settings (
      chat_id BIGINT PRIMARY KEY,
      welcome_enabled BOOLEAN DEFAULT TRUE,
      goodbye_enabled BOOLEAN DEFAULT TRUE,
      roulette_mode TEXT DEFAULT 'off',
      chatbot_enabled BOOLEAN DEFAULT FALSE,
      genre_mode BOOLEAN DEFAULT FALSE,
      updated_at TIMESTAMPTZ DEFAULT now()
    )
  `.catch(() => { });
  // Migration: add chatbot_enabled if table existed without it
  await db`ALTER TABLE group_settings ADD COLUMN IF NOT EXISTS chatbot_enabled BOOLEAN DEFAULT FALSE`.catch(() => { });
  await db`ALTER TABLE group_settings ADD COLUMN IF NOT EXISTS last_proactive_at TIMESTAMPTZ DEFAULT NULL`.catch(() => { });
  await db`ALTER TABLE group_settings ADD COLUMN IF NOT EXISTS genre_mode BOOLEAN DEFAULT FALSE`.catch(() => { });
  await db`ALTER TABLE group_settings ADD COLUMN IF NOT EXISTS insta_enabled BOOLEAN DEFAULT TRUE`.catch(() => { });
  await db`ALTER TABLE group_settings ADD COLUMN IF NOT EXISTS lang TEXT DEFAULT 'hi'`.catch(() => { });
}

const groupSettingsCache = new Map<number, { data: any; expiresAt: number }>();
const SETTINGS_CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes TTL

export async function getGroupSettings(chatId: number) {
  const now = Date.now();
  const cached = groupSettingsCache.get(chatId);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  for (const db of getAllReadDbs()) {
    try {
      const [row] = await db`
        SELECT chat_id, welcome_enabled, goodbye_enabled, roulette_mode, chatbot_enabled, last_proactive_at, insta_enabled, lang 
        FROM group_settings 
        WHERE chat_id = ${chatId}
      `;
      if (row) {
        groupSettingsCache.set(chatId, { data: row, expiresAt: now + SETTINGS_CACHE_TTL_MS });
        return row;
      }
    } catch { }
  }

  const defaultSettings = cached?.data || {
    chat_id: chatId,
    welcome_enabled: true,
    goodbye_enabled: true,
    roulette_mode: "off",
    chatbot_enabled: false,
    last_proactive_at: null,
    insta_enabled: true,
    lang: "hi"
  };

  writeAll(async (db) => {
    await db`
      INSERT INTO group_settings (chat_id) VALUES (${chatId})
      ON CONFLICT (chat_id) DO NOTHING
    `;
  }).catch(() => { });

  groupSettingsCache.set(chatId, { data: defaultSettings, expiresAt: now + SETTINGS_CACHE_TTL_MS });
  return defaultSettings;
}

export async function setGroupSetting(chatId: number, key: string, value: string | boolean) {
  const cached = groupSettingsCache.get(chatId);
  if (cached?.data) {
    cached.data[key] = value;
    cached.expiresAt = Date.now() + SETTINGS_CACHE_TTL_MS;
  } else {
    groupSettingsCache.set(chatId, {
      data: { chat_id: chatId, [key]: value },
      expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS,
    });
  }
  await writeAll(async (db) => {
    await db`
      INSERT INTO group_settings (chat_id, ${db(key)})
      VALUES (${chatId}, ${value})
      ON CONFLICT (chat_id) DO UPDATE SET ${db(key)} = ${value}, updated_at = now()
    `;
  });
}

const userLangCache = new Map<number, { lang: string; ts: number }>();
const USER_LANG_CACHE_TTL = 5 * 60 * 1000;

export async function getUserLang(telegramId: number): Promise<string> {
  const cached = userLangCache.get(telegramId);
  if (cached && Date.now() - cached.ts < USER_LANG_CACHE_TTL) return cached.lang;

  for (const db of getAllReadDbs()) {
    try {
      const [row] = await db`SELECT lang FROM users WHERE telegram_id = ${telegramId}`;
      if (row?.lang) {
        userLangCache.set(telegramId, { lang: row.lang, ts: Date.now() });
        return row.lang;
      }
    } catch { }
  }
  return "hi";
}

export async function setUserLang(telegramId: number, lang: string) {
  userLangCache.set(telegramId, { lang, ts: Date.now() });
  userCache.delete(telegramId);
  await writeAll(async (db) => {
    await db`
      INSERT INTO users (telegram_id, lang)
      VALUES (${telegramId}, ${lang})
      ON CONFLICT (telegram_id) DO UPDATE SET lang = ${lang}
    `;
  });
}

// ═══════════════════════════════════════
//  COUPLE — 20-hour cycle with timer
// ═══════════════════════════════════════
export async function getCurrentCouple(chatId: number) {
  for (const db of getAllReadDbs()) {
    try {
      const [row] = await db`
        SELECT user1_id, user1_name, user2_id, user2_name, sent_at
        FROM daily_couple_log WHERE chat_id = ${chatId}
      `;
      if (!row) return null;
      const sentAt = new Date(row.sent_at).getTime();
      const COUPLE_CYCLE_MS = 20 * 60 * 60 * 1000; // 20 hours
      const elapsed = Date.now() - sentAt;
      const remainingMs = COUPLE_CYCLE_MS - elapsed;
      if (remainingMs <= 0) return null; // expired
      return {
        user1Id: Number(row.user1_id),
        user1Name: row.user1_name,
        user2Id: Number(row.user2_id),
        user2Name: row.user2_name,
        sentAt,
        remainingMs,
        hoursLeft: Math.floor(remainingMs / (1000 * 60 * 60)),
        minutesLeft: Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60)),
      };
    } catch { }
  }
  return null;
}

export async function saveCouple(
  chatId: number,
  u1: { userId: number; name: string },
  u2: { userId: number; name: string }
) {
  await writeAll(async (db) => {
    await db`
      INSERT INTO daily_couple_log (chat_id, sent_at, user1_id, user1_name, user2_id, user2_name)
      VALUES (${chatId}, now(), ${u1.userId}, ${u1.name}, ${u2.userId}, ${u2.name})
      ON CONFLICT (chat_id) DO UPDATE SET
        sent_at = now(),
        user1_id = ${u1.userId}, user1_name = ${u1.name},
        user2_id = ${u2.userId}, user2_name = ${u2.name}
    `;
  });
}

const userSeenCache = new Map<number, { key: string; ts: number }>();
const userCache = new Map<number, { user: any; ts: number }>();
const USER_CACHE_TTL = 300_000; // 5 mins

export async function upsertUser(telegramId: number, username?: string, firstName?: string, lastName?: string) {
  const cleanUsername = username ? username.replace(/^@/, "") : undefined;
  const cacheKey = `${cleanUsername || ""}:${firstName || ""}:${lastName || ""}`;
  const seen = userSeenCache.get(telegramId);
  if (seen && seen.key === cacheKey && Date.now() - seen.ts < USER_CACHE_TTL) {
    return userCache.get(telegramId)?.user || null;
  }

  const user = await writeAll(async (db) => {
    const [u] = await db`
      INSERT INTO users (telegram_id, username, first_name, last_name)
      VALUES (${telegramId}, ${cleanUsername ?? null}, ${firstName ?? null}, ${lastName ?? null})
      ON CONFLICT (telegram_id) DO UPDATE SET
        username = COALESCE(${cleanUsername ?? null}, users.username),
        first_name = COALESCE(${firstName ?? null}, users.first_name),
        last_name = COALESCE(${lastName ?? null}, users.last_name)
      RETURNING *
    `;
    return u;
  });

  userSeenCache.set(telegramId, { key: cacheKey, ts: Date.now() });
  if (user) userCache.set(telegramId, { user, ts: Date.now() });

  // Record name change to history
  await recordNameHistoryIfChanged(telegramId, firstName, lastName, cleanUsername).catch(() => {});

  return user;
}

export interface UserNameHistoryEntry {
  id: number;
  telegram_id: number;
  first_name: string | null;
  last_name: string | null;
  username: string | null;
  changed_at: Date;
}

export async function recordNameHistoryIfChanged(
  telegramId: number,
  firstName?: string,
  lastName?: string,
  username?: string
) {
  try {
    const currentFirst = firstName || null;
    const currentLast = lastName || null;
    const currentUsername = username ? username.replace(/^@/, "") : null;

    let latest: UserNameHistoryEntry | null = null;
    for (const db of getAllReadDbs()) {
      try {
        const [row] = await db`
          SELECT id, telegram_id, first_name, last_name, username, changed_at
          FROM user_name_history
          WHERE telegram_id = ${telegramId}
          ORDER BY id DESC
          LIMIT 1
        `;
        if (row) {
          latest = row as unknown as UserNameHistoryEntry;
          break;
        }
      } catch { }
    }

    if (
      !latest ||
      latest.first_name !== currentFirst ||
      latest.last_name !== currentLast ||
      latest.username !== currentUsername
    ) {
      await writeAll(async (db) => {
        await db`
          INSERT INTO user_name_history (telegram_id, first_name, last_name, username)
          VALUES (${telegramId}, ${currentFirst}, ${currentLast}, ${currentUsername})
        `;
        return true;
      });
    }
  } catch (err) {
    console.error("[SangMata] Failed to record name history:", err);
  }
}

export async function getUserNameHistory(telegramId: number): Promise<UserNameHistoryEntry[]> {
  for (const db of getAllReadDbs()) {
    try {
      const rows = await db`
        SELECT id, telegram_id, first_name, last_name, username, changed_at
        FROM user_name_history
        WHERE telegram_id = ${telegramId}
        ORDER BY id ASC
      `;
      if (rows && rows.length > 0) return rows as unknown as UserNameHistoryEntry[];
    } catch { }
  }
  return [];
}

export async function getUser(telegramId: number) {
  const cached = userCache.get(telegramId);
  if (cached && Date.now() - cached.ts < USER_CACHE_TTL) {
    return cached.user;
  }

  for (const db of getAllReadDbs()) {
    try {
      const [user] = await db`
        SELECT id, telegram_id, username, first_name, last_name, is_active, last_image_url, last_enhanced_prompt, created_at 
        FROM users 
        WHERE telegram_id = ${telegramId}
      `;
      if (user) {
        userCache.set(telegramId, { user, ts: Date.now() });
        return user;
      }
    } catch { }
  }
  return null;
}

export async function getUserByUsername(username: string) {
  const cleaned = username.replace(/^@/, "").toLowerCase();
  for (const db of getAllReadDbs()) {
    try {
      const [user] = await db`
        SELECT id, telegram_id, username, first_name, last_name, is_active, last_image_url, last_enhanced_prompt, created_at 
        FROM users 
        WHERE LOWER(username) = ${cleaned} 
        LIMIT 1
      `;
      if (user) return user;
    } catch { }
  }
  return null;
}

export async function setActive(telegramId: number, active: boolean) {
  await writeAll(async (db) => {
    await db`UPDATE users SET is_active = ${active} WHERE telegram_id = ${telegramId}`;
  });
}

export async function setLastImage(telegramId: number, imageUrl: string) {
  await writeAll(async (db) => {
    await db`UPDATE users SET last_image_url = ${imageUrl} WHERE telegram_id = ${telegramId}`;
  });
}

export async function setLastEnhancedPrompt(telegramId: number, prompt: string) {
  await writeAll(async (db) => {
    await db`UPDATE users SET last_enhanced_prompt = ${prompt} WHERE telegram_id = ${telegramId}`;
  });
}

export async function saveGeneration(userId: number, chatId: number, prompt: string, imageUrl: string) {
  await writeAll(async (db) => {
    await db`
      INSERT INTO generations (user_id, chat_id, prompt, image_url)
      VALUES (${userId}, ${chatId}, ${prompt}, ${imageUrl})
    `;
  });
}

export async function saveCommandLog(userId: number, chatId: number, command: string, details: string) {
  await writeAll(async (db) => {
    await db`
      INSERT INTO command_logs (user_id, chat_id, command, details)
      VALUES (${userId}, ${chatId}, ${command}, ${details})
    `;
  });
}

export async function getAllUsers() {
  return await sql`
    SELECT DISTINCT ON (telegram_id) telegram_id, first_name, username 
    FROM users 
    WHERE is_active = true AND telegram_id > 0
    ORDER BY telegram_id, id DESC
  `;
}

export async function getUserStats() {
  const [stats] = await sql`
    SELECT 
      (SELECT COUNT(*)::integer FROM users) as total_users,
      (SELECT COUNT(*)::integer FROM users WHERE is_active = true) as active_users,
      (SELECT COUNT(*)::integer FROM generations) as total_generations,
      (SELECT COUNT(*)::integer FROM command_logs) as total_commands
  `;
  return stats;
}

export async function recordUserChat(telegramId: number, chatId: number) {
  try {
    await sql`
      INSERT INTO user_chats (telegram_id, chat_id)
      VALUES (${telegramId}, ${chatId})
      ON CONFLICT (telegram_id, chat_id) DO NOTHING
    `;
  } catch (err) {
    console.error("[Db] recordUserChat error:", err);
  }
}

export async function getChatMembers(chatId: number) {
  try {
    const rows = await sql`
      SELECT id_val AS telegram_id, fn AS first_name, un AS username, priority FROM (
        SELECT u.telegram_id AS id_val, u.first_name AS fn, u.username AS un, 1 AS priority
        FROM user_chats uc
        JOIN users u ON u.telegram_id = uc.telegram_id
        WHERE uc.chat_id = ${chatId} AND u.telegram_id > 0
        UNION ALL
        SELECT cm.user_id AS id_val, cm.first_name AS fn, cm.username AS un, 2 AS priority
        FROM chat_messages cm
        WHERE cm.group_id = ${chatId} AND cm.user_id IS NOT NULL AND cm.user_id > 0 AND cm.is_from_bot = FALSE
      ) combined
      ORDER BY id_val, priority ASC
    `;

    const memberMap = new Map<number, { userId: number; name: string; username?: string }>();
    for (const r of rows) {
      const uid = Number(r.telegram_id);
      if (!uid || uid <= 0 || uid === 777000 || uid === 1087968824) continue;
      if (!memberMap.has(uid)) {
        memberMap.set(uid, {
          userId: uid,
          name: r.first_name || r.username || "Member",
          username: r.username || undefined,
        });
      }
    }
    return Array.from(memberMap.values());
  } catch (err) {
    console.error("[DB] Error getting chat members:", err);
    return [];
  }
}

export async function initTagOptOutTable() {
  await sql`
    CREATE TABLE IF NOT EXISTS tag_opt_outs (
      chat_id BIGINT NOT NULL,
      user_id BIGINT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT now(),
      PRIMARY KEY (chat_id, user_id)
    )
  `.catch(() => { });

  if (BLOCKED_UNREG_USER_IDS.length > 0) {
    await sql`
      DELETE FROM tag_opt_outs
      WHERE user_id = ANY(${BLOCKED_UNREG_USER_IDS})
    `.catch(() => { });
  }
}

export async function optOutUserFromTag(chatId: number, userId: number): Promise<boolean> {
  if (isUnregBlocked(userId)) {
    return false;
  }
  try {
    await initTagOptOutTable();
    await sql`
      INSERT INTO tag_opt_outs (chat_id, user_id)
      VALUES (${chatId}, ${userId})
      ON CONFLICT (chat_id, user_id) DO NOTHING
    `;
    return true;
  } catch (err) {
    console.error("[DB] optOutUserFromTag error:", err);
    return false;
  }
}

export async function optInUserToTag(chatId: number, userId: number): Promise<boolean> {
  try {
    await initTagOptOutTable();
    await sql`
      DELETE FROM tag_opt_outs
      WHERE chat_id = ${chatId} AND user_id = ${userId}
    `;
    return true;
  } catch (err) {
    console.error("[DB] optInUserToTag error:", err);
    return false;
  }
}

export async function isUserOptedOutFromTag(chatId: number, userId: number): Promise<boolean> {
  try {
    await initTagOptOutTable();
    const [row] = await sql`
      SELECT 1 FROM tag_opt_outs
      WHERE chat_id = ${chatId} AND user_id = ${userId}
    `;
    return !!row;
  } catch {
    return false;
  }
}

export async function getTaggedMembers(chatId: number) {
  try {
    await initTagOptOutTable();
    const allMembers = await getChatMembers(chatId);
    const optedOutRows = await sql`
      SELECT user_id FROM tag_opt_outs WHERE chat_id = ${chatId}
    `;
    const optedOutSet = new Set(optedOutRows.map((r: any) => Number(r.user_id)));

    const uniqueMap = new Map<number, { userId: number; name: string; username?: string }>();
    for (const m of allMembers) {
      if (m.userId && !optedOutSet.has(m.userId) && !uniqueMap.has(m.userId)) {
        uniqueMap.set(m.userId, m);
      }
    }
    return Array.from(uniqueMap.values());
  } catch (err) {
    console.error("[DB] Error getting tagged members:", err);
    return await getChatMembers(chatId);
  }
}

export async function initTagAllDisabledTable() {
  await sql`
    CREATE TABLE IF NOT EXISTS tagall_disabled_chats (
      chat_id BIGINT PRIMARY KEY,
      disabled_by BIGINT,
      disabled_at TIMESTAMPTZ DEFAULT now()
    )
  `.catch(() => { });
}

const tagAllDisabledCache = new Map<number, { disabled: boolean; expires: number }>();

export async function isTagAllDisabled(chatId: number): Promise<boolean> {
  const cached = tagAllDisabledCache.get(chatId);
  const now = Date.now();
  if (cached && cached.expires > now) {
    return cached.disabled;
  }
  try {
    await initTagAllDisabledTable();
    const [row] = await sql`
      SELECT 1 FROM tagall_disabled_chats
      WHERE chat_id = ${chatId}
    `;
    const disabled = !!row;
    tagAllDisabledCache.set(chatId, { disabled, expires: now + 30_000 });
    return disabled;
  } catch (err) {
    console.error("[DB] isTagAllDisabled error:", err);
    return false;
  }
}

export async function setTagAllDisabled(chatId: number, disabled: boolean, userId?: number): Promise<boolean> {
  try {
    await initTagAllDisabledTable();
    if (disabled) {
      await sql`
        INSERT INTO tagall_disabled_chats (chat_id, disabled_by, disabled_at)
        VALUES (${chatId}, ${userId ?? null}, now())
        ON CONFLICT (chat_id) DO UPDATE SET disabled_by = ${userId ?? null}, disabled_at = now()
      `;
    } else {
      await sql`
        DELETE FROM tagall_disabled_chats
        WHERE chat_id = ${chatId}
      `;
    }
    tagAllDisabledCache.set(chatId, { disabled, expires: Date.now() + 60_000 });
    return true;
  } catch (err) {
    console.error("[DB] setTagAllDisabled error:", err);
    return false;
  }
}

export async function toggleTagAllDisabled(chatId: number, userId?: number): Promise<boolean> {
  const currentlyDisabled = await isTagAllDisabled(chatId);
  const newState = !currentlyDisabled;
  await setTagAllDisabled(chatId, newState, userId);
  return newState;
}

export async function fetchChatHistoryFromDb(chatId: number, count = 150) {
  try {
    const rows = await sql`
      SELECT user_id, first_name, username, message, telegram_msg_id, reply_to, reply_to_msg_id, reply_to_name, created_at
      FROM chat_messages
      WHERE group_id = ${chatId} AND is_from_bot = FALSE AND message IS NOT NULL AND message != ''
      ORDER BY id DESC
      LIMIT ${count}
    `;
    return rows.reverse().map((r: any) => ({
      name: r.first_name || r.username || "Member",
      text: r.message,
      userId: Number(r.user_id),
      username: r.username || undefined,
      timestamp: new Date(r.created_at).getTime(),
      messageId: r.telegram_msg_id ? Number(r.telegram_msg_id) : 0,
      replyToMsgId: r.reply_to_msg_id ? Number(r.reply_to_msg_id) : undefined,
      replyToName: r.reply_to_name || undefined,
      replyToText: r.reply_to || undefined,
    }));
  } catch (err) {
    console.error("[DB] Error fetching chat history:", err);
    return [];
  }
}

/**
 * A user's own message history in a group, junk-filtered in SQL —
 * no commands, no "[Sticker]/[Photo]" markers, no bot lines.
 * Oldest-first, so prompts read chronologically.
 */
export async function getUserMessagesFromDb(chatId: number, userId: number, limit = 100): Promise<string[]> {
  const collected: string[] = [];
  const seen = new Set<string>();

  for (const db of getAllReadDbs()) {
    try {
      const rows = await db`
        SELECT message FROM chat_messages
        WHERE group_id = ${chatId} AND user_id = ${userId} AND is_from_bot = FALSE
          AND message IS NOT NULL AND message != ''
          AND message NOT LIKE '/%' AND message NOT LIKE '[%'
        ORDER BY id DESC
        LIMIT ${limit}
      `;
      for (const r of rows) {
        const msg = String(r.message || "").trim();
        if (msg && !seen.has(msg)) {
          seen.add(msg);
          collected.push(msg);
        }
        if (collected.length >= limit) break;
      }
      if (collected.length >= limit) break;
    } catch { }
  }
  return collected.reverse();
}

/** One message row by its Telegram message id — used to recover reply context. */
export async function getMessageByTgId(groupId: number, telegramMsgId: number) {
  for (const db of getAllReadDbs()) {
    try {
      const rows = await db`
        SELECT user_id, first_name, username, message, reply_to, reply_to_msg_id, reply_to_name
        FROM chat_messages
        WHERE group_id = ${groupId} AND telegram_msg_id = ${telegramMsgId} AND is_from_bot = FALSE
        ORDER BY id DESC
        LIMIT 1
      `;
      if (rows.length > 0) {
        const r: any = rows[0];
        return {
          userId: Number(r.user_id),
          name: r.first_name || r.username || "Member",
          text: r.message as string,
          replyToMsgId: r.reply_to_msg_id ? Number(r.reply_to_msg_id) : undefined,
          replyToName: (r.reply_to_name as string) || undefined,
          replyToText: (r.reply_to as string) || undefined,
        };
      }
    } catch { }
  }
  return null;
}


export async function getUserChats(telegramId: number) {
  const rows = await sql`
    SELECT DISTINCT chat_id FROM (
      SELECT chat_id FROM user_chats WHERE telegram_id = ${telegramId}
      UNION
      SELECT chat_id FROM command_logs c JOIN users u ON c.user_id = u.id WHERE u.telegram_id = ${telegramId}
      UNION
      SELECT chat_id FROM generations g JOIN users u ON g.user_id = u.id WHERE u.telegram_id = ${telegramId}
    ) AS all_chats WHERE chat_id < 0
  `;
  return rows.map((r) => Number(r.chat_id));
}

export async function getAllGroupChats() {
  const rows = await sql`
    SELECT DISTINCT chat_id FROM (
      SELECT chat_id FROM group_metadata WHERE chat_id < 0
      UNION
      SELECT chat_id FROM user_chats WHERE chat_id < 0
      UNION
      SELECT chat_id FROM command_logs WHERE chat_id < 0
      UNION
      SELECT chat_id FROM generations WHERE chat_id < 0
      UNION
      SELECT group_id as chat_id FROM chat_messages WHERE group_id < 0
    ) AS all_chats
    WHERE chat_id < 0
  `;
  return rows.map((r) => Number(r.chat_id));
}

export async function getUserActivityStats(telegramId: number) {
  const [stats] = await sql`
    SELECT 
      (SELECT COUNT(*)::integer FROM generations g JOIN users u ON g.user_id = u.id WHERE u.telegram_id = ${telegramId}) as total_generations,
      (SELECT COUNT(*)::integer FROM command_logs c JOIN users u ON c.user_id = u.id WHERE u.telegram_id = ${telegramId}) as total_commands
  `;
  return stats;
}

export async function saveBroadcastLog(
  broadcastId: string,
  telegramId: number,
  firstName: string | null,
  username: string | null,
  status: 'delivered' | 'blocked' | 'failed' | 'deleted',
  errorReason?: string | null,
  messageId?: number | null,
  mediaType?: string | null,
  caption?: string | null
) {
  await sql`
    INSERT INTO broadcast_logs (broadcast_id, telegram_id, first_name, username, status, error_reason, message_id, media_type, caption)
    VALUES (${broadcastId}, ${telegramId}, ${firstName ?? null}, ${username ?? null}, ${status}, ${errorReason ?? null}, ${messageId ?? null}, ${mediaType ?? null}, ${caption ?? null})
  `;
}

export async function getBroadcastLogs() {
  // Get distinct broadcast sessions with summary
  const broadcasts = await sql`
    SELECT 
      broadcast_id,
      MIN(created_at) as started_at,
      COUNT(*) FILTER (WHERE status = 'delivered')::integer as delivered,
      COUNT(*) FILTER (WHERE status = 'deleted')::integer as deleted,
      COUNT(*) FILTER (WHERE status = 'blocked')::integer as blocked,
      COUNT(*) FILTER (WHERE status = 'failed')::integer as failed,
      COUNT(*)::integer as total,
      MAX(media_type) as media_type,
      MAX(caption) as caption
    FROM broadcast_logs
    GROUP BY broadcast_id
    ORDER BY MIN(created_at) DESC
    LIMIT 20
  `;
  return broadcasts;
}

export async function getBroadcastDetail(broadcastId: string) {
  const logs = await sql`
    SELECT id, telegram_id, message_id, first_name, username, status, error_reason, media_type, caption, created_at
    FROM broadcast_logs
    WHERE broadcast_id = ${broadcastId}
    ORDER BY created_at ASC
  `;
  return logs;
}

export async function getBroadcastRecipientsForDelete(broadcastId: string, target?: 'all' | 'users' | 'groups') {
  if (target === 'users') {
    return await sql`
      SELECT id, telegram_id, message_id, status
      FROM broadcast_logs
      WHERE broadcast_id = ${broadcastId}
        AND message_id IS NOT NULL
        AND status = 'delivered'
        AND telegram_id > 0
    `;
  } else if (target === 'groups') {
    return await sql`
      SELECT id, telegram_id, message_id, status
      FROM broadcast_logs
      WHERE broadcast_id = ${broadcastId}
        AND message_id IS NOT NULL
        AND status = 'delivered'
        AND telegram_id < 0
    `;
  }

  return await sql`
    SELECT id, telegram_id, message_id, status
    FROM broadcast_logs
    WHERE broadcast_id = ${broadcastId}
      AND message_id IS NOT NULL
      AND status = 'delivered'
  `;
}

export async function markBroadcastLogDeleted(id: number, errorReason?: string | null) {
  await sql`
    UPDATE broadcast_logs
    SET status = 'deleted', error_reason = ${errorReason ?? 'Recalled / Deleted by admin'}
    WHERE id = ${id}
  `.catch(() => { });
}

// ── AFK (global across all groups) ──
export interface AfkRecord {
  telegram_id: number | string;
  reason: string;
  set_at: Date | string;
  media_file_id?: string | null;
  media_type?: "sticker" | "photo" | "animation" | string | null;
  username?: string | null;
  first_name?: string | null;
  mentions_count?: number | null;
}

export async function setAfk(
  telegramId: number,
  _chatId: number,
  reason: string,
  mediaFileId?: string | null,
  mediaType?: string | null,
  username?: string | null,
  firstName?: string | null
) {
  invalidateAfkCache();
  try {
    await sql`
      INSERT INTO afk_status (telegram_id, reason, set_at, media_file_id, media_type, username, first_name, mentions_count)
      VALUES (${telegramId}, ${reason}, now(), ${mediaFileId || null}, ${mediaType || null}, ${username || null}, ${firstName || null}, 0)
      ON CONFLICT (telegram_id) DO UPDATE SET
        reason = ${reason},
        set_at = now(),
        media_file_id = ${mediaFileId || null},
        media_type = ${mediaType || null},
        username = ${username || null},
        first_name = ${firstName || null},
        mentions_count = 0
    `;
  } catch (err: any) {
    console.warn("[DB] setAfk retry without mentions_count:", err?.message || err);
    await sql`
      INSERT INTO afk_status (telegram_id, reason, set_at, media_file_id, media_type, username, first_name)
      VALUES (${telegramId}, ${reason}, now(), ${mediaFileId || null}, ${mediaType || null}, ${username || null}, ${firstName || null})
      ON CONFLICT (telegram_id) DO UPDATE SET
        reason = ${reason},
        set_at = now(),
        media_file_id = ${mediaFileId || null},
        media_type = ${mediaType || null},
        username = ${username || null},
        first_name = ${firstName || null}
    `.catch((e: any) => console.error("[DB] setAfk fallback failed:", e?.message));
  }
}

export async function incrementAfkMentions(telegramId: number): Promise<number> {
  invalidateAfkCache();
  try {
    const [row] = await sql`
      UPDATE afk_status
      SET mentions_count = COALESCE(mentions_count, 0) + 1
      WHERE telegram_id = ${telegramId}
      RETURNING mentions_count
    `;
    return row?.mentions_count ? Number(row.mentions_count) : 1;
  } catch {
    return 1;
  }
}

export async function removeAfk(telegramId: number, _chatId: number) {
  invalidateAfkCache();
  await sql`
    DELETE FROM afk_status WHERE telegram_id = ${telegramId}
  `;
}

export async function getAfk(telegramId: number, _chatId: number): Promise<AfkRecord | null> {
  try {
    const [row] = await sql`
      SELECT a.telegram_id, a.reason, a.set_at, a.media_file_id, a.media_type, a.mentions_count,
             COALESCE(a.username, u.username) AS username,
             COALESCE(a.first_name, u.first_name) AS first_name
      FROM afk_status a
      LEFT JOIN users u ON u.telegram_id = a.telegram_id
      WHERE a.telegram_id = ${telegramId}
    `;
    return (row as AfkRecord) || null;
  } catch {
    try {
      const [fallbackRow] = await sql`
        SELECT a.telegram_id, a.reason, a.set_at, a.media_file_id, a.media_type,
               COALESCE(a.username, u.username) AS username,
               COALESCE(a.first_name, u.first_name) AS first_name
        FROM afk_status a
        LEFT JOIN users u ON u.telegram_id = a.telegram_id
        WHERE a.telegram_id = ${telegramId}
      `;
      return (fallbackRow as AfkRecord) || null;
    } catch {
      return null;
    }
  }
}

// Short-TTL cache: getAllAfk is checked on every group message. Caching keeps
// the tiny (max:3) connection pool free for real command queries.
let _afkCache: { rows: AfkRecord[]; ts: number } | null = null;
const AFK_CACHE_TTL_MS = 10_000;
function invalidateAfkCache() {
  _afkCache = null;
}

export async function getAllAfk(): Promise<AfkRecord[]> {
  if (_afkCache && Date.now() - _afkCache.ts < AFK_CACHE_TTL_MS) {
    return _afkCache.rows;
  }
  try {
    const rows = await sql`
      SELECT a.telegram_id, a.reason, a.set_at, a.media_file_id, a.media_type, a.mentions_count,
             COALESCE(a.username, u.username) AS username,
             COALESCE(a.first_name, u.first_name) AS first_name
      FROM afk_status a
      LEFT JOIN users u ON u.telegram_id = a.telegram_id
    `;
    const list = (rows as unknown as AfkRecord[]) || [];
    _afkCache = { rows: list, ts: Date.now() };
    return list;
  } catch {
    try {
      const rows = await sql`
        SELECT a.telegram_id, a.reason, a.set_at, a.media_file_id, a.media_type,
               COALESCE(a.username, u.username) AS username,
               COALESCE(a.first_name, u.first_name) AS first_name
        FROM afk_status a
        LEFT JOIN users u ON u.telegram_id = a.telegram_id
      `;
      const list = (rows as unknown as AfkRecord[]) || [];
      _afkCache = { rows: list, ts: Date.now() };
      return list;
    } catch {
      return [];
    }
  }
}

let botStateCache: { value: boolean; timestamp: number } | null = null;

export async function getBotState(): Promise<boolean> {
  const now = Date.now();
  
  // Await the fetch on cold start or if cache is stale
  if (!botStateCache || now - botStateCache.timestamp > 60000) {
    try {
      const rows = await sql`SELECT is_active FROM bot_state WHERE id = 1 LIMIT 1`;
      if (rows.length > 0) {
        botStateCache = { value: Boolean(rows[0].is_active), timestamp: now };
      } else {
        botStateCache = { value: true, timestamp: now };
      }
    } catch {
      // Fallback on error
      if (!botStateCache) botStateCache = { value: true, timestamp: now };
    }
  }
  
  return botStateCache.value;
}

export async function setBotState(active: boolean): Promise<void> {
  botStateCache = { value: active, timestamp: Date.now() };
  try {
    await sql`
      INSERT INTO bot_state (id, is_active, updated_at)
      VALUES (1, ${active}, now())
      ON CONFLICT (id) DO UPDATE
      SET is_active = EXCLUDED.is_active, updated_at = now()
    `;
  } catch (err) {
    console.error("[DB] setBotState error:", err);
  }
}

export async function getAllUsersWithLogs() {
  return await sql`
    SELECT u.telegram_id, u.first_name, u.username, u.is_active, u.created_at,
      COALESCE(
        (SELECT json_agg(sub) FROM (
          SELECT c.command, c.chat_id, c.created_at
          FROM command_logs c WHERE c.user_id = u.id
          ORDER BY c.created_at DESC LIMIT 20
        ) sub),
        '[]'::json
      ) as commands
    FROM users u
    ORDER BY u.created_at DESC
  `;
}

export async function updateGroupMetadata(
  chatId: number,
  title: string,
  membersCount: number,
  adminName: string | null,
  adminUsername: string | null,
  inviteLink: string | null
) {
  await writeAll(async (db) => {
    await db`
      INSERT INTO group_metadata (chat_id, title, members_count, admin_name, admin_username, invite_link, last_updated)
      VALUES (${chatId}, ${title}, ${membersCount}, ${adminName ?? null}, ${adminUsername ?? null}, ${inviteLink ?? null}, now())
      ON CONFLICT (chat_id) DO UPDATE SET
        title = ${title},
        members_count = ${membersCount},
        admin_name = COALESCE(${adminName ?? null}, group_metadata.admin_name),
        admin_username = COALESCE(${adminUsername ?? null}, group_metadata.admin_username),
        invite_link = COALESCE(${inviteLink ?? null}, group_metadata.invite_link),
        last_updated = now()
    `;
  });
}

export async function extractAndSaveInviteLink(chatId: number, text: string) {
  const inviteLinkRegex = /(https?:\/\/)?(www\.)?(t\.me|telegram\.me)\/(joinchat\/|\+|join\/)[a-zA-Z0-9_-]+/gi;
  const match = text.match(inviteLinkRegex);
  if (match && match[0]) {
    const link = match[0];
    await writeAll(async (db) => {
      await db`
        INSERT INTO group_metadata (chat_id, invite_link, last_updated)
        VALUES (${chatId}, ${link}, now())
        ON CONFLICT (chat_id) DO UPDATE SET
          invite_link = ${link},
          last_updated = now()
      `;
    });
    console.log(`[LinkScraper] Saved invite link for chat ${chatId}: ${link}`);
  }
}

export async function getGroupMemory(chatId: number): Promise<string> {
  for (const db of getAllDbs()) {
    try {
      const [row] = await db`
        SELECT memory FROM bot_group_memory WHERE chat_id = ${chatId}
      `;
      if (row?.memory) return row.memory;
    } catch { }
  }
  return "";
}

export async function updateGroupMemory(chatId: number, memory: string) {
  await writeAll(async (db) => {
    await db`
      INSERT INTO bot_group_memory (chat_id, memory, updated_at)
      VALUES (${chatId}, ${memory}, now())
      ON CONFLICT (chat_id) DO UPDATE SET
        memory = EXCLUDED.memory,
        updated_at = now()
    `;
  });
}

export type GroupEventType =
  | "bot_added"
  | "bot_kicked"
  | "bot_left"
  | "member_kicked"
  | "member_banned"
  | "member_left"
  | "member_unbanned";

export interface GroupEventEntry {
  chatId: number | null;
  chatTitle?: string | null;
  eventType: GroupEventType;
  userId?: number | null;
  userName?: string | null;
  username?: string | null;
  actorName?: string | null;
}

// Track bot add/remove and member kick/ban events (used by admin live-chat panel)
export async function logGroupEvent(e: GroupEventEntry) {
  try {
    await sql`
      INSERT INTO group_events (chat_id, chat_title, event_type, user_id, user_name, username, actor_name)
      VALUES (${e.chatId ?? null}, ${e.chatTitle || null}, ${e.eventType}, ${e.userId ?? null}, ${e.userName || null}, ${e.username || null}, ${e.actorName || null})
    `;
  } catch (err: any) {
    console.error("[logGroupEvent] Failed:", err?.message);
  }
}

export async function logChatMessage(
  groupId: number,
  userId: number,
  username: string | null,
  message: string,
  replyTo?: string | null,
  langDetected?: string | null,
  firstName?: string | null,
  chatTitle?: string | null,
  isFromBot: boolean = false,
  stickerFileId?: string | null,
  photoFileId?: string | null,
  mediaUrl?: string | null,
  telegramMsgId?: number | string | null,
  replyToMsgId?: number | null,
  replyToName?: string | null
) {
  try {
    const cleanMsg = (message || "").replace(/\0/g, "");
    const cleanName = (firstName || "").replace(/\0/g, "");
    const cleanTitle = (chatTitle || "").replace(/\0/g, "");
    const cleanReply = (replyTo || "").replace(/\0/g, "");
    const cleanUsername = (username || "").replace(/\0/g, "") || null;
    const cleanLang = (langDetected || "").replace(/\0/g, "") || null;
    const cleanSticker = (stickerFileId || "").replace(/\0/g, "") || null;
    const cleanPhoto = (photoFileId || "").replace(/\0/g, "") || null;
    const cleanMedia = (mediaUrl || "").replace(/\0/g, "") || null;
    const cleanReplyName = (replyToName || "").replace(/\0/g, "") || null;

    // Defense-in-depth: Never save game moves, cricket score numbers ("6", "4", "3", "64", etc.), or game texts
    if (!isFromBot && cleanMsg && isGameText(cleanMsg)) {
      return;
    }

    const parsedTgMsgId = telegramMsgId != null && !isNaN(Number(telegramMsgId)) ? Math.floor(Number(telegramMsgId)) : null;
    const parsedReplyMsgId = replyToMsgId != null && !isNaN(Number(replyToMsgId)) ? Math.floor(Number(replyToMsgId)) : null;

    // Prevent duplicate rows in chat_messages for the same Telegram message
    if (parsedTgMsgId) {
      try {
        const existing = await sql`SELECT id FROM chat_messages WHERE group_id = ${groupId} AND telegram_msg_id = ${parsedTgMsgId} LIMIT 1`;
        if (existing && existing.length > 0) return;
      } catch {}
    }

    await sql`
      INSERT INTO chat_messages (group_id, user_id, username, first_name, message, chat_title, reply_to, is_from_bot, lang_detected, sticker_file_id, photo_file_id, media_url, telegram_msg_id, reply_to_msg_id, reply_to_name)
      VALUES (${groupId}, ${userId}, ${cleanUsername}, ${cleanName || null}, ${cleanMsg}, ${cleanTitle || null}, ${cleanReply || null}, ${isFromBot}, ${cleanLang}, ${cleanSticker}, ${cleanPhoto}, ${cleanMedia}, ${parsedTgMsgId}, ${parsedReplyMsgId}, ${cleanReplyName})
    `;

    // Non-blocking dual-write to DB2 if available (commits in background, zero latency for live chat)
    try {
      const s2 = getSql2();
      if (s2) {
        s2`
          INSERT INTO chat_messages (group_id, user_id, username, first_name, message, chat_title, reply_to, is_from_bot, lang_detected, sticker_file_id, photo_file_id, media_url, telegram_msg_id, reply_to_msg_id, reply_to_name)
          VALUES (${groupId}, ${userId}, ${cleanUsername}, ${cleanName || null}, ${cleanMsg}, ${cleanTitle || null}, ${cleanReply || null}, ${isFromBot}, ${cleanLang}, ${cleanSticker}, ${cleanPhoto}, ${cleanMedia}, ${parsedTgMsgId}, ${parsedReplyMsgId}, ${cleanReplyName})
        `.catch((e2: any) => console.error("[DB-LOG-DB2] Dual-write error:", e2?.message || e2));
      }
    } catch (e2) {
      console.error("[DB-LOG-DB2] Dual-write error:", e2);
    }

    // Track user-chat relation for DM wrap group selection
    if (groupId < 0 && userId > 0 && !isFromBot) {
      sql`
        INSERT INTO user_chats (telegram_id, chat_id)
        VALUES (${userId}, ${groupId})
        ON CONFLICT (telegram_id, chat_id) DO NOTHING
      `.catch(() => { });
    }

    // Auto-register / refresh group metadata for Live Chat discovery (even if bot is not admin)
    if (groupId < 0 && cleanTitle) {
      sql`
        INSERT INTO group_metadata (chat_id, title, last_updated)
        VALUES (${groupId}, ${cleanTitle}, now())
        ON CONFLICT (chat_id) DO UPDATE SET
          title = COALESCE(EXCLUDED.title, group_metadata.title),
          last_updated = now()
      `.catch(() => { });
    }

    if (cleanMsg) {
      const linkRegex = /(https?:\/\/[^\s]+|t\.me\/[^\s]+|telegram\.me\/[^\s]+|@[a-zA-Z0-9_]{5,})/gi;
      const matches = cleanMsg.match(linkRegex);
      if (matches && matches.length > 0) {
        const sender = cleanName || cleanUsername || (isFromBot ? "Bot" : "User");
        for (const url of matches) {
          sql`
            INSERT INTO extracted_links (group_id, url, sender)
            VALUES (${groupId}, ${url}, ${sender})
          `.catch(err => console.error("[DB-LOG] Extract link error:", err));
        }
      }
    }
  } catch (err: any) {
    console.error("[LOG-CHAT-MSG-ERR]:", JSON.stringify({
      groupId, userId, username, messagePreview: (message || "").slice(0, 50),
      error: err?.message || err, code: err?.code
    }));
  }
}

export async function getRecentChatMessages(groupId: number, limit = 100) {
  const collected: any[] = [];
  const seenKeys = new Set<string>();

  for (const db of getAllReadDbs()) {
    try {
      const rows = await db`
        SELECT user_id, username, first_name, message, created_at
        FROM chat_messages
        WHERE group_id = ${groupId}
        ORDER BY id DESC
        LIMIT ${limit}
      `;
      for (const r of rows) {
        const key = `${r.user_id}:${r.message}:${r.created_at}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          collected.push(r);
        }
        if (collected.length >= limit) break;
      }
      if (collected.length >= limit) break;
    } catch (err) {
      // continue to next DB
    }
  }
  return collected.slice(0, limit);
}

export async function getGroupStyle(groupId: number) {
  for (const db of getAllReadDbs()) {
    try {
      const [row] = await db`
        SELECT group_id, overall_tone, trending_slang, active_hours, meme_references, last_updated 
        FROM group_style 
        WHERE group_id = ${groupId}
      `;
      if (row) return row;
    } catch { }
  }
  return null;
}

export async function upsertGroupStyle(groupId: number, style: any) {
  await writeAll(async (db) => {
    await db`
      INSERT INTO group_style (group_id, overall_tone, trending_slang, active_hours, meme_references, last_updated)
      VALUES (
        ${groupId}, 
        ${style.overall_tone || null}, 
        ${style.trending_slang || []}, 
        ${style.active_hours || null}, 
        ${style.meme_references || []}, 
        now()
      )
      ON CONFLICT (group_id) DO UPDATE SET
        overall_tone = COALESCE(EXCLUDED.overall_tone, group_style.overall_tone),
        trending_slang = COALESCE(EXCLUDED.trending_slang, group_style.trending_slang),
        active_hours = COALESCE(EXCLUDED.active_hours, group_style.active_hours),
        meme_references = COALESCE(EXCLUDED.meme_references, group_style.meme_references),
        last_updated = now()
    `;
  });
}

export async function getUserStyle(userId: number, groupId: number) {
  for (const db of getAllReadDbs()) {
    try {
      const [row] = await db`
        SELECT user_id, group_id, tone, common_slang, emoji_pattern, formality_score, topics_of_interest, last_updated 
        FROM user_style 
        WHERE user_id = ${userId} AND group_id = ${groupId}
      `;
      if (row) return row;
    } catch { }
  }
  return null;
}

export async function upsertUserStyle(userId: number, groupId: number, style: any) {
  await writeAll(async (db) => {
    await db`
      INSERT INTO user_style (user_id, group_id, tone, common_slang, emoji_pattern, formality_score, topics_of_interest, last_updated)
      VALUES (
        ${userId}, 
        ${groupId}, 
        ${style.tone || null}, 
        ${style.common_slang || []}, 
        ${style.emoji_pattern || []}, 
        ${style.formality_score !== undefined && style.formality_score !== null ? parseFloat(style.formality_score) : null}, 
        ${style.topics_of_interest || []}, 
        now()
      )
      ON CONFLICT (user_id, group_id) DO UPDATE SET
        tone = COALESCE(EXCLUDED.tone, user_style.tone),
        common_slang = COALESCE(EXCLUDED.common_slang, user_style.common_slang),
        emoji_pattern = COALESCE(EXCLUDED.emoji_pattern, user_style.emoji_pattern),
        formality_score = COALESCE(EXCLUDED.formality_score, user_style.formality_score),
        topics_of_interest = COALESCE(EXCLUDED.topics_of_interest, user_style.topics_of_interest),
        last_updated = now()
    `;
  });
}

// ═══════════════════════════════════════
//  BOT SENT MESSAGES — Persistent Deletion (/rem)
// ═══════════════════════════════════════
export async function initBotSentMessagesTable(db: any = sql) {
  await db`
    CREATE TABLE IF NOT EXISTS bot_sent_messages (
      chat_id BIGINT NOT NULL,
      message_id BIGINT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT now(),
      PRIMARY KEY (chat_id, message_id)
    )
  `.catch(() => { });
  await db`
    CREATE INDEX IF NOT EXISTS idx_bot_sent_messages_chat_id
    ON bot_sent_messages (chat_id, message_id DESC)
  `.catch(() => { });
}

export async function logBotSentMessage(chatId: number, messageId: number) {
  await writeAll(async (db) => {
    await db`
      INSERT INTO bot_sent_messages (chat_id, message_id)
      VALUES (${chatId}, ${messageId})
      ON CONFLICT (chat_id, message_id) DO NOTHING
    `;
    // Clean up messages older than 200 per chat
    db`
      DELETE FROM bot_sent_messages
      WHERE chat_id = ${chatId} AND message_id NOT IN (
        SELECT message_id FROM bot_sent_messages
        WHERE chat_id = ${chatId}
        ORDER BY message_id DESC
        LIMIT 200
      )
    `.catch(() => { });
  });
}

export async function getBotSentMessages(chatId: number, limit = 100): Promise<number[]> {
  for (const db of getAllReadDbs()) {
    try {
      const rows = await db`
        SELECT message_id
        FROM bot_sent_messages
        WHERE chat_id = ${chatId}
        ORDER BY message_id DESC
        LIMIT ${limit}
      `;
      if (rows && rows.length > 0) {
        return rows.map((r: any) => Number(r.message_id));
      }
    } catch { }
  }
  return [];
}

/** Read bot's own messages logged in chat_messages (is_from_bot = TRUE) — backfills /rem history. */
export async function getBotMessageIdsFromChatMessages(chatId: number, limit = 100): Promise<number[]> {
  for (const db of getAllReadDbs()) {
    try {
      const rows = await db`
        SELECT telegram_msg_id
        FROM chat_messages
        WHERE group_id = ${chatId} AND is_from_bot = TRUE AND telegram_msg_id IS NOT NULL
        ORDER BY telegram_msg_id DESC
        LIMIT ${limit}
      `;
      if (rows && rows.length > 0) {
        return rows.map((r: any) => Number(r.telegram_msg_id));
      }
    } catch { }
  }
  return [];
}

/** Remove deleted bot messages from chat_messages to keep history clean. */
export async function removeBotMessagesFromChatMessages(chatId: number, messageIds: number[]) {
  if (messageIds.length === 0) return;
  await writeAll(async (db) => {
    await db`
      DELETE FROM chat_messages
      WHERE group_id = ${chatId} AND is_from_bot = TRUE AND telegram_msg_id = ANY(${messageIds})
    `;
  });
}

export async function removeBotSentMessagesFromDb(chatId: number, messageIds: number[]) {
  if (messageIds.length === 0) return;
  await writeAll(async (db) => {
    await db`
      DELETE FROM bot_sent_messages
      WHERE chat_id = ${chatId} AND message_id = ANY(${messageIds})
    `;
  });
}

export async function initMoodAndThreadTables(db: any = sql) {
  await db`
    CREATE TABLE IF NOT EXISTS group_moods (
      chat_id BIGINT PRIMARY KEY,
      mood TEXT,
      expires_at TIMESTAMPTZ
    )
  `.catch(() => { });

  await db`
    CREATE TABLE IF NOT EXISTS user_threads (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL,
      chat_id BIGINT NOT NULL,
      role TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT now()
    )
  `.catch(() => { });

  await db`
    CREATE INDEX IF NOT EXISTS idx_user_threads_lookup
    ON user_threads (chat_id, user_id, id DESC)
  `.catch(() => { });
}

export async function getGroupMood(chatId: number): Promise<string | null> {
  try {
    const [row] = await sql`
      SELECT mood, expires_at FROM group_moods WHERE chat_id = ${chatId}
    `;
    if (!row) return null;
    if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
      sql`DELETE FROM group_moods WHERE chat_id = ${chatId}`.catch(() => { });
      return null;
    }
    return row.mood;
  } catch (err) {
    console.error("[DB] getGroupMood error:", err);
    return null;
  }
}

export async function setGroupMood(chatId: number, mood: string | null, expiresAt: Date | null) {
  try {
    if (!mood) {
      await sql`DELETE FROM group_moods WHERE chat_id = ${chatId}`;
    } else {
      await sql`
        INSERT INTO group_moods (chat_id, mood, expires_at)
        VALUES (${chatId}, ${mood}, ${expiresAt})
        ON CONFLICT (chat_id) DO UPDATE SET
          mood = EXCLUDED.mood,
          expires_at = EXCLUDED.expires_at
      `;
    }
  } catch (err) {
    console.error("[DB] setGroupMood error:", err);
  }
}

export async function getUserThread(userId: number, chatId: number, limit = 6): Promise<{ role: string; text: string }[]> {
  try {
    const rows = await sql`
      SELECT role, text
      FROM user_threads
      WHERE chat_id = ${chatId} AND user_id = ${userId}
      ORDER BY id DESC
      LIMIT ${limit}
    `;
    return rows.reverse().map(r => ({ role: r.role, text: r.text }));
  } catch (err) {
    console.error("[DB] getUserThread error:", err);
    return [];
  }
}

export async function pushUserThread(userId: number, chatId: number, role: string, text: string) {
  if (role === "user" && text && isGameText(text)) return;
  try {
    await sql`
      INSERT INTO user_threads (user_id, chat_id, role, text)
      VALUES (${userId}, ${chatId}, ${role}, ${text})
    `;
    sql`
      DELETE FROM user_threads
      WHERE chat_id = ${chatId} AND user_id = ${userId} AND id NOT IN (
        SELECT id FROM user_threads
        WHERE chat_id = ${chatId} AND user_id = ${userId}
        ORDER BY id DESC
        LIMIT 10
      )
    `.catch(() => { });
  } catch (err) {
    console.error("[DB] pushUserThread error:", err);
  }
}

/**
 * Cleans up existing cricket game score spam, number spam (6, 4, 3, 64, etc.),
 * and cricket memory facts from all active database tables.
 */
export async function cleanCricketAndNumberSpamFromDb(targetDb?: any) {
  const dbs = targetDb ? [targetDb] : getAllDbs();
  for (const db of dbs) {
    try {
      // 1. Clean chat_messages (pure number spam, cricket bot commands, cricket moves)
      await db`
        DELETE FROM chat_messages
        WHERE message ~ '^[0-9 ,./+_#!%*()=\\-]+$'
           OR message ~* 'cricket|cricketmania|cricmania|cricbot|hand cricket|howzat|sixer|chakka|chauka|clean bowled|stumped|runout'
           OR message ~* '^(out|out!|bowled|caught|lbw|stumped|runout|run out|sixer|six|chakka|chauka|clean bowled|howzat|howzthat|toss|bat|bowl|batting|bowling|dot|single|double|triple|four|wd|nb|wide|no ball|1w|2w|3w|4w|6w|1nb|2nb|3nb|4nb|6nb|0w)$'
      `.catch(() => { });

      // 2. Clean user_memory
      await db`
        DELETE FROM user_memory
        WHERE fact_text ~* 'cricket|cricketmania|cricmania|cricbot|hand cricket|sixer|chakka|chauka|clean bowled|wicket|batsman|bowler|64|rohit sharma|virat kohli|bumrah|dale steyn|warne|spamming sixes|4 vs 6'
           OR fact_text ~ '^[0-9 ,./+_#!%*()=\\-]+$'
      `.catch(() => { });

      // 3. Clean group_memory
      await db`
        DELETE FROM group_memory
        WHERE fact_text ~* 'cricket|cricketmania|cricmania|cricbot|hand cricket|sixer|chakka|chauka|clean bowled|wicket|batsman|bowler|64|rohit sharma|virat kohli|bumrah|dale steyn|warne|spamming sixes|4 vs 6'
           OR fact_text ~ '^[0-9 ,./+_#!%*()=\\-]+$'
      `.catch(() => { });

      // 4. Clean user_learning_insights
      await db`
        DELETE FROM user_learning_insights
        WHERE insight_text ~* 'cricket|cricketmania|cricmania|cricbot|hand cricket|sixer|chakka|chauka|clean bowled|wicket|batsman|bowler|64|rohit sharma|virat kohli|bumrah|dale steyn|warne|spamming sixes|4 vs 6'
           OR insight_text ~ '^[0-9 ,./+_#!%*()=\\-]+$'
      `.catch(() => { });

      // 5. Clean user_threads
      await db`
        DELETE FROM user_threads
        WHERE text ~ '^[0-9 ,./+_#!%*()=\\-]+$'
           OR text ~* '^(out|out!|bowled|caught|lbw|stumped|runout|run out|sixer|six|chakka|chauka|clean bowled|howzat|howzthat|toss|bat|bowl|batting|bowling|dot|single|double|triple|four|wd|nb|wide|no ball|1w|2w|3w|4w|6w|1nb|2nb|3nb|4nb|6nb|0w)$'
           OR text ~* 'cricket|cricketmania|cricmania|cricbot|hand cricket|howzat'
      `.catch(() => { });
    } catch (err: any) {
      console.error("[DB] cleanCricketAndNumberSpamFromDb error:", err?.message || err);
    }
  }
}

export async function initMemoryAndGenreTables(targetDb?: any) {
  const db = targetDb || sql;
  try {
    // Per-user learned facts (long-term)
    await db`
      CREATE TABLE IF NOT EXISTS user_memory (
        id BIGSERIAL PRIMARY KEY,
        user_id BIGINT NOT NULL,
        chat_id BIGINT NOT NULL,
        fact_type TEXT NOT NULL,
        fact_text TEXT NOT NULL,
        confidence REAL DEFAULT 0.5,
        reinforce_count INT DEFAULT 1,
        first_seen TIMESTAMPTZ DEFAULT now(),
        last_reinforced TIMESTAMPTZ DEFAULT now(),
        is_active BOOLEAN DEFAULT TRUE
      )
    `.catch(() => { });
    // Ensure user_name column exists in user_memory
    await db`ALTER TABLE user_memory ADD COLUMN IF NOT EXISTS user_name TEXT`.catch(() => { });
    await db`
      UPDATE user_memory um
      SET user_name = COALESCE(u.username, u.first_name, 'User')
      FROM users u
      WHERE um.user_id = u.telegram_id AND (um.user_name IS NULL OR um.user_name = '')
    `.catch(() => { });

    // Per-user learning insights table for detailed tracking & persona application
    await db`
      CREATE TABLE IF NOT EXISTS user_learning_insights (
        id BIGSERIAL PRIMARY KEY,
        user_id BIGINT NOT NULL,
        chat_id BIGINT NOT NULL,
        user_name TEXT,
        insight_category TEXT NOT NULL,
        insight_text TEXT NOT NULL,
        applied_status TEXT DEFAULT 'ACTIVE_IN_PERSONA',
        confidence REAL DEFAULT 0.5,
        reinforce_count INT DEFAULT 1,
        first_learned TIMESTAMPTZ DEFAULT now(),
        last_updated TIMESTAMPTZ DEFAULT now(),
        is_active BOOLEAN DEFAULT TRUE
      )
    `.catch(() => { });
    await db`CREATE INDEX IF NOT EXISTS idx_user_learning_insights_lookup ON user_learning_insights (chat_id, user_id, is_active)`.catch(() => { });

    // Group-level learned facts
    await db`
      CREATE TABLE IF NOT EXISTS group_memory (
        id BIGSERIAL PRIMARY KEY,
        chat_id BIGINT NOT NULL,
        fact_type TEXT NOT NULL,
        fact_text TEXT NOT NULL,
        confidence REAL DEFAULT 0.5,
        reinforce_count INT DEFAULT 1,
        first_seen TIMESTAMPTZ DEFAULT now(),
        last_reinforced TIMESTAMPTZ DEFAULT now(),
        is_active BOOLEAN DEFAULT TRUE
      )
    `.catch(() => { });
    await db`CREATE INDEX IF NOT EXISTS idx_group_memory_lookup ON group_memory (chat_id, is_active)`.catch(() => { });

    // Echo & Style Clone schemas
    await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS style_clone_optout BOOLEAN DEFAULT FALSE`.catch(() => { });
    await db`
      CREATE TABLE IF NOT EXISTS echo_logs (
        id BIGSERIAL PRIMARY KEY,
        requester_id BIGINT,
        target_id BIGINT,
        group_id BIGINT,
        input_text TEXT,
        output_text TEXT,
        created_at TIMESTAMPTZ DEFAULT now()
      )
    `.catch(() => { });

    // Groupbrain schemas
    await db`ALTER TABLE group_settings ADD COLUMN IF NOT EXISTS last_groupbrain_run TIMESTAMPTZ`.catch(() => { });
    await db`
      CREATE TABLE IF NOT EXISTS groupbrain_logs (
        id BIGSERIAL PRIMARY KEY,
        group_id BIGINT,
        report_text TEXT,
        vibe_score INT,
        created_at TIMESTAMPTZ DEFAULT now()
      )
    `.catch(() => { });

    // Tracks memory extraction state
    await db`
      CREATE TABLE IF NOT EXISTS memory_extraction_state (
        chat_id BIGINT PRIMARY KEY,
        last_processed_message_id BIGINT DEFAULT 0,
        last_run_at TIMESTAMPTZ DEFAULT now()
      )
    `.catch(() => { });

    // Bot response log for anti-repeat
    await db`
      CREATE TABLE IF NOT EXISTS bot_response_log (
        id BIGSERIAL PRIMARY KEY,
        chat_id BIGINT NOT NULL,
        agent TEXT NOT NULL,
        response_text TEXT NOT NULL,
        normalized_shingles TEXT[],
        created_at TIMESTAMPTZ DEFAULT now()
      )
    `.catch(() => { });
    await db`CREATE INDEX IF NOT EXISTS idx_bot_response_log_lookup ON bot_response_log (chat_id, agent, created_at DESC)`.catch(() => { });

    // Genre usage log for avoiding duplicate random genres
    await db`
      CREATE TABLE IF NOT EXISTS genre_usage_log (
        id BIGSERIAL PRIMARY KEY,
        chat_id BIGINT NOT NULL,
        genre_id TEXT NOT NULL,
        used_at TIMESTAMPTZ DEFAULT now()
      )
    `.catch(() => { });
    await db`CREATE INDEX IF NOT EXISTS idx_genre_usage_lookup ON genre_usage_log (chat_id, used_at DESC)`.catch(() => { });

    // Persistent chat modes
    await db`
      CREATE TABLE IF NOT EXISTS chat_modes (
        chat_id BIGINT PRIMARY KEY,
        mode_id TEXT NOT NULL DEFAULT 'default',
        custom_prompt TEXT,
        set_by BIGINT,
        expires_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ DEFAULT now()
      )
    `.catch(() => { });

    // Votes for switching mode
    await db`
      CREATE TABLE IF NOT EXISTS chat_mode_votes (
        id BIGSERIAL PRIMARY KEY,
        chat_id BIGINT NOT NULL,
        mode_id TEXT NOT NULL,
        user_id BIGINT NOT NULL,
        voted_at TIMESTAMPTZ DEFAULT now(),
        UNIQUE(chat_id, user_id, mode_id)
      )
    `.catch(() => { });
    console.log("[DB] Memory, Anti-Repeat, Genre and Chatmodes tables initialized successfully");
  } catch (err) {
    console.error("[DB] Error in initMemoryAndGenreTables:", err);
  }
}

/**
 * Persist active meme wizard sessions in DB for serverless reliability
 */
export async function saveDbMemeSession(
  userId: number,
  session: {
    chatId: number;
    stickerMsgId: number;
    controlMsgId?: number;
    imageBuffer: Buffer;
    isVideo: boolean;
    isAnimated?: boolean;
    top: string;
    bottom: string;
    options: any;
  }
) {
  try {
    const b64 = session.imageBuffer.toString("base64");
    if (session.isAnimated && session.options) {
      session.options._isAnimated = true;
    }
    if (session.isVideo && session.options) {
      session.options._isVideo = true;
    }
    const optionsJson = JSON.stringify(session.options || {});
    await sql`
      INSERT INTO meme_sessions (
        user_id, chat_id, sticker_msg_id, control_msg_id, image_base64, is_video, top_text, bottom_text, options_json, updated_at
      ) VALUES (
        ${userId}, ${session.chatId}, ${session.stickerMsgId}, ${session.controlMsgId || null}, ${b64}, ${session.isVideo}, ${session.top || ''}, ${session.bottom || ''}, ${optionsJson}::jsonb, now()
      )
      ON CONFLICT (user_id) DO UPDATE SET
        chat_id = EXCLUDED.chat_id,
        sticker_msg_id = EXCLUDED.sticker_msg_id,
        control_msg_id = COALESCE(EXCLUDED.control_msg_id, meme_sessions.control_msg_id),
        image_base64 = EXCLUDED.image_base64,
        is_video = EXCLUDED.is_video,
        top_text = EXCLUDED.top_text,
        bottom_text = EXCLUDED.bottom_text,
        options_json = EXCLUDED.options_json,
        updated_at = now()
    `;
  } catch (err: any) {
    console.warn("[DB] saveDbMemeSession error:", err?.message);
  }
}

export async function getDbMemeSession(userId: number) {
  try {
    const rows = await sql`
      SELECT chat_id, sticker_msg_id, control_msg_id, image_base64, is_video, top_text, bottom_text, options_json
      FROM meme_sessions
      WHERE user_id = ${userId} AND updated_at > now() - interval '2 hours'
      LIMIT 1
    `;
    if (rows.length === 0) return null;
    const r = rows[0];
    const options = typeof r.options_json === "string" ? JSON.parse(r.options_json) : (r.options_json || {});
    return {
      chatId: Number(r.chat_id),
      stickerMsgId: Number(r.sticker_msg_id),
      controlMsgId: r.control_msg_id ? Number(r.control_msg_id) : undefined,
      imageBuffer: Buffer.from(r.image_base64, "base64"),
      isVideo: Boolean(r.is_video),
      isAnimated: Boolean(options._isAnimated),
      top: r.top_text || "",
      bottom: r.bottom_text || "",
      options,
    };
  } catch (err: any) {
    console.warn("[DB] getDbMemeSession error:", err?.message);
    return null;
  }
}

export async function deleteDbMemeSession(userId: number) {
  try {
    await sql`DELETE FROM meme_sessions WHERE user_id = ${userId}`;
  } catch (err: any) {
    console.warn("[DB] deleteDbMemeSession error:", err?.message);
  }
}

// ═══════════════════════════════════════
//  EMOJI PACK QUEUE - Background Vercel Chaining
// ═══════════════════════════════════════
//  PACK QUEUE DATABASE FUNCTIONS
// ═══════════════════════════════════════

export async function initPackQueueTable(db: any = sql) {
  await db`
    CREATE TABLE IF NOT EXISTS pack_jobs (
      id BIGSERIAL PRIMARY KEY,
      chat_id BIGINT NOT NULL,
      user_id BIGINT NOT NULL,
      status_msg_id BIGINT,
      reply_to_id BIGINT,
      bot_username TEXT,
      original_pack_name TEXT,
      new_pack_name TEXT,
      new_pack_title TEXT,
      format TEXT,
      stickers_json JSONB NOT NULL,
      processed_count BIGINT DEFAULT 0,
      total_count BIGINT DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT now()
    )
  `.catch(() => {});
}

function parseStickers(raw: any): any[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export async function getPackJob(jobId: string | number) {
  const dbs = getAllDbs();
  for (const db of dbs) {
    try {
      const [job] = await db`SELECT * FROM pack_jobs WHERE id = ${String(jobId)}::bigint`;
      if (job) return job;
    } catch (err: any) {
      console.error("[DB] getPackJob error:", err?.message);
    }
  }
  return null;
}

export async function insertPackJob(job: {
  chatId: number;
  userId: number;
  statusMsgId: number;
  replyToId: number;
  botUsername: string;
  originalPackName: string;
  newPackName: string;
  newPackTitle: string;
  format: string;
  stickers: any[];
  totalCount?: number;
}) {
  const dbs = getAllDbs();
  for (const db of dbs) {
    try {
      const [row] = await db`
        INSERT INTO pack_jobs (
          chat_id, user_id, status_msg_id, reply_to_id, bot_username, 
          original_pack_name, new_pack_name, new_pack_title, format, 
          stickers_json, total_count, processed_count
        ) VALUES (
          ${job.chatId}, ${job.userId}, ${job.statusMsgId}, ${job.replyToId}, ${job.botUsername},
          ${job.originalPackName}, ${job.newPackName}, ${job.newPackTitle}, ${job.format},
          ${JSON.stringify(job.stickers)}::jsonb, ${job.totalCount ?? (job.stickers.length + 1)}, 1
        )
        RETURNING id
      `;
      if (row?.id) return String(row.id);
    } catch (err: any) {
      console.error("[DB] insertPackJob error:", err?.message);
    }
  }
  return null;
}

export async function popStickersFromJob(jobId: string | number, limit: number) {
  const dbs = getAllDbs();
  for (const db of dbs) {
    try {
      const [job] = await db`SELECT * FROM pack_jobs WHERE id = ${String(jobId)}::bigint`;
      if (!job) continue;

      const stickers = parseStickers(job.stickers_json);
      if (stickers.length === 0) {
        await db`DELETE FROM pack_jobs WHERE id = ${String(jobId)}::bigint`.catch(() => {});
        return { job, chunk: [], remainingCount: 0, newProcessed: Number(job.processed_count || 0) };
      }

      if (limit <= 0) {
        return { job, chunk: [], remainingCount: stickers.length, newProcessed: Number(job.processed_count || 0) };
      }

      const chunk = stickers.slice(0, limit);
      const remaining = stickers.slice(limit);
      const newProcessed = Number(job.processed_count || 0) + chunk.length;

      if (remaining.length === 0) {
        await db`DELETE FROM pack_jobs WHERE id = ${String(jobId)}::bigint`.catch(() => {});
      } else {
        await db`
          UPDATE pack_jobs 
          SET stickers_json = ${JSON.stringify(remaining)}::jsonb, processed_count = ${newProcessed}
          WHERE id = ${String(jobId)}::bigint
        `;
      }

      return { job, chunk, remainingCount: remaining.length, newProcessed };
    } catch (err: any) {
      console.error("[DB] popStickersFromJob error:", err?.message);
    }
  }
  return null;
}


