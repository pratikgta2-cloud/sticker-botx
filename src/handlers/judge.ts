import { Context } from "grammy";
import { generateJudgeVerdict } from "../services/judge.js";
import { getChatHistoryAsync } from "../services/chat-history.js";
import { afterJudgeKeyboard } from "../utils/keyboard.js";
import { assembleContext } from "../services/context-builder.js";
import { runMemoryExtraction } from "../services/memory-engine.js";
import { getLangForContext } from "../utils/i18n.js";

const OWNER_ID = 8703900525;

function formatMentions(text: string): string {
  const tagPlaceholders: string[] = [];
  let protectedText = text.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>/g, (match) => {
    const idx = tagPlaceholders.length;
    tagPlaceholders.push(match);
    return `__HTMLTAG_${idx}__`;
  });

  protectedText = protectedText
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  protectedText = protectedText.replace(
    /([^\n()]+)\s*\(ID:\s*(\d+)\)/g,
    (match, name, id) => {
      const safeName = name.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      return `<a href="tg://user?id=${id}">${safeName.trim()}</a>`;
    }
  );

  protectedText = protectedText.replace(/__HTMLTAG_(\d+)__/g, (_, idx) => {
    return tagPlaceholders[parseInt(idx)];
  });

  return protectedText;
}

export async function judgeHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const lang = await getLangForContext(ctx);
  const isEn = lang === "en";

  if (!ctx.chat || ctx.chat.type === "private") {
    await ctx.reply(
      isEn ? "⚖️ This command only works in group chats!" : "⚖️ Ye command sirf groups mein kaam karta hai!",
      {
        reply_to_message_id: replyToId,
      }
    );
    return;
  }
  const msg = await ctx.reply(isEn ? "⚖️ Judge is reviewing chat history..." : "⚖️ Kalesh Judge aa raha hai... messages padh raha hai...", { reply_to_message_id: replyToId });

  try {
    const chatId = ctx.chat.id;
    let history = await getChatHistoryAsync(chatId, 60);
    // Owner is off-limits: his messages never reach the judge's evidence file
    history = history.filter((m) => m.userId !== OWNER_ID);

    if (history.length < 2) {
      const senderName = ctx.from?.first_name || ctx.from?.username || "Member 1";
      history = [
        ...history,
        {
          name: senderName,
          text: isEn ? "We are having a debate, Paw Paw judge and deliver verdict!" : "Group me debate chal rahi hai, Paw Paw judge karke verdict do!",
          userId: ctx.from?.id || 0,
          username: ctx.from?.username,
          timestamp: Date.now(),
          messageId: 0,
        },
        {
          name: "Opponent",
          text: isEn ? "The debate is on!" : "Kalesh chalu ho gaya hai!",
          userId: 0,
          timestamp: Date.now(),
          messageId: 0,
        },
      ];
    }

    await ctx.api.editMessageText(ctx.chat.id, msg.message_id, isEn ? "🔥 AI Court is deliberating..." : "🔥 AI se judge karwa raha hoon... savage verdict aayega...");

    // Learned memories give the judge inside-joke ammunition
    const { systemPrompt: contextBlock } = await assembleContext(chatId, undefined, "");
    const verdict = await generateJudgeVerdict(history, contextBlock, lang);
    const formattedVerdict = formatMentions(verdict);

    await ctx.reply(formattedVerdict, {
      parse_mode: "HTML",
      reply_markup: afterJudgeKeyboard(),
      reply_to_message_id: replyToId,
    }).catch(async () => {
      const plainVerdict = verdict.replace(/<[^>]+>/g, "");
      await ctx.reply(plainVerdict, {
        reply_markup: afterJudgeKeyboard(),
        reply_to_message_id: replyToId,
      });
    });
    await ctx.api.deleteMessage(ctx.chat.id, msg.message_id);

    // Self-learning: distil fresh chat into long-term memories (fire-and-forget)
    runMemoryExtraction(chatId).catch(() => {});
  } catch (err) {
    console.error("Judge error:", err);
    try {
      await ctx.api.deleteMessage(ctx.chat.id, msg.message_id);
    } catch (e) {}
  }
}
