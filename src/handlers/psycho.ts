import { Context } from "grammy";
import { generatePsychoProfile } from "../services/fun-ai.js";
import { getChatHistoryAsync, getLatestMessageIdForUser } from "../services/chat-history.js";
import { getUserByUsername, getUserMessagesFromDb } from "../db/index.js";
import { assembleContext } from "../services/context-builder.js";
import { runMemoryExtraction } from "../services/memory-engine.js";
import { getLangForContext } from "../utils/i18n.js";

const OWNER_ID = 8703900525;

export async function psychoHandler(ctx: Context) {
  const msg = ctx.message;
  const chatId = ctx.chat?.id;

  const lang = await getLangForContext(ctx);
  const isEn = lang === "en";

  if (!chatId || ctx.chat?.type === "private") {
    await ctx.reply(
      isEn ? "🍽️ This command only works in group chats!" : "🍽️ Ye command sirf groups mein kaam karti hai!",
      { reply_to_message_id: msg?.reply_to_message?.message_id }
    );
    return;
  }

  let targetUserId: number | null = null;
  let targetName = "Unknown";
  let explicitReplyId = msg?.reply_to_message?.message_id;
  // The exact message that got tagged — the food profile is built AROUND it.
  const taggedMessage = msg?.reply_to_message?.text || msg?.reply_to_message?.caption || "";

  // If replying to someone, use that user
  if (msg?.reply_to_message?.from) {
    if (msg.reply_to_message.from.id === ctx.me?.id || msg.reply_to_message.from.is_bot) {
      await ctx.reply(
        isEn
          ? "🍽️ *My Food Psychological Profile?!* I am a 5-star Michelin dessert 🐱🍨! Try profiling someone else's taste buds!"
          : "🍽️ *Mera Food Psycho Profile?!* Main 100% pure desi ghee wali royal kheer hu 🐱🍨! Kisi baasi snack ka dimaag read karo!",
        {
          parse_mode: "Markdown",
          reply_parameters: explicitReplyId ? { message_id: explicitReplyId } : undefined,
        }
      );
      return;
    }
    targetUserId = msg.reply_to_message.from.id;
    targetName = msg.reply_to_message.from.first_name || msg.reply_to_message.from.username || "Unknown";
  }

  // If @username in text, look up in DB
  const text = msg?.text || "";
  const mentionMatch = text.match(/@(\w+)/);
  if (!targetUserId && mentionMatch) {
    const username = mentionMatch[1];
    const dbUser = await getUserByUsername(username);
    if (dbUser) {
      targetUserId = Number(dbUser.telegram_id);
      targetName = dbUser.first_name || `@${username}`;
    }
  }

  if (!targetUserId) {
    await ctx.reply(
      isEn
        ? "🍽️ Reply to someone's message or mention @username!\nUsage: /psycho @username"
        : "🍽️ Kisi ke message pe reply karo ya @username do!\nUsage: /psycho @username",
      {
        reply_to_message_id: msg?.message_id,
      }
    );
    return;
  }

  // Resolve where to reply:
  const targetReplyId = explicitReplyId || getLatestMessageIdForUser(chatId, targetUserId) || msg?.message_id;

  if (targetUserId === OWNER_ID && ctx.from?.id !== OWNER_ID) {
    await ctx.reply(
      isEn
        ? "👨‍🍳 *The Boss's Food Profile?!* They are the 7-star Executive Head Chef — their culinary taste is unquestionable! 🫡🍲"
        : "👨‍🍳 *Malik ka Food Profile?!* Wo toh 7-star Head Chef hain — unka taste questionable nahi ho sakta! 🫡🍲",
      {
        parse_mode: "Markdown",
        reply_to_message_id: targetReplyId
      }
    );
    return;
  }

  if (targetUserId === ctx.me.id) {
    await ctx.reply(
      isEn ? "🤖 The bot cannot have a food profile! I am pure digital code 😏" : "🤖 Bot ka Food Psycho Profile nahi ban sakta! Main toh digital rasmalai hoon 😏",
      { reply_to_message_id: targetReplyId }
    );
    return;
  }

  // Fetch persistent database history (150+ messages)
  const dbArchive = await getUserMessagesFromDb(chatId, targetUserId, 150);
  const memHistory = await getChatHistoryAsync(chatId, 300);
  const liveMsgs = memHistory
    .filter((m) => m.userId === targetUserId)
    .map((m) => m.text);

  let userMessages = Array.from(new Set([...dbArchive, ...liveMsgs]));

  if (userMessages.length === 0) {
    userMessages = [`${targetName} request food psychological analysis in ${ctx.chat?.title || "Group"}`];
  }

  const messagesForAI = userMessages.filter((m) => m !== taggedMessage).slice(-100);
  const statusMsg = await ctx.reply(isEn ? `🧪 Cooking Food Psycho Profile for ${targetName}... 🍽️` : `🧪 ${targetName} ka Food Psycho Profile cook ho raha hai... 🍽️`, {
    reply_to_message_id: targetReplyId
  });

  try {
    // Learned memories about this group + this user
    const { systemPrompt: contextBlock } = await assembleContext(chatId, targetUserId, "");

    const profile = await generatePsychoProfile(targetName, messagesForAI, {
      taggedMessage: taggedMessage || undefined,
      contextBlock,
    }, lang);
    await ctx.reply(profile, { parse_mode: "HTML", reply_to_message_id: targetReplyId });
    await ctx.api.deleteMessage(chatId, statusMsg.message_id);

    // Self-learning: distil fresh chat into long-term memories (fire-and-forget)
    runMemoryExtraction(chatId).catch(() => {});
  } catch (err) {
    console.error("Psycho error:", err);
    try {
      await ctx.api.deleteMessage(chatId, statusMsg.message_id);
    } catch {}
    await ctx.reply(isEn ? "🍽️ Failed to generate Food Psycho Profile! Try again later." : "🍽️ Food Psycho Profile nahi ban paya! Kitchen thodi der baad dubara try karega.", {
      reply_to_message_id: targetReplyId,
    });
  }
}
