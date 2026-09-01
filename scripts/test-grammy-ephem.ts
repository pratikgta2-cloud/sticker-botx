import dotenv from "dotenv";
dotenv.config();
import { Bot } from "grammy";
import postgres from "postgres";

const BOT_TOKEN = process.env.BOT_TOKEN!;
const bot = new Bot(BOT_TOKEN);
const sql = postgres(process.env.DATABASE_URL_2 || process.env.DATABASE_URL!);

async function testGrammy() {
  const rows = await sql`
    SELECT uc.chat_id, uc.telegram_id, u.first_name 
    FROM user_chats uc
    JOIN users u ON u.telegram_id = uc.telegram_id
    WHERE uc.chat_id < 0
    LIMIT 1
  `;

  if (rows.length > 0) {
    const target = rows[0];
    const groupId = Number(target.chat_id);
    const targetUserId = Number(target.telegram_id);

    console.log(`Testing grammY raw sendMessage with ephemeral params to ${groupId} for ${targetUserId}`);

    // grammY allows passing any extra parameters in the other options object:
    const res = await bot.api.raw.sendMessage({
      chat_id: groupId,
      text: `✨ [grammY Test] Ephemeral mention for ${target.first_name}!`,
      ephemeral_message_parameters: {
        receiver_user_id: targetUserId
      }
    });

    console.log("grammY response:", res);
  }
  process.exit(0);
}

testGrammy().catch(console.error);
