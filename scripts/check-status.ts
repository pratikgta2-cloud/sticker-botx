import { BOT_TOKEN } from "../src/config.js";
import { initDB, sql } from "../src/db/index.js";

async function check() {
  console.log("Checking BOT_TOKEN:", BOT_TOKEN ? `${BOT_TOKEN.slice(0, 10)}...` : "EMPTY");
  
  try {
    const meRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getMe`);
    console.log("GetMe:", await meRes.json());
  } catch (e: any) {
    console.error("GetMe error:", e.message);
  }

  try {
    const whRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getWebhookInfo`);
    console.log("WebhookInfo:", await whRes.json());
  } catch (e: any) {
    console.error("WebhookInfo error:", e.message);
  }

  try {
    await initDB();
    const count = await sql`SELECT COUNT(*)::integer as c FROM chat_messages`;
    console.log("DB chat_messages count:", count);
  } catch (e: any) {
    console.error("DB error:", e.message);
  }
}

check().then(() => process.exit(0)).catch((e) => {
  console.error(e);
  process.exit(1);
});
