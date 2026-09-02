import { Context } from "grammy";
import { isOwner } from "../config.js";

export async function sendHandler(ctx: Context) {
  const msg = ctx.message;
  if (!msg || !ctx.chat) return;

  const text = msg.text?.replace(/^\/(?:sen|send|echo)(?:@\w+)?\s*/i, "").trim();
  const replyToMsg = msg.reply_to_message;
  const replyToId = replyToMsg?.message_id;

  const userId = ctx.from?.id;

  // Security check: Only Bot Owner or Group Admins can make the bot talk
  if (!isOwner(userId)) {
    if (ctx.chat.type === "private") {
      await ctx.reply("❌ Ye command sirf Bot Owner ke liye hai!");
      return;
    }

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

  if (!text) {
    await ctx.reply(
      "ℹ️ <b>Usage:</b> <code>/sen &lt;text&gt;</code>\n" +
      "• Kisi ke message par <b>reply</b> karke <code>/sen &lt;text&gt;</code> likhoge toh bot unko reply karke message bhej dega.\n" +
      "• Bina reply ke likhoge toh direct group me bot ka message aayega.\n" +
      "<i>(Aapka /sen wala message turant delete ho jayega)</i>",
      {
        parse_mode: "HTML",
        reply_parameters: { message_id: msg.message_id },
      }
    );
    return;
  }

  // Attempt to delete the original /sen command message for clean presentation
  try {
    await ctx.deleteMessage();
  } catch {}

  // Send message as bot directly replying to target message if replied, or to chat
  const replyParams = replyToId
    ? { message_id: replyToId, allow_sending_without_reply: true }
    : undefined;

  try {
    await ctx.reply(text, {
      parse_mode: "HTML",
      reply_parameters: replyParams,
    });
  } catch {
    // Fallback to plain text if invalid HTML tags were used
    await ctx.reply(text, {
      reply_parameters: replyParams,
    });
  }
}
