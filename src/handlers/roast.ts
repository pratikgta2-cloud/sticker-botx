import { Context } from "grammy";
import { getChatHistoryAsync, getLatestMessageIdForUser } from "../services/chat-history.js";
import { generateAntiRepeatResponse } from "../services/anti-repeat.js";
import { runMemoryExtraction } from "../services/memory-engine.js";
import { ChatMessage as AiChatMessage, isAIRefusal } from "../services/ai-client.js";
import { ROAST_SYSTEM, roastProviders } from "../services/fun-ai.js";
import { pickRoastGenre, describeGenre } from "../services/roast-genres.js";
import { getUserMessagesFromDb } from "../db/index.js";
import { filterProfanityAndToxicity, stripToolCallsAndReasoning } from "../utils/text-sanitizer.js";
import { isOwner } from "../config.js";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function formatRoastForTelegram(rawRoast: string): string {
  if (!rawRoast) return "";

  // 1. Remove reasoning / thought blocks and leaked tool calls
  let text = stripToolCallsAndReasoning(rawRoast);

  // 1b. Remove markdown headers or roleplay title banners at start (e.g., "AUTOPSY REPORT: ...", "BREAKING NEWS: ...")
  text = text.replace(/^(?:#{1,6}\s+.*|\*{0,2}(?:BREAKING NEWS|AUTOPSY REPORT|POLICE FIR|NEWS BULLETIN|CASE REPORT|REPORT CARD)[^\n]*\*{0,2})\n+/i, "");
  // Strip leading number bullets (e.g. "1. ", "2. ")
  text = text.replace(/^\d+[\.\)]\s+/gm, "");

  // 2. Decode any pre-escaped entities
  text = text
    .replace(/&amp;lt;/gi, "<")
    .replace(/&amp;gt;/gi, ">")
    .replace(/&amp;quot;/gi, '"')
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&amp;/gi, "&");

  // 3. Normalize all existing HTML tags into Markdown so no raw <b>, </i>, etc. leak into text
  text = text
    .replace(/<\/?(?:b|strong)>/gi, "**")
    .replace(/<\/?(?:i|em)>/gi, "_")
    .replace(/<\/?(?:u|s|code|span|div|p)[^>]*>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[a-zA-Z\/][^>]*>/g, ""); // Strip any other HTML-like tags

  // 4. Escape special characters (&, <, >) for Telegram HTML safety
  text = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  // 5. Convert clean Markdown bold (**text**) to Telegram HTML <b>text</b>
  text = text.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");

  // 6. Convert clean Markdown italic (_text_) to Telegram HTML <i>text</i>
  text = text.replace(/(^|[^\w_])_([^_\n]+)_([^\w_]|$)/g, "$1<i>$2</i>$3");

  // 7. Clean up any single asterisks (*text*) to <b>text</b>
  text = text.replace(/(^|[^\w*])\*([^*\n]+)\*([^\w*]|$)/g, "$1<b>$2</b>$3");

  return filterProfanityAndToxicity(text.trim());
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
    .replace(/<[^>]+>/g, "")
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
  "<b>Bhai tu group me bolta hai toh lagta hai kisi ne silence ki bezzati kar di</b> 💀\n\n<i>Logic ka door-door tak pata nahi rehta</i> 😭\n\n<b>Thoda chup rehna seekh le, shayad koi galti se samajhdaar samajh le</b> 🔥",
  "<b>Tere hone na hone se kisi ko ratti bhar fark nahi padta, bas notification barbad hoti hai</b> 💀\n\n<i>Kuch dhang ka bolne ko na ho toh shaant rehna bhi ek option hota hai</i> 🤡\n\n<b>Delete kar de message, isse pehle log screenshot le lein</b> ⚰️",
  "<b>Tere messages dekh ke lagta hai dimag me 0% battery bachi hai</b> 💀\n\n<i>Har baar bina soche bolne ka record banayega kya?</i> 😭\n\n<b>Agli baar kuch likhne se pehle 10 baar soch liya kar</b> 🫠",
];

function getFallbackRoast(targetMessage?: string): string {
  if (targetMessage && targetMessage.trim().length > 0 && !targetMessage.startsWith("[")) {
    const cleanMsg = targetMessage.slice(0, 60).replace(/[<>&]/g, "").trim();
    const messageBasedFallbacks = [
      `<b>"${cleanMsg}" bolte waqt dimaag flight mode pe daal diya tha kya?</b> 💀\n\n<i>Group me aisi baatein likh ke khud ki bezzati karwane ka alag hi confidence hai</i> 😭\n\n<b>Delete kar de message, isse pehle log screenshot le lein</b> 🤡`,
      `<b>Itna overconfidence aata kahan se hai ye "${cleanMsg}" likhne ke liye?</b> 💀\n\n<i>Logic ka door-door tak pata nahi, bas send button dabane ki jaldi rehti hai</i> 😭\n\n<b>Thoda chup rehna seekh le, shayad koi galti se samajhdaar samajh le</b> ⚰️`,
      `<b>Tere is message "${cleanMsg}" ko dekh ke lagta hai battery 1% pe chal rahi hai</b> 💀\n\n<i>Kuch dhang ka bolne ko na ho toh shaant rehna bhi ek option hota hai</i> 🫠\n\n<b>Next time kuch bolne se pehle 100 baar soch liya kar</b> 🔥`,
    ];
    return messageBasedFallbacks[Math.floor(Math.random() * messageBasedFallbacks.length)];
  }
  return FALLBACK_ROASTS[Math.floor(Math.random() * FALLBACK_ROASTS.length)];
}

const ROAST_LOADING_MSGS = [
  "🎯 Target lock ho gaya... destruction loading...",
  "🔥 Roast calibrate ho raha hai... bohot bura hone wala hai...",
  "💀 Message scan ho raha hai... roast incoming...",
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

  const rawCommandText = msg?.text || msg?.caption || "";
  const commandArg = rawCommandText.replace(/^\/roast(?:@\w+)?\s*/i, "").trim();

  const extractMessageText = (targetMsg: any): string => {
    if (!targetMsg) return "";
    if (targetMsg.text) return targetMsg.text;
    if (targetMsg.caption) return targetMsg.caption;
    if (targetMsg.sticker) return `[Sticker: ${targetMsg.sticker.emoji || "sticker"}]`;
    if (targetMsg.photo) return "[Photo / Image]";
    if (targetMsg.video) return "[Video]";
    if (targetMsg.animation) return "[GIF / Animation]";
    if (targetMsg.voice) return "[Voice Note]";
    return "[Media message]";
  };

  // Option 1: User replied to someone's message
  if (reply && reply.from) {
    if (reply.from.id === ctx.me?.id || reply.from.is_bot) {
      const replyToId = reply.message_id || msg?.message_id;
      await ctx.reply("🤖 *Apne hi Paw Paw ko fry karega?!* Main toh 5-star biryani hoon! Kisi baasi/jale huye snack ko tag karo! 😼🍲", {
        parse_mode: "Markdown",
        reply_parameters: replyToId ? { message_id: replyToId } : undefined,
      });
      return;
    }
    targetUserId = reply.from.id;
    targetName = reply.from.first_name || "Unknown";
    targetUsername = reply.from.username || "";
    repliedText = extractMessageText(reply);
    explicitReplyId = reply.message_id;
  }

  // Option 2: Mention someone in command (e.g. /roast @username)
  if (!targetUserId && commandArg) {
    const mentionMatch = commandArg.match(/@([a-zA-Z0-9_]{5,32})/);
    if (mentionMatch && chatId) {
      const username = mentionMatch[1].toLowerCase();
      const history = await getChatHistoryAsync(chatId, 150);
      const matched = history.find((m) => m.username?.toLowerCase() === username);
      if (matched) {
        targetUserId = matched.userId;
        targetName = matched.name;
        targetUsername = matched.username || "";
        const targetMsgs = history.filter((m) => m.userId === targetUserId && m.text);
        if (targetMsgs.length > 0) {
          const latest = targetMsgs[targetMsgs.length - 1];
          repliedText = latest.text;
          explicitReplyId = latest.messageId;
        }
      }
    }
  }

  // Option 3: User typed a custom statement / topic to roast (e.g. /roast Main 100kg uthata hoon)
  if (!targetUserId && commandArg && !commandArg.startsWith("@") && ctx.from) {
    targetUserId = ctx.from.id;
    targetName = ctx.from.first_name || "User";
    targetUsername = ctx.from.username || "";
    repliedText = commandArg;
    explicitReplyId = msg?.message_id;
  }

  // Option 4: Standalone /roast in group without reply or args -> pick recent active chatter and roast their message
  if (!targetUserId && chatId && ctx.chat?.type !== "private") {
    const history = (await getChatHistoryAsync(chatId, 150)).filter(
      (m) => !isOwner(m.userId) && m.userId !== ctx.me?.id && m.text
    );
    if (history.length > 0) {
      const randomMsg = history[Math.floor(Math.random() * history.length)];
      targetUserId = randomMsg.userId;
      targetName = randomMsg.name || "Member";
      targetUsername = randomMsg.username || "";
      repliedText = randomMsg.text;
      explicitReplyId = randomMsg.messageId;
    }
  }

  // If DM without reply and without text
  if (!targetUserId || !repliedText) {
    await ctx.reply("Kisi ke message pe reply karke /roast lagao, ya likho:\n`/roast [wo baat jo roast karni ho]`", {
      parse_mode: "Markdown",
      reply_to_message_id: msg?.message_id,
    });
    return;
  }

  // Owner is off-limits
  if (isOwner(targetUserId) && !isOwner(ctx.from?.id)) {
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

  const userTag = targetUsername
    ? `@${targetUsername}`
    : `<a href="tg://user?id=${targetUserId}">${escapeHtml(targetName)}</a>`;

  const targetReplyId = explicitReplyId || (chatId ? getLatestMessageIdForUser(chatId, targetUserId) : undefined) || msg?.message_id;

  const loadingMsg = ROAST_LOADING_MSGS[Math.floor(Math.random() * ROAST_LOADING_MSGS.length)];
  const statusMsg = await ctx.reply(loadingMsg, {
    reply_parameters: targetReplyId ? { message_id: targetReplyId, allow_sending_without_reply: true } : undefined,
  });

  try {
    let recentUserMsgs: string[] = [];
    let surroundingContextStr = "";

    if (chatId) {
      const history = (await getChatHistoryAsync(chatId, 50)).filter((m) => !isOwner(m.userId));
      const recentGroupMsgs = history.slice(-5).filter((m) => m.text && m.text !== repliedText);
      if (recentGroupMsgs.length > 0) {
        surroundingContextStr =
          `\nImmediate context in chat:\n` +
          recentGroupMsgs.map((m) => `${m.name}: ${m.text}`).join("\n");
      }
      const liveUserMsgs = history
        .filter((m) => m.userId === targetUserId && m.text && m.text !== repliedText)
        .map((m) => m.text);
      let dbMsgs: string[] = [];
      try {
        dbMsgs = await getUserMessagesFromDb(chatId, targetUserId, 10);
      } catch {}
      recentUserMsgs = Array.from(new Set([...dbMsgs, ...liveUserMsgs]))
        .filter((t) => t !== repliedText)
        .slice(-4);
    }

    const genre = pickRoastGenre(chatId || 0);
    const genreInstruction = describeGenre(genre, "hi");
    console.log(`[Roast] roast_style=${genre.key} targetMsg="${repliedText.slice(0, 40)}"`);

    const userPrompt = `TARGET: ${targetName} (${targetUsername ? `@${targetUsername}` : "User"})

🎯 TARGET MESSAGE TO DESTROY (THEY WROTE/SAID THIS — YOUR ENTIRE ROAST MUST ATTACK THIS):
"${repliedText}"
${commandArg && commandArg !== repliedText && !commandArg.startsWith("@") ? `\n🔍 ROASTER'S SPECIAL FOCUS: "${commandArg}"` : ""}${recentUserMsgs.length > 0 ? `\n\nTarget's other recent messages (for detecting hypocrisy or habits):\n- "` + recentUserMsgs.join('"\n- "') + `"` : ""}${surroundingContextStr}

${genreInstruction}

[ABSOLUTE MANDATORY MISSION — ROAST TO THE POINT ON THIS MESSAGE]:
1. 🎯 SURGICAL HIT ON THEIR MESSAGE: Your entire roast MUST directly dismantle what they wrote in TARGET MESSAGE above ("${repliedText}"). Attack their exact words, logic, cringe attitude, excuse, or fake claim!
2. 🚫 ZERO UNRELATED NONSENSE ("Kuch bhi mat likh dena"): Strictly forbidden to invent fictional backstories, fake jobs, fake professions, or irrelevant generic insults. Do NOT force random metaphors. Roast ONLY what they actually said!
3. ⚡ 2 TO 3 SHARP PUNCHLINES: Exactly 2 to 3 short, lethal, hilarious punchlines. Each punchline must be 1 to 2 short sentences. Razor-sharp, to the point, zero fluff!
4. 🇮🇳 SAVAGE HINGLISH STREET WIT: Natural Desi group chat sarcasm. Make them regret typing that message.
5. 📝 FORMAT: Put a blank line between each punchline. Bold key burn phrases with *bold*. Put punchy emojis (💀, 🤡, 😭, 🔥) at the end. Output ONLY the raw roast punchlines.`;

    const promptMessages: AiChatMessage[] = [
      { role: "system", content: ROAST_SYSTEM },
      { role: "user", content: userPrompt },
    ];

    const roast = await generateAntiRepeatResponse(
      chatId || 0,
      "roast",
      promptMessages,
      { temperature: 0.8, maxTokens: 350 },
      roastProviders,
      { prioritizeFirst: true }
    );

    const plainUserTag = targetUsername ? `@${targetUsername}` : targetName;
    await sendRoastReply(ctx, targetReplyId, userTag, plainUserTag, roast);

    try {
      if (chatId) await ctx.api.deleteMessage(chatId, statusMsg.message_id);
    } catch {
      try {
        if (chatId) await ctx.api.editMessageText(chatId, statusMsg.message_id, "🔥 *Roast Delivered!* 👇", { parse_mode: "Markdown" });
      } catch {}
    }

    if (chatId) {
      runMemoryExtraction(chatId).catch((err: any) => {
        console.error("[Memory] Background extraction trigger failed:", err);
      });
    }
  } catch (err: any) {
    console.error("[Roast] Error generating roast:", err?.message || err);
    try {
      const fallback = getFallbackRoast(repliedText);
      const plainTag = targetUsername ? `@${targetUsername}` : (targetName || "Bhai");
      await sendRoastReply(ctx, targetReplyId, userTag, plainTag, fallback);
    } catch (fallbackErr) {
      console.error("[Roast] Fallback delivery failed:", fallbackErr);
    }
    try {
      if (chatId) await ctx.api.deleteMessage(chatId, statusMsg.message_id);
    } catch {
      try {
        if (chatId) await ctx.api.editMessageText(chatId, statusMsg.message_id, "🔥 *Roast Delivered!* 👇", { parse_mode: "Markdown" });
      } catch {}
    }
  }
}

