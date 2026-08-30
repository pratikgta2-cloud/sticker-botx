import { Context } from "grammy";
import { generateLoveAdvice } from "../services/love-ai.js";
import { getLangForContext } from "../utils/i18n.js";

export async function loveadviceHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const situation = ctx.message?.text?.replace(/^\/loveadvice\s*/, "").trim();
  const lang = await getLangForContext(ctx);

  if (ctx.chat?.type === "private") {
    await ctx.reply(
      lang === "en"
        ? "💔 This command only works in group chats!"
        : "💔 Ye command sirf groups mein kaam karta hai!",
      {
        reply_to_message_id: replyToId,
      }
    );
    return;
  }

  if (!situation) {
    await ctx.reply(
      lang === "en"
        ? "Usage: /loveadvice <situation>\nExample: /loveadvice crush left me on seen 💀"
        : "Usage: /loveadvice <situation>\nExample: /loveadvice crush left me on seen 💀",
      { reply_to_message_id: replyToId }
    );
    return;
  }

  const statusMsg = await ctx.reply(lang === "en" ? "💘 Love advisor is thinking..." : "💘 Love advisor soch raha hai...", { reply_to_message_id: replyToId });

  try {
    const advice = await generateLoveAdvice(situation, lang);
    await ctx.reply(advice, {
      parse_mode: "HTML",
      reply_to_message_id: replyToId,
    });
    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
  } catch (err) {
    console.error("LoveAdvice error:", err);
    try {
      await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
    } catch (e) {}
  }
}
