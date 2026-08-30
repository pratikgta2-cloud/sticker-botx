import dotenv from "dotenv";
dotenv.config();
import postgres from "postgres";

const BOT_TOKEN = process.env.BOT_TOKEN;
const sql = postgres(process.env.DATABASE_URL_2 || process.env.DATABASE_URL!);

async function test() {
  const rows = await sql`SELECT user_id, first_name FROM users ORDER BY updated_at DESC LIMIT 1`;
  console.log("Recent user:", rows);
  
  if (rows.length > 0) {
    const user_id = Number(rows[0].user_id);
    console.log(`Testing sendMessage directly to user ${user_id} with ephemeral parameter:`);

    const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: user_id,
        text: "🧪 Testing ephemeral message delivery",
        ephemeral_message_parameters: {
          receiver_user_id: user_id
        }
      })
    });
    const resData = await res.json();
    console.log("Direct API response:", JSON.stringify(resData, null, 2));
  }
  process.exit(0);
}

test().catch(console.error);
