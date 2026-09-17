import { Context, InputFile } from "grammy";
import { generatePsychoProfile, generatePsychoChartData } from "../services/fun-ai.js";
import { getChatHistoryAsync, getLatestMessageIdForUser } from "../services/chat-history.js";
import { getUserByUsername, getUserMessagesFromDb } from "../db/index.js";
import { assembleContext } from "../services/context-builder.js";
import { runMemoryExtraction } from "../services/memory-engine.js";
import { getLangForContext } from "../utils/i18n.js";
import { isOwner } from "../config.js";

export async function psychoHandler(ctx: Context) {
  const msg = ctx.message;
  const chatId = ctx.chat?.id;

  const lang = "hi" as const;
  const isEn = false;

  if (!chatId || ctx.chat?.type === "private") {
    await ctx.reply(
      isEn ? "🧠 This command only works in group chats!" : "🧠 Ye command sirf groups mein kaam karti hai!",
      { reply_to_message_id: msg?.reply_to_message?.message_id }
    );
    return;
  }

  let targetUserId: number | null = null;
  let targetName = "Unknown";
  let explicitReplyId = msg?.reply_to_message?.message_id;
  const taggedMessage = msg?.reply_to_message?.text || msg?.reply_to_message?.caption || "";

  // If replying to someone, use that user
  if (msg?.reply_to_message?.from) {
    if (msg.reply_to_message.from.id === ctx.me?.id || msg.reply_to_message.from.is_bot) {
      await ctx.reply(
        isEn
          ? "🧠 *My Psycho Profile?!* I'm pure code running on logic — nothing to analyze here! Try profiling someone else 🐱🔍"
          : "🧠 *Mera Psycho Profile?!* Main pure code hoon — yahan analyze karne ko kuch nahi! Kisi aur ka dimaag padho 🐱🔍",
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
        ? "🧠 Reply to someone's message or mention @username!\nUsage: /psycho @username"
        : "🧠 Kisi ke message pe reply karo ya @username do!\nUsage: /psycho @username",
      {
        reply_to_message_id: msg?.message_id,
      }
    );
    return;
  }

  // Resolve where to reply:
  const targetReplyId = explicitReplyId || getLatestMessageIdForUser(chatId, targetUserId) || msg?.message_id;

  if (isOwner(targetUserId) && !isOwner(ctx.from?.id)) {
    await ctx.reply(
        isEn
          ? "🧠 *The Boss's Psycho Profile?!* Their mind is 7-star genius level — unquestionable! 🫡"
          : "🧠 *Malik ka Psycho Profile?!* Unka dimaag toh 7-star genius level hai — question hi nahi ho sakta! 🫡",
      {
        parse_mode: "Markdown",
        reply_to_message_id: targetReplyId
      }
    );
    return;
  }

  if (targetUserId === ctx.me.id) {
    await ctx.reply(
      isEn ? "🤖 The bot cannot have a psycho profile! I am pure digital code 😏" : "🤖 Bot ka Psycho Profile nahi ban sakta! Main toh digital code hoon 😏",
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
    userMessages = [`${targetName} psycho analysis request in ${ctx.chat?.title || "Group"}`];
  }

  const messagesForAI = userMessages.filter((m) => m !== taggedMessage).slice(-100);
  const statusMsg = await ctx.reply(isEn ? `🧠 Analyzing ${targetName}'s psyche... 🔍` : `🧠 ${targetName} ka psychological analysis ho raha hai... 🔍`, {
    reply_to_message_id: targetReplyId
  });

  try {
    // Learned memories about this group + this user
    const { systemPrompt: contextBlock } = await assembleContext(chatId, targetUserId, "");

    const profile = await generatePsychoProfile(targetName, messagesForAI, {
      taggedMessage: taggedMessage || undefined,
      contextBlock,
    }, lang, chatId);

    const chartData = await generatePsychoChartData(targetName, messagesForAI);
    const chartConfig = {
      type: 'line',
      data: {
        labels: ['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 6', 'Today'],
        datasets: [{
          label: 'Toxicity & Chaos',
          data: chartData,
          borderColor: '#ff0000',
          backgroundColor: 'rgba(255, 0, 0, 0.1)',
          borderWidth: 2,
          fill: true
        }]
      },
      options: {
        plugins: {
          title: { display: true, text: `${targetName}'s Vibe History`, color: '#ffffff' },
          legend: { labels: { color: '#ffffff' } }
        },
        scales: {
          y: { ticks: { color: '#ffffff' }, grid: { color: '#333333' } },
          x: { ticks: { color: '#ffffff' }, grid: { color: '#333333' } }
        }
      }
    };
    const chartUrl = `https://quickchart.io/chart?w=600&h=300&bkg=1e1e1e&c=${encodeURIComponent(JSON.stringify(chartConfig))}`;

    try {
      await ctx.replyWithPhoto(chartUrl, { caption: profile, parse_mode: "HTML", reply_to_message_id: targetReplyId });
    } catch (e) {
      // Fallback if image fails
      await ctx.reply(profile, { parse_mode: "HTML", reply_to_message_id: targetReplyId });
    }
    await ctx.api.deleteMessage(chatId, statusMsg.message_id).catch(() => {});

    // Self-learning: distil fresh chat into long-term memories (fire-and-forget)
    runMemoryExtraction(chatId).catch(() => {});
  } catch (err) {
    console.error("Psycho error:", err);
    try {
      await ctx.api.deleteMessage(chatId, statusMsg.message_id);
    } catch {}
    await ctx.reply(isEn ? "🧠 Failed to generate Psycho Analysis! Try again later." : "🧠 Psycho Analysis nahi ban paya! Thodi der baad dubara try karo.", {
      reply_to_message_id: targetReplyId,
    });
  }
}
