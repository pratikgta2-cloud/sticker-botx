import dotenv from "dotenv";
dotenv.config();
import postgres from "postgres";

const BOT_TOKEN = process.env.BOT_TOKEN;
const sql = postgres(process.env.DATABASE_URL_2 || process.env.DATABASE_URL!);

async function main() {
  const rows = await sql`
    SELECT uc.chat_id, uc.telegram_id, u.first_name 
    FROM user_chats uc
    JOIN users u ON u.telegram_id = uc.telegram_id
    WHERE uc.chat_id < 0
    LIMIT 3
  `;
  console.log("Recent group user:", rows);

  if (rows.length > 0) {
    const target = rows[0];
    const groupId = Number(target.chat_id);
    const targetUserId = Number(target.telegram_id);

    console.log(`Sending ephemeral message to Group: ${groupId}, Target User: ${targetUserId} (${target.first_name})`);

    const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: groupId,
        text: `🤫 Test ephemeral message for ${target.first_name}!`,
        ephemeral_message_parameters: {
          receiver_user_id: targetUserId
        }
      })
    });
    const data = await res.json();
    console.log("Response:", JSON.stringify(data, null, 2));
  }
  process.exit(0);
}

main().catch(console.error);
