import dotenv from "dotenv";
dotenv.config();
import { sql, initDB } from "../src/db/index.js";

const BOT_TOKEN = process.env.BOT_TOKEN;

async function test() {
  await initDB();
  const rows = await sql`SELECT chat_id, user_id, message_text FROM chat_history ORDER BY id DESC LIMIT 1`;
  console.log("Recent chat row:", rows);

  if (rows.length > 0) {
    const { chat_id, user_id } = rows[0];
    console.log(`Testing sendMessage to chat_id: ${chat_id}, receiver_user_id: ${user_id}`);

    const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chat_id,
        text: "🧪 Ephemeral Test Message",
        ephemeral_message_parameters: {
          receiver_user_id: Number(user_id)
        }
      })
    });

    const data = await res.json();
    console.log("Telegram Response with ephemeral_message_parameters:", JSON.stringify(data, null, 2));
  }
  process.exit(0);
}

test().catch(console.error);
