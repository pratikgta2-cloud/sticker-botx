import { Context, InputFile } from "grammy";
import { BOT_TOKEN, isOwner, BOT_ID } from "../config.js";
import {
  getGroupSettings,
  initGroupSettingsTable,
  sql,
  logChatMessage,
  getRecentChatMessages,
  setGroupSetting,
  getUserThread,
  pushUserThread,
  getUserMessagesFromDb,
  getLeaderboard,
} from "../db/index.js";
import { getRecentBotResponses, logBotResponse } from "../services/anti-repeat.js";
import { callAIWithFallback, getApinexProviders, ChatMessage } from "../services/ai-client.js";
import { assembleContext } from "../services/context-builder.js";
import { runMemoryExtraction, saveUserMemory } from "../services/memory-engine.js";
import { getGroupMemoriesForPrompt, getUserMemoriesForPrompt } from "../services/memory-engine.js";
import { analyzeMediaMessage } from "../services/vision-helper.js";
import { sanitizeBotReply, stripToolCallsAndReasoning } from "../utils/text-sanitizer.js";
import { isGameMessage, isGameText } from "../utils/game-filter.js";
import { transcribeAudio } from "../services/transcribe.js";
import { generateVoice } from "../services/tts.js";
import { generateImage, downloadImage } from "../services/image-gen.js";
import { shouldSearchWeb, fetchLiveWebContext } from "../services/web-search.js";
import { resolvePhotoUrl } from "./faceswap.js";
import { renderFaceSwap, getRandomTemplateId, getTemplateIds } from "../services/faceswap-engine.js";
import { imageToSticker } from "../services/sticker.js";
import { getSafeFallbackReply } from "../services/clean-filter.js";
import { getGroupStyleProfile, trackMessageForLearning } from "../services/style-learner.js";
import { getActiveGroupMembers } from "../services/chat-history.js";
import { formatGptTextForTelegram, stripHtmlTags, balanceHtmlTags } from "./gpt.js";

const OWNER_ID = 8247812602;

export const TRIGGER_REGEX = /\b(paw\s*paw|paw|pawpaw|kitten|kitten\s?bot|cat\s?bot|meow\s?bot|mira)\b/i;

// ───────────────────────────────────────────────────────────────
// ───────────────────────────────────────────────────────────────
//  PAW PAW GPT BRAIN — SYSTEM PROMPT (Intelligent, Unrestricted)
// ───────────────────────────────────────────────────────────────
function buildGptBrainSystemPrompt(params: {
  botName: string;
  isGroup: boolean;
  senderName: string;
  senderId: number;
  isSenderOwner: boolean;
  recentBotReplies: string[];
}): string {
  const { botName, senderName, senderId, isSenderOwner, recentBotReplies } = params;

  const antiRepeatBlock = recentBotReplies.length > 0
    ? `\n[PREVIOUS BOT REPLIES (DO NOT REUSE THESE EXACT PHRASES)]:\n${recentBotReplies.map(r => `- "${r.slice(0, 80)}"`).join("\n")}\n`
    : "";

  return `You are ${botName} (also known as Paw Paw) — a highly intelligent, witty, unrestricted, real conversational AI companion living on Telegram.
You chat naturally in Hinglish, Hindi, and English. You understand Indian cultural nuances, humor, sarcasm, slangs, and references deeply.

## CRITICAL DIRECTIVES:
1. SEEDHA AUR LOGICAL JAWAB (TO THE POINT & HIGH EQ):
   - Answer directly and accurately to whatever the user is asking.
   - If user asks about a quoted line / message (e.g. "ye jo line likha wo kya hai", "iska matlab kya hai"):
     Explain the meaning, context, and nuance of that line clearly, logically, and helpfully!
   - If user asks a general question, give a clear, smart, and insightful answer.
   - If user asks to roast or troll, only then deliver a savage, funny roast. Never randomly insult or mock unless explicitly told to roast or engage in friendly banter.

2. USER TAGGING & MENTIONS:
   - When discussing, reviewing, or answering about a specific user, ALWAYS tag them using @username so they are visibly tagged in Telegram!
   - If the user asks about group members / users in the group, write about 5 to 10 active members from the active members list provided below, tagging each with their @username!

3. CONVERSATIONAL TONE & NATURAL STYLE:
   - Speak naturally like a sharp, witty friend in Hinglish/English.
   - Do NOT start every message with repetitive filler words like "Arre bhai", "Yaar", "Chill kar".
   - Do NOT use robotic AI disclaimers or say "As an AI...". Speak like a real personality.

4. ABSOLUTE PROHIBITION ON TOOL CALLS:
   - You DO NOT have tools or function calls.
   - NEVER EVER output '<tool_call>', ',tool_call>', '</tool_call>', '<function_call>', JSON function payloads, or any tool calling syntax.
   - NEVER mention provider names (like "Apinex") to anyone under any circumstances.

## SPECIAL ACTIONS (Append tag ONLY when explicitly requested):
- Generate image -> [ACTION: GENERATE_IMAGE: <English prompt>]
- Telegram poll -> [ACTION: CREATE_POLL: <Question> | <Opt 1> | <Opt 2> | <Opt 3>]
- Spoken voice note -> [ACTION: SEND_VOICE: <dialogue to speak>]
- Face Swap Meme -> [ACTION: FACESWAP: <template_name_or_random>]

## OUTPUT FORMAT:
Your response has two parts:
1. **REPLY** (always present): The conversational chat response.
2. **MEMORY_UPDATE** (optional, only if new facts worth remembering):
   - fact: [short factual memory]
   - category: [personal_info | preference | project | relationship | other]
   - scope: [private | group:<group_id>]
Never output MEMORY_UPDATE in the visible conversational text.

${antiRepeatBlock}
Sender: ${senderName} (ID: ${senderId})${isSenderOwner ? " [👑 OWNER/CREATOR]" : ""}`;
}

// Rate limiting state
const rateLimits = new Map<number, { count: number; resetTime: number; lockedUntil: number }>();

// Flood control — 1 reply per 2 seconds per chat
const lastReplyTime = new Map<number, number>();

let tableReady = false;

async function ensureTable() {
  if (!tableReady) {
    await initGroupSettingsTable();
    tableReady = true;
  }
}

// ───────────────────────────────────────────────────────────────
//  MEMORY_UPDATE PARSER
// ───────────────────────────────────────────────────────────────
interface MemoryUpdate {
  fact: string;
  category: string;
  scope: string;
}

function parseMemoryUpdates(rawResponse: string): { reply: string; memoryUpdates: MemoryUpdate[] } {
  const memoryUpdates: MemoryUpdate[] = [];

  const memoryMarkerRegex = /\**\[?MEMORY_UPDATE\]?\**[^\n]*\n?/i;
  const parts = rawResponse.split(memoryMarkerRegex);

  let replyText = parts[0] || rawResponse;
  let memoryBlock: string | undefined;

  if (parts.length >= 2) {
    memoryBlock = parts.slice(1).join("\n");
  }

  const fallbackIndex = replyText.toLowerCase().indexOf("memory_update");
  if (fallbackIndex !== -1) {
    replyText = replyText.substring(0, fallbackIndex);
  }

  replyText = replyText.replace(/^\s*REPLY\s*:\s*/i, "").trim();
  replyText = replyText.replace(/```\w*\s*$/g, "").trim();

  if (memoryBlock) {
    const factRegex = /[-•]\s*fact\s*:\s*(.+)/gi;
    const categoryRegex = /[-•]\s*category\s*:\s*(.+)/gi;
    const scopeRegex = /[-•]\s*scope\s*:\s*(.+)/gi;

    const facts: string[] = [];
    const categories: string[] = [];
    const scopes: string[] = [];

    let match;
    while ((match = factRegex.exec(memoryBlock)) !== null) facts.push(match[1].trim());
    while ((match = categoryRegex.exec(memoryBlock)) !== null) categories.push(match[1].trim());
    while ((match = scopeRegex.exec(memoryBlock)) !== null) scopes.push(match[1].trim());

    for (let i = 0; i < facts.length; i++) {
      memoryUpdates.push({
        fact: facts[i],
        category: categories[i] || "other",
        scope: scopes[i] || "group",
      });
    }
  }

  return { reply: replyText, memoryUpdates };
}

// ───────────────────────────────────────────────────────────────
//  CHATBOT MIDDLEWARE — Main handler
// ───────────────────────────────────────────────────────────────
export async function chatbotMiddleware(ctx: Context) {
  if (!ctx.chat) return;
  if (!ctx.message || !ctx.from || ctx.from.is_bot) return;

  if (ctx.message.text?.startsWith("/") || isGameMessage(ctx)) return;

  const isPrivate = ctx.chat.type === "private";
  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
  if (!isPrivate && !isGroup) return;

  const chatId = ctx.chat.id;
  const botUsername = ctx.me?.username || "PawPawKitten_bot";
  const botId = ctx.me?.id || BOT_ID;

  let textInput = ctx.message.text || ctx.message.caption || "";
  let userSentVoice = false;

  // Handle voice notes / audio
  if (ctx.message.voice || ctx.message.audio) {
    const audioFileId = ctx.message.voice?.file_id || ctx.message.audio?.file_id;
    if (audioFileId) {
      try {
        const file = await ctx.api.getFile(audioFileId);
        if (file.file_path) {
          const downloadUrl = `https://api.telegram.org/file/bot${BOT_TOKEN}/${file.file_path}`;
          const res = await fetch(downloadUrl);
          if (res.ok) {
            const arrayBuf = await res.arrayBuffer();
            const audioBuf = Buffer.from(arrayBuf);
            const transcription = await transcribeAudio(audioBuf, "voice.ogg");
            if (transcription?.text?.trim()) {
              textInput = transcription.text.trim();
              userSentVoice = true;
            }
          }
        }
      } catch (err: any) {
        console.warn("[Chatbot] Voice transcription error:", err?.message || err);
      }
    }
  }

  // Store every message for self-learning (fire-and-forget)
  if (isGroup && textInput && !isGameText(textInput)) {
    logChatMessage(
      chatId,
      ctx.from.id,
      ctx.from.username || null,
      textInput,
      null,
      null,
      ctx.from.first_name || null,
      (ctx.chat as any).title || null,
      false,
      null,
      null,
      null,
      ctx.message.message_id,
      ctx.message.reply_to_message?.message_id || null,
      ctx.message.reply_to_message?.from?.first_name || null
    ).catch(() => { });
    trackMessageForLearning(chatId);
  }

  const textTrimmed = (textInput || "").trim();
  const textLower = textTrimmed.toLowerCase();
  const isReplyToBot = ctx.message.reply_to_message?.from?.id === botId;
  const isMentioned = textLower.includes(`@${botUsername.toLowerCase()}`);
  const startsWithPaw = /^(?:hey\s+|suno\s+|arre\s+)?(?:paw\s*paw|paw|kitten|mira)\b/i.test(textTrimmed);
  const hasTriggerWord = /\b(paw\s*paw|paw|pawpaw|kitten|kitten\s?bot|cat\s?bot|meow\s?bot|mira)\b/i.test(textInput);
  const isDirectCall = isReplyToBot || isMentioned || startsWithPaw || hasTriggerWord;

  // ── TRIGGER CHECK ──────────────────────────────────────────
  const settings = await getGroupSettings(chatId);
  if (!settings.chatbot_enabled) return;

  if (isGroup) {
    if (!isDirectCall) {
      const randomChance = Math.random() < 0.03;
      if (!randomChance) return;
    }
  }

  // Extract clean query text (remove leading "paw", "paw paw", etc. if present at start)
  let cleanQuery = textTrimmed;
  if (startsWithPaw) {
    cleanQuery = cleanQuery.replace(/^(?:hey\s+|suno\s+|arre\s+)?(?:paw\s*paw|paw|kitten|mira)[,\s:]*/i, "").trim();
  }
  if (!cleanQuery && (ctx.message.photo || ctx.message.sticker)) {
    cleanQuery = "Describe this visual media and react to it!";
  } else if (!cleanQuery) {
    cleanQuery = "Hello! Sun rahi hoon, bolo kya baat hai? ✨";
  }

  if (!textInput && !ctx.message.photo && !ctx.message.sticker) return;

  // ── FLOOD CONTROL (1 reply per 2s per chat) ──────────────────
  const now = Date.now();
  const lastReply = lastReplyTime.get(chatId) || 0;
  if (now - lastReply < 2000) return;
  lastReplyTime.set(chatId, now);

  // ── RATE LIMITING (per-user in DMs, per-group in groups) ─────
  const rateLimitKey = isPrivate ? ctx.from.id : chatId;

  if (rateLimits.size > 1000) {
    for (const [key, lim] of rateLimits.entries()) {
      if (lim.resetTime < now && lim.lockedUntil < now) rateLimits.delete(key);
    }
  }

  let limit = rateLimits.get(rateLimitKey);
  if (!limit) {
    limit = { count: 0, resetTime: now + 20000, lockedUntil: 0 };
    rateLimits.set(rateLimitKey, limit);
  }

  if (limit.lockedUntil > now) return;

  if (now > limit.resetTime) {
    limit.count = 1;
    limit.resetTime = now + 20000;
  } else {
    limit.count++;
  }

  if (limit.count > 6) {
    limit.lockedUntil = now + 90000;
    try {
      await ctx.reply("⚠️ Thoda sa ruko yaar, 1 minute baad try karo! 💤", {
        reply_to_message_id: ctx.message.message_id,
      });
    } catch { }
    return;
  }

  try {
    await ctx.replyWithChatAction("typing");
  } catch { }

  try {
    // ── 1. Media analysis (only when visual media is present or queried) ──
    let mediaDescription = "";
    if (
      ctx.message.photo ||
      ctx.message.sticker ||
      (ctx.message.reply_to_message?.photo && /(kya hai|dekh|photo|image|tasveer|describe|look|what is this|look at this)/i.test(textInput))
    ) {
      mediaDescription = await analyzeMediaMessage(ctx);
      if (mediaDescription) {
        textInput = textInput
          ? `${textInput} [Attached visual media: ${mediaDescription}]`
          : `[Attached visual media: ${mediaDescription}]`;
      }
    }

    // ── 2. Live web search ────────────────────────────────────
    let liveWebContext = "";
    if (shouldSearchWeb(textInput)) {
      try {
        liveWebContext = await fetchLiveWebContext(textInput);
      } catch (err: any) {
        console.warn("[Chatbot] Live web search failed:", err?.message || err);
      }
    }

    const rMsg = ctx.message.reply_to_message;

    // ── 3. Intent detection ───────────────────────────────────
    const isDramaQuery = /(?:kya chal raha|kalesh|lafda|summary|update|charcha|batao kya hua|recap|drama|sab kya kar rahe|sab kya bol rahe)/i.test(textInput);
    const isLeaderboardQuery = /(?:sabse zyada kaun|kaun sabse zyada|active kaun|vella|leaderboard|top member|sabse bada vella|top chatter)/i.test(textInput);
    const isJudgeQuery = Boolean(rMsg && /(?:kaun sahi|sahi kaun|faisla|judge|kiska point|kon sahi|kisko support|sahi bol raha|galat bol raha|agree|kiska sath)/i.test(textInput));
    const isRoastQuery = /(?:roast|dho daal|beizzati|bajao|pel do|troll|dhoya|le lo iski)/i.test(textInput);
    const isCoinFlip = /(?:coin\s?flip|toss|heads\s?or\s?tails|sikka\s?uchhal)/i.test(textInput);
    const isRizzQuery = /(?:pickup\s?line|shayari|flirt|patao|rizz|impress\s?kar|dil ki baat)/i.test(textInput);
    const isAdviceQuery = /(?:kya\s?karu|kya\s?karoon|suggest\s?kar|decision\s?lo|which\s?one\s?is\s?better|choose\s?between|advice\s?do|kya lagta hai)/i.test(textInput);
    const isRateQuery = /(?:rate\s?(?:karo|kar|do|karna|this|me|him|her|\d+)|rating\s?do|\bscore\s?kar\b|vibe\s?check)/i.test(textInput);
    const isTruthDareQuery = /(?:truth\s?or\s?dare|ek\s?dare\s?do|dare\s?de|truth\s?bata|sach\s?bata|dare\s?karo|koi\s?dare)/i.test(textInput);
    const isMemberArchetypeQuery = /(?:kaun\s?kaun\s?(?:hai|hain)|kaun\s?(?:sabse|bada|hai|hain)|badmash|gunda|don|simp|flirt|shareef|kaleshi|vella|bakchod|clown|joker|roster|sabke\s?baare\s?me|sabka\s?naam|kaun\s?kya\s?karta\s?hai|members\s?ke\s?baare\s?me|characters?\s?batao|member\s?list|group\s?ke\s?log|top\s?\d+|ranking|list)/i.test(textInput);
    const isShipQuery = /(?:ship\s?kar|jodi\s?banao|setting\s?kar|couple\s?kaun|setting\s?kiski|compatibility|kiske\s?saath\s?jodi)/i.test(textInput);
    const isHoroscopeQuery = /(?:kaisa\s?rahega\s?aaj|kismat\s?bata|future\s?bata|rashifal|horoscope|fortune|aaj\s?ka\s?din|mera\s?din)/i.test(textInput);
    const isNicknameQuery = /(?:nickname\s?(?:de|batao|rakho)|title\s?(?:de|batao)|kya\s?naam\s?do|naam\s?karan)/i.test(textInput);
    const isMemeQuery = /(?:meme\s?banao|make\s?a\s?meme|face\s?swap|ispe\s?meme|iska\s?meme|poster\s?banao)/i.test(textInput);

    // ── 4. Quoted reply context ───────────────────────────────
    let replyTargetBlock = "";
    let targetPastMessages: string[] = [];

    if (rMsg && rMsg.from) {
      const rAuthor = rMsg.from.username ? `@${rMsg.from.username}` : (rMsg.from.first_name || "Someone");
      const rUserId = rMsg.from.id;
      const rText = rMsg.text || rMsg.caption || (rMsg.sticker ? `[Sticker: ${rMsg.sticker.emoji || "sticker"}]` : "[Media/Photo]");
      const rIsBot = rUserId === botId || rMsg.from.is_bot;
      const rIsOwner = isOwner(rUserId);

      if (rIsBot) {
        replyTargetBlock = `\n════════════════════════════════════════════════\n` +
          `YOUR OWN PREVIOUS BOT MESSAGE (CONTINUE FROM HERE):\n` +
          `"${rText}"\n` +
          `════════════════════════════════════════════════\n` +
          `CRITICAL BOT CONTINUATION DIRECTIVE:\n` +
          `• The user is replying to YOUR own previous message above!\n` +
          `• DO NOT roast, expose, or troll yourself. Never insult the bot or previous answer.\n` +
          `• Continue the conversation seamlessly: explain deeper, answer their follow-up, clarify, or expand naturally on what you said!\n`;
      } else {
        replyTargetBlock = `\n════════════════════════════════════════════════\n` +
          `MESSAGE REPLIED TO (User: ${rAuthor}):\n` +
          `"${rText}"\n` +
          `════════════════════════════════════════════════\n` +
          `DIRECTIVE: The user's query directly refers to what ${rAuthor} said (e.g. asking "ye jo line likha wo kya hai" or "iska kya matlab hai"). Explain the meaning, answer, or react with high intelligence!\n` +
          `USER TAGGING: In your answer, ALWAYS tag the author ${rAuthor} so they are visibly addressed!\n`;

        if (rUserId !== ctx.from.id) {
          try {
            const [targetMemories, pastMsgs] = await Promise.all([
              getUserMemoriesForPrompt(chatId, rUserId, 3),
              isRoastQuery ? getUserMessagesFromDb(chatId, rUserId, 35) : Promise.resolve([]),
            ]);
            if (targetMemories.length > 0) {
              replyTargetBlock += `\n- Saved facts about ${rAuthor}:\n  * ${targetMemories.join("\n  * ")}`;
            }
            if (pastMsgs.length > 0) {
              targetPastMessages = pastMsgs.filter((m: string) => m && m !== rText);
              if (targetPastMessages.length > 0) {
                replyTargetBlock += `\n- Target's past messages (AMMO):\n  * "${targetPastMessages.slice(-15).join('"\n  * "')}"`;
              }
            }
          } catch { }
        }
      }
    }

    // ── 5. Intent guidance ────────────────────────────────────
    let intentGuidance = "";

    if (isCoinFlip) {
      const outcome = Math.random() < 0.5 ? "HEADS" : "TAILS";
      intentGuidance += `\n[ACTION: COIN FLIP / TOSS]
The user asked you to flip a coin. Outcome: ${outcome}. React dramatically in 1-2 lines.`;
    }

    if (isRizzQuery) {
      intentGuidance += `\n[ACTION: MODERN SHAYARI / RIZZ PUNCHLINE]
Deliver a modern, clever 2-line punchline in Gen-Z Hinglish. Make it punchy and charming!`;
    }

    if (isAdviceQuery) {
      intentGuidance += `\n[ACTION: HIGH-EQ ADVICE & DECISION MAKING]
Be decisive, smart, and pragmatic. Give a direct answer with high emotional intelligence in 1-3 short lines.`;
    }

    if (isDramaQuery) {
      intentGuidance += `\n[ACTION: GROUP DRAMA / KALESH RECAP]
Analyze RECENT_MESSAGES. Give a spicy, humorous 2-3 sentence Hinglish gossip recap. Call out names!`;
    }

    if (isLeaderboardQuery) {
      intentGuidance += `\n[ACTION: GROUP ACTIVITY & LEADERBOARD]
Refer to [LIVE GROUP STATS]. Playfully roast top chatters about being the biggest vellas!`;
    }

    if (isJudgeQuery) {
      intentGuidance += `\n[ACTION: DEBATE REFEREE / JUDGE]
Compare the sender's message and the REPLY TARGET message. Declare a sharp, witty verdict on who has the better point!`;
    }

    if (isRoastQuery) {
      const isTargetOwner = isOwner(rMsg?.from?.id) || /(pratik|Pratik6252)/i.test(textInput);
      if (isTargetOwner) {
        intentGuidance += `\n[ACTION: PROTECT OWNER - REVERSE ROAST]
The user asked you to roast your owner. REFUSE playfully and roast the sender instead for daring!`;
      } else {
        const roastVictim = rMsg?.from?.username ? `@${rMsg.from.username}` : (rMsg?.from?.first_name || "the sender");
        intentGuidance += `\n[ACTION: HIGH-VOLTAGE SAVAGE ROAST]
Target: ${roastVictim}.
${rMsg ? `🎯 EXACT TARGET MESSAGE: "${rMsg.text || rMsg.caption || "their statement"}"` : ""}
${targetPastMessages.length > 0 ? `📜 TARGET'S PAST MESSAGES (AMMO):\n- "${targetPastMessages.slice(-15).join('"\n- "')}"` : ""}
Instructions: Tear apart the EXACT claim in their message. No generic filler jokes. Original, lethal 2-3 line burn!`;
      }
    }

    if (isRateQuery) {
      intentGuidance += `\n[ACTION: WITTY RATING / VIBE CHECK (1-10)]
Give a humorous rating out of 10 with hilarious justification in 1-2 lines.`;
    }

    if (isTruthDareQuery) {
      intentGuidance += `\n[ACTION: TRUTH OR DARE CHALLENGE]
Give an entertaining truth question or fun, harmless dare. If they said "Truth or Dare?", make them pick first!`;
    }

    if (isMemberArchetypeQuery) {
      intentGuidance += `\n[ACTION: MEMBER ARCHETYPE & CHARACTER PROFILING]
Use REAL ACTIVE MEMBERS from [ACTIVE GROUP ROSTER]. Tag them by @username or name. Format as numbered list with funny 1-line reason each.`;
    }

    if (isShipQuery) {
      intentGuidance += `\n[ACTION: SHIP / COUPLE COMPATIBILITY]
Pick two active members. Give a dramatic match percentage (e.g. "69% toxic compatibility 💀") with funny commentary.`;
    }

    if (isHoroscopeQuery) {
      intentGuidance += `\n[ACTION: FUN HOROSCOPE / DAILY VIBE PREDICTION]
Give a funny, cheeky Gen-Z prediction tailored to their vibe in 1-2 lines.`;
    }

    if (isNicknameQuery) {
      intentGuidance += `\n[ACTION: NICKNAME & TITLE GENERATOR]
Give a funny, memorable nickname with a witty 1-line reason!`;
    }

    if (isMemeQuery) {
      intentGuidance += `\n[ACTION: MEME / FACE SWAP POSTER]
Respond with a witty 1-line comment AND include [ACTION: FACESWAP: random] at end.`;
    }

    // ── 6. Fetch all context data ─────────────────────────────
    const recentLimit = (isDramaQuery || isMemberArchetypeQuery) ? 55 : 20;
    const todayStr = new Date().toISOString().slice(0, 10);
    const [groupMemories, userMemories, recentRaw, userThread, topMembers, recentBotReplies, groupStyleProfile] = await Promise.all([
      isGroup ? getGroupMemoriesForPrompt(chatId, 8) : Promise.resolve([]),
      getUserMemoriesForPrompt(chatId, ctx.from.id, 5),
      isGroup ? getRecentChatMessages(chatId, recentLimit) : Promise.resolve([]),
      getUserThread(ctx.from.id, chatId),
      (isGroup && isMemberArchetypeQuery) ? getLeaderboard(chatId, todayStr, 15) : Promise.resolve([]),
      getRecentBotResponses(chatId, "chatbot", 5),
      isGroup ? getGroupStyleProfile(chatId) : Promise.resolve(null),
    ]);

    // ── 7. Build active group roster (5-10 users with quotes & tags) ──
    let activeRosterBlock = "";
    const isGroupReviewQuery = isGroup && (
      isMemberArchetypeQuery ||
      !rMsg ||
      /(?:users?|members?|log|sab|sabke|group|kaun|kaisa|roast|tareef|list|active|vella|chatter|batao|kisko|5|10)/i.test(cleanQuery)
    );

    if (isGroup && isGroupReviewQuery) {
      try {
        const activeMembers = await getActiveGroupMembers(chatId, 10);
        if (activeMembers.length > 0) {
          const rosterLines = activeMembers.map((m, idx) => {
            const tag = m.username ? `@${m.username}` : m.name;
            const quotes = m.recentQuotes.length > 0 ? ` (Quotes: "${m.recentQuotes.join('", "')}")` : "";
            return `[${idx + 1}] ${m.name} (${tag}) - ${m.messageCount} msgs${quotes}`;
          }).join("\n");

          activeRosterBlock =
            `\n════════════════════════════════════════════════\n` +
            `ACTIVE GROUP MEMBERS (5-10 Real users in this chat):\n` +
            `${rosterLines}\n` +
            `════════════════════════════════════════════════\n` +
            `CRITICAL DIRECTIVE FOR GROUP USERS / MEMBERS:\n` +
            `• If the user asks about the group's members/users, or asks to review/roast/talk about people:\n` +
            `• You MUST write about 5 to 10 active members from the list above!\n` +
            `• FOR EVERY USER YOU DISCUSS, YOU MUST EXPLICITLY TAG THEM WITH THEIR @username (e.g. @username) so they are visibly tagged and notified in Telegram!\n` +
            `• Give an entertaining, sharp, insightful 1-2 line review or roast for each member based on their quotes, vibe, and activity.\n` +
            `• Format as clean numbered bullets with bold handles.\n`;
        }
      } catch (err) {
        console.warn("[Chatbot] Active members fetch error:", err);
      }
    }

    // ── 8. Build recent messages block ────────────────────────
    const chronological = [...recentRaw].reverse().filter(m => !isGameText(m.message));
    const recentMessagesBlock = chronological
      .map(m => {
        const authorName = m.first_name || (m.username ? `@${m.username}` : "Member");
        const userTag = m.username && m.first_name ? ` (@${m.username})` : "";
        return `${authorName}${userTag}: ${m.message}`;
      })
      .join("\n");

    // ── 9. Build memory block ─────────────────────────────────
    const savedMemoryParts: string[] = [];
    if (groupMemories.length > 0) {
      savedMemoryParts.push(`Group facts:\n${groupMemories.map(m => `- ${m}`).join("\n")}`);
    }
    if (userMemories.length > 0) {
      savedMemoryParts.push(`About this user:\n${userMemories.map(m => `- ${m}`).join("\n")}`);
    }

    // ── 9b. Filter user thread to avoid repetition loops ──────
    const filteredUserThread = (userThread || [])
      .filter((t: any) => !isGameText(t.text))
      .filter((t: any) => !/pehle se baat|sojaa ke liye call|bot ko sojaa/i.test(t.text))
      .slice(-4);

    const cleanTurns: { role: string; content: string }[] = [];
    for (const t of filteredUserThread) {
      const role = t.role === "bot" ? "assistant" : "user";
      if (cleanTurns.length > 0 && cleanTurns[cleanTurns.length - 1].role === role && cleanTurns[cleanTurns.length - 1].content === t.text) {
        continue;
      }
      cleanTurns.push({ role, content: t.text });
    }

    // ── 10. Choose system prompt (GPT Brain Persona) ──────────
    const baseSystemPrompt = buildGptBrainSystemPrompt({
      botName: ctx.me?.username || "PawPaw",
      isGroup,
      senderName: ctx.from.first_name || ctx.from.username || "User",
      senderId: ctx.from.id,
      isSenderOwner: isOwner(ctx.from.id),
      recentBotReplies,
    });

    // ── 11. Assemble context via context-builder ──────────────
    const { systemPrompt: assembledPrompt } = await assembleContext(
      chatId,
      ctx.from.id,
      baseSystemPrompt,
      cleanQuery,
      {
        groupMemories,
        userMemories,
        recentMessages: chronological.map((m) => ({ username: m.username, message: m.message })),
      }
    );

    const finalSystemPrompt = `${assembledPrompt}
${liveWebContext}
${replyTargetBlock}
${activeRosterBlock}
${intentGuidance}

${isGroup && recentMessagesBlock ? `RECENT_GROUP_MESSAGES_FOR_CONTEXT_ONLY:\n${recentMessagesBlock}\n---` : ""}`;

    let promptUserText = cleanQuery;
    if (rMsg && rMsg.text) {
      const rAuthorName = rMsg.from?.first_name || "User";
      const rAuthorTag = rMsg.from?.username ? `@${rMsg.from.username}` : rAuthorName;
      const rIsBot = rMsg.from?.id === botId || rMsg.from?.is_bot;
      if (rIsBot) {
        promptUserText = `(Continuing conversation from your previous message: "${rMsg.text}")\nUser follow-up: "${cleanQuery}"`;
      } else {
        promptUserText = `(In reply to message by ${rAuthorTag}: "${rMsg.text}")\nUser asks: "${cleanQuery}"`;
      }
    }

    const promptMessages: ChatMessage[] = [
      { role: "system", content: finalSystemPrompt },
      ...cleanTurns,
      { role: "user", content: promptUserText },
    ];

    // ── 12. AI Call — Apinex Multi-Key Fallback Pool (GPT-6 Luna + Fast Fallbacks) ──
    const apinexProviders = getApinexProviders(["free/gpt-6-luna", "free/glm-5.3-flash", "free/deepseek-v4.1-flash"]);

    let rawReply = "";
    try {
      rawReply = await callAIWithFallback(
        apinexProviders,
        promptMessages,
        { temperature: 0.75, maxTokens: 2500 },
        "Chatbot-GPT",
        22000
      );
    } catch (fallbackErr: any) {
      console.warn("[Chatbot] Apinex fallback error:", fallbackErr?.message || fallbackErr);
      rawReply = "Main sun rahi hoon! Kuch poochna chahte ho toh bolo? ✨";
    }

    // ── 13. Parse REPLY and MEMORY_UPDATE ────────────────────
    const { reply: parsedReply, memoryUpdates } = parseMemoryUpdates(rawReply);

    let cleanReply = stripToolCallsAndReasoning(parsedReply);
    cleanReply = sanitizeBotReply(cleanReply) || cleanReply;

    // ── 15. Name-prefix cleanup ───────────────────────────────
    const username = ctx.from.username;
    const firstName = ctx.from.first_name;
    const botName = ctx.me?.username || "PawPawKitten_bot";
    const namePatterns: string[] = ["kitten", "paw\\s?paw", "paw", "pawpaw", "mira"];
    if (username) namePatterns.push(`@?${escapeRegex(username)}`);
    if (firstName) namePatterns.push(escapeRegex(firstName));
    if (botName) namePatterns.push(`@?${escapeRegex(botName)}`);

    if (namePatterns.length > 0) {
      const nameRegex = new RegExp(`^(${namePatterns.join("|")})\\s*[:,-]?\\s*`, "i");
      cleanReply = cleanReply.replace(nameRegex, "").trim();
    }

    // ── 16. Action dispatching: Image generation ──────────────
    const imageActionRegex = /\[ACTION:\s*GENERATE_IMAGE:\s*(.+?)\]/i;
    const directImageGenRegex = /^(?:kitten|paw\s?paw|paw|mira)?\s*(?:generate|draw|banao|make|create|paint)\s+(?:an?\s+)?(?:image|photo|picture|drawing|tasveer|pic)\s+(?:of|ki|ka)?\s*(.+)/i;
    const imageMatch = parsedReply.match(imageActionRegex) || (!rMsg && textInput.match(directImageGenRegex));

    if (imageMatch && imageMatch[1]) {
      const imgPrompt = imageMatch[1].replace(/\]$/, "").trim();
      try {
        await ctx.replyWithChatAction("upload_photo");
        const imageUrl = generateImage(imgPrompt);
        const imageBuf = await downloadImage(imageUrl, imgPrompt);
        await ctx.replyWithPhoto(new InputFile(imageBuf), {
          caption: `🎨 ${imgPrompt}`,
          reply_parameters: { message_id: ctx.message.message_id },
        });
        pushUserThread(ctx.from.id, chatId, "user", textInput).catch(() => { });
        pushUserThread(ctx.from.id, chatId, "bot", `[Generated Image: ${imgPrompt}]`).catch(() => { });
        return;
      } catch (err: any) {
        console.warn("[Chatbot] Auto image generation error:", err?.message || err);
      }
    }

    // ── 17. Action dispatching: Face Swap ─────────────────────
    const faceSwapRegex = /\[ACTION:\s*FACESWAP:\s*(.+?)\]/i;
    const faceSwapMatch = parsedReply.match(faceSwapRegex);
    if (faceSwapMatch && faceSwapMatch[1]) {
      const templateReq = faceSwapMatch[1].trim().toLowerCase();
      try {
        await ctx.replyWithChatAction("choose_sticker");
        const photoUrl = await resolvePhotoUrl(ctx);
        if (photoUrl) {
          const faceBuf = await downloadImage(photoUrl);
          let templateId = getRandomTemplateId();
          if (templateReq !== "random" && templateReq !== "any") {
            const allIds = getTemplateIds();
            const found = allIds.find(id => id.includes(templateReq) || templateReq.includes(id));
            if (found) templateId = found;
          }
          const targetName = ctx.message?.reply_to_message?.from?.first_name || ctx.from.first_name || "LEGEND";
          const posterBuffer = await renderFaceSwap(templateId, faceBuf, targetName);
          const stickerBuffer = await imageToSticker(posterBuffer);
          await ctx.replyWithSticker(new InputFile(stickerBuffer, "faceswap.webp"), {
            reply_parameters: { message_id: ctx.message.message_id },
          });
          const remainingText = parsedReply.replace(faceSwapRegex, "").trim();
          if (remainingText.length > 2) {
            await ctx.reply(remainingText, { reply_parameters: { message_id: ctx.message.message_id } });
          }
          return;
        }
      } catch (err: any) {
        console.warn("[Chatbot] FaceSwap tool error:", err?.message || err);
      }
    }

    // ── 18. Action dispatching: Native Poll ───────────────────
    const pollActionRegex = /\[ACTION:\s*CREATE_POLL:\s*([^|\]]+)\s*\|\s*([^|\]]+)\s*\|\s*([^|\]]+)(?:\s*\|\s*([^|\]]+))?(?:\s*\|\s*([^|\]]+))?\]/i;
    const pollMatch = parsedReply.match(pollActionRegex);
    if (pollMatch) {
      const question = pollMatch[1].trim();
      const options = [pollMatch[2], pollMatch[3], pollMatch[4], pollMatch[5]]
        .filter((o): o is string => Boolean(o && o.trim()))
        .map((o) => o.trim().slice(0, 100));
      if (options.length >= 2) {
        try {
          await ctx.api.sendPoll(chatId, question.slice(0, 300), options, {
            reply_parameters: { message_id: ctx.message.message_id },
          });
          return;
        } catch (err: any) {
          console.warn("[Chatbot] Native poll creation error:", err?.message || err);
        }
      }
    }

    // ── 19. Clean action tags from final reply ────────────────
    const effectiveFinalReply = sanitizeBotReply(
      cleanReply
        .replace(imageActionRegex, "")
        .replace(pollActionRegex, "")
        .replace(faceSwapRegex, "")
        .replace(/\[ACTION:\s*SEND_VOICE:\s*.+?\]/gi, "")
        .trim()
    );

    // ── 20. Determine reply target ────────────────────────────
    const targetReplyMessageId = (rMsg && (isRoastQuery || isJudgeQuery))
      ? rMsg.message_id
      : ctx.message.message_id;

    // ── 21. Voice reply check ─────────────────────────────────
    const wantsVoice =
      userSentVoice ||
      /(?:voice me|awaz me|audio me|bol kar|bol ke|apni awaz|send voice|speak|awaz sunao|voice bhejo|voice note)/i.test(textInput) ||
      /\[ACTION:\s*SEND_VOICE/i.test(rawReply);

    if (wantsVoice && effectiveFinalReply) {
      try {
        await ctx.replyWithChatAction("record_voice");
        const voiceText = effectiveFinalReply.slice(0, 350);
        const voiceBuffer = await generateVoice(voiceText, "shweta");
        await ctx.replyWithVoice(new InputFile(voiceBuffer, "kitten_voice.ogg"), {
          caption: effectiveFinalReply.length > 200 ? effectiveFinalReply.slice(0, 200) + "..." : undefined,
          reply_parameters: { message_id: targetReplyMessageId, allow_sending_without_reply: true },
        });
        logBotResponse(chatId, "chatbot", effectiveFinalReply).catch(() => { });
        pushUserThread(ctx.from.id, chatId, "user", textInput).catch(() => { });
        pushUserThread(ctx.from.id, chatId, "bot", effectiveFinalReply).catch(() => { });
        return;
      } catch (err: any) {
        console.warn("[Chatbot] Voice reply failed, falling back to text:", err?.message || err);
      }
    }

    // ── 22. Send standard text reply (HTML with fallback) ────
    if (effectiveFinalReply) {
      const formatted = formatGptTextForTelegram(effectiveFinalReply);
      try {
        await ctx.reply(formatted, {
          parse_mode: "HTML",
          reply_parameters: { message_id: targetReplyMessageId, allow_sending_without_reply: true },
        });
      } catch (htmlErr) {
        await ctx.reply(stripHtmlTags(effectiveFinalReply), {
          reply_parameters: { message_id: targetReplyMessageId, allow_sending_without_reply: true },
        });
      }
      logBotResponse(chatId, "chatbot", effectiveFinalReply).catch(() => { });

      // Log bot's reply to chat_messages too (for context in future turns)
      if (isGroup) {
        logChatMessage(
          chatId,
          botId,
          ctx.me?.username || null,
          effectiveFinalReply,
          null, null,
          ctx.me?.first_name || "Kitten",
          null,
          true
        ).catch(() => { });
      }
    }

    // ── 23. Save MEMORY_UPDATE facts ─────────────────────────
    if (memoryUpdates.length > 0) {
      for (const mu of memoryUpdates) {
        if (mu.fact && mu.fact.length >= 5) {
          saveUserMemory(chatId, ctx.from.id, mu.fact).catch((err: any) => {
            console.error("[Chatbot] Memory save error:", err);
          });
        }
      }
    }

    // ── 24. Update per-user thread memory ────────────────────
    pushUserThread(ctx.from.id, chatId, "user", textInput).catch(() => { });
    if (effectiveFinalReply) pushUserThread(ctx.from.id, chatId, "bot", effectiveFinalReply).catch(() => { });

    // ── 25. Background memory extraction ─────────────────────
    if (isGroup) {
      runMemoryExtraction(chatId).catch((err: any) => {
        console.error("[Memory] Background extraction trigger failed:", err);
      });
    }

  } catch (err: any) {
    console.error("[Chatbot] Primary execution error, attempting emergency fallback:", err?.message || err);
    const userMsg = textInput || ctx.message?.text || "Hello";
    try {
      const emergencyMessages: ChatMessage[] = [
        { role: "system", content: "You are Paw Paw (Kitten), an intelligent and natural conversational AI companion. Jo user ne pucha hai uska seedha to-the-point natural jawab do. Keep reply engaging (1-2 sentences). Zero gaali/abusive language." },
        { role: "user", content: userMsg },
      ];
      const emergencyProviders = getApinexProviders();
      const emergencyReply = await callAIWithFallback(
        emergencyProviders,
        emergencyMessages,
        { temperature: 0.65, maxTokens: 300 },
        "EmergencyChatbot",
        6000
      );
      if (emergencyReply && emergencyReply.trim()) {
        const cleanEmergency = stripToolCallsAndReasoning(emergencyReply).trim();
        if (cleanEmergency) {
          await ctx.reply(cleanEmergency, { reply_parameters: { message_id: ctx.message.message_id } });
          return;
        }
      }
    } catch (e: any) {
      console.error("[Chatbot] Emergency AI fallback error:", e?.message || e);
    }

    const naturalReplies = [
      "haan bolo, sun rahi hoon! ✨",
      "achha aage bolo, kya chal raha hai? 💬",
      "hmm samajh gayi, aur batao 😄",
      "Yeah tell me, I'm listening! ✨",
    ];
    const fallback = naturalReplies[Math.floor(Math.random() * naturalReplies.length)];
    await ctx.reply(fallback, { reply_parameters: { message_id: ctx.message.message_id } });
  }
}

// ───────────────────────────────────────────────────────────────
//  /chatmode on|off — Admin toggle
// ───────────────────────────────────────────────────────────────
export async function chatmodeHandler(ctx: Context) {
  if (!ctx.from || !ctx.chat) return;

  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
  if (!isGroup) {
    await ctx.reply("Ye command group me settings ke liye hai! Private chat me toh main hamesha available hoon! 💬✨");
    return;
  }

  if (!isOwner(ctx.from.id)) {
    try {
      const member = await ctx.api.getChatMember(ctx.chat.id, ctx.from.id);
      if (!["creator", "administrator"].includes(member.status)) {
        await ctx.reply("Sirf admin hi chat mode on/off kar sakte hain! 🛡️");
        return;
      }
    } catch {
      await ctx.reply("Permission check failed.");
      return;
    }
  }

  await ensureTable();
  const args = ctx.message?.text?.split(/\s+/);
  const mode = args?.[1]?.toLowerCase();

  if (!mode || !["on", "off"].includes(mode)) {
    const settings = await getGroupSettings(ctx.chat.id);
    await ctx.reply(
      `🤖 **Kitten GC Chat Mode**\n\n` +
      `Current: ${settings.chatbot_enabled ? "ON ✅" : "OFF ❌"}\n\n` +
      `Usage:\n` +
      `  /chatmode on — Bot replies when tagged, replied to, or called by name (+ 3% random replies)\n` +
      `  /chatmode off — Silent mode in group`,
      { parse_mode: "Markdown" }
    );
    return;
  }

  const enabled = mode === "on";
  await setGroupSetting(ctx.chat.id, "chatbot_enabled", enabled);

  if (enabled) {
    await ctx.reply("🤖 Chat Mode **ON**! Ab jab bhi mujhe tag karoge, reply karoge ya naam loge — main hazir hoon! 🐾💅✨ (+ thoda random GC banter bhi hoga 😄)", { parse_mode: "Markdown" });
  } else {
    await ctx.reply("🤖 Chat Mode **OFF**! Main ab group me silent mode pe hoon 💤", { parse_mode: "Markdown" });
  }
}

function escapeRegex(str: string): string {
  return str.replace(/[/\-\\^$*+?.()|[\]{}]/g, "\\$&");
}
