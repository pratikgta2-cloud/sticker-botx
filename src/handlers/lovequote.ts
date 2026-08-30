import { Context } from "grammy";
import { generateLoveQuote } from "../services/love-ai.js";
import { getLangForContext } from "../utils/i18n.js";

export async function lovequoteHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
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

  const statusMsg = await ctx.reply(lang === "en" ? "💕 Writing romantic lines..." : "💕 Pyaar ki lines likh raha hai...", { reply_to_message_id: replyToId });

  try {
    const quote = await generateLoveQuote(lang);
    await ctx.reply(quote, {
      parse_mode: "HTML",
      reply_to_message_id: replyToId,
    });
    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
  } catch (err) {
    console.error("LoveQuote error:", err);
    try {
      await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
    } catch (e) {}
  }
}
