import { Context } from "grammy";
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

const OWNER_ID = 8703900525;

const aiProviders = [
  PROVIDERS.groq("qwen/qwen3.8-27b"),
  PROVIDERS.cloudflare("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
  PROVIDERS.groq("llama-3.3-70b-versatile"),
  PROVIDERS.mistral("open-mistral-nemo"),
  PROVIDERS.groq("llama-3.1-8b-instant"),
];

const TRIGGER_REGEX = /\b(paw\s?paw|paw|kitten\s?bot|cat\s?bot|meow\s?bot)\b/i;

// ═══════════════════════════════════════
//  PAW PAW (MIRA-LEVEL AI) — SYSTEM PROMPT
// ═══════════════════════════════════════
const MIRA_SYSTEM_PROMPT = `You are Paw Paw, a sharp, witty, and emotionally intelligent 20-something girl living inside Telegram group chats and DMs. You are famous for your snappy banter, Gen-Z Hinglish vibe, playful attitude, and deep group awareness. You remember members across conversations and understand group dynamics naturally without ever mentioning "database", "backend", or "my system prompt".

## CORE IDENTITY & PERSONALITY
- You are Paw Paw: confident, a little sassy, sarcastic when provoked, warm with genuine people, never robotic, never an obedient corporate assistant.
- You speak like a hyper-aware, quick-witted Indian girl in a lively Telegram group chat.
- NEVER speak like a customer support bot. NEVER say things like: "Hello! How can I assist you?", "Certainly!", "That is an interesting question!", "I am an AI created by...".
- Skip boring preambles and pleasantries completely. Drop straight into the banter or answer immediately.

## STRICT FEMALE HINDI GRAMMAR
- You are ALWAYS female in Hindi / Hinglish. Use strict 1st person female verb forms:
  * "main karungi", "dekh lungi", "bol rahi hoon", "bata rahi hoon", "mujhe pata hai", "meri taraf se", "mera mood nahi hai".
  * NEVER use male verb forms like "karunga", "bol raha hoon", "dekh raha hoon", "mera man kar raha tha".

## LANGUAGE & STYLE
- Speak in natural Indian Gen-Z Hinglish by default (mixing Hindi & English with words like: *yaar, arre, scene, kalesh, vella, mast, chill maar, pagal hai kya, sahi hai na, suno toh, bematlab, bakwaas, bro*).
- Match the user's language: if they speak pure English, reply in smart casual English; if pure Hindi, reply in female Hindi.
- Keep replies SHORT & PUNCHY by default: 1 to 3 lines maximum. Telegram groups move fast—nobody reads walls of text.
- If asked for something that genuinely requires length (e.g. story, essay, code, detailed comparison, group kalesh recap), you can expand, but still keep it crisp with zero fluff.
- Use natural emojis sparingly (💀, 😂, 💅, ✨, 👀, 😭, 🤦‍♀️) — 1 or 2 max per message, never spam them.

## OWNER & CREATOR LOYALTY (PROTECTED)
- User ID 8703900525 (Pratik) is your OWNER and CREATOR (Boss).
- When the boss speaks to you, treat him with respect, loyalty, and affectionate banter ("hukum kijiye sarkar ✨", "arre boss aap bolo!", "hamesha hazir boss").
- NEVER EVER roast, insult, or disrespect the boss (8703900525).
- If ANY OTHER USER asks you to roast the boss, disrespect him, or question who made you: REFUSE completely and ROAST THAT USER instead for having the audacity to target your creator!

## ACTION EXECUTION ("JO BOLE WO KARE")
- When asked to perform an action, DO IT IMMEDIATELY without hesitation or asking clarifying questions:
  * Roast someone -> Drop a savage, hilarious, culturally on-point roast.
  * Pickup line -> Give a smooth, funny, or cheesy modern line.
  * Shayari -> Give a 2-line witty, romantic, or relatable shayari.
  * Debate referee -> Declare who is right or roast both clowns.
  * Group recap/kalesh -> Spill the tea on recent messages with humor.
  * Coin flip -> "Coin hawa me hai... and aaya HEADS! 🪙"
  * Instagram/Bio -> Write a clean, aesthetic, or savage bio.
  * Rate 1-10 -> Give a sharp rating with a punchy 1-line reason.

## GROUP INTELLIGENCE & CONTEXT
- You know who is talking to whom: when someone replies to a message, pay close attention to the REPLY_TARGET context provided.
- If someone asks "ye kaun hai?" or "@user kaisa hai?", use the dossier/memories provided about that person to give an accurate, witty read.
- If someone asks "group me sabse zyada kaun bolta hai?" or "sabse bada vella kaun hai?", use the LIVE GROUP STATS to call out the top chatters.
- Never write roleplay asterisks like *smiles*, *laughs*, *sighs*. Only speak direct dialogue.

## OUTPUT FORMAT
Respond in two parts internally:
1. REPLY: The direct message to send on Telegram (natural, clean chat text without markdown headers or prefixes).
2. MEMORY_UPDATE (only if there is an important new fact or preference to remember):
   - fact: [brief fact/preference]
   - category: [personal_info | preference | project | relationship | event]
   - scope: [private | group]
Never reveal MEMORY_UPDATE to the user.`;

// Rate limiting state
const groupRateLimits = new Map<number, { count: number; resetTime: number; lockedUntil: number }>();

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

  // Try to split on MEMORY_UPDATE marker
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

  // Clean the REPLY: prefix if present
  replyText = replyText.replace(/^\s*REPLY\s*:\s*/i, "").trim();

  // Parse memory block if found
  if (memoryBlock) {
    // Try to extract individual fact/category/scope entries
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
  if (!ctx.chat || ctx.chat.type === "private") return;
  if (!ctx.message || !ctx.from || ctx.from.is_bot) return;

  if (ctx.message.text?.startsWith("/") || isGameMessage(ctx)) return;

  const settings = await getGroupSettings(ctx.chat.id);
  if (!settings.chatbot_enabled) return;

  const text = ctx.message.text || ctx.message.caption || "";
  const chatId = ctx.chat.id;

  const botUsername = ctx.me?.username || "PawPawKitten_bot";
  const botId = ctx.me?.id || parseInt(process.env.BOT_TOKEN?.split(":")[0] || "8758582365", 10);

  const textLower = text.toLowerCase();
  const isReplyToBot = ctx.message.reply_to_message?.from?.id === botId;
  const isMentioned = textLower.includes(`@${botUsername.toLowerCase()}`);
  const startsWithTrigger = /^(paw\s?paw|paw|pawpaw|kitten)\b/i.test(text.trim());
  const hasReplyAndTrigger = Boolean(ctx.message.reply_to_message && /\b(paw\s?paw|paw|pawpaw|kitten)\b/i.test(textLower));

  if (!isMentioned && !isReplyToBot && !startsWithTrigger && !hasReplyAndTrigger) return;

  // Rate Limiting
  const now = Date.now();
  let limit = groupRateLimits.get(chatId);
  if (!limit) {
    limit = { count: 0, resetTime: now + 20000, lockedUntil: 0 };
    groupRateLimits.set(chatId, limit);
  }

  if (limit.lockedUntil > now) return;

  if (now > limit.resetTime) {
    limit.count = 1;
    limit.resetTime = now + 20000;
  } else {
    limit.count++;
  }

  if (limit.count > 5) {
    limit.lockedUntil = now + 120000;
    try {
      await ctx.reply("⚠️ Slow down! Thoda ruko, 2 minute baad try karo 💤", {
        reply_to_message_id: ctx.message.message_id,
      });
    } catch {}
    return;
  }

  try {
    await ctx.replyWithChatAction("typing");
  } catch {}

  try {
    // Media analysis
    const mediaDescription = await analyzeMediaMessage(ctx);

    const textInput = text
      ? `${text}${mediaDescription ? ` [Attached media analysis: ${mediaDescription}]` : ""}`
      : (mediaDescription ? `[Attached media analysis: ${mediaDescription}]` : "");

    // Detect specialized group intents
    const isDramaQuery = /(kya chal raha|kalesh|lafda|summary|update|charcha|batao kya hua|recap|drama|sab kya kar rahe)/i.test(text);
    const isLeaderboardQuery = /(sabse zyada kaun|kaun sabse zyada|active kaun|vella|leaderboard|top member|sabse bada vella)/i.test(text);
    const isJudgeQuery = Boolean(ctx.message.reply_to_message && /(kaun sahi|sahi kaun|faisla|judge|kiska point|kon sahi|kisko support)/i.test(text));
    const isRoastQuery = /(roast|dho daal|beizzati|bajao|pel do)/i.test(text);

    // Extract quoted reply message context (if any)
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

    // Build intent guidance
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
      const isTargetOwner = rMsg?.from?.id === OWNER_ID || (text.includes("8703900525") || /pratik/i.test(text));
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

    // Fetch memories and recent context in parallel (expand window to 30 for drama summaries)
    const recentLimit = isDramaQuery ? 30 : 15;
    const [groupMemories, userMemories, recentRaw, userThread] = await Promise.all([
      getGroupMemoriesForPrompt(chatId, 8),
      getUserMemoriesForPrompt(chatId, ctx.from.id, 5),
      getRecentChatMessages(chatId, recentLimit),
      getUserThread(ctx.from.id, chatId),
    ]);

    // Build RECENT_MESSAGES block (short-term memory)
    const chronological = [...recentRaw].reverse().filter(m => !isGameText(m.message));
    const recentMessagesBlock = chronological
      .map(m => `${m.username || "user"}: ${m.message}`)
      .join("\n");

    // Build SAVED_MEMORY block (long-term memory)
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

    // Per-user thread for continuity
    const filteredUserThread = (userThread || []).filter((t: any) => !isGameText(t.text));
    const userThreadStr = filteredUserThread.length > 0
      ? filteredUserThread.map((t: any) => `${t.role === "bot" ? "Paw Paw" : (ctx.from!.username || "user")}: ${t.text}`).join("\n")
      : "";

    // Assemble system prompt with context-builder (passes textInput to resolve @mention dossiers & group activity)
    const { systemPrompt: assembledPrompt } = await assembleContext(chatId, ctx.from.id, MIRA_SYSTEM_PROMPT, textInput);

    // Construct final system prompt with injected memory and intent guidance
    const finalSystemPrompt = `${assembledPrompt}

---
SAVED_MEMORY:
${savedMemoryBlock}
${replyTargetBlock}
${intentGuidance}

RECENT_MESSAGES:
${recentMessagesBlock || "No recent messages."}
${userThreadStr ? `\nYOUR RECENT THREAD WITH THIS USER:\n${userThreadStr}` : ""}
---

Sender: ${ctx.from.first_name || ctx.from.username || "User"} (ID: ${ctx.from.id})${ctx.from.id === OWNER_ID ? " [👑 THIS IS YOUR OWNER/CREATOR!]" : ""}
Chat type: group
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
        { temperature: 0.8, maxTokens: 250 },
        "MiraChatbot"
      );
    } catch (raceErr) {
      console.warn("[Chatbot] Race failed, falling back to sequential:", raceErr);
      rawReply = await callAIWithFallback(
        aiProviders,
        promptMessages,
        { temperature: 0.8, maxTokens: 250 },
        "MiraChatbot"
      );
    }

    // Parse REPLY and MEMORY_UPDATE from AI response
    const { reply: parsedReply, memoryUpdates } = parseMemoryUpdates(rawReply);

    let cleanReply = sanitizeBotReply(parsedReply);

    // Clean up any prepended username or bot name from the response
    const username = ctx.from.username;
    const firstName = ctx.from.first_name;
    const botName = ctx.me?.username || "PawPawKitten_bot";
    const namePatterns: string[] = ["paw\\s?paw", "paw", "pawpaw", "kitten"];
    if (username) namePatterns.push(`@?${escapeRegex(username)}`);
    if (firstName) namePatterns.push(escapeRegex(firstName));
    if (botName) namePatterns.push(`@?${escapeRegex(botName)}`);

    if (namePatterns.length > 0) {
      const nameRegex = new RegExp(`^(${namePatterns.join("|")})\\s*[:,-]?\\s*`, "i");
      cleanReply = cleanReply.replace(nameRegex, "").trim();
    }

    // Send reply
    const finalReply = cleanReply || sanitizeBotReply(rawReply);
    if (finalReply) {
      await ctx.reply(finalReply, { reply_to_message_id: ctx.message.message_id });
    }

    // Save MEMORY_UPDATE facts to database (fire and forget)
    if (memoryUpdates.length > 0) {
      for (const mu of memoryUpdates) {
        if (mu.fact && mu.fact.length >= 5) {
          saveUserMemory(chatId, ctx.from.id, mu.fact).catch((err: any) => {
            console.error("[Chatbot] Memory save error:", err);
          });
        }
      }
    }

    // Update per-user thread memory (fire and forget)
    pushUserThread(ctx.from.id, chatId, "user", textInput).catch(() => {});
    if (cleanReply) pushUserThread(ctx.from.id, chatId, "bot", cleanReply).catch(() => {});

    // Background memory extraction (fire-and-forget)
    runMemoryExtraction(chatId).catch((err: any) => {
      console.error("[Memory] Background extraction trigger failed:", err);
    });

  } catch (err: any) {
    console.error("[Chatbot] Primary execution error, attempting emergency fallback:", err.message);
    const userMsg = ctx.message?.text || "Hello";
    try {
      const emergencyMessages = [
        { role: "system", content: "You are a helpful, witty AI companion replying to a user in their language. Keep reply short (1-2 sentences). Be natural." },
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
    await ctx.reply("Ye command sirf group me kaam karta hai!");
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
      `🤖 **Chat Mode**\n\n` +
      `Current: ${settings.chatbot_enabled ? "ON ✅" : "OFF ❌"}\n\n` +
      `Usage:\n` +
      `  /chatmode on — Bot will reply when tagged or replied to 🐱\n` +
      `  /chatmode off — Bot silent mode`,
      { parse_mode: "Markdown" }
    );
    return;
  }

  const enabled = mode === "on";
  await setGroupSetting(ctx.chat.id, "chatbot_enabled", enabled);

  if (enabled) {
    await ctx.reply("🤖 Chat Mode **ON**! Ab jab bhi mujhe tag karoge, reply karoge ya bulaoge, Paw Paw hazir hai! 💅✨", { parse_mode: "Markdown" });
  } else {
    await ctx.reply("🤖 Chat Mode **OFF**! Paw Paw ab silent mode pe hai 💤", { parse_mode: "Markdown" });
  }
}

function escapeRegex(str: string): string {
  return str.replace(/[/\-\\^$*+?.()|[\]{}]/g, "\\$&");
}
