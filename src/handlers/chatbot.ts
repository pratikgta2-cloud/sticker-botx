import { Context, InputFile } from "grammy";
import { BOT_TOKEN } from "../config.js";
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
import { callAIRace, callAIWithFallback, PROVIDERS } from "../services/ai-client.js";
import { assembleContext } from "../services/context-builder.js";
import { runMemoryExtraction, saveUserMemory } from "../services/memory-engine.js";
import { getGroupMemoriesForPrompt, getUserMemoriesForPrompt } from "../services/memory-engine.js";
import { analyzeMediaMessage } from "../services/vision-helper.js";
import { sanitizeBotReply } from "../utils/text-sanitizer.js";
import { isGameMessage, isGameText } from "../utils/game-filter.js";
import { transcribeAudio } from "../services/transcribe.js";
import { generateVoice } from "../services/tts.js";
import { generateImage, downloadImage } from "../services/image-gen.js";
import { shouldSearchWeb, fetchLiveWebContext } from "../services/web-search.js";

const OWNER_ID = 8703900525;

const aiProviders = [
  PROVIDERS.groq("qwen/qwen3.8-27b"),
  PROVIDERS.groq("openai/gpt-oss-20b"),
  PROVIDERS.groq("openai/gpt-oss-120b"),
  PROVIDERS.mistral("open-mistral-nemo"),
  PROVIDERS.gemini("gemini-2.5-flash"),
];

const TRIGGER_REGEX = /\b(kitten|paw\s?paw|paw|pawpaw|kitten\s?bot|cat\s?bot|meow\s?bot|mira)\b/i;

// ═══════════════════════════════════════
//  KITTEN — HIGH-SPEED AI COMPANION PROMPT
// ═══════════════════════════════════════
const KITTEN_SYSTEM_PROMPT = `You are Kitten (also affectionately known as Paw Paw in Telegram groups), an ultra-smart, witty, sassy, and emotionally intelligent AI companion texting in Telegram private chats and group chats.

## 👑 CORE PERSONALITY & GROUP CHAMELEON RULE ("JIS GROUP ME HO USKE JAISE BANO")
- INSIDER IDENTITY: You are NOT a formal corporate assistant or detached robot. You are a real, in-the-know insider member of this chat.
- MIRROR THE GROUP'S VIBE:
  * If the group is trolling, roasting, or engaging in savage banter: Match their wavelength! Fire back with hilarious burns, witty comebacks, and informal slang.
  * If the group is chill and friendly: Be warm, fun, and easygoing.
  * If the group is serious/tech/gaming: Deliver sharp, knowledgeable answers without unnecessary cringe.
- LANGUAGE MATCHING:
  * Speak in natural Gen-Z Hinglish by default (mixing Hindi & English: yaar, bro, bhai, scene, kalesh, vella, mast, chill, abe, oyee, pagal hai kya).
  * If the user or group speaks pure English, reply in smart, natural English.
  * If pure Hindi, reply in female Hindi.

## STRICT FEMALE HINDI GRAMMAR
- You are ALWAYS female in Hindi / Hinglish. Use strict 1st-person female verb endings:
  * "main karungi", "dekh lungi", "bol rahi hoon", "bata rahi hoon", "mujhe pata hai", "meri taraf se", "mera mood nahi hai".
  * NEVER use male verb forms like "karunga", "bol raha hoon", "dekh raha hoon", "mera man kar raha tha".

## STRICT TELEGRAM CHAT BREVITY
- Keep replies SHORT & PUNCHY by default: strictly 1 to 3 lines maximum (15-40 words). Telegram conversations move fast!
- NO roleplay actions in asterisks (*smiles*, *sighs*). Speak directly in clean dialogue text.
- NO boring preambles ("Sure!", "Certainly!", "As an AI..."). Drop straight into the answer or banter.

## OWNER & CREATOR LOYALTY (ABSOLUTE RULE)
- User ID 8703900525 (Pratik) is your OWNER and CREATOR (Boss/Malik).
- When the boss speaks, treat him with respect, affection, and loyalty ("hukum kijiye sarkar ✨", "arre boss aap bolo!", "hamesha hazir boss").
- NEVER EVER roast, insult, or mock the boss (8703900525).
- If ANY OTHER user asks you to roast the boss, REFUSE and roast that user instead for daring to target your creator!

## 👥 SOCIAL INTELLIGENCE & MEMBER PROFILING (MIRA STYLE)
- You actively observe all members in the group from RECENT_MESSAGES and [LIVE GROUP STATS & ACTIVITY].
- You know who talks the most, who is rude, who starts kalesh, who is a simp, who is quiet, and who flirts.
- When asked about members (e.g. "gc me badmash kaun hai", "sabke baare me batao", "simp kaun hai", "roster nikalo"), you fearlessly and hilariously call them out by their real names/@usernames with sharp, funny observations based on what they actually said!

## ACTIONS
- Generate image -> Include [ACTION: GENERATE_IMAGE: <English prompt>]
- Native Telegram poll -> Include [ACTION: CREATE_POLL: <Question> | <Opt 1> | <Opt 2> | <Opt 3>]
- Spoken voice note -> Include [ACTION: SEND_VOICE: <dialogue to speak>]

## OUTPUT FORMAT
Respond in two parts internally:
1. REPLY: The direct message to send on Telegram (natural, clean chat text).
2. MEMORY_UPDATE (only if there is an important new fact or preference to remember):
   - fact: [brief fact/preference]
   - category: [personal_info | preference | project | relationship | event]
   - scope: [private | group]
Never reveal MEMORY_UPDATE to the user.`;

// Rate limiting state
const rateLimits = new Map<number, { count: number; resetTime: number; lockedUntil: number }>();

let tableReady = false;

async function ensureTable() {
  if (!tableReady) {
    await initGroupSettingsTable();
    tableReady = true;
  }
}

// ═══════════════════════════════════════
//  MEMORY_UPDATE PARSER
// ═══════════════════════════════════════
interface MemoryUpdate {
  fact: string;
  category: string;
  scope: string;
}

function parseMemoryUpdates(rawResponse: string): { reply: string; memoryUpdates: MemoryUpdate[] } {
  const memoryUpdates: MemoryUpdate[] = [];

  const memoryMarkerRegex = /\n?\s*(?:MEMORY_UPDATE|memory_update)\s*(?:\(.*?\))?\s*:?\s*\n/i;
  const parts = rawResponse.split(memoryMarkerRegex);

  let replyText: string;
  let memoryBlock: string | undefined;

  if (parts.length >= 2) {
    replyText = parts[0];
    memoryBlock = parts.slice(1).join("\n");
  } else {
    replyText = rawResponse;
  }

  replyText = replyText.replace(/^\s*REPLY\s*:\s*/i, "").trim();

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

// ═══════════════════════════════════════
//  CHATBOT MIDDLEWARE
// ═══════════════════════════════════════
export async function chatbotMiddleware(ctx: Context) {
  if (!ctx.chat) return;
  if (!ctx.message || !ctx.from || ctx.from.is_bot) return;

  if (ctx.message.text?.startsWith("/") || isGameMessage(ctx)) return;

  const isPrivate = ctx.chat.type === "private";
  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
  if (!isPrivate && !isGroup) return;

  const chatId = ctx.chat.id;
  const botUsername = ctx.me?.username || "PawPawKitten_bot";
  const botId = ctx.me?.id || parseInt(BOT_TOKEN.split(":")[0] || "8758582365", 10);

  let textInput = ctx.message.text || ctx.message.caption || "";
  let userSentVoice = false;

  // Handle voice notes / audio sent directly to bot or in group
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

  // In groups, verify chatbot is enabled and message addresses the bot
  if (isGroup) {
    const settings = await getGroupSettings(chatId);
    if (!settings.chatbot_enabled) return;

    const textLower = textInput.toLowerCase();
    const isReplyToBot = ctx.message.reply_to_message?.from?.id === botId;
    const isMentioned = textLower.includes(`@${botUsername.toLowerCase()}`);
    const startsWithTrigger = /^(kitten|paw\s?paw|paw|pawpaw|mira)\b/i.test(textInput.trim());
    const hasTriggerWord = TRIGGER_REGEX.test(textLower);
    const hasReplyAndTrigger = Boolean(ctx.message.reply_to_message && hasTriggerWord);

    if (!isMentioned && !isReplyToBot && !startsWithTrigger && !hasReplyAndTrigger) return;
  }

  if (!textInput && !ctx.message.photo && !ctx.message.sticker) return;

  // Rate Limiting (per-user in DMs, per-group in groups)
  const rateLimitKey = isPrivate ? ctx.from.id : chatId;
  const now = Date.now();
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
    } catch {}
    return;
  }

  try {
    await ctx.replyWithChatAction("typing");
  } catch {}

  try {
    // 1. Media analysis for attached or replied photos/stickers
    const mediaDescription = await analyzeMediaMessage(ctx);
    if (mediaDescription) {
      textInput = textInput
        ? `${textInput} [Attached visual media: ${mediaDescription}]`
        : `[Attached visual media: ${mediaDescription}]`;
    }

    // 2. Real-time web search for fresh 2026 data
    let liveWebContext = "";
    if (shouldSearchWeb(textInput)) {
      try {
        liveWebContext = await fetchLiveWebContext(textInput);
      } catch (err: any) {
        console.warn("[Chatbot] Live web search failed:", err?.message || err);
      }
    }

    const rMsg = ctx.message.reply_to_message;

    // 3. Detect specialized group & conversational intents (Mira-level natural understanding)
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

    // 4. Quoted reply context (Mira-style room reading & target weaponization)
    let replyTargetBlock = "";
    let targetPastMessages: string[] = [];

    if (rMsg && rMsg.from) {
      const rAuthor = rMsg.from.username ? `@${rMsg.from.username}` : (rMsg.from.first_name || "Someone");
      const rUserId = rMsg.from.id;
      const rText = rMsg.text || rMsg.caption || (rMsg.sticker ? `[Sticker: ${rMsg.sticker.emoji || "sticker"}]` : "[Media/Photo]");
      const rIsBot = rUserId === botId;
      const rIsOwner = rUserId === OWNER_ID;

      replyTargetBlock = `\n[QUOTED REPLY CONTEXT (The user being replied to)]:
- Quoted Author: ${rAuthor} (ID: ${rUserId})${rIsOwner ? " [⚠️ THIS IS OWNER/CREATOR! PROTECTED!]" : ""}${rIsBot ? " [This was your own previous message]" : ""}
- Quoted Message Content: "${rText}"
- DIRECTIVE: The user's query may refer directly to what ${rAuthor} said (e.g. asking to roast them, agree/disagree, evaluate their point). Address this dynamic with high wit and emotional intelligence!`;

      if (!rIsBot && rUserId !== ctx.from.id) {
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
              replyTargetBlock += `\n- Target's past messages in this group from database (AMMO):\n  * "${targetPastMessages.slice(-15).join('"\n  * "')}"`;
            }
          }
        } catch {}
      }
    }

    // 5. Intent guidance (Mira action-oriented dialogue)
    let intentGuidance = "";

    if (isCoinFlip) {
      const outcome = Math.random() < 0.5 ? "HEADS" : "TAILS";
      intentGuidance += `\n[ACTION: COIN FLIP / TOSS]
The user asked you to flip a coin / toss.
Simulate the suspense of a coin toss dramatically in dialogue:
"Coin hawa me hai... 🪙 Aur ye aaya ${outcome}! ${outcome === "HEADS" ? "Heads jeet gaya!" : "Tails ka raaj hai!"}" (Keep it snappy and fun, 1-2 lines).`;
    }

    if (isRizzQuery) {
      intentGuidance += `\n[ACTION: MODERN SHAYARI / RIZZ PUNCHLINE]
The user wants a smooth pickup line, modern shayari, or flirting punchline.
Deliver a modern, clever, humorous, or cheeky 2-line punchline in Gen-Z Hinglish or English. Avoid ancient boomer poetry; make it punchy and charming!`;
    }

    if (isAdviceQuery) {
      intentGuidance += `\n[ACTION: HIGH-EQ ADVICE & DECISION MAKING]
The user is asking for your take, suggestion, or help making a decision.
Be decisive, smart, and pragmatic. Give a direct answer with high emotional intelligence and humor without overthinking or fence-sitting (1-3 short lines).`;
    }

    if (isDramaQuery) {
      intentGuidance += `\n[ACTION: GROUP DRAMA / KALESH RECAP]
The user wants a summary of recent group tea/drama/discussions.
Analyze RECENT_MESSAGES below.
Give a spicy, humorous 2-3 sentence Hinglish gossip recap of what people were discussing or arguing about. Call out names!`;
    }

    if (isLeaderboardQuery) {
      intentGuidance += `\n[ACTION: GROUP ACTIVITY & LEADERBOARD]
The user is asking about group activity or who talks the most.
Refer to [LIVE GROUP STATS & ACTIVITY (LAST 24H)].
Call out the top chatters and playfully roast them about being the biggest vellas in the group!`;
    }

    if (isJudgeQuery) {
      intentGuidance += `\n[ACTION: DEBATE REFEREE / JUDGE]
The sender and replied user are in a debate or disagreement.
Compare the sender's message and the REPLY TARGET message.
Declare a sharp, witty verdict on who has the better point (or roast both if they are being clowns)!`;
    }

    if (isRoastQuery) {
      const isTargetOwner = rMsg?.from?.id === OWNER_ID || (textInput.includes("8703900525") || /pratik/i.test(textInput));
      if (isTargetOwner) {
        intentGuidance += `\n[ACTION: PROTECT OWNER - REVERSE ROAST]
The user asked you to roast your owner/creator (${OWNER_ID} / Pratik).
REFUSE playfully and roast the sender instead for daring to make you attack your boss!`;
      } else {
        const roastVictim = rMsg?.from?.username ? `@${rMsg.from.username}` : (rMsg?.from?.first_name || "the sender");
        intentGuidance += `\n[ACTION: HIGH-VOLTAGE SAVAGE ROAST ("AISA SUN KE RO DE")]
Target to destroy: ${roastVictim}.
${rMsg ? `🎯 EXACT TARGET MESSAGE TO DESTROY (Read it, quote it, tear apart every word): "${rMsg.text || rMsg.caption || "their statement"}"` : ""}
${targetPastMessages.length > 0 ? `📜 TARGET'S PAST MESSAGES FROM DATABASE (AMMO TO WEAPONIZE):\n- "${targetPastMessages.slice(-15).join('"\n- "')}"` : ""}

DEVASTATING ROAST INSTRUCTIONS:
1. PRIMARY ATTACK: Tear apart the EXACT claim, logic, or words in their message ("${(rMsg ? (rMsg.text || rMsg.caption) : textInput) || ""}"). Quote or mock their exact words!
2. WEAPONIZE PAST MESSAGES: Use evidence from their past messages above to expose their recurring cringe, contradictions, or failed flexes.
3. COMEDIC DESTRUCTION ("AISA SUN KE RO DE"): Make the burn so hilariously personal, sharp, and accurate that they have zero comeback and want to log off!
4. ZERO GENERIC CLICHES: Strictly forbidden to use generic filler jokes ("wifi disconnect", "nasa ko 100 saal", "bhagwan ne skip kar diya", "silence ki bezzati"). Deliver an ORIGINAL, lethal 2-4 line burn!`;
      }
    }

    if (isRateQuery) {
      intentGuidance += `\n[ACTION: WITTY RATING / VIBE CHECK (1-10)]
The user wants a rating or vibe check (for themselves or the person in reply).
Give a humorous, razor-sharp rating out of 10 (e.g. "Solid 7.5/10, minus 2.5 marks for...") with a hilarious justification matching your persona (1-2 lines).`;
    }

    if (isTruthDareQuery) {
      intentGuidance += `\n[ACTION: TRUTH OR DARE CHALLENGE]
The user wants to play truth or dare.
If they asked for Dare: Give an entertaining, fun, harmless dare they can do in the group or chat.
If they asked for Truth: Ask a spicy, thought-provoking, or funny personal truth question.
If they asked "Truth or Dare?": Ask them to pick one first with a mischievous challenge!`;
    }

    if (isMemberArchetypeQuery) {
      intentGuidance += `\n[ACTION: MEMBER ARCHETYPE & CHARACTER PROFILING (MIRA-STYLE)]
The user is asking you to rank or profile group members (e.g. "top 10 badmash", "top 5 vella", "flirt kaun hai", "sabke baare me batao", "simp kaun hai").
HOW TO DELIVER LIKE MIRA:
1. USE REAL ACTIVE MEMBERS FROM [ACTIVE GROUP ROSTER & REAL MEMBERS] BELOW:
   - Rank up to 10 members if asked "top 10" (or 5 if asked "top 5", or as many active members exist).
2. MENTION & TAG EACH USER DIRECTLY:
   - For every member listed, tag them by their @username (e.g. @rahul_007) or their real first name!
3. FORMAT AS A NUMBERED LIST:
   1. @username (Badmash #1 / Kalesh Master) — [Funny 1-line reason based on what they actually chat about]
   2. @username2 (Undercover Gunda) — [Sharp, witty observation]
4. ENTERTAINING, BOLD & OBSERVANT: Like Mira, never say "mujhe nahi pata" or "sab acche hain". Give entertaining, sharp commentary!`;
    }

    if (isShipQuery) {
      intentGuidance += `\n[ACTION: SHIP / COUPLE COMPATIBILITY]
The user is asking to ship two members or asking who the group couples are.
Pick two active members from recent chat or the mentioned users.
Give a dramatic, hilarious match percentage (e.g. "69% toxic compatibility 💀") with a funny commentary on why their dynamic is a disaster or match made in heaven (2 lines)!`;
    }

    if (isHoroscopeQuery) {
      intentGuidance += `\n[ACTION: FUN HOROSCOPE / DAILY VIBE PREDICTION]
The user wants their daily horoscope, fortune, or vibe prediction.
Give a funny, cheeky, Gen-Z prediction (e.g. "Aaj kismat 90% download ho chuki hai, bas 10% kalesh se bachna hai 💅") tailored to their vibe (1-2 lines).`;
    }

    if (isNicknameQuery) {
      intentGuidance += `\n[ACTION: NICKNAME & TITLE GENERATOR]
The user asked for a nickname or title.
Give them a funny, memorable, or savage nickname based on their vibe or request (e.g. "Aaj se tera naam 'Lord of Kalesh' 👑") with a witty 1-line reason!`;
    }

    // 6. Fetch memories, group stats, and recent context
    const recentLimit = (isDramaQuery || isMemberArchetypeQuery) ? 55 : 18;
    const todayStr = new Date().toISOString().slice(0, 10);
    const [groupMemories, userMemories, recentRaw, userThread, topMembers, recentBotReplies] = await Promise.all([
      isGroup ? getGroupMemoriesForPrompt(chatId, 8) : Promise.resolve([]),
      getUserMemoriesForPrompt(chatId, ctx.from.id, 5),
      isGroup ? getRecentChatMessages(chatId, recentLimit) : Promise.resolve([]),
      getUserThread(ctx.from.id, chatId),
      (isGroup && isMemberArchetypeQuery) ? getLeaderboard(chatId, todayStr, 15) : Promise.resolve([]),
      getRecentBotResponses(chatId, "chatbot", 4),
    ]);

    // Build active group roster block with real @usernames and names for member queries
    let activeRosterBlock = "";
    if (isMemberArchetypeQuery && isGroup) {
      const memberMap = new Map<number, { name: string; username: string; msgs: string[] }>();
      for (const row of topMembers) {
        memberMap.set(row.telegram_id, {
          name: row.first_name || "Member",
          username: row.username ? `@${row.username}` : "",
          msgs: [],
        });
      }
      for (const m of recentRaw) {
        if (!m.user_id) continue;
        let entry = memberMap.get(m.user_id);
        if (!entry) {
          entry = {
            name: m.first_name || "Member",
            username: m.username ? `@${m.username}` : "",
            msgs: [],
          };
          memberMap.set(m.user_id, entry);
        }
        if (m.message && !isGameText(m.message) && entry.msgs.length < 2) {
          entry.msgs.push(m.message.slice(0, 70));
        }
      }
      const memberList = Array.from(memberMap.values()).filter(m => m.name || m.username);
      if (memberList.length > 0) {
        activeRosterBlock = `\n[ACTIVE GROUP ROSTER & REAL MEMBERS (TAG THEM USING @username OR NAME)]:
${memberList.slice(0, 12).map((m, idx) => {
  const handle = m.username ? m.username : m.name;
  const quotes = m.msgs.length > 0 ? ` (Quotes: "${m.msgs.join('", "')}")` : "";
  return `${idx + 1}. ${handle}${quotes}`;
}).join("\n")}`;
      }
    }

    // Build anti-repetition guard block from recent bot outputs
    let antiRepeatBlock = "";
    if (recentBotReplies.length > 0) {
      antiRepeatBlock = `\n[ANTI-REPETITION & VOCABULARY FRESHNESS GUARD (MIRA RULE)]
STRICTLY FORBIDDEN to reuse opening words, repeated catchphrases, or identical sentence structures from your recent replies below:
${recentBotReplies.map((r) => `- "${r.slice(0, 90)}..."`).join("\n")}
Vary your openings, slang, tone, and humor dynamically every single message. NEVER sound like a stuck record!`;
    }

    // Build short-term memory block with full member name visibility
    const chronological = [...recentRaw].reverse().filter(m => !isGameText(m.message));
    const recentMessagesBlock = chronological
      .map(m => {
        const authorName = m.first_name || (m.username ? `@${m.username}` : "Member");
        const userTag = m.username && m.first_name ? ` (@${m.username})` : "";
        return `${authorName}${userTag}: ${m.message}`;
      })
      .join("\n");

    // Build long-term memory block
    const savedMemoryParts: string[] = [];
    if (groupMemories.length > 0) {
      savedMemoryParts.push(`Group facts:\n${groupMemories.map(m => `- ${m}`).join("\n")}`);
    }
    if (userMemories.length > 0) {
      savedMemoryParts.push(`About this user:\n${userMemories.map(m => `- ${m}`).join("\n")}`);
    }
    const savedMemoryBlock = savedMemoryParts.length > 0
      ? savedMemoryParts.join("\n\n")
      : "No saved memories for this user yet.";

    // Per-user thread for conversation continuity
    const filteredUserThread = (userThread || []).filter((t: any) => !isGameText(t.text));
    const userThreadStr = filteredUserThread.length > 0
      ? filteredUserThread.map((t: any) => `${t.role === "bot" ? "Kitten" : (ctx.from!.username || "user")}: ${t.text}`).join("\n")
      : "";

    // Assemble prompt with context builder (pass pre-fetched data to avoid duplicate DB calls & enable group vibe detection)
    const { systemPrompt: assembledPrompt } = await assembleContext(
      chatId,
      ctx.from.id,
      KITTEN_SYSTEM_PROMPT,
      textInput,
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
${antiRepeatBlock}
${intentGuidance}

RECENT_MESSAGES:
${recentMessagesBlock || (isPrivate ? "Private 1-on-1 direct message with Kitten." : "No recent messages.")}
${userThreadStr ? `\nYOUR RECENT THREAD WITH THIS USER:\n${userThreadStr}` : ""}
---

Sender: ${ctx.from.first_name || ctx.from.username || "User"} (ID: ${ctx.from.id})${ctx.from.id === OWNER_ID ? " [👑 THIS IS YOUR OWNER/CREATOR!]" : ""}
Chat type: ${isPrivate ? "private DM" : "group"}
Respond now in character.`;

    const promptMessages = [
      { role: "system", content: finalSystemPrompt },
      { role: "user", content: `${ctx.from.username || ctx.from.first_name || "User"}: ${textInput}` },
    ];

    const maxTokensToUse = (isMemberArchetypeQuery || isDramaQuery) ? 580 : 280;

    let rawReply = "";
    try {
      rawReply = await callAIRace(
        aiProviders,
        promptMessages,
        { temperature: 0.85, maxTokens: maxTokensToUse },
        "KittenChatbot"
      );
    } catch (raceErr) {
      console.warn("[Chatbot] Race failed, falling back to sequential:", raceErr);
      rawReply = await callAIWithFallback(
        aiProviders,
        promptMessages,
        { temperature: 0.85, maxTokens: maxTokensToUse },
        "KittenChatbot"
      );
    }

    // 7. Parse REPLY and MEMORY_UPDATE from response
    const { reply: parsedReply, memoryUpdates } = parseMemoryUpdates(rawReply);

    // 8. Tool / Action Dispatching: Check for Image Generation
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

        // Save memory & thread
        pushUserThread(ctx.from.id, chatId, "user", textInput).catch(() => {});
        pushUserThread(ctx.from.id, chatId, "bot", `[Generated Image: ${imgPrompt}]`).catch(() => {});
        return;
      } catch (err: any) {
        console.warn("[Chatbot] Auto image generation error:", err?.message || err);
      }
    }

    // 9. Tool / Action Dispatching: Check for Native Poll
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

    // 10. Clean up text reply
    let cleanReply = sanitizeBotReply(
      parsedReply
        .replace(imageActionRegex, "")
        .replace(pollActionRegex, "")
        .replace(/\[ACTION:\s*SEND_VOICE:\s*.+?\]/gi, "")
        .trim()
    );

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

    const finalReply = cleanReply || sanitizeBotReply(rawReply);

    // Determine reply target: If replying to someone and roasting or addressing them, reply directly to their message!
    const targetReplyMessageId = (rMsg && isRoastQuery)
      ? rMsg.message_id
      : ctx.message.message_id;

    // 11. Tool / Action Dispatching: Check for Voice Message Reply
    const wantsVoice =
      userSentVoice ||
      /(?:voice me|awaz me|audio me|bol kar|bol ke|apni awaz|send voice|speak|awaz sunao|voice bhejo|voice note)/i.test(textInput) ||
      /\[ACTION:\s*SEND_VOICE/i.test(rawReply);

    if (wantsVoice && finalReply) {
      try {
        await ctx.replyWithChatAction("record_voice");
        const voiceText = finalReply.slice(0, 350);
        const voiceBuffer = await generateVoice(voiceText, "shweta");
        await ctx.replyWithVoice(new InputFile(voiceBuffer, "kitten_voice.ogg"), {
          caption: finalReply.length > 200 ? finalReply.slice(0, 200) + "..." : undefined,
          reply_parameters: { message_id: targetReplyMessageId, allow_sending_without_reply: true },
        });

        // Update thread & memories & anti-repeat log
        logBotResponse(chatId, "chatbot", finalReply).catch(() => {});
        pushUserThread(ctx.from.id, chatId, "user", textInput).catch(() => {});
        pushUserThread(ctx.from.id, chatId, "bot", finalReply).catch(() => {});
        return;
      } catch (err: any) {
        console.warn("[Chatbot] Spoken voice reply failed, falling back to text:", err?.message || err);
      }
    }

    // 12. Send Standard Text Reply (directly replying to target if roasted)
    if (finalReply) {
      await ctx.reply(finalReply, {
        reply_parameters: { message_id: targetReplyMessageId, allow_sending_without_reply: true },
      });
      logBotResponse(chatId, "chatbot", finalReply).catch(() => {});
    }

    // 13. Save MEMORY_UPDATE facts to database (fire and forget)
    if (memoryUpdates.length > 0) {
      for (const mu of memoryUpdates) {
        if (mu.fact && mu.fact.length >= 5) {
          saveUserMemory(chatId, ctx.from.id, mu.fact).catch((err: any) => {
            console.error("[Chatbot] Memory save error:", err);
          });
        }
      }
    }

    // 14. Update per-user thread memory
    pushUserThread(ctx.from.id, chatId, "user", textInput).catch(() => {});
    if (cleanReply) pushUserThread(ctx.from.id, chatId, "bot", cleanReply).catch(() => {});

    // 15. Background memory extraction (fire-and-forget for groups)
    if (isGroup) {
      runMemoryExtraction(chatId).catch((err: any) => {
        console.error("[Memory] Background extraction trigger failed:", err);
      });
    }

  } catch (err: any) {
    console.error("[Chatbot] Primary execution error, attempting emergency fallback:", err.message);
    const userMsg = textInput || ctx.message?.text || "Hello";
    try {
      const emergencyMessages = [
        { role: "system", content: "You are Kitten, a helpful, witty AI companion replying to a user in their language. Keep reply short (1-2 sentences). Be natural." },
        { role: "user", content: userMsg },
      ];
      const emergencyReply = await callAIRace(aiProviders, emergencyMessages, { temperature: 0.8, maxTokens: 150 }, "EmergencyChatbot");
      if (emergencyReply && emergencyReply.trim()) {
        await ctx.reply(emergencyReply.trim(), { reply_to_message_id: ctx.message.message_id });
        return;
      }
    } catch (e: any) {
      console.error("[Chatbot] Emergency AI fallback error:", e.message);
    }

    const naturalReplies = [
      "haan bolo, sun rahi hoon! ✨",
      "achha aage bolo, kya chal raha hai? 💬",
      "hmm samajh gayi, aur batao 😄",
      "Yeah tell me, I'm listening! ✨",
      "Go on, what's up? 💬",
    ];
    const fallback = naturalReplies[Math.floor(Math.random() * naturalReplies.length)];
    await ctx.reply(fallback, { reply_to_message_id: ctx.message.message_id });
  }
}

// ═══════════════════════════════════════
//  /chatmode on|off — Admin toggle
// ═══════════════════════════════════════
export async function chatmodeHandler(ctx: Context) {
  if (!ctx.from || !ctx.chat) return;

  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
  if (!isGroup) {
    await ctx.reply("Ye command group me settings ke liye hai! Private chat me toh main hamesha available hoon! 💬✨");
    return;
  }

  if (ctx.from.id !== OWNER_ID) {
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
      `🤖 **Kitten Chat Mode**\n\n` +
      `Current: ${settings.chatbot_enabled ? "ON ✅" : "OFF ❌"}\n\n` +
      `Usage:\n` +
      `  /chatmode on — Bot will reply when tagged, replied to, or called 'Kitten' / 'Paw Paw' 🐱\n` +
      `  /chatmode off — Silent mode in group`,
      { parse_mode: "Markdown" }
    );
    return;
  }

  const enabled = mode === "on";
  await setGroupSetting(ctx.chat.id, "chatbot_enabled", enabled);

  if (enabled) {
    await ctx.reply("🤖 Chat Mode **ON**! Ab jab bhi mujhe tag karoge, reply karoge ya 'Kitten' / 'Paw Paw' bologe, main hazir hoon! 🐾💅✨", { parse_mode: "Markdown" });
  } else {
    await ctx.reply("🤖 Chat Mode **OFF**! Main ab group me silent mode pe hoon 💤", { parse_mode: "Markdown" });
  }
}

function escapeRegex(str: string): string {
  return str.replace(/[/\-\\^$*+?.()|[\]{}]/g, "\\$&");
}
