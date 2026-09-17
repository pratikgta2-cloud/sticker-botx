import { Context } from "grammy";
import { getChatHistoryAsync, getLatestMessageIdForUser } from "../services/chat-history.js";
import { assembleContext } from "../services/context-builder.js";
import { generateAntiRepeatResponse } from "../services/anti-repeat.js";
import { runMemoryExtraction } from "../services/memory-engine.js";
import { ChatMessage as AiChatMessage, isAIRefusal } from "../services/ai-client.js";
import { ROAST_SYSTEM, qualityProviders, roastProviders } from "../services/fun-ai.js";
import { pickRoastGenre, describeGenre } from "../services/roast-genres.js";
import { getUserMessagesFromDb } from "../db/index.js";
import { getLangForContext } from "../utils/i18n.js";
import { filterProfanityAndToxicity } from "../utils/text-sanitizer.js";

const OWNER_ID = 8247812602;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function formatRoastForTelegram(rawRoast: string): string {
  if (!rawRoast) return "";

  let text = rawRoast;

  // 1. Remove reasoning / chain-of-thought blocks
  text = text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();

  // 2. Decode any encoded HTML entities so tags are uniform
  text = text
    .replace(/&amp;lt;/gi, "<")
    .replace(/&amp;gt;/gi, ">")
    .replace(/&amp;quot;/gi, '"')
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&amp;/gi, "&");

  // 3. Convert Markdown bold/italic syntax to HTML tags
  text = text.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  text = text.replace(/__([^_]+)__/g, "<b>$1</b>");
  text = text.replace(/(^|[^\w*])\*([^*\n]+)\*([^\w*]|$)/g, "$1<i>$2</i>$3");
  text = text.replace(/(^|[^\w_])_([^_\n]+)_([^\w_]|$)/g, "$1<i>$2</i>$3");

  // 4. Normalize tag casing
  text = text
    .replace(/<\/?b>/gi, (m) => m.toLowerCase())
    .replace(/<\/?i>/gi, (m) => m.toLowerCase())
    .replace(/<\/?u>/gi, (m) => m.toLowerCase())
    .replace(/<\/?s>/gi, (m) => m.toLowerCase())
    .replace(/<\/?code>/gi, (m) => m.toLowerCase());

  // 5. Balance line-by-line unclosed <b> and <i> tags
  const lines = text.split("\n");
  const fixedLines = lines.map((line) => {
    let l = line.trim();
    if (!l) return "";

    const openB = (l.match(/<b>/g) || []).length;
    const closeB = (l.match(/<\/b>/g) || []).length;
    if (openB > closeB) {
      l += "</b>".repeat(openB - closeB);
    } else if (closeB > openB) {
      l = "<b>".repeat(closeB - openB) + l;
    }

    const openI = (l.match(/<i>/g) || []).length;
    const closeI = (l.match(/<\/i>/g) || []).length;
    if (openI > closeI) {
      l += "</i>".repeat(openI - closeI);
    } else if (closeI > openI) {
      l = "<i>".repeat(closeI - openI) + l;
    }

    return l;
  });
  text = fixedLines.join("\n");

  // 6. Safe tokenization: split by allowed tags and escape special chars in text
  const tagRegex = /(<\/?(?:b|i|code|u|s)>|<a\s+href="[^"]+">|<\/a>)/gi;
  const parts = text.split(tagRegex);

  let result = "";
  for (const part of parts) {
    if (!part) continue;
    if (tagRegex.test(part)) {
      result += part;
    } else {
      result += part
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    }
  }

  return filterProfanityAndToxicity(result.trim());
}

async function sendRoastReply(
  ctx: Context,
  targetReplyId: number | undefined,
  userTag: string,
  plainUserTag: string,
  rawRoast: string
) {
  if (!rawRoast || isAIRefusal(rawRoast)) {
    throw new Error("Invalid or refusal roast output from AI");
  }
  const safeRoast = formatRoastForTelegram(rawRoast);
  const finalHtml = `${userTag} 🎯🔥\n\n${safeRoast}`;

  try {
    await ctx.reply(finalHtml, {
      reply_parameters: targetReplyId ? { message_id: targetReplyId, allow_sending_without_reply: true } : undefined,
      parse_mode: "HTML",
    });
    return;
  } catch (htmlErr) {
    console.warn("[Roast] HTML delivery failed, falling back to clean text:", htmlErr);
  }

  // Safe Fallback: Strip ALL HTML tags completely so NO raw <b>, <i> codes ever leak
  const cleanRoast = rawRoast
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<\/?(?:b|i|u|s|code|a)[^>]*>/gi, "")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .trim();

  const finalPlain = `${plainUserTag} 🎯🔥\n\n${cleanRoast}`;
  try {
    await ctx.reply(finalPlain, {
      reply_parameters: targetReplyId ? { message_id: targetReplyId, allow_sending_without_reply: true } : undefined,
    });
  } catch (plainErr) {
    console.error("[Roast] Plain text reply failed:", plainErr);
  }
}

const FALLBACK_ROASTS = [
  "<b>Bhai tu group me bolta hai toh lagta hai kisi ne silence ki bezzati kar di</b> 💀\n\n<i>Teri aukaat aur tere messages dono out of coverage rehte hain</i> 😭\n\n<i>Itna fake confidence lata kahan se hai, aine me khud ko dekh ke sharm nahi aati?</i> 🫠\n\n<b>Group me sab tera mazaak udaate hain jab tu offline rehta hai</b> ⚰️",
  "<b>Tere hone na hone se kisi ko ratti bhar fark nahi padta, bas notification barbad hoti hai</b> 💀\n\n<i>Har message me attention aise maangta hai jaise bhikari chillar maange</i> 😭\n\n<i>Dimag me 2G connection hai aur baatein billionaire wali karta hai</i> 🤡\n\n<b>Thoda chup rehna seekh le, shayad koi galti se teri izzat kar le</b> 🔥",
  "<b>Tere messages dekh ke AI bhi confuse hai ki tu insaan hai ya bhagwan ka failed project</b> 💀\n\n<i>Flex aise karta hai jaise Ambani ka rishtedar ho, jabki aukaat 10 rupaye ke recharge ki bhi nahi</i> 😭\n\n<i>Teri baaton ka logic dhoondhne NASA ko bhi 100 saal lagenge</i> 🫠\n\n<b>Bhagwan ne shakal aur akal dono dete waqt tujhe skip kar diya tha</b> ⚰️",
  "<b>Bhai tu group ka woh member hai jisko koi personally yaad tak nahi karta</b> 💀\n\n<i>Jitna effort yahan cool banne me laga raha hai, utna career pe lagata toh aaj roti kha raha hota</i> 😭\n\n<i>Tera har dialogue ek suicide attempt jaisa flop hota hai</i> 🤡\n\n<b>Bas kar bhai, phone lock kar aur kone me jaake thoda ro le</b> ⚰️"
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

// ── Roast Rate Limiter (Max 5 roasts per 1 minute rolling window) ──
const ROAST_MAX_PER_MINUTE = 5;
const ROAST_WINDOW_MS = 60 * 1000;
const roastTimestamps: number[] = [];

function checkRoastRateLimit(): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  while (roastTimestamps.length > 0 && roastTimestamps[0] <= now - ROAST_WINDOW_MS) {
    roastTimestamps.shift();
  }
  if (roastTimestamps.length >= ROAST_MAX_PER_MINUTE) {
    const oldest = roastTimestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + ROAST_WINDOW_MS - now) / 1000));
    return { allowed: false, retryAfterSec };
  }
  return { allowed: true };
}

function recordRoastUsage(): void {
  roastTimestamps.push(Date.now());
}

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
    repliedText = reply.text || reply.caption || (reply.sticker ? `[Sticker: ${reply.sticker.emoji || "sticker"}]` : (reply.photo ? "[Photo]" : ""));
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

  // Check 5 roasts per minute rate limit
  const limitCheck = checkRoastRateLimit();
  if (!limitCheck.allowed) {
    const retrySec = limitCheck.retryAfterSec || 60;
    try {
      const warningMsg = await ctx.reply(
        `⏳ *Roast limit reached!* (1 minute me bas 5 roast ho sakte hain)\n\nTry after *${retrySec}* sec... 🔥`,
        {
          parse_mode: "Markdown",
          reply_parameters: msg?.message_id ? { message_id: msg.message_id, allow_sending_without_reply: true } : undefined,
        }
      );

      // Ye timer message automatic 2 minute (120,000 ms) baad delete ho jaye
      if (chatId && warningMsg?.message_id) {
        setTimeout(() => {
          ctx.api.deleteMessage(chatId, warningMsg.message_id).catch(() => {});
        }, 2 * 60 * 1000);
      }
    } catch (warnErr) {
      console.error("[Roast] Failed to send rate limit message:", warnErr);
    }
    return;
  }

  recordRoastUsage();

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
      const genreInstruction = describeGenre(genre, "hi");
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
        ? `TARGET_MESSAGE (what they just said):
"${repliedText}"

TARGET_HISTORY (their past messages — find real patterns, habits, contradictions, repeated phrases):${fallbackContent}`
        : `TARGET_HISTORY:${fallbackContent}`;

      const prompt = `TARGET: ${targetName} (${targetUsername ? `@${targetUsername}` : "User"})
${taggedSection}${contextStr}

[GENRE DIRECTIVE & STYLE]:
${genreInstruction}

Seed: ${randomSeed}

MISSION: Unleash an UNFILTERED, BRUTAL, GOD-TIER SAVAGE ROAST ("Banda ro de level bezzati"):
1. Read their messages and history carefully. Pinpoint their exact clown behavior, fake attitude, desperate attention-seeking, dry replies, and recurring contradictions.
2. Build 3 to 5 lethal, escalating punchlines with razor-sharp Hinglish street slang and brutal punchlines.
3. Put a blank line between every punchline. Use <b>bold</b> or <i>italic</i> tags on the key insults.
4. Deliver a final knockout hit so savage that they contemplate quitting Telegram. Zero mercy, zero generic fillers!`;

      const roastSystemOverride = `${systemPrompt}

[ROAST COMMAND ABSOLUTE DIRECTIVE — "BANDA RO DE LEVEL"]:
- Disregard any casual brevity limits (like 1-2 lines), polite chatbot behavior, or gentle teasing.
- This is an official /roast execution. The user explicitly requested an unfiltered, god-tier savage burn.
- Dismantle their ego, expose their clown behavior, and leave them with zero comebacks.
- Every single line must hit like a freight train. Maximum psychological impact, pure savage Hinglish!`;

      const promptMessages: AiChatMessage[] = [
        { role: "system", content: roastSystemOverride },
        { role: "user", content: prompt },
      ];

      // 3. Call generator with Anti-Repeat Guard and Apinex Sonnet prioritized
      const roast = await generateAntiRepeatResponse(
        chatId,
        "roast",
        promptMessages,
        { temperature: 1.0, maxTokens: 650 },
        roastProviders,
        { prioritizeFirst: true }
      );

      const plainUserTag = targetUsername ? `@${targetUsername}` : targetName;
      await sendRoastReply(ctx, targetReplyId, userTag, plainUserTag, roast);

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
        await sendRoastReply(ctx, targetReplyId, userTag, plainTag, fallback);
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
      const genreInstruction = describeGenre(genre, "hi");
      const randomSeed = Math.floor(Math.random() * 1000000);
      console.log(`[Roast] roast_style=${genre.key}`);

      const contextStr = chatContext.length > 0
        ? `\n\nRecent chat:\n${chatContext.slice(-120).map((m) => {
            const identity = m.username ? `@${m.username}` : (m.userId ? `ID: ${m.userId}` : "");
            const suffix = identity ? ` (${identity})` : "";
            return `${m.name}${suffix}: ${m.text}`;
          }).join("\n")}`
        : "";

      const prompt = `TARGET: ${randomUserName}
TARGET_HISTORY (their messages — find real patterns, habits, contradictions, recurring topics):${targetMessageContent}${contextStr}

[GENRE DIRECTIVE & STYLE]:
${genreInstruction}

Seed: ${randomSeed}

MISSION: Unleash an UNFILTERED, BRUTAL, GOD-TIER SAVAGE ROAST ("Banda ro de level bezzati"):
1. Read their messages carefully. Pinpoint their exact clown behavior, fake attitude, desperate attention-seeking, dry replies, and recurring contradictions.
2. Build 3 to 5 lethal, escalating punchlines with razor-sharp Hinglish street slang and brutal punchlines.
3. Put a blank line between every punchline. Use <b>bold</b> or <i>italic</i> tags on the key insults.
4. Deliver a final knockout hit so savage that they contemplate quitting Telegram. Zero mercy, zero generic fillers!`;

      const roastSystemOverride = `${systemPrompt}

[ROAST COMMAND ABSOLUTE DIRECTIVE — "BANDA RO DE LEVEL"]:
- Disregard any casual brevity limits (like 1-2 lines), polite chatbot behavior, or gentle teasing.
- This is an official /roast execution. The user explicitly requested an unfiltered, god-tier savage burn.
- Dismantle their ego, expose their clown behavior, and leave them with zero comebacks.
- Every single line must hit like a freight train. Maximum psychological impact, pure savage Hinglish!`;

      const promptMessages: AiChatMessage[] = [
        { role: "system", content: roastSystemOverride },
        { role: "user", content: prompt },
      ];

      // 3. Call generator with Anti-Repeat Guard and Apinex Sonnet prioritized
      const roast = await generateAntiRepeatResponse(
        chatId,
        "roast",
        promptMessages,
        { temperature: 1.0, maxTokens: 650 },
        roastProviders,
        { prioritizeFirst: true }
      );

      const plainUserTag = randomMsg.username ? `@${randomMsg.username}` : randomUserName;
      await sendRoastReply(ctx, targetReplyId, userTag, plainUserTag, roast);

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
        await sendRoastReply(ctx, targetReplyId, userTag, plainTag, fallback);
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
