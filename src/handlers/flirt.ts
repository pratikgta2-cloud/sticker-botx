import { Context } from "grammy";
import { generateFlirt } from "../services/love-ai.js";
import { getLangForContext } from "../utils/i18n.js";

export async function flirtHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const lang = await getLangForContext(ctx);

  if (ctx.chat?.type === "private") {
    await ctx.reply(
      lang === "en"
        ? "😏 This command only works in group chats!"
        : "😏 Ye command sirf groups mein kaam karta hai!",
      {
        reply_to_message_id: replyToId,
      }
    );
    return;
  }

  try {
    const line = await generateFlirt(lang);
    await ctx.reply(line, { reply_to_message_id: replyToId });
  } catch (err) {
    console.error("Flirt error:", err);
  }
}
