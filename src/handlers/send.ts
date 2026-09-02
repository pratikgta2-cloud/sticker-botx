import { Context } from "grammy";
import { isOwner } from "../config.js";

export async function sendHandler(ctx: Context) {
  const msg = ctx.message;
  if (!msg || !ctx.chat) return;

  const text = msg.text?.replace(/^\/(?:send|echo)(?:@\w+)?\s*/i, "").trim();
  const replyToId = msg.reply_to_message?.message_id;

  if (!text) {
    await ctx.reply(
      "ℹ️ <b>Usage:</b> <code>/send &lt;text&gt;</code>\n" +
      "Bot aapke diye hue text ko group ya DM me bhej dega (aur command delete kar dega).\n\n" +
      "<i>Tip: Kisi ke message par reply karke bhi /send use kar sakte ho!</i>",
      {
        parse_mode: "HTML",
        reply_parameters: { message_id: msg.message_id },
      }
    );
    return;
  }

  const userId = ctx.from?.id;

  // Security check: Only Bot Owners or Group Admins can make the bot talk
  if (!isOwner(userId)) {
    if (ctx.chat.type !== "private") {
      try {
        const member = await ctx.getChatMember(userId!);
        if (member.status !== "administrator" && member.status !== "creator") {
          await ctx.reply("❌ Ye command sirf Bot Owner aur Group Admins ke liye hai!", {
            reply_parameters: { message_id: msg.message_id },
          });
          return;
        }
      } catch {
        return;
      }
    }
  }

  // Attempt to delete the original /send command for clean presentation
  try {
    await ctx.deleteMessage();
  } catch {}

  // Send message as bot (attempt HTML first, fallback to raw text)
  try {
    await ctx.reply(text, {
      parse_mode: "HTML",
      reply_parameters: replyToId ? { message_id: replyToId, allow_sending_without_reply: true } : undefined,
    });
  } catch {
    await ctx.reply(text, {
      reply_parameters: replyToId ? { message_id: replyToId, allow_sending_without_reply: true } : undefined,
    });
  }
}
