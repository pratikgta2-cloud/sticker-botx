import { Context } from "grammy";
import { sql } from "../db/index.js";
import { generateGroupBrainReport } from "../services/groupbrain-engine.js";
import { isOwner } from "../config.js";

/**
 * /groupbrain command handler.
 * Analyzes collective learned data across group members and generates a Group Brain Report.
 */
export async function groupBrainHandler(ctx: Context) {
  if (!ctx.chat || ctx.chat.type === "private") {
    await ctx.reply("🧠 `/groupbrain` command group chats ke liye hai! Group mein try karo. 👥", {
      parse_mode: "Markdown",
    });
    return;
  }

  const chatId = ctx.chat.id;
  const replyToId = ctx.message?.message_id;
  const userId = ctx.from?.id || 0;

  if (!isOwner(userId)) {
    await ctx.reply("❌ Sirf bot owner hi Group Brain analyze/execute kar sakte hain! 🛡️", {
      reply_to_message_id: replyToId,
    });
    return;
  }

  // 1. Cooldown Check (1 run per group per 12 hours)
  try {
    const [settRow] = await sql`
      SELECT last_groupbrain_run FROM group_settings WHERE chat_id = ${chatId}
    `;

    if (settRow && settRow.last_groupbrain_run && !isOwner(userId)) {
      const lastRun = new Date(settRow.last_groupbrain_run).getTime();
      const elapsedHours = (Date.now() - lastRun) / (1000 * 60 * 60);
      if (elapsedHours < 12) {
        const remainingHours = Math.ceil(12 - elapsedHours);
        await ctx.reply(`🧠 GroupBrain report ek din mein 1-2 baar hi run hoti hai! Dobara try kar ${remainingHours}h baad. 😌`, {
          reply_to_message_id: replyToId,
        });
        return;
      }
    }
  } catch (err) {
    console.error("[GroupBrain] Cooldown check error:", err);
  }

  const statusMsg = await ctx.reply("🧠 *Group ke saare members ki personality aur group culture analyze kar rahi hu...* ⏳", {
    parse_mode: "Markdown",
    reply_to_message_id: replyToId,
  });

  try {
    const result = await generateGroupBrainReport(chatId);

    if (!result) {
      await ctx.api.editMessageText(
        chatId,
        statusMsg.message_id,
        "😄 Abhi itna data nahi hai group ka! Thoda aur baatein aur messages hone do phir `/groupbrain` try karna. ✨",
        { parse_mode: "Markdown" }
      ).catch(() => {});
      return;
    }

    // 2. Save in DB logs & update last run timestamp
    await sql`
      INSERT INTO groupbrain_logs (group_id, report_text, vibe_score)
      VALUES (${chatId}, ${result.reportText}, ${result.vibeScore})
    `.catch(() => {});

    await sql`
      INSERT INTO group_settings (chat_id, last_groupbrain_run)
      VALUES (${chatId}, now())
      ON CONFLICT (chat_id) DO UPDATE SET last_groupbrain_run = now()
    `.catch(() => {});

    await ctx.api.editMessageText(
      chatId,
      statusMsg.message_id,
      result.reportText,
      { parse_mode: "Markdown" }
    ).catch(() => {});

  } catch (err: any) {
    console.error("[GroupBrain] Handler error:", err);
    await ctx.api.editMessageText(
      chatId,
      statusMsg.message_id,
      "❌ GroupBrain report generate karne mein error aaya. Please try again later!"
    ).catch(() => {});
  }
}
