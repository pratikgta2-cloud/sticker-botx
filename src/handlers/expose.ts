import { Context } from "grammy";
import { generateExpose } from "../services/fun-ai.js";
import { getChatHistoryAsync, getLatestMessageIdForUser } from "../services/chat-history.js";
import { getUserByUsername, getUserMessagesFromDb } from "../db/index.js";
import { assembleContext } from "../services/context-builder.js";
import { runMemoryExtraction } from "../services/memory-engine.js";
import { getLangForContext } from "../utils/i18n.js";

const OWNER_ID = 8703900525;

export async function exposeHandler(ctx: Context) {
  const msg = ctx.message;
  const chatId = ctx.chat?.id;

  const lang = await getLangForContext(ctx);
  const isEn = lang === "en";

  if (!chatId || ctx.chat?.type === "private") {
    await ctx.reply(
      isEn ? "🚨 This command only works in group chats!" : "🚨 Ye command sirf groups mein kaam karti hai!",
      { reply_to_message_id: msg?.reply_to_message?.message_id }
    );
    return;
  }

  let targetUserId: number | undefined;
  let targetName = "Unknown";
  let targetReplyId = msg?.reply_to_message?.message_id || msg?.message_id;
  // The exact message that got tagged — the food safety raid is built AROUND it.
  const taggedMessage = msg?.reply_to_message?.text || msg?.reply_to_message?.caption || "";

  // 1. Reply
  if (msg?.reply_to_message?.from) {
    if (msg.reply_to_message.from.id === ctx.me?.id || msg.reply_to_message.from.is_bot) {
      await ctx.reply(
        isEn
          ? "🚨 *Expose me?!* My code operates on 100% clean 5-star organic standards! Try exposing someone else 🐱🍲"
          : "🚨 *Mujhe hi FSSAI raid karoge?!* Meri kitchen mein 100% organic 5-star standard hai! Kisi milawati dhaba wale ko expose karo 🐱🍲",
        {
          parse_mode: "Markdown",
          reply_parameters: targetReplyId ? { message_id: targetReplyId } : undefined,
        }
      );
      return;
    }
    targetUserId = msg.reply_to_message.from.id;
    targetName = msg.reply_to_message.from.first_name || msg.reply_to_message.from.username || "User";
  }

  // 2. Mention @user
  if (!targetUserId && msg?.text) {
    const mentionMatch = msg.text.match(/@([a-zA-Z0-9_]{5,32})/);
    if (mentionMatch) {
      const username = mentionMatch[1].toLowerCase();
      const dbUser = await getUserByUsername(username);
      if (dbUser) {
        targetUserId = Number(dbUser.telegram_id);
        targetName = dbUser.first_name || dbUser.username || username;
      } else {
        const history = await getChatHistoryAsync(chatId, 150);
        const matched = history.find((m) => m.username?.toLowerCase() === username);
        if (matched) {
          targetUserId = matched.userId;
          targetName = matched.name;
        }
      }
    }
  }

  // Owner is off-limits (unless the owner is exposing himself)
  if (targetUserId === OWNER_ID && ctx.from?.id !== OWNER_ID) {
    await ctx.reply(
      isEn
        ? "🚨 *Exposing the Boss?!* Their record is pristine and certified platinum — even auditors get royal hospitality! 🐱🫡🍲"
        : "🚨 *Malik ki kitchen pe raid?!* Unka kitchen toh FSSAI Platinum certified hai — inspector ko bhi royal treat dete hain! 🐱🫡🍲",
      {
        parse_mode: "Markdown",
        reply_to_message_id: targetReplyId,
      }
    );
    return;
  }

  // 3. Fallback: latest message sender in group
  if (!targetUserId) {
    const history = await getChatHistoryAsync(chatId, 150);
    const filteredHistory = history.filter((m) => m.userId !== OWNER_ID && m.userId !== ctx.me?.id);

    if (filteredHistory.length === 0) {
      await ctx.reply(
        isEn
          ? "Reply to someone's message with /expose!\nOr start chatting in the group first."
          : "Kisi ke message pe reply karke /expose lagao!\nYa group mein pehle chat karo.",
        {
          reply_to_message_id: msg?.message_id,
        }
      );
      return;
    }

    const randomMsg = filteredHistory[Math.floor(Math.random() * filteredHistory.length)];
    targetUserId = randomMsg.userId;
    targetName = randomMsg.name;
    targetReplyId = randomMsg.messageId || msg?.message_id;
  }

  // Fetch persistent database history for inspection evidence (150+ messages)
  const dbArchive = await getUserMessagesFromDb(chatId, targetUserId, 150);
  const memHistory = await getChatHistoryAsync(chatId, 300);
  const liveMsgs = memHistory
    .filter((m) => m.userId === targetUserId)
    .map((m) => m.text);

  let userMessages = Array.from(new Set([...dbArchive, ...liveMsgs]));

  if (userMessages.length === 0) {
    userMessages = [`${targetName} food safety inspection request in ${ctx.chat?.title || "Group"}`];
  }

  const messagesForAI = userMessages.filter((m) => m !== taggedMessage).slice(-100);
  const statusMsg = await ctx.reply(isEn ? `🚨 Conducting investigative expose on ${targetName}... 🔍` : `🚨 ${targetName} ke kitchen pe FSSAI raid pad rahi hai... 🔍`, {
    reply_to_message_id: targetReplyId
  });

  try {
    // Learned memories about this group + this user (inside jokes, traits)
    const { systemPrompt: contextBlock } = await assembleContext(chatId, targetUserId, "");

    const expose = await generateExpose(targetName, messagesForAI, {
      taggedMessage: taggedMessage || undefined,
      contextBlock,
    }, lang);
    await ctx.reply(expose, { parse_mode: "HTML", reply_to_message_id: targetReplyId });
    await ctx.api.deleteMessage(chatId, statusMsg.message_id);

    // Self-learning: distil fresh chat into long-term memories (fire-and-forget)
    runMemoryExtraction(chatId).catch(() => {});
  } catch (err) {
    console.error("Expose error:", err);
    try {
      await ctx.api.deleteMessage(chatId, statusMsg.message_id);
    } catch {}
    await ctx.reply("🚨 FSSAI Raid report nahi ban payi! Thodi der baad inspection dubara hogi.", {
      reply_to_message_id: targetReplyId,
    });
  }
}
