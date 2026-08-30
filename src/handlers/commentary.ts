import { Context } from "grammy";
import { generateCommentary } from "../services/commentary.js";
import { getChatHistoryAsync } from "../services/chat-history.js";
import { afterCommentaryKeyboard } from "../utils/keyboard.js";
import { getLangForContext } from "../utils/i18n.js";

export async function commentaryHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const lang = await getLangForContext(ctx);
  const isEn = lang === "en";

  if (!ctx.chat || ctx.chat.type === "private") {
    await ctx.reply(
      isEn ? "📝 This command only works in group chats!" : "📝 Ye command sirf groups mein kaam karta hai!",
      {
        reply_to_message_id: replyToId,
      }
    );
    return;
  }
  const msg = await ctx.reply(isEn ? "🎙️ Reading chat history..." : "🏏 Chat history padh raha hai...", { reply_to_message_id: replyToId });

  try {
    const chatId = ctx.chat.id;
    let history = await getChatHistoryAsync(chatId, 15);

    if (history.length === 0) {
      const senderName = ctx.from?.first_name || ctx.from?.username || "Player";
      history = [
        {
          name: senderName,
          text: isEn ? `Live commentary request for ${ctx.chat.title || "Group"} match!` : `IPL commentary request for ${ctx.chat.title || "Group"} match!`,
          userId: ctx.from?.id || 0,
          username: ctx.from?.username,
          timestamp: Date.now(),
          messageId: 0,
        },
      ];
    }

    await ctx.api.editMessageText(ctx.chat.id, msg.message_id, isEn ? "🎙️ Generating commentary..." : "🎙️ Commentary generate ho raha hai...");

    const commentary = await generateCommentary(history, lang);


    await ctx.reply(commentary, {
      reply_markup: afterCommentaryKeyboard(),
      reply_to_message_id: replyToId,
    });
    await ctx.api.deleteMessage(ctx.chat.id, msg.message_id);
  } catch (err) {
    console.error("Commentary error:", err);
    try {
      await ctx.api.deleteMessage(ctx.chat.id, msg.message_id);
    } catch (e) {}
  }
}
