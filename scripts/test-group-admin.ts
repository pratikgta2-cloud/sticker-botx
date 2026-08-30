import dotenv from "dotenv";
dotenv.config();
import postgres from "postgres";

const BOT_TOKEN = process.env.BOT_TOKEN;
const sql = postgres(process.env.DATABASE_URL!);

async function test() {
  const groups = await sql`SELECT chat_id FROM group_settings LIMIT 5`;
  console.log("Groups:", groups);
  for (const g of groups) {
    try {
      const memberRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getChatMember?chat_id=${g.chat_id}&user_id=8758582365`);
      const memberData = await memberRes.json();
      console.log(`Chat ${g.chat_id} bot status:`, memberData.result?.status);

      if (memberData.result?.status === "administrator") {
        console.log(`Bot IS admin in chat ${g.chat_id}! Testing ephemeral send:`);
        const ephemRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: g.chat_id,
            text: "🧪 Ephemeral Admin Test",
            ephemeral_message_parameters: {
              receiver_user_id: 8703900525
            }
          })
        });
        const ephemData = await ephemRes.json();
        console.log("Ephemeral Result:", JSON.stringify(ephemData, null, 2));
        break;
      }
    } catch (e) {
      console.log("Error checking chat:", g.chat_id, e.message);
    }
  }
  process.exit(0);
}

test();
