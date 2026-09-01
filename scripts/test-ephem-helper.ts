import dotenv from "dotenv";
dotenv.config();
import { Bot, Context } from "grammy";
import { replyEphemeral } from "../src/utils/ephemeral.js";
import postgres from "postgres";

const BOT_TOKEN = process.env.BOT_TOKEN!;
const bot = new Bot(BOT_TOKEN);
const sql = postgres(process.env.DATABASE_URL_2 || process.env.DATABASE_URL!);

async function test() {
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

    console.log(`Testing replyEphemeral for group ${groupId}, user ${targetUserId}`);

    // Mock Context
    const mockCtx = {
      chat: { id: groupId, type: "supergroup" },
      from: { id: targetUserId, first_name: target.first_name },
      api: bot.api,
      reply: async (text: string, opts: any) => {
        console.log("Fallback reply called:", text);
      }
    } as unknown as Context;

    const res = await replyEphemeral(
      mockCtx,
      `🎭 <b>MEME MAKER STUDIO 2.0</b> 💬\nKisi photo/sticker ko reply karein:\n• <code>/mmfs &lt;text&gt;</code>\n• <code>/mmf top | bottom</code>`,
      { parse_mode: "HTML" }
    );

    console.log("replyEphemeral result:", res);
  }
  process.exit(0);
}

test().catch(console.error);
