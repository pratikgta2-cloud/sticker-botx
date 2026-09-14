import postgres from "postgres";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import dotenv from "dotenv";

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, "..", "..", ".env.local") });

const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_PRISMA_URL;
const sql = postgres(dbUrl!, { ssl: "require" });

async function migrate() {
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE`;
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS last_image_url TEXT`;
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS last_enhanced_prompt TEXT`;

  await sql`ALTER TABLE group_ai_moderation ADD COLUMN IF NOT EXISTS slow_mode_seconds INT DEFAULT 0`;
  await sql`ALTER TABLE group_ai_moderation ADD COLUMN IF NOT EXISTS flood_protection_enabled BOOLEAN DEFAULT TRUE`;
  await sql`ALTER TABLE group_ai_moderation ADD COLUMN IF NOT EXISTS flood_threshold INT DEFAULT 5`;
  await sql`ALTER TABLE group_ai_moderation ADD COLUMN IF NOT EXISTS mass_delete_protection BOOLEAN DEFAULT TRUE`;
  await sql`ALTER TABLE group_ai_moderation ADD COLUMN IF NOT EXISTS mass_invite_protection BOOLEAN DEFAULT TRUE`;
  await sql`ALTER TABLE group_ai_moderation ADD COLUMN IF NOT EXISTS link_scanner_enabled BOOLEAN DEFAULT TRUE`;
  await sql`ALTER TABLE group_ai_moderation ADD COLUMN IF NOT EXISTS link_whitelist TEXT[] DEFAULT '{}'`;
  await sql`
    CREATE TABLE IF NOT EXISTS bot_sent_messages (
      chat_id BIGINT NOT NULL,
      message_id BIGINT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT now(),
      PRIMARY KEY (chat_id, message_id)
    )
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_bot_sent_messages_chat_id
    ON bot_sent_messages (chat_id, message_id DESC)
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS group_moods (
      chat_id BIGINT PRIMARY KEY,
      mood TEXT,
      expires_at TIMESTAMPTZ
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS user_threads (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL,
      chat_id BIGINT NOT NULL,
      role TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT now()
    )
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_user_threads_lookup
    ON user_threads (chat_id, user_id, id DESC)
  `;
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS last_name TEXT`;
  await sql`
    CREATE TABLE IF NOT EXISTS user_name_history (
      id BIGSERIAL PRIMARY KEY,
      telegram_id BIGINT NOT NULL,
      first_name TEXT,
      last_name TEXT,
      username TEXT,
      changed_at TIMESTAMPTZ DEFAULT now()
    )
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_user_name_history_user_date
    ON user_name_history (telegram_id, changed_at DESC)
  `;
  console.log("Columns added, bot_sent_messages, group_moods, user_threads, and user_name_history created successfully");
  await sql.end();
}

migrate().catch(console.error);
