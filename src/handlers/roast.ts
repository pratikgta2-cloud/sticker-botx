import { Context } from "grammy";
import { getChatHistoryAsync, getLatestMessageIdForUser } from "../services/chat-history.js";
import { assembleContext } from "../services/context-builder.js";
import { generateAntiRepeatResponse } from "../services/anti-repeat.js";
import { runMemoryExtraction } from "../services/memory-engine.js";
import { ChatMessage as AiChatMessage } from "../services/ai-client.js";
import { ROAST_SYSTEM, qualityProviders } from "../services/fun-ai.js";
import { pickRoastGenre, describeGenre } from "../services/roast-genres.js";
import { getUserMessagesFromDb } from "../db/index.js";
import { getLangForContext } from "../utils/i18n.js";
import { filterProfanityAndToxicity } from "../utils/text-sanitizer.js";

const OWNER_ID = 8703900525;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function sanitizeHtmlForTelegram(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/<(?!(\/?(b|i|code|s|u)\b))[^>]*>/gi, (match) => {
      return match.replace(/</g, "&lt;").replace(/>/g, "&gt;");
    });
}

const FALLBACK_ROASTS = [
  "Bhai tera confidence dekh ke lagta hai ki tujhe aaine mein bhi koi aur dikhta hai! 💀\nItna ajeeb logic laate kahan se ho bhai? Dimag pe GST lag gaya hai kya! 😂🔥",
  "Tere flex dekh ke lagta hai iPhone 16 Pro Max ho, par harkatein 2G recharge jaisi hain! 📉😂\nThoda chup raha karo, shanti bani rehti hai group mein! 💀",
  "Bhai tumhare baare mein roast likhne baithe toh AI bhi bol pada — 'Inhe bakhsh do, inki kismat pehle se hi roast hai!' 🤡🔥",
  "Zindagi mein itna struggle nahi dekha jitna tumhare dimaag ko 2 line ka logic samajhne mein hota hai! 💀🔥\nSelf-obsessed itne ho ki Wi-Fi bhi tumhari presence se disconnect ho jaye! 😭",
  "Bhai tumhara dimaag factory reset maang raha hai! Itna cringe toh roz subah WhatsApp forwards mein bhi nahi milta! 💀🔥",
];

function getRandomFallbackRoast(): string {
  return FALLBACK_ROASTS[Math.floor(Math.random() * FALLBACK_ROASTS.length)];
}

const ROAST_LOADING_MSGS = [
  "🎯 Target lock ho gaya... destruction loading...",
  "🔥 Roast calibrate ho raha hai... bohot bura hone wala hai...",
  "💀 Evidence collect ho rahi hai... roast incoming...",
  "⚡ Savage mode activated... punchlines loading...",
  "🎤 Mic check... destruction sequence initiated..."
];

export async function roastHandler(ctx: Context) {
  const msg = ctx.message;
  const reply = msg?.reply_to_message;
  const chatId = ctx.chat?.id;

  let targetUserId: number | undefined;
  let targetName = "";
  let targetUsername = "";
  let repliedText = "";
  let explicitReplyId: number | undefined;

  // Option 1: Reply to someone
  if (reply && reply.from) {
    if (reply.from.id === ctx.me?.id || reply.from.is_bot) {
      const replyToId = reply.message_id || msg?.message_id;
      await ctx.reply("🤖 *Apne hi Masterchef Paw Paw ko fry karega?!* Main toh 5-star biryani hoon! Kisi baasi/jale huye snack ko tag karo! 😼🍲", {
        parse_mode: "Markdown",
        reply_parameters: replyToId ? { message_id: replyToId } : undefined,
      });
      return;
    }
    targetUserId = reply.from.id;
    targetName = reply.from.first_name || "Unknown";
    targetUsername = reply.from.username || "";
    repliedText = reply.text || "";
    explicitReplyId = reply.message_id;
  }

  // Option 2: Mention someone in command (e.g. /roast @username)
  if (!targetUserId && msg?.text) {
    const mentionMatch = msg.text.match(/@([a-zA-Z0-9_]{5,32})/);
    if (mentionMatch) {
      const username = mentionMatch[1].toLowerCase();
      // Try to find this user in the history logs of the chat
      if (chatId) {
        const history = await getChatHistoryAsync(chatId, 150);
        const matched = history.find((m) => m.username?.toLowerCase() === username);
        if (matched) {
          targetUserId = matched.userId;
          targetName = matched.name;
          targetUsername = matched.username || "";
        }
      }
    }
  }

  // Owner is off-limits (unless the owner is roasting himself)
  if (targetUserId === OWNER_ID && ctx.from?.id !== OWNER_ID) {
    await ctx.reply("🍲 *Mere malik ko fry karun?!* Unhi ke diye huye ration se mera kitchen chalta hai! 🐱🫡", {
      parse_mode: "Markdown",
      reply_to_message_id: explicitReplyId || msg?.message_id,
    });
    return;
  }

  // Scenario A: Resolved target (by reply or mention)
  if (targetUserId && chatId) {
    // Read extensive chat history (up to 300)
    const history = (await getChatHistoryAsync(chatId, 300)).filter((m) => m.userId !== OWNER_ID);

    // Fetch deep database history for ammo (150+ messages)
    const dbArchive = await getUserMessagesFromDb(chatId, targetUserId, 150);
    const liveMsgs = history.filter((m) => m.userId === targetUserId).map((m) => m.text);
    const pastMessages = Array.from(new Set([...dbArchive, ...liveMsgs]))
      .filter((t) => t !== repliedText)
      .slice(-100);

    const fallbackContent = pastMessages.length > 0
      ? `\n- ` + pastMessages.join("\n- ")
      : "No recent messages";

    // Build user tag for notification
    const userTag = targetUsername
      ? `@${targetUsername}`
      : `<a href="tg://user?id=${targetUserId}">${escapeHtml(targetName)}</a>`;

    // Reply to TARGET message with safe parameter
    const targetReplyId = explicitReplyId || getLatestMessageIdForUser(chatId, targetUserId) || msg?.message_id;

    const loadingMsg = ROAST_LOADING_MSGS[Math.floor(Math.random() * ROAST_LOADING_MSGS.length)];
    const statusMsg = await ctx.reply(loadingMsg, {
      reply_parameters: targetReplyId ? { message_id: targetReplyId, allow_sending_without_reply: true } : undefined,
    });

    try {
      // Compile chat context
      const chatContext = history.map((m) => ({
        name: m.name || "Unknown",
        text: m.text,
        userId: m.userId,
        username: m.username,
      }));

      // 1. Assemble system prompt (Modes + Memories + Genres)
      const { systemPrompt } = await assembleContext(chatId, targetUserId, ROAST_SYSTEM);

      // 2. Pick a never-repeating roast genre combo (persona × format × twist × domain)
      const genre = pickRoastGenre(chatId);
      const randomSeed = Math.floor(Math.random() * 1000000);
      console.log(`[Roast] roast_style=${genre.key}`);

      const contextStr = chatContext.length > 0
        ? `\n\nRecent chat context:\n${chatContext.slice(-120).map((m) => {
            const identity = m.username ? `@${m.username}` : (m.userId ? `ID: ${m.userId}` : "");
            const suffix = identity ? ` (${identity})` : "";
            return `${m.name}${suffix}: ${m.text}`;
          }).join("\n")}`
        : "";

      const taggedSection = repliedText
        ? `🎯 TARGET MESSAGE (they said THIS — read it, quote it, destroy every word):
"${repliedText}"

📜 THEIR PAST MESSAGES from database (100+ message history — find contradictions, cringe, failed flexes, and use them as ammo):${fallbackContent}`
        : `WHAT THEY SAID: "${fallbackContent}"`;

      const lang = "hi" as const;
      const missionText = `MISSION: DESTROY ${targetName} with a savage, personal, direct Hinglish roast.${repliedText ? ` Directly attack what they said ("${repliedText}") word-by-word. Use their past messages to expose contradictions and hypocrisy.` : " Quote their worst database messages and destroy their ego."} Every line must attack THEM specifically — their message, their personality, their logic.\nCRITICAL: Speak in clean, direct, natural Hinglish. Seedhi language me solid bezzati!\n🚨 STRICT ZERO-PROFANITY: NEVER use vulgar or abusive curse words. Keep it intellectual and witty!\n🚫 ZERO food/kitchen/FSSAI/dhaba references. This is a PERSONAL roast, not a food roast.`;

      const prompt = `TARGET: ${targetName}
${taggedSection}${contextStr}

${describeGenre(genre, lang)}
🎲 Unique Seed: ${randomSeed}

${missionText}

Write 5-7 SHORT, devastating, direct punchlines. Each line = 1 kill shot about THEM specifically. Make them CRY. 🔥`;

      const promptMessages: AiChatMessage[] = [
        { role: "system", content: systemPrompt },
        { role: "user", content: prompt },
      ];

      // 3. Call generator with Anti-Repeat Guard
      const roast = await generateAntiRepeatResponse(
        chatId,
        "roast",
        promptMessages,
        { temperature: 0.98, maxTokens: 450 },
        qualityProviders
      );

      // Clean HTML tags and sanitize toxic profanity
      let cleanedRoast = roast
        .replace(/<\/?b>/g, (m) => m.toLowerCase())
        .replace(/<\/?i>/g, (m) => m.toLowerCase())
        .replace(/<\/?a[^>]*>/g, (m) => m.toLowerCase());
      cleanedRoast = filterProfanityAndToxicity(cleanedRoast);

      const safeRoast = sanitizeHtmlForTelegram(cleanedRoast);
      const finalMessage = `${userTag} 🎯🔥\n\n${safeRoast}`;

      try {
        await ctx.reply(finalMessage, {
          reply_parameters: targetReplyId ? { message_id: targetReplyId, allow_sending_without_reply: true } : undefined,
          parse_mode: "HTML",
        });
      } catch (htmlErr) {
        console.warn("[Roast] HTML reply failed, falling back to plain text:", htmlErr);
        const plainUserTag = targetUsername ? `@${targetUsername}` : targetName;
        const plainRoast = cleanedRoast.replace(/<[^>]+>/g, "");
        await ctx.reply(`${plainUserTag} 🎯🔥\n\n${plainRoast}`, {
          reply_parameters: targetReplyId ? { message_id: targetReplyId, allow_sending_without_reply: true } : undefined,
        });
      }

      try {
        await ctx.api.deleteMessage(chatId, statusMsg.message_id);
      } catch {
        try {
          await ctx.api.editMessageText(chatId, statusMsg.message_id, "🔥 *Roast Delivered!* 👇", { parse_mode: "Markdown" });
        } catch {}
      }

      // 4. Trigger background memory extraction check (fire-and-forget)
      runMemoryExtraction(chatId).catch((err: any) => {
        console.error("[Memory] Background extraction trigger failed:", err);
      });
    } catch (err: any) {
      console.error("[Roast] Error generating roast:", err?.message || err);
      try {
        const fallback = getRandomFallbackRoast();
        const plainTag = targetUsername ? `@${targetUsername}` : (targetName || "Bhai");
        await ctx.reply(`${plainTag} 🎯🔥\n\n${fallback}`, {
          reply_parameters: targetReplyId ? { message_id: targetReplyId, allow_sending_without_reply: true } : undefined,
        });
      } catch (fallbackErr) {
        console.error("[Roast] Fallback delivery failed:", fallbackErr);
      }
      try {
        await ctx.api.deleteMessage(chatId, statusMsg.message_id);
      } catch {
        try {
          await ctx.api.editMessageText(chatId, statusMsg.message_id, "🔥 *Roast Delivered!* 👇", { parse_mode: "Markdown" });
        } catch {}
      }
    }
    return;
  }

  // Scenario B: No reply and no mention — roast based on recent chat (random target)
  if (chatId && ctx.chat?.type !== "private") {
    const history = (await getChatHistoryAsync(chatId, 300)).filter((m) => m.userId !== OWNER_ID);
    let filteredHistory = history.filter((m) => m.userId !== ctx.me?.id);

    if (filteredHistory.length === 0 && ctx.from) {
      filteredHistory = [
        {
          name: ctx.from.first_name || ctx.from.username || "Member",
          text: ctx.message?.text || "roast me",
          userId: ctx.from.id,
          username: ctx.from.username,
          timestamp: Date.now(),
          messageId: ctx.message?.message_id || 0,
        },
      ];
    }

    const randomMsg = filteredHistory[Math.floor(Math.random() * filteredHistory.length)];
    const randomUserId = randomMsg.userId;
    const randomUserName = randomMsg.name;

    const dbArchive = await getUserMessagesFromDb(chatId, randomUserId, 150);
    const liveMsgs = history.filter((m) => m.userId === randomUserId).map((m) => m.text);
    const userMessages = Array.from(new Set([...dbArchive, ...liveMsgs]));

    const targetMessageContent = userMessages.length > 1
      ? `\n- ` + userMessages.slice(-100).join("\n- ")
      : (userMessages[0] || randomMsg.text);

    const userTag = randomMsg.username
      ? `@${randomMsg.username}`
      : `<a href="tg://user?id=${randomUserId}">${escapeHtml(randomUserName)}</a>`;

    const targetReplyId = getLatestMessageIdForUser(chatId, randomUserId) || msg?.message_id;

    const loadingMsg = ROAST_LOADING_MSGS[Math.floor(Math.random() * ROAST_LOADING_MSGS.length)];
    const statusMsg = await ctx.reply(loadingMsg, {
      reply_parameters: targetReplyId ? { message_id: targetReplyId, allow_sending_without_reply: true } : undefined,
    });

    try {
      const chatContext = history.map((m) => ({
        name: m.name || "Unknown",
        text: m.text,
        userId: m.userId,
        username: m.username,
      }));

      // 1. Assemble system prompt (Modes + Memories + Genres)
      const { systemPrompt } = await assembleContext(chatId, randomUserId, ROAST_SYSTEM);

      // 2. Pick a never-repeating roast genre combo (persona × format × twist × domain)
      const genre = pickRoastGenre(chatId);
      const randomSeed = Math.floor(Math.random() * 1000000);
      console.log(`[Roast] roast_style=${genre.key}`);

      const contextStr = chatContext.length > 0
        ? `\n\nRecent chat:\n${chatContext.slice(-120).map((m) => {
            const identity = m.username ? `@${m.username}` : (m.userId ? `ID: ${m.userId}` : "");
            const suffix = identity ? ` (${identity})` : "";
            return `${m.name}${suffix}: ${m.text}`;
          }).join("\n")}`
        : "";

      const lang = "hi" as const;
      const randomMission = `MISSION: DESTROY ${randomUserName} with a savage, personal, direct Hinglish roast. Quote their worst messages and destroy their ego. Every line must attack THEM specifically.\nCRITICAL: Speak in clean, direct, natural Hinglish. Seedhi language me solid bezzati!\n🚨 STRICT ZERO-PROFANITY: NEVER use vulgar or abusive curse words. Keep it intellectual and witty!\n🚫 ZERO food/kitchen/FSSAI/dhaba references. This is a PERSONAL roast.`;

      const prompt = `TARGET: ${randomUserName}
THEIR PAST MESSAGES from database (ammo — find contradictions, cringe, failed flexes): "${targetMessageContent}"${contextStr}

${describeGenre(genre, lang)}
🎲 Unique Seed: ${randomSeed}

${randomMission}

Write 5-7 SHORT, devastating, direct punchlines. Each line = 1 kill shot about THEM specifically. Make them CRY. 🔥`;

      const promptMessages: AiChatMessage[] = [
        { role: "system", content: systemPrompt },
        { role: "user", content: prompt },
      ];

      // 3. Call generator with Anti-Repeat Guard
      const roast = await generateAntiRepeatResponse(
        chatId,
        "roast",
        promptMessages,
        { temperature: 0.98, maxTokens: 450 },
        qualityProviders
      );

      let cleanedRoast = roast
        .replace(/<\/?b>/g, (m) => m.toLowerCase())
        .replace(/<\/?i>/g, (m) => m.toLowerCase())
        .replace(/<\/?a[^>]*>/g, (m) => m.toLowerCase());
      cleanedRoast = filterProfanityAndToxicity(cleanedRoast);

      const safeRoast = sanitizeHtmlForTelegram(cleanedRoast);
      const finalMessage = `${userTag} 🎯🔥\n\n${safeRoast}`;

      try {
        await ctx.reply(finalMessage, {
          reply_parameters: targetReplyId ? { message_id: targetReplyId, allow_sending_without_reply: true } : undefined,
          parse_mode: "HTML",
        });
      } catch (htmlErr) {
        console.warn("[Roast] HTML delivery failed, falling back to plain text:", htmlErr);
        const plainUserTag = randomMsg.username ? `@${randomMsg.username}` : randomUserName;
        const plainRoast = cleanedRoast.replace(/<[^>]+>/g, "");
        await ctx.reply(`${plainUserTag} 🎯🔥\n\n${plainRoast}`, {
          reply_parameters: targetReplyId ? { message_id: targetReplyId, allow_sending_without_reply: true } : undefined,
        });
      }

      try {
        await ctx.api.deleteMessage(chatId, statusMsg.message_id);
      } catch {
        try {
          await ctx.api.editMessageText(chatId, statusMsg.message_id, "🔥 *Roast Delivered!* 👇", { parse_mode: "Markdown" });
        } catch {}
      }

      // 4. Trigger background memory extraction check (fire-and-forget)
      runMemoryExtraction(chatId).catch((err: any) => {
        console.error("[Memory] Background extraction trigger failed:", err);
      });
    } catch (err: any) {
      console.error("[Roast] Error generating roast:", err?.message || err);
      try {
        const fallback = getRandomFallbackRoast();
        const plainTag = randomMsg.username ? `@${randomMsg.username}` : (randomUserName || "Member");
        await ctx.reply(`${plainTag} 🎯🔥\n\n${fallback}`, {
          reply_parameters: targetReplyId ? { message_id: targetReplyId, allow_sending_without_reply: true } : undefined,
        });
      } catch (fallbackErr) {
        console.error("[Roast] Fallback delivery failed:", fallbackErr);
      }
      try {
        await ctx.api.deleteMessage(chatId, statusMsg.message_id);
      } catch {
        try {
          await ctx.api.editMessageText(chatId, statusMsg.message_id, "🔥 *Roast Delivered!* 👇", { parse_mode: "Markdown" });
        } catch {}
      }
    }
    return;
  }

  // DM without reply
  await ctx.reply("Kisi ke message pe reply karke /roast lagao!\nGroup mein bhi kaam karta hai.", {
    reply_to_message_id: msg?.message_id,
  });
}
