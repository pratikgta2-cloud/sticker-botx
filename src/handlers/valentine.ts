import { Context } from "grammy";
import { generateValentineMessage } from "../services/love-ai.js";
import { getLangForContext } from "../utils/i18n.js";

export async function valentineHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const lang = await getLangForContext(ctx);

  if (ctx.chat?.type === "private") {
    await ctx.reply(
      lang === "en"
        ? "💝 This command only works in group chats!"
        : "💝 Ye command sirf groups mein kaam karta hai!",
      {
        reply_to_message_id: replyToId,
      }
    );
    return;
  }

  let targetName: string | undefined;

  // Case 1: Replying to someone's message
  if (ctx.message?.reply_to_message?.from) {
    const from = ctx.message.reply_to_message.from;
    targetName = from.first_name || from.username || undefined;
  }

  // Case 2: @username mention in the command text
  if (!targetName) {
    const text = ctx.message?.text || "";
    const mentionMatch = text.match(/@(\w+)/);
    if (mentionMatch) {
      targetName = `@${mentionMatch[1]}`;
    }
  }

  // Case 3: Name typed after the command
  if (!targetName) {
    const nameArg = ctx.message?.text?.replace(/^\/valentine\s*/, "").trim();
    if (nameArg && !nameArg.startsWith("/")) {
      targetName = nameArg;
    }
  }

  if (!targetName) {
    await ctx.reply(
      lang === "en"
        ? "Usage: /valentine @username\nOr reply to someone's message with /valentine! 💕"
        : "Usage: /valentine @username\nYa kisi ke message pe reply karke /valentine lagao! 💕",
      { reply_to_message_id: replyToId }
    );
    return;
  }
  const statusMsg = await ctx.reply(lang === "en" ? "💝 Writing valentine message..." : "💝 Valentine message likh raha hai...", { reply_to_message_id: replyToId });

  try {
    const message = await generateValentineMessage(targetName, lang);
    await ctx.reply(message, {
      parse_mode: "HTML",
      reply_to_message_id: replyToId,
    });
    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
  } catch (err) {
    console.error("Valentine error:", err);
    try {
      await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
    } catch (e) {}
  }
}
