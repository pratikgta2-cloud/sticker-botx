import { sql, initDB } from "../src/db/index.js";

async function run() {
  await initDB();
  await sql`
    CREATE TABLE IF NOT EXISTS num_lookup_logs (
      id BIGSERIAL PRIMARY KEY,
      key_code TEXT,
      searched_number TEXT NOT NULL,
      user_id BIGINT NOT NULL,
      username TEXT,
      first_name TEXT,
      chat_id BIGINT NOT NULL,
      chat_title TEXT,
      results_count INT DEFAULT 0,
      records_preview TEXT,
      status TEXT DEFAULT 'success',
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_num_lookup_logs_key ON num_lookup_logs(key_code)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_num_lookup_logs_user ON num_lookup_logs(user_id)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_num_lookup_logs_created ON num_lookup_logs(created_at DESC)`;
  console.log("✅ Table num_lookup_logs created and indexed in Neon DB");
  process.exit(0);
}

run().catch(console.error);
