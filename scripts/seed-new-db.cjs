const postgres = require("postgres");

const NEW_DB_URL = "postgresql://pratik:PXj4ql8IF-S12WwuFuGYgw@leaner-buffalo-34862.j77.aws-ap-south-1.cockroachlabs.cloud:26257/defaultdb?sslmode=verify-full";
const SOURCE_DB_URL = "postgresql://postgres.wzzkhoonadvmrnucmpfr:Pratik%408310@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres";

async function copyData() {
  const targetDb = postgres(NEW_DB_URL, { ssl: "require", max: 2, connect_timeout: 15 });
  const sourceDb = postgres(SOURCE_DB_URL, { ssl: "require", max: 2, connect_timeout: 15 });

  try {
    console.log("Recreating group_settings table...");
    await targetDb.unsafe(`DROP TABLE IF EXISTS group_settings`);
    await targetDb.unsafe(`
      CREATE TABLE group_settings (
        chat_id BIGINT PRIMARY KEY,
        welcome_enabled BOOLEAN DEFAULT TRUE,
        goodbye_enabled BOOLEAN DEFAULT TRUE,
        roulette_mode TEXT DEFAULT 'off',
        chatbot_enabled BOOLEAN DEFAULT FALSE,
        genre_mode BOOLEAN DEFAULT FALSE,
        last_proactive_at TIMESTAMPTZ DEFAULT NULL,
        insta_enabled BOOLEAN DEFAULT FALSE,
        lang TEXT DEFAULT 'en',
        last_groupbrain_run TIMESTAMPTZ DEFAULT NULL,
        updated_at TIMESTAMPTZ DEFAULT now()
      )
    `);

    console.log("Copying group_settings from Supabase...");
    const settings = await sourceDb`SELECT * FROM group_settings`;
    for (const s of settings) {
      await targetDb`
        INSERT INTO group_settings (
          chat_id, welcome_enabled, goodbye_enabled, roulette_mode,
          chatbot_enabled, genre_mode, last_proactive_at, insta_enabled,
          lang, last_groupbrain_run, updated_at
        ) VALUES (
          ${s.chat_id}, ${s.welcome_enabled}, ${s.goodbye_enabled}, ${s.roulette_mode},
          ${s.chatbot_enabled}, ${s.genre_mode}, ${s.last_proactive_at}, ${s.insta_enabled},
          ${s.lang}, ${s.last_groupbrain_run}, ${s.updated_at}
        )
        ON CONFLICT (chat_id) DO NOTHING
      `.catch((e) => console.log("group_settings row err:", e.message));
    }
    console.log(`Copied ${settings.length} group_settings.`);

    console.log("Copying group_metadata from Supabase...");
    const meta = await sourceDb`SELECT * FROM group_metadata`;
    for (const m of meta) {
      await targetDb`
        INSERT INTO group_metadata (chat_id, title, members_count, admin_name, admin_username, invite_link, last_updated)
        VALUES (${m.chat_id}, ${m.title}, ${m.members_count}, ${m.admin_name}, ${m.admin_username}, ${m.invite_link}, ${m.last_updated})
        ON CONFLICT (chat_id) DO NOTHING
      `.catch((e) => console.log("group_metadata row err:", e.message));
    }
    console.log(`Copied ${meta.length} group_metadata.`);

    console.log("Copying top 1000 user memories from Supabase...");
    const userMems = await sourceDb`SELECT * FROM user_memory ORDER BY last_reinforced DESC LIMIT 1000`;
    for (const um of userMems) {
      await targetDb`
        INSERT INTO user_memory (user_id, chat_id, fact_type, fact_text, confidence, reinforce_count, first_seen, last_reinforced, is_active, user_name)
        VALUES (${um.user_id}, ${um.chat_id}, ${um.fact_type}, ${um.fact_text}, ${um.confidence}, ${um.reinforce_count}, ${um.first_seen}, ${um.last_reinforced}, ${um.is_active}, ${um.user_name})
      `.catch(() => {});
    }
    console.log(`Copied ${userMems.length} user memories.`);

    console.log("Copying top 500 group memories from Supabase...");
    const groupMems = await sourceDb`SELECT * FROM group_memory ORDER BY last_reinforced DESC LIMIT 500`;
    for (const gm of groupMems) {
      await targetDb`
        INSERT INTO group_memory (chat_id, fact_type, fact_text, confidence, reinforce_count, first_seen, last_reinforced, is_active)
        VALUES (${gm.chat_id}, ${gm.fact_type}, ${gm.fact_text}, ${gm.confidence}, ${gm.reinforce_count}, ${gm.first_seen}, ${gm.last_reinforced}, ${gm.is_active})
      `.catch(() => {});
    }
    console.log(`Copied ${groupMems.length} group memories.`);

    console.log("Data seeding to new CockroachDB completed successfully!");
  } catch (err) {
    console.error("Error copying data:", err);
  } finally {
    await targetDb.end();
    await sourceDb.end();
  }
}

copyData();
