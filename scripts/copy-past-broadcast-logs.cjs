const postgres = require("postgres");

const NEW_DB_URL = "postgresql://pratik:PXj4ql8IF-S12WwuFuGYgw@leaner-buffalo-34862.j77.aws-ap-south-1.cockroachlabs.cloud:26257/defaultdb?sslmode=verify-full";
const NEON_DB_URL = "postgresql://neondb_owner:npg_XaO0zni4tWMV@ep-lively-cell-axlb1vw5-pooler.c-4.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require";

async function copyBroadcastLogs() {
  const targetDb = postgres(NEW_DB_URL, { ssl: "require", max: 2, connect_timeout: 15 });
  const sourceDb = postgres(NEON_DB_URL, { ssl: "require", max: 2, connect_timeout: 15 });

  try {
    console.log("Fetching past broadcast logs from Neon...");
    const logs = await sourceDb`SELECT * FROM broadcast_logs ORDER BY created_at ASC`;
    console.log(`Found ${logs.length} past broadcast logs in Neon.`);

    let inserted = 0;
    for (const l of logs) {
      await targetDb`
        INSERT INTO broadcast_logs (
          broadcast_id, telegram_id, first_name, username,
          status, error_reason, message_id, media_type, caption, created_at
        ) VALUES (
          ${l.broadcast_id}, ${l.telegram_id}, ${l.first_name}, ${l.username},
          ${l.status}, ${l.error_reason}, ${l.message_id}, ${l.media_type}, ${l.caption}, ${l.created_at}
        )
      `.catch(() => {});
      inserted++;
    }
    console.log(`Copied ${inserted} broadcast logs into new CockroachDB!`);

    const [{ count }] = await targetDb`SELECT count(*) FROM broadcast_logs`;
    console.log(`Total broadcast_logs in new CockroachDB now: ${count}`);
  } catch (err) {
    console.error("Error copying broadcast logs:", err);
  } finally {
    await targetDb.end();
    await sourceDb.end();
  }
}

copyBroadcastLogs();
