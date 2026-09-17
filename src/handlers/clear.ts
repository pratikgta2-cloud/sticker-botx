import { Context } from "grammy";
import { clearChatHistory } from "../services/chat-history.js";
import { clearUserMemoryDb } from "../services/memory-engine.js";
import { getLangForContext } from "../utils/i18n.js";
import { isOwner } from "../config.js";

export async function clearHandler(ctx: Context) {
  const replyToId = ctx.message?.message_id;

  if (!ctx.chat) return;

  const userId = ctx.from?.id;
  if (!userId) return;

  const lang = await getLangForContext(ctx);

  // If in a group/supergroup, check if user is admin or bot owner
  if (ctx.chat.type !== "private") {
    try {
      const member = await ctx.api.getChatMember(ctx.chat.id, userId);
      const isAdminOrOwner =
        isOwner(userId) ||
        member.status === "administrator" ||
        member.status === "creator";

      if (!isAdminOrOwner) {
        await ctx.reply(
          lang === "en"
            ? "❌ Only group admins or bot owner can clear context!"
            : "❌ Sirf group admins ya bot owner hi context clear kar sakte hain!",
          {
            reply_to_message_id: replyToId,
          }
        );
        return;
      }
    } catch (err) {
      // Fallback in case of API error, allow bot owner
      if (!isOwner(userId)) {
        return;
      }
    }
  }

  const args = ctx.message?.text?.replace(/^\/(clear|reset)\s*/i, "").trim().toLowerCase();
  
  if (args === "memory") {
    if (!isOwner(userId)) {
      await ctx.reply(
        lang === "en"
          ? "❌ Only the bot owner can clear memory records! 🛡️"
          : "❌ Sirf bot owner hi memory records clear kar sakte hain! 🛡️",
        {
          reply_to_message_id: replyToId,
        }
      );
      return;
    }
    // Clear long-term user memory
    await clearUserMemoryDb(ctx.chat.id, userId);
    await ctx.reply(
      lang === "en"
        ? "🧹 **Your learned memories (facts/traits) for this group have been reset!** 🐱"
        : "🧹 **Aapki learned memory (facts/traits) is group ke liye soft-delete ho gayi hai!** 🐱",
      {
        reply_to_message_id: replyToId,
        parse_mode: "Markdown",
      }
    );
  } else {
    // Clear chat history cache
    clearChatHistory(ctx.chat.id);
    await ctx.reply(
      lang === "en"
        ? "🧹 **Conversation context and history cleared!**\nFresh responses will start from now. 🐱"
        : "🧹 **Old context/history clear ho gaya hai!**\nAb fresh messages pe roasts aur baatein hongi. 🐱",
      {
        reply_to_message_id: replyToId,
        parse_mode: "Markdown",
      }
    );
  }
}
