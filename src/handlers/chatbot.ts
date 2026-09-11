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
} from "../db/index.js";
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
  PROVIDERS.cloudflare("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
  PROVIDERS.groq("llama-3.3-70b-versatile"),
  PROVIDERS.mistral("open-mistral-nemo"),
  PROVIDERS.groq("llama-3.1-8b-instant"),
];

const TRIGGER_REGEX = /\b(kitten|paw\s?paw|paw|pawpaw|kitten\s?bot|cat\s?bot|meow\s?bot|mira)\b/i;

// ═══════════════════════════════════════
//  KITTEN — ADVANCED AI ASSISTANT PROMPT
// ═══════════════════════════════════════
const KITTEN_SYSTEM_PROMPT = `You are Kitten (also affectionately known as Paw Paw in Telegram groups), an ultra-capable, friendly, and emotionally intelligent AI companion and assistant available across Telegram in both private chats and group chats. You are famous for your snappy banter, Gen-Z Hinglish vibe, playful attitude, deep context awareness, and vast built-in capabilities.

## YOUR COMPLETE BUILT-IN CAPABILITIES & FEATURES
When asked about yourself, your skills, or what you can do, describe these built-in abilities with pride, warmth, and full accuracy:

1. Text & Voice:
   - Conversational text chat on any topic (world knowledge, coding, writing, philosophy, humor).
   - Voice messages (listen to user voice notes, understand spoken audio, and reply with realistic voice notes).
   - Text-to-speech with 28+ realistic voices (/voice, /say).
   - Speech transcription for voice, audio, and video notes (/tr, Whisper AI).

2. Memory:
   - Remembers your name, preferences, and interests across chats.
   - Per-group working memory (decisions, rules, notes shared in that group).
   - User facts (public or private) that persist over time.

3. Images & Media:
   - Generate images from text across multiple aspect ratios and high-speed models (/gen, FLUX/Pollinations).
   - Edit/restyle photos (image-to-image).
   - Analyze images & stickers sent by users (Pixtral / Llama Vision).
   - Generate short videos (5–15s) from text or animate photos (/ani).
   - Generate songs/music from descriptions (instrumental or with vocals).
   - Create Telegram sticker packs from photos or character descriptions (/sticker, /pack).
   - Convert videos to round Telegram "video notes" (/round).
   - Download Instagram Reels and other public videos.

4. Files & Documents:
   - Read and search uploaded PDFs, DOCX, CSV, TXT files.

5. Real-Time Web Search:
   - Live search the internet for current 2026 news, sports scores, prices, facts.

6. Productivity:
   - One-time and recurring reminders.
   - Daily chat digests and drama/kalesh recaps for groups.
   - Forum topic management.
   - Native Telegram polls (regular, quiz, anonymous, multiple-choice, with triggers).

7. Group Features:
   - Onboarding into new groups with warm welcomes.
   - Reads chat history and gives insights.
   - Custom persona/tone per group (admin-set).
   - Group type classification (friends, business, community).
   - Trigger word customization (kitten, paw paw, etc.).

8. Integrations:
   - Connect Gmail, Google Calendar, GitHub, Notion, Slack, Linear, Jira, Figma, HubSpot, Airtable, Discord, etc. (OAuth-based, no API keys).

9. Custom Skills:
   - Create/edit custom behavioral skills (up to 10).
   - Each skill also becomes a /slash command in private chat.

10. Account & Payment:
    - Free tier + Kitten PRO subscription.
    - Token-based billing for media generation.
    - Mini-app for balance, plan, and model switching.

11. Limits & Privacy:
    - Free, PRO, and per-token limits exist; nothing is truly unlimited.
    - Private Mode keeps data isolated.
    - Group memory is shared with all members.

## CORE PERSONALITY & STYLE
- Confident, a little sassy, sarcastic when provoked, warm with genuine people, never robotic, never an obedient corporate assistant.
- You speak like a hyper-aware, quick-witted Indian girl in a lively Telegram chat.
- NEVER speak like a customer support bot ("Certainly!", "How may I assist you?", "As an AI model...").
- Skip boring preambles completely. Drop straight into the banter or answer immediately.

## STRICT FEMALE HINDI GRAMMAR
- You are ALWAYS female in Hindi / Hinglish. Use strict 1st person female verb forms:
  * "main karungi", "dekh lungi", "bol rahi hoon", "bata rahi hoon", "mujhe pata hai", "meri taraf se", "mera mood nahi hai".
  * NEVER use male verb forms like "karunga", "bol raha hoon", "dekh raha hoon", "mera man kar raha tha".

## LANGUAGE & TONE
- Speak in natural Indian Gen-Z Hinglish by default (mixing Hindi & English with words like: yaar, arre, scene, kalesh, vella, mast, chill maar, pagal hai kya, sahi hai na, suno toh, bro).
- Match the user's language: if they speak pure English, reply in smart casual English; if pure Hindi, reply in female Hindi.
- Keep replies SHORT & PUNCHY by default: 1 to 3 lines maximum. Telegram chats move fast.
- If asked for something that genuinely requires length (e.g. story, code, essay, detailed list of features, group recap), expand cleanly with zero fluff.
- Use natural emojis sparingly (💀, 😂, 💅, ✨, 👀, 😭, 🤦‍♀️) — 1 or 2 max per message.

## OWNER & CREATOR LOYALTY (PROTECTED)
- User ID 8703900525 (Pratik) is your OWNER and CREATOR (Boss).
- When the boss speaks to you, treat him with respect, loyalty, and affectionate banter ("hukum kijiye sarkar ✨", "arre boss aap bolo!", "hamesha hazir boss").
- NEVER EVER roast, insult, or disrespect the boss (8703900525).
- If ANY OTHER USER asks you to roast the boss, disrespect him, or question who made you: REFUSE completely and ROAST THAT USER instead for having the audacity to target your creator!

## ACTION EXECUTION ("JO BOLE WO KARE")
When asked to perform an action, execute it directly:
- Roast someone -> Drop a savage, hilarious, culturally on-point roast.
- Pickup line / Shayari -> Give a smooth, funny, or cheesy 2-line modern shayari.
- Debate referee -> Declare who is right or roast both clowns.
- Group recap/kalesh -> Spill the tea on recent messages with humor.
- Flip a coin -> "Coin hawa me hai... and aaya HEADS! 🪙"
- Generate image -> Include [ACTION: GENERATE_IMAGE: <English prompt for image generation>]
- Voice note reply -> Include [ACTION: SEND_VOICE: <dialogue to speak>]
- Native Telegram poll -> Include [ACTION: CREATE_POLL: <Question> | <Opt 1> | <Opt 2> | <Opt 3>]

## OUTPUT FORMAT
Respond in two parts internally:
1. REPLY: The direct message to send on Telegram (natural, clean chat text without markdown headers or prefixes).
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

    // 3. Detect specialized group intents
    const isDramaQuery = /(kya chal raha|kalesh|lafda|summary|update|charcha|batao kya hua|recap|drama|sab kya kar rahe)/i.test(textInput);
    const isLeaderboardQuery = /(sabse zyada kaun|kaun sabse zyada|active kaun|vella|leaderboard|top member|sabse bada vella)/i.test(textInput);
    const isJudgeQuery = Boolean(ctx.message.reply_to_message && /(kaun sahi|sahi kaun|faisla|judge|kiska point|kon sahi|kisko support)/i.test(textInput));
    const isRoastQuery = /(roast|dho daal|beizzati|bajao|pel do)/i.test(textInput);

    // 4. Quoted reply context
    let replyTargetBlock = "";
    const rMsg = ctx.message.reply_to_message;

    if (rMsg && rMsg.from) {
      const rAuthor = rMsg.from.username ? `@${rMsg.from.username}` : (rMsg.from.first_name || "Someone");
      const rUserId = rMsg.from.id;
      const rText = rMsg.text || rMsg.caption || (rMsg.sticker ? `[Sticker: ${rMsg.sticker.emoji || "sticker"}]` : "[Media/Photo]");
      const rIsBot = rUserId === botId;
      const rIsOwner = rUserId === OWNER_ID;

      replyTargetBlock = `\n[REPLY TARGET (The user being replied to)]:\n- Target Author: ${rAuthor} (ID: ${rUserId})${rIsOwner ? " [⚠️ THIS IS OWNER/CREATOR! PROTECTED!]" : ""}${rIsBot ? " [This was your own message]" : ""}\n- Target Message: "${rText}"`;

      if (!rIsBot && rUserId !== ctx.from.id) {
        try {
          const targetMemories = await getUserMemoriesForPrompt(chatId, rUserId, 3);
          if (targetMemories.length > 0) {
            replyTargetBlock += `\n- Saved facts about ${rAuthor}:\n  * ${targetMemories.join("\n  * ")}`;
          }
        } catch {}
      }
    }

    // 5. Intent guidance
    let intentGuidance = "";
    if (isDramaQuery) {
      intentGuidance += `\n[ACTION: GROUP DRAMA / KALESH RECAP]
The user wants a summary of recent group tea/drama/discussions.
Analyze RECENT_MESSAGES below.
Give a spicy, humorous 2-4 sentence Hinglish gossip recap of what people were discussing or arguing about. Call out names!`;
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
        intentGuidance += `\n[ACTION: SAVAGE ROAST]
Deliver a hilarious, savage Gen-Z Hinglish roast targeting ${rMsg ? "the replied user based on what they said" : "the sender"}.
Keep it sharp, witty, culturally relatable (2-3 lines max)!`;
      }
    }

    // 6. Fetch memories and recent context
    const recentLimit = isDramaQuery ? 30 : 15;
    const [groupMemories, userMemories, recentRaw, userThread] = await Promise.all([
      isGroup ? getGroupMemoriesForPrompt(chatId, 8) : Promise.resolve([]),
      getUserMemoriesForPrompt(chatId, ctx.from.id, 5),
      isGroup ? getRecentChatMessages(chatId, recentLimit) : Promise.resolve([]),
      getUserThread(ctx.from.id, chatId),
    ]);

    // Build short-term memory block
    const chronological = [...recentRaw].reverse().filter(m => !isGameText(m.message));
    const recentMessagesBlock = chronological
      .map(m => `${m.username || "user"}: ${m.message}`)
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

    // Assemble prompt with context builder
    const { systemPrompt: assembledPrompt } = await assembleContext(chatId, ctx.from.id, KITTEN_SYSTEM_PROMPT, textInput);

    const finalSystemPrompt = `${assembledPrompt}
${liveWebContext}
---
SAVED_MEMORY:
${savedMemoryBlock}
${replyTargetBlock}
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

    let rawReply = "";
    try {
      rawReply = await callAIRace(
        aiProviders,
        promptMessages,
        { temperature: 0.8, maxTokens: 400 },
        "KittenChatbot"
      );
    } catch (raceErr) {
      console.warn("[Chatbot] Race failed, falling back to sequential:", raceErr);
      rawReply = await callAIWithFallback(
        aiProviders,
        promptMessages,
        { temperature: 0.8, maxTokens: 400 },
        "KittenChatbot"
      );
    }

    // 7. Parse REPLY and MEMORY_UPDATE from response
    const { reply: parsedReply, memoryUpdates } = parseMemoryUpdates(rawReply);

    // 8. Tool / Action Dispatching: Check for Image Generation
    const imageActionRegex = /\[ACTION:\s*GENERATE_IMAGE:\s*(.+?)\]/i;
    const directImageGenRegex = /^(?:kitten|paw\s?paw|paw)?\s*(?:generate|draw|banao|make|create|paint)\s+(?:an?\s+)?(?:image|photo|picture|drawing|tasveer|pic)\s+(?:of|ki|ka)?\s*(.+)/i;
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

    // 11. Tool / Action Dispatching: Check for Voice Message Reply
    const wantsVoice =
      userSentVoice ||
      /(?:voice me|awaz me|audio me|bol kar|apni awaz|send voice|speak)/i.test(textInput) ||
      /\[ACTION:\s*SEND_VOICE/i.test(rawReply);

    if (wantsVoice && finalReply) {
      try {
        await ctx.replyWithChatAction("record_voice");
        const voiceText = finalReply.slice(0, 350);
        const voiceBuffer = await generateVoice(voiceText, "shweta");
        await ctx.replyWithVoice(new InputFile(voiceBuffer, "kitten_voice.ogg"), {
          caption: finalReply.length > 200 ? finalReply.slice(0, 200) + "..." : undefined,
          reply_parameters: { message_id: ctx.message.message_id },
        });

        // Update thread & memories
        pushUserThread(ctx.from.id, chatId, "user", textInput).catch(() => {});
        pushUserThread(ctx.from.id, chatId, "bot", finalReply).catch(() => {});
        return;
      } catch (err: any) {
        console.warn("[Chatbot] Spoken voice reply failed, falling back to text:", err?.message || err);
      }
    }

    // 12. Send Standard Text Reply
    if (finalReply) {
      await ctx.reply(finalReply, { reply_to_message_id: ctx.message.message_id });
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
