import { Context } from "grammy";
import { generateMemeText } from "../services/meme.js";
import { getChatHistoryAsync } from "../services/chat-history.js";
import { afterMemeKeyboard } from "../utils/keyboard.js";
import { getLangForContext } from "../utils/i18n.js";

export async function memeHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id;
  const lang = await getLangForContext(ctx);
  const isEn = lang === "en";

  if (!ctx.chat || ctx.chat.type === "private") {
    await ctx.reply(
      isEn ? "🎭 This command only works in group chats!" : "🎭 Ye command sirf groups mein kaam karta hai!",
      {
        reply_to_message_id: replyToId,
      }
    );
    return;
  }
  const msg = await ctx.reply(isEn ? "🎭 Generating meme text..." : "🎭 Meme text generate ho raha hai...");

  try {
    const chatId = ctx.chat.id;

    // Fetch history from DB and memory
    let history = await getChatHistoryAsync(chatId, 15);

    if (history.length < 2) {
      const senderName = ctx.from?.first_name || ctx.from?.username || "Member 1";
      history = [
        ...history,
        {
          name: senderName,
          text: isEn ? "Create a meme about this group!" : "Meme banao is group par!",
          userId: ctx.from?.id || 0,
          username: ctx.from?.username,
          timestamp: Date.now(),
          messageId: 0,
        },
        {
          name: "Paw Paw Bot",
          text: isEn ? "Group chat is alive!" : "Group chat active ho gaya!",
          userId: 0,
          timestamp: Date.now(),
          messageId: 0,
        },
      ];
    }


    await ctx.api.editMessageText(ctx.chat.id, msg.message_id, isEn ? "🤖 Reading chat... crafting meme punchlines..." : "🤖 Chat padh raha hai... meme text bana raha hai...");

    const memeText = await generateMemeText(history, lang);

    const response =
      `⬆️ TOP: ${memeText.top}\n` +
      `⬇️ BOTTOM: ${memeText.bottom}`;

    await ctx.reply(response, {
      reply_markup: afterMemeKeyboard(),
      reply_to_message_id: replyToId,
    });
    await ctx.api.deleteMessage(ctx.chat.id, msg.message_id);
  } catch (err) {
    console.error("Meme error:", err);
    try {
      await ctx.api.deleteMessage(ctx.chat.id, msg.message_id);
    } catch (e) {}
  }
}
