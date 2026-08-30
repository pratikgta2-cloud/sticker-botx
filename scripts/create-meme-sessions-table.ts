import dotenv from "dotenv";
dotenv.config();
import postgres from "postgres";

async function run() {
  const urls = [
    { name: "DATABASE_URL (CockroachDB)", url: process.env.DATABASE_URL },
    { name: "DATABASE_URL_2 (Supabase)", url: process.env.DATABASE_URL_2 },
  ];

  for (const { name, url } of urls) {
    if (!url) continue;
    console.log(`\n--- Creating meme_sessions on ${name} ---`);
    const sql = postgres(url);
    try {
      await sql`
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
        );
      `;
      console.log(`✅ Successfully created meme_sessions table on ${name}!`);

      const testInsert = await sql`
        INSERT INTO meme_sessions (
          user_id, chat_id, sticker_msg_id, control_msg_id, image_base64, is_video, top_text, bottom_text, options_json, updated_at
        ) VALUES (
          12345678, -100123, 111, 222, 'test_base64', false, 'top', 'bottom', '{"style":"classic"}'::jsonb, now()
        )
        ON CONFLICT (user_id) DO UPDATE SET updated_at = now()
        RETURNING user_id;
      `;
      console.log(`✅ Test insert successful on ${name}:`, testInsert);

      await sql`DELETE FROM meme_sessions WHERE user_id = 12345678;`;
      console.log(`✅ Cleaned test row on ${name}.`);
    } catch (e) {
      console.error(`❌ Error on ${name}:`, e.message);
    }
  }
  process.exit(0);
}

run();
