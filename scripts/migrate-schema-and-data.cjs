const postgres = require("postgres");

const NEW_DB_URL = "postgresql://pratik:PXj4ql8IF-S12WwuFuGYgw@leaner-buffalo-34862.j77.aws-ap-south-1.cockroachlabs.cloud:26257/defaultdb?sslmode=verify-full";
const SOURCE_DB_URL = "postgresql://postgres.wzzkhoonadvmrnucmpfr:Pratik%408310@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres";

async function main() {
  console.log("Connecting to new CockroachDB...");
  const targetDb = postgres(NEW_DB_URL, { ssl: "require", max: 2, connect_timeout: 15 });
  console.log("Connecting to source DB (Supabase)...");
  const sourceDb = postgres(SOURCE_DB_URL, { ssl: "require", max: 2, connect_timeout: 15 });

  try {
    console.log("Creating tables on new CockroachDB...");

    await targetDb`
      CREATE TABLE IF NOT EXISTS users (
        id BIGSERIAL PRIMARY KEY,
        telegram_id BIGINT UNIQUE NOT NULL,
        username TEXT,
        first_name TEXT,
        last_name TEXT,
        is_active BOOLEAN DEFAULT TRUE,
        last_image_url TEXT,
        last_enhanced_prompt TEXT,
        avatar_url TEXT,
        style_clone_optout BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT now()
      )
    `;

    await targetDb`
      CREATE TABLE IF NOT EXISTS user_name_history (
        id BIGSERIAL PRIMARY KEY,
        telegram_id BIGINT NOT NULL,
        first_name TEXT,
        last_name TEXT,
        username TEXT,
        changed_at TIMESTAMPTZ DEFAULT now()
      )
    `;
    await targetDb`CREATE INDEX IF NOT EXISTS idx_user_name_history_user_date ON user_name_history(telegram_id, changed_at DESC)`.catch(() => {});

    await targetDb`
      CREATE TABLE IF NOT EXISTS generations (
        id BIGSERIAL PRIMARY KEY,
        user_id BIGINT,
        chat_id BIGINT NOT NULL,
        prompt TEXT,
        image_url TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT now()
      )
    `;
    await targetDb`CREATE INDEX IF NOT EXISTS idx_generations_user ON generations(user_id, created_at)`.catch(() => {});
    await targetDb`CREATE INDEX IF NOT EXISTS idx_generations_chat ON generations(chat_id, created_at)`.catch(() => {});

    await targetDb`
      CREATE TABLE IF NOT EXISTS command_logs (
        id BIGSERIAL PRIMARY KEY,
        user_id BIGINT,
        chat_id BIGINT NOT NULL,
        command TEXT NOT NULL,
        details TEXT,
        created_at TIMESTAMPTZ DEFAULT now()
      )
    `;

    await targetDb`
      CREATE TABLE IF NOT EXISTS user_chats (
        telegram_id BIGINT NOT NULL,
        chat_id BIGINT NOT NULL,
        PRIMARY KEY (telegram_id, chat_id)
      )
    `;

    await targetDb`
      CREATE TABLE IF NOT EXISTS broadcast_logs (
        id BIGSERIAL PRIMARY KEY,
        broadcast_id TEXT NOT NULL,
        telegram_id BIGINT NOT NULL,
        first_name TEXT,
        username TEXT,
        status TEXT NOT NULL,
        error_reason TEXT,
        message_id BIGINT,
        media_type TEXT,
        caption TEXT,
        created_at TIMESTAMPTZ DEFAULT now()
      )
    `;
    await targetDb`CREATE INDEX IF NOT EXISTS idx_broadcast_logs_bid ON broadcast_logs (broadcast_id)`.catch(() => {});

    await targetDb`
      CREATE TABLE IF NOT EXISTS afk_status (
        telegram_id BIGINT NOT NULL PRIMARY KEY,
        reason TEXT DEFAULT '',
        set_at TIMESTAMPTZ DEFAULT now(),
        media_file_id TEXT,
        media_type TEXT,
        username TEXT,
        first_name TEXT
      )
    `;

    await targetDb`
      CREATE TABLE IF NOT EXISTS bot_state (
        id BIGINT PRIMARY KEY DEFAULT 1,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        updated_at TIMESTAMPTZ DEFAULT now(),
        CONSTRAINT single_row CHECK (id = 1)
      )
    `;

    await targetDb`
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

    await targetDb`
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

    await targetDb`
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

    await targetDb`
      CREATE TABLE IF NOT EXISTS group_notes (
        chat_id BIGINT NOT NULL,
        note_name TEXT NOT NULL,
        note_text TEXT NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT now(),
        PRIMARY KEY (chat_id, note_name)
      )
    `;

    await targetDb`
      CREATE TABLE IF NOT EXISTS group_rules (
        chat_id BIGINT PRIMARY KEY,
        rules_text TEXT NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT now()
      )
    `;

    await targetDb`
      CREATE TABLE IF NOT EXISTS group_locks (
        chat_id BIGINT PRIMARY KEY,
        locked_types TEXT[] DEFAULT '{}',
        updated_at TIMESTAMPTZ DEFAULT now()
      )
    `;

    await targetDb`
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
        flood_protection_enabled BOOLEAN DEFAULT TRUE,
        flood_threshold INT DEFAULT 5,
        mass_delete_protection BOOLEAN DEFAULT TRUE,
        mass_invite_protection BOOLEAN DEFAULT TRUE,
        link_scanner_enabled BOOLEAN DEFAULT TRUE,
        link_whitelist TEXT[] DEFAULT '{}',
        updated_at TIMESTAMPTZ DEFAULT now()
      )
    `;

    await targetDb`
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

    await targetDb`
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

    await targetDb`
      CREATE TABLE IF NOT EXISTS daily_couple_log (
        chat_id BIGINT PRIMARY KEY,
        sent_at TIMESTAMPTZ DEFAULT now(),
        user1_id BIGINT,
        user1_name TEXT,
        user2_id BIGINT,
        user2_name TEXT
      )
    `;

    await targetDb`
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
    `;
    await targetDb`CREATE INDEX IF NOT EXISTS idx_message_counts_chat_date ON message_counts (chat_id, count_date)`.catch(() => {});

    await targetDb`
      CREATE TABLE IF NOT EXISTS group_settings (
        chat_id BIGINT PRIMARY KEY,
        auto_responses BOOLEAN DEFAULT TRUE,
        welcome_enabled BOOLEAN DEFAULT TRUE,
        welcome_message TEXT DEFAULT '',
        goodbye_enabled BOOLEAN DEFAULT FALSE,
        goodbye_message TEXT DEFAULT '',
        roast_enabled BOOLEAN DEFAULT TRUE,
        rizz_enabled BOOLEAN DEFAULT TRUE,
        slang_enabled BOOLEAN DEFAULT TRUE,
        couple_enabled BOOLEAN DEFAULT TRUE,
        nsfw_filter_enabled BOOLEAN DEFAULT FALSE,
        updated_at TIMESTAMPTZ DEFAULT now()
      )
    `;

    await targetDb`
      CREATE TABLE IF NOT EXISTS bot_sent_messages (
        chat_id BIGINT NOT NULL,
        message_id BIGINT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT now(),
        PRIMARY KEY (chat_id, message_id)
      )
    `;
    await targetDb`CREATE INDEX IF NOT EXISTS idx_bot_sent_messages_chat_id ON bot_sent_messages (chat_id, message_id DESC)`.catch(() => {});

    await targetDb`
      CREATE TABLE IF NOT EXISTS group_moods (
        chat_id BIGINT PRIMARY KEY,
        mood TEXT,
        expires_at TIMESTAMPTZ
      )
    `;

    await targetDb`
      CREATE TABLE IF NOT EXISTS user_threads (
        id BIGSERIAL PRIMARY KEY,
        user_id BIGINT NOT NULL,
        chat_id BIGINT NOT NULL,
        role TEXT NOT NULL,
        text TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT now()
      )
    `;
    await targetDb`CREATE INDEX IF NOT EXISTS idx_user_threads_lookup ON user_threads (chat_id, user_id, id DESC)`.catch(() => {});

    await targetDb`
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
        is_active BOOLEAN DEFAULT TRUE,
        user_name TEXT
      )
    `;

    await targetDb`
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
    `;
    await targetDb`CREATE INDEX IF NOT EXISTS idx_user_learning_insights_lookup ON user_learning_insights (chat_id, user_id, is_active)`.catch(() => {});

    await targetDb`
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
    `;
    await targetDb`CREATE INDEX IF NOT EXISTS idx_group_memory_lookup ON group_memory (chat_id, is_active)`.catch(() => {});

    await targetDb`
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

    await targetDb`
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
    await targetDb`CREATE INDEX IF NOT EXISTS idx_group_events_chat ON group_events (chat_id, created_at DESC)`.catch(() => {});
    await targetDb`CREATE INDEX IF NOT EXISTS idx_group_events_type ON group_events (event_type, created_at DESC)`.catch(() => {});

    await targetDb`
      CREATE TABLE IF NOT EXISTS bot_group_memory (
        chat_id BIGINT PRIMARY KEY,
        memory TEXT DEFAULT '',
        updated_at TIMESTAMPTZ DEFAULT now()
      )
    `;

    await targetDb`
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
        sticker_file_id TEXT,
        photo_file_id TEXT,
        media_url TEXT,
        telegram_msg_id BIGINT,
        reply_to_msg_id BIGINT,
        reply_to_name TEXT,
        created_at TIMESTAMPTZ DEFAULT now()
      )
    `;
    await targetDb`CREATE INDEX IF NOT EXISTS idx_chat_messages_group_date ON chat_messages(group_id, created_at)`.catch(() => {});
    await targetDb`CREATE INDEX IF NOT EXISTS idx_chat_messages_user_date ON chat_messages(user_id, created_at)`.catch(() => {});
    await targetDb`CREATE INDEX IF NOT EXISTS idx_chat_messages_group_id_desc ON chat_messages(group_id, id DESC)`.catch(() => {});
    await targetDb`CREATE INDEX IF NOT EXISTS idx_chat_messages_id_desc ON chat_messages(id DESC)`.catch(() => {});

    await targetDb`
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

    await targetDb`
      CREATE TABLE IF NOT EXISTS group_style (
        group_id BIGINT PRIMARY KEY,
        overall_tone TEXT,
        trending_slang TEXT[],
        active_hours TEXT,
        meme_references TEXT[],
        last_updated TIMESTAMPTZ
      )
    `;

    await targetDb`
      CREATE TABLE IF NOT EXISTS processed_updates (
        update_id BIGINT PRIMARY KEY,
        created_at TIMESTAMPTZ DEFAULT now()
      )
    `;

    await targetDb`
      CREATE TABLE IF NOT EXISTS extracted_links (
        id BIGSERIAL PRIMARY KEY,
        group_id BIGINT NOT NULL,
        url TEXT NOT NULL,
        sender TEXT,
        created_at TIMESTAMPTZ DEFAULT now()
      )
    `;

    await targetDb`
      CREATE TABLE IF NOT EXISTS saved_quotes (
        id SERIAL PRIMARY KEY,
        quote_text TEXT NOT NULL,
        author_name TEXT NOT NULL,
        added_by_name TEXT,
        group_id BIGINT,
        created_at TIMESTAMPTZ DEFAULT now()
      )
    `;

    await targetDb`
      CREATE TABLE IF NOT EXISTS tag_opt_outs (
        telegram_id BIGINT NOT NULL,
        chat_id BIGINT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT now(),
        PRIMARY KEY (telegram_id, chat_id)
      )
    `;

    await targetDb`
      CREATE TABLE IF NOT EXISTS pack_jobs (
        id BIGSERIAL PRIMARY KEY,
        job_id TEXT UNIQUE NOT NULL,
        user_id BIGINT NOT NULL,
        chat_id BIGINT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING',
        total_items INT NOT NULL DEFAULT 0,
        processed_items INT NOT NULL DEFAULT 0,
        pack_name TEXT,
        pack_title TEXT,
        error_message TEXT,
        created_at TIMESTAMPTZ DEFAULT now(),
        updated_at TIMESTAMPTZ DEFAULT now()
      )
    `;

    await targetDb`
      CREATE TABLE IF NOT EXISTS chat_modes (
        chat_id BIGINT PRIMARY KEY,
        mode TEXT NOT NULL DEFAULT 'normal',
        updated_at TIMESTAMPTZ DEFAULT now()
      )
    `;

    await targetDb`
      CREATE TABLE IF NOT EXISTS user_flood_limits (
        user_id BIGINT PRIMARY KEY,
        max_rate INT DEFAULT 5,
        updated_at TIMESTAMPTZ DEFAULT now()
      )
    `;

    await targetDb`
      INSERT INTO bot_state (id, is_active) VALUES (1, TRUE)
      ON CONFLICT (id) DO NOTHING
    `;

    console.log("All tables created successfully on new CockroachDB!");

    // Check count of tables
    const created = await targetDb`
      SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'
    `;
    console.log(`Verified: ${created.length} tables now exist on new CockroachDB!`);

  } catch (err) {
    console.error("Migration error:", err);
  } finally {
    await targetDb.end();
    await sourceDb.end();
  }
}

main();
