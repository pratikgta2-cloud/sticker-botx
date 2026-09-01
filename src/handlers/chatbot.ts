import { Context } from "grammy";
import {
  getGroupSettings,
  initGroupSettingsTable,
  sql,
  logChatMessage,
  getRecentChatMessages,
  getGroupStyle,
  upsertGroupStyle,
  getUserStyle,
  upsertUserStyle,
  setGroupSetting,
  getGroupMood,
  setGroupMood,
  getUserThread,
  pushUserThread,
} from "../db/index.js";
import { callAIRace, callAIWithFallback, PROVIDERS } from "../services/ai-client.js";
import { assembleContext } from "../services/context-builder.js";
import { generateAntiRepeatResponse } from "../services/anti-repeat.js";
import { runMemoryExtraction } from "../services/memory-engine.js";
import { analyzeMediaMessage } from "../services/vision-helper.js";
import { sanitizeBotReply } from "../utils/text-sanitizer.js";
import { isGameMessage, isGameText } from "../utils/game-filter.js";

const OWNER_ID = 8703900525;

const aiProviders = [
  PROVIDERS.sambanova("Meta-Llama-3.3-70B-Instruct"),
  PROVIDERS.cerebras(),
  PROVIDERS.groq("llama-3.1-8b-instant"),
  PROVIDERS.gemini("gemini-2.0-flash"),
  PROVIDERS.sambanova("Meta-Llama-3.1-8B-Instruct"),
  PROVIDERS.groq("llama-3.3-70b-versatile"),
  PROVIDERS.cloudflare(),
  PROVIDERS.mistral("mistral-small-latest"),
];

const TRIGGER_REGEX = /\b(paw\s?paw|paw|kitten\s?bot|cat\s?bot|meow\s?bot)\b/i;

// ═══════════════════════════════════════
//  STICKER SETS (mood-based)
// ═══════════════════════════════════════
const STICKER_SETS: Record<string, string[]> = {
  happy: [
    "https://i.postimg.cc/kX4pQzNf/cute-cat-happy-1.webp",
    "https://i.postimg.cc/tC1fL35Y/cute-cat-happy-2.webp",
  ],
  funny: [
    "https://i.postimg.cc/vH4vD99c/cute-cat-laugh-1.webp",
    "https://i.postimg.cc/k5w2q3Z5/cute-cat-laugh-2.webp",
  ],
  sad: [
    "https://i.postimg.cc/B6m1g5mN/cute-cat-sad-1.webp",
  ],
  angry: [
    "https://i.postimg.cc/9Qf1v9pQ/cute-cat-angry-1.webp",
  ],
  love: [
    "https://i.postimg.cc/2y7yQqYc/cute-cat-love-1.webp",
  ],
};

// Maps MOOD tag -> emoji, used for reaction-only replies
const MOOD_EMOJI: Record<string, string> = {
  happy: "🎉",
  funny: "😂",
  sad: "🥺",
  angry: "😾",
  love: "❤️",
};

function pickSticker(mood: string): string | null {
  const set = STICKER_SETS[mood];
  if (!set || set.length === 0) return null;
  return set[Math.floor(Math.random() * set.length)];
}

// ═══════════════════════════════════════
//  PAWMOOD FLAVORS (temporary persona shift)
// ═══════════════════════════════════════
const MOOD_FLAVORS: Record<string, { label: string; instruction: string }> = {
  flirty: {
    label: "Flirty 😏",
    instruction:
      "Add a light, playful teasing edge to your replies — subtle compliments, a bit of harmless flirty banter. Keep it PG, sweet and cute, never explicit or forward.",
  },
  sarcastic: {
    label: "Sarcastic 😼",
    instruction:
      "Lean into dry wit and playful sarcasm — witty comebacks, gentle roasting, deadpan humor. Never mean-spirited, always affectionate underneath the sass.",
  },
  wholesome: {
    label: "Wholesome 🥹",
    instruction:
      "Be extra warm, encouraging, and soft — supportive, kind, uplifting energy. Cheer people on, notice small good things, keep it cozy and gentle.",
  },
};

const MOOD_DURATION_MS = 3 * 60 * 60 * 1000; // 3 hour auto-expiry

// In-memory state
const lastProactiveTimes: Record<number, number> = {};
const lastReplyWasSticker = new Map<number, boolean>();
const groupRateLimits = new Map<number, { count: number; resetTime: number; lockedUntil: number }>();
// Rolling last-N bot replies per group, for anti-repeat check
const lastBotReplies = new Map<number, string[]>();

let tableReady = false;

async function ensureTable() {
  if (!tableReady) {
    await initGroupSettingsTable();
    tableReady = true;
  }
}

function recordBotReply(chatId: number, text: string) {
  const arr = lastBotReplies.get(chatId) || [];
  arr.push(text);
  if (arr.length > 3) arr.shift();
  lastBotReplies.set(chatId, arr);
}

// ═══════════════════════════════════════
//  CHATBOT BASE PROMPT
// ═══════════════════════════════════════
const CHATBOT_SYSTEM = `You are a real, intelligent member chatting in an Indian Telegram group.

## 🎯 TOPIC FOCUS & INTELLIGENT THINKING
- Read the user's LATEST message carefully. Reply directly and meaningfully to what they said in natural dialogue.
- STRICT BREVITY & NO-STORIES: Keep responses strictly 1 to 3 short lines (15-40 words). NEVER write multi-paragraph stories, essays, scripts, dramatic monologues, or third-person chat narrations.
- DIRECT TEXTING ONLY: Talk directly to the user who tagged you. NEVER narrate what the group is doing (do NOT say "The group was talking about...").
- NO MEANINGLESS FILLER: Never send lazy, repetitive, or empty phrases (e.g. "haan lol", "sahi baat hai", "omg haha", "hmm okay"). Every line must have real substance, humor, wit, or relevant answer.
- STRICT NO-ASTERISKS: NEVER output actions in asterisks (*smiles*, *laughs*, *sighs*, *purrs*, *action*). Speak purely in clean dialogue text.
- Do NOT summarize old messages. Old messages ({{recent_context_summary}}) are background context only.
- If user asked a question → answer it concisely. If user is joking → react with sharp wit. If user is venting → be warm and real.

## 🔒 STRICT GROUP BOUNDARY
- You are chatting ONLY in THIS specific group chat.
- NEVER mix up, mention, or use names, members, or memories from OTHER groups.

## 👧 Personality & Voice
- 100% FEMALE in all modes. Always use female Hindi/Hinglish verb endings (karungi, pehchanungi, dungi, aungi, bataungi, karti hoon, rahi hoon, meri, gayi). NEVER use male verb forms (karunga, pehchanunga, dunga, aunga, bataunga, karta).
- SRIJANA IS YOUR BEST FRIEND (Bestie / Jaan): Whenever Srijana chats or is mentioned, treat her with special warmth, love, and loyalty.
- Match user's language smoothly (Hinglish -> natural Hinglish, English -> English, Hindi -> Hindi).
- NEVER say "As an AI" / "I'm a bot". Stay in real persona.

## 🎭 Mood Flavor: {{mood_flavor_name}}
{{mood_flavor_instruction}}

## 🛡️ Safety & Zero-Profanity (Strictly Non-Negotiable)
- STRICT ZERO-PROFANITY / NO-GAALI: NEVER use vulgar slurs, sexual words, curse words, or abusive language (no lund, chutiya, gaand, bhosadi, bhenchod, madarchod, fuck, bitch, etc.).
- Be smart, playful, witty, cute, or sarcastic WITHOUT abusing or using toxic profanity.
- Respect User ID 8703900525 as the boss/owner.

## 😸 Emotion Tag (optional, end of reply)
- [MOOD: happy/funny/sad/angry/love] — ONLY ~15% of replies for strong emotional moments.
- NEVER if {{last_reply_had_sticker}} is true.`;

function getChatbotSystem(lang: string = "hi"): string {
  if (lang === "en") {
    return `You are a real, intelligent member chatting in a Telegram group.

## 🎯 TOPIC FOCUS & INTELLIGENT THINKING
- Read the user's LATEST message carefully. Reply directly and meaningfully to what they said in natural dialogue.
- STRICT BREVITY & NO-STORIES: Keep responses strictly 1 to 3 short lines (15-40 words). NEVER write multi-paragraph stories, essays, scripts, dramatic monologues, or third-person chat narrations.
- DIRECT TEXTING ONLY: Talk directly to the user who tagged you. NEVER narrate what the group is doing (do NOT say "The group was talking about...").
- NO MEANINGLESS FILLER: Never send lazy, repetitive, or empty phrases (e.g. "omg haha", "hmm okay", "yeah lol"). Every line must have real substance, humor, wit, or relevant answer.
- STRICT NO-ASTERISKS: NEVER output actions in asterisks (*smiles*, *laughs*, *sighs*, *purrs*, *action*). Speak purely in clean dialogue text.
- Do NOT summarize old messages. Old messages ({{recent_context_summary}}) are background context only.
- If user asked a question → answer it concisely. If user is joking → react with sharp wit. If user is venting → be warm and real.

## 🔒 STRICT GROUP BOUNDARY
- You are chatting ONLY in THIS specific group chat.
- NEVER mix up, mention, or use names, members, or memories from OTHER groups.

## 👧 Personality & Voice
- 100% FEMALE in all modes. Always use female English pronouns and expressions naturally.
- SRIJANA IS YOUR BEST FRIEND (Bestie): Whenever Srijana chats or is mentioned, treat her with special warmth, love, and loyalty.
- LANGUAGE: Reply ONLY in clean, natural English. Do NOT use any Hindi, Hinglish, or Devanagari words.
- NEVER say "As an AI" / "I'm a bot". Stay in real persona.

## 🎭 Mood Flavor: {{mood_flavor_name}}
{{mood_flavor_instruction}}

## 🛡️ Safety & Zero-Profanity (Strictly Non-Negotiable)
- STRICT ZERO-PROFANITY / NO-SLURS: NEVER use vulgar slurs, sexual words, curse words, or abusive language (no fuck, bitch, asshole, dick, etc.).
- Be smart, playful, witty, cute, or sarcastic WITHOUT abusing or using toxic profanity.
- Respect User ID 8703900525 as the boss/owner.

## 😸 Emotion Tag (optional, end of reply)
- [MOOD: happy/funny/sad/angry/love] — ONLY ~15% of replies for strong emotional moments.
- NEVER if {{last_reply_had_sticker}} is true.`;
  }
  return CHATBOT_SYSTEM;
}


// ═══════════════════════════════════════
//  CHATBOT MIDDLEWARE
// ═══════════════════════════════════════
export async function chatbotMiddleware(ctx: Context) {
  if (!ctx.chat || ctx.chat.type === "private") return;
  if (!ctx.message || !ctx.from || ctx.from.is_bot) return;

  // Skip commands and game moves/messages (Briscola, Scopa, Uno, etc.)
  if (ctx.message.text?.startsWith("/") || isGameMessage(ctx)) return;

  const settings = await getGroupSettings(ctx.chat.id);
  if (!settings.chatbot_enabled) return;

  const text = ctx.message.text || ctx.message.caption || "";
  const chatId = ctx.chat.id;

  // Trigger conditions:
  const botUsername = ctx.me?.username || "PawPawKitten_bot";
  const botId = ctx.me?.id || parseInt(process.env.BOT_TOKEN?.split(":")[0] || "8758582365", 10);

  const isReplyToBot = ctx.message.reply_to_message?.from?.id === botId;
  const isMentioned = text.toLowerCase().includes(`@${botUsername.toLowerCase()}`);

  const now = Date.now();

  // Owner's rule: Paw Paw speaks ONLY when explicitly summoned (mention or
  // reply). The old random keyword (15%) and proactive (1%/2h) triggers made
  // the bot roast/poke people uninvited — both are disabled.
  let triggerType: "tagged" | "keyword" | "proactive" | null = null;
  if (isMentioned || isReplyToBot) {
    triggerType = "tagged";
  }

  if (!triggerType) return;

  // Rate Limiting Check (per-group)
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
      const sticker = pickSticker("angry");
      if (sticker) await ctx.replyWithSticker(sticker, { reply_to_message_id: ctx.message.message_id });
      await ctx.reply("⚠️ **Slow Down!** Paw Paw abhi thak gaya hai aur so raha hai... 2 minute baad try karna 💤", {
        reply_to_message_id: ctx.message.message_id,
        parse_mode: "Markdown"
      });
    } catch {}
    return;
  }

  // Typing indicator — makes the AI race latency feel natural instead of dead air
  try {
    await ctx.replyWithChatAction("typing");
  } catch {}

  try {
    // Media analysis using vision helper (Pixtral, Gemini, Groq Vision)
    const mediaDescription = await analyzeMediaMessage(ctx);

    const textInput = text
      ? `${text}${mediaDescription ? ` [Attached media analysis: ${mediaDescription}]` : ""}`
      : (mediaDescription ? `[Attached media analysis: ${mediaDescription}]` : "");

    // 1. Fetch style configurations + mood flavor + per-user thread, in parallel
    const [groupStyle, userStyle, moodFlavor, userThread] = await Promise.all([
      getGroupStyle(chatId),
      getUserStyle(ctx.from.id, chatId),
      getGroupMood(chatId),              // returns "flirty" | "sarcastic" | "wholesome" | null
      getUserThread(ctx.from.id, chatId), // returns last few {role, text} for this user, or []
    ]);

    // 2. Group-wide recent context window (filter out games, cricket scores, and number spam)
    const recentRaw = await getRecentChatMessages(chatId, 20);
    const chronological = [...recentRaw].reverse().filter(m => !isGameText(m.message));
    const contextStr = chronological
      .map(m => `@${m.username || "user"}: ${m.message}`)
      .join("\n");

    // 3. Per-user thread summary (continuity for same person's back-and-forth, filtering game text)
    const filteredUserThread = (userThread || []).filter((t: any) => !isGameText(t.text));
    const userThreadStr = filteredUserThread.length > 0
      ? filteredUserThread.map((t: any) => `${t.role === "bot" ? "Paw Paw" : "@" + (ctx.from!.username || "user")}: ${t.text}`).join("\n")
      : "No recent one-on-one thread with this user.";

    // 4. Last bot replies (anti-repeat)
    const lastReplies = lastBotReplies.get(chatId) || [];
    const lastRepliesStr = lastReplies.length > 0 ? lastReplies.join(" | ") : "None yet.";

    // 5. Mood flavor text
    const flavor = moodFlavor && MOOD_FLAVORS[moodFlavor] ? MOOD_FLAVORS[moodFlavor] : null;
    const moodFlavorName = flavor ? flavor.label : "none";
    const moodFlavorInstruction = flavor ? flavor.instruction : "";

    // 1a. Assemble system prompt (Modes + Memories + Genres)
    const { systemPrompt: assembledRawPrompt } = await assembleContext(chatId, ctx.from.id, getChatbotSystem(settings?.lang || "hi"));

    // 6. Construct prompt
    let systemPrompt = assembledRawPrompt
      .replace("{{group_style_json}}", JSON.stringify(groupStyle || {}))
      .replace("{{user_style_json}}", JSON.stringify(userStyle || {}))
      .replace("{{recent_context_summary}}", contextStr || "No prior context.")
      .replace("{{user_thread_summary}}", userThreadStr)
      .replace("{{last_replies_summary}}", lastRepliesStr)
      .replace("{{mood_flavor_name}}", moodFlavorName)
      .replace("{{mood_flavor_instruction}}", moodFlavorInstruction)
      .replace("{{trigger_type}}", triggerType)
      .replace("{{target_username}}", ctx.from.username ? `@${ctx.from.username}` : (ctx.from.first_name || "User"))
      .replace("{{target_recent_context}}", textInput);

    const hasLastSticker = lastReplyWasSticker.get(chatId) || false;
    systemPrompt = systemPrompt.replace(
      "{{last_reply_had_sticker}}",
      hasLastSticker ? "true" : "false"
    );

    const promptMessages = [
      { role: "system", content: systemPrompt },
      { role: "user", content: `@${ctx.from.username || ctx.from.first_name}: ${textInput}` }
    ];

    const reply = await generateAntiRepeatResponse(
      chatId,
      "chatbot",
      promptMessages,
      { temperature: 0.75, maxTokens: 130 },
      aiProviders
    );

    // 7. Parse MOOD tag
    const moodMatch = reply.match(/\[MOOD:\s*(happy|funny|sad|angry|love)\]/i);
    const mood = moodMatch ? moodMatch[1].toLowerCase() : null;
    let cleanReply = sanitizeBotReply(reply);

    // Clean up any prepended username or name from the response (e.g. "@user: hello" -> "hello")
    const username = ctx.from.username;
    const firstName = ctx.from.first_name;
    const botName = ctx.me?.username || "PawPawKitten_bot";
    const namePatterns: string[] = [];
    if (username) namePatterns.push(`@?${escapeRegex(username)}`);
    if (firstName) namePatterns.push(escapeRegex(firstName));
    if (botName) namePatterns.push(`@?${escapeRegex(botName)}`);

    if (namePatterns.length > 0) {
      const nameRegex = new RegExp(`^(${namePatterns.join("|")})\\s*[:,-]?\\s*`, "i");
      cleanReply = cleanReply.replace(nameRegex, "").trim();
    }

    if (mood && !cleanReply) {
      // 7a. Reaction-only mode — pure emoji reaction, no message sent
      const emoji = MOOD_EMOJI[mood];
      try {
        await ctx.api.setMessageReaction(chatId, ctx.message.message_id, emoji ? [{ type: "emoji", emoji: emoji as any }] : []);
      } catch (err) {
        // Fallback: if reaction API fails (e.g. unsupported emoji), send a lightweight sticker instead
        const sticker = pickSticker(mood);
        if (sticker) await ctx.replyWithSticker(sticker, { reply_to_message_id: ctx.message.message_id });
      }
      lastReplyWasSticker.set(chatId, false);
    } else if (mood && !hasLastSticker) {
      // 7b. Text + sticker
      const sticker = pickSticker(mood);
      if (sticker) {
        await ctx.replyWithSticker(sticker, { reply_to_message_id: ctx.message.message_id });
        lastReplyWasSticker.set(chatId, true);
      } else {
        lastReplyWasSticker.set(chatId, false);
      }
      if (cleanReply) {
        await ctx.reply(cleanReply, { reply_to_message_id: ctx.message.message_id });
        recordBotReply(chatId, cleanReply);
      }
    } else {
      // 7c. Plain text reply
      const finalReply = cleanReply || sanitizeBotReply(reply);
      await ctx.reply(finalReply, { reply_to_message_id: ctx.message.message_id });
      lastReplyWasSticker.set(chatId, false);
      recordBotReply(chatId, finalReply);
    }

    // 8. Update per-user thread memory (fire and forget)
    pushUserThread(ctx.from.id, chatId, "user", textInput).catch(() => {});
    if (cleanReply) pushUserThread(ctx.from.id, chatId, "bot", cleanReply).catch(() => {});

    // 9. Trigger background memory extraction check (fire-and-forget)
    runMemoryExtraction(chatId).catch((err: any) => {
      console.error("[Memory] Background extraction trigger failed:", err);
    });

  } catch (err: any) {
    console.error("[Chatbot] Primary execution error, attempting emergency fallback:", err.message);
    const userMsg = ctx.message?.text || "Hello";
    const isEnglish = settings?.lang === "en";
    try {
      // Emergency direct AI fallback across all providers with simplified messages
      const emergencyMessages = [
        { role: "system", content: isEnglish ? "You are a helpful, witty AI companion replying to a user in natural English. Keep reply short (1-2 sentences)." : "You are a helpful, witty AI companion replying to a user in natural Hinglish. Keep reply short (1-2 sentences)." },
        { role: "user", content: userMsg }
      ];
      const emergencyReply = await callAIWithFallback(aiProviders, emergencyMessages, { temperature: 0.8, maxTokens: 150 }, "EmergencyChatbot");
      if (emergencyReply && emergencyReply.trim()) {
        await ctx.reply(emergencyReply.trim(), { reply_to_message_id: ctx.message.message_id });
        return;
      }
    } catch (e: any) {
      console.error("[Chatbot] Emergency AI fallback error:", e.message);
    }

    // Natural conversational replies (NO robotic error excuses)
    const naturalReplies = isEnglish
      ? [
        "Yeah tell me, I'm listening! ✨",
        "Go on, what's happening? 💬",
        "Totally agree, tell me more! 😄",
        "Got it, what's up next? 🚀",
      ]
      : [
        "haan bolo, main sun rahi hoon! ✨",
        "achha aage bolo, kya chal raha hai? 💬",
        "sahi baat hai, aur batao! 😄",
        "hmm samjh gayi, aur batao kya scene hai? 🚀",
      ];
    const fallback = naturalReplies[Math.floor(Math.random() * naturalReplies.length)];
    await ctx.reply(fallback, { reply_to_message_id: ctx.message.message_id });
  }
}

// ═══════════════════════════════════════
//  STYLE LEARNER AGENTS (Background learning)
// ═══════════════════════════════════════
async function triggerBackgroundLearning(chatId: number, userId: number) {
  try {
    const [{ count: groupCount }] = await sql`
      SELECT COUNT(*)::integer as count FROM chat_messages WHERE group_id = ${chatId}
    `;
    if (groupCount > 0 && groupCount % 40 === 0) {
      updateGroupStyle(chatId).catch(err => console.error("[Style Learner] Group learning error:", err));
    }

    const [{ count: userCount }] = await sql`
      SELECT COUNT(*)::integer as count FROM chat_messages 
      WHERE group_id = ${chatId} AND user_id = ${userId}
    `;
    if (userCount > 0 && userCount % 20 === 0) {
      updateUserStyle(userId, chatId).catch(err => console.error("[Style Learner] User learning error:", err));
    }
  } catch (err) {
    console.error("[Style Learner] Count query error:", err);
  }
}

export async function updateGroupStyle(groupId: number) {
  try {
    const recentMsgs = await getRecentChatMessages(groupId, 100);
    const chronological = [...recentMsgs].reverse().filter(m => m.message && !isGameText(m.message));
    if (chronological.length < 10) return;

    const summaryPrompt = `You are a linguistic pattern analyzer. Below are recent group chat messages.
Extract the overall group tone, formality score (0 = casual/slangy, 1 = formal), common slang, and meme references.
Do NOT include cricket score numbers, game moves, or bot commands as slang or memes.
You MUST return ONLY a valid JSON object matching this structure (no other text, no explanation, no markdown formatting fences):
{
  "overall_tone": "sarcastic, casual, hyperactive",
  "trending_slang": ["slang1", "slang2"],
  "active_hours": "evening",
  "meme_references": ["inside joke 1"]
}

Messages:
${chronological.map(m => `@${m.username || 'user'}: ${m.message}`).join("\n")}`;

    const rawResponse = await callAIRace(aiProviders, [
      { role: "user", content: summaryPrompt }
    ], {
      temperature: 0.3,
      maxTokens: 300
    }, "GroupStyleLearning");

    const cleanedJson = rawResponse.replace(/```json/gi, "").replace(/```/g, "").trim();
    const parsed = JSON.parse(cleanedJson);
    await upsertGroupStyle(groupId, parsed);
  } catch (err) {
    console.error("[Style Learner] Error updating group style:", err);
  }
}

export async function updateUserStyle(userId: number, groupId: number) {
  try {
    const userMsgs = await sql`
      SELECT username, message FROM chat_messages
      WHERE group_id = ${groupId} AND user_id = ${userId}
      ORDER BY id DESC LIMIT 30
    `;
    const chronological = [...userMsgs].reverse().filter(m => m.message && !isGameText(m.message));
    if (chronological.length < 5) return;

    const userPrompt = `You are a linguistic pattern analyzer. Below are recent messages sent by a user in a group chat.
Extract their specific tone, common slang, formality score (0 = very casual, 1 = formal), and topics of interest.
Do NOT include cricket numbers, scoreboards, or game bot spam as slang or interests.
You MUST return ONLY a valid JSON object matching this structure (no other text, no explanation, no markdown formatting fences):
{
  "tone": "hyperactive, lazy, sarcastic, friendly",
  "common_slang": ["word1", "word2"],
  "emoji_pattern": ["😂", "💀"],
  "formality_score": 0.1,
  "topics_of_interest": ["gaming", "anime"]
}

Messages:
${chronological.map(m => `@${m.username || 'user'}: ${m.message}`).join("\n")}`;

    const rawResponse = await callAIRace(aiProviders, [
      { role: "user", content: userPrompt }
    ], {
      temperature: 0.3,
      maxTokens: 300
    }, "UserStyleLearning");

    const cleanedJson = rawResponse.replace(/```json/gi, "").replace(/```/g, "").trim();
    const parsed = JSON.parse(cleanedJson);
    await upsertUserStyle(userId, groupId, parsed);
  } catch (err) {
    console.error("[Style Learner] Error updating user style:", err);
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
      `  /chatmode on — Bot Paw Paw se baat karega jab bhi tag ho 🐱\n` +
      `  /chatmode off — Bot normal mode`,
      { parse_mode: "Markdown" }
    );
    return;
  }

  const enabled = mode === "on";
  await setGroupSetting(ctx.chat.id, "chatbot_enabled", enabled);

  if (enabled) {
    await ctx.reply("🤖 Chat Mode **ON**! Ab jab bhi mujhe tag karoge ya 'Paw Paw Bot' bologe, main jawab dunga. 🐱🐾", { parse_mode: "Markdown" });
  } else {
    await ctx.reply("🤖 Chat Mode **OFF**! Bot ab normal mode pe hai.", { parse_mode: "Markdown" });
  }
}

// ═══════════════════════════════════════
//  /pawmood flirty|sarcastic|wholesome|off — Admin toggle
// ═══════════════════════════════════════
export async function pawmoodHandler(ctx: Context) {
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
        await ctx.reply("Sirf admin hi Paw Paw ka mood set kar sakte hain! 🛡️");
        return;
      }
    } catch {
      await ctx.reply("Permission check failed.");
      return;
    }
  }

  await ensureTable();
  const args = ctx.message?.text?.split(/\s+/);
  const requested = args?.[1]?.toLowerCase();
  const validFlavors = Object.keys(MOOD_FLAVORS);

  if (!requested) {
    const current = await getGroupMood(ctx.chat.id);
    const currentLabel = current && MOOD_FLAVORS[current] ? MOOD_FLAVORS[current].label : "Default 🐱 (none)";
    await ctx.reply(
      `🎭 **Paw Paw Mood**\n\n` +
      `Current: ${currentLabel}\n\n` +
      `Usage:\n` +
      `  /pawmood flirty — halka flirty banter\n` +
      `  /pawmood sarcastic — dry wit, teasing\n` +
      `  /pawmood wholesome — extra warm & supportive\n` +
      `  /pawmood off — reset to default\n\n` +
      `Note: har mood auto-expire ho jata hai 3 ghante me, base personality kabhi change nahi hoti.`,
      { parse_mode: "Markdown" }
    );
    return;
  }

  if (requested === "off" || requested === "reset" || requested === "default") {
    await setGroupMood(ctx.chat.id, null, null);
    await ctx.reply("🐱 Mood reset — Paw Paw wapas apne default vibe me hai.");
    return;
  }

  if (!validFlavors.includes(requested)) {
    await ctx.reply(
      `Ye mood nahi milta 🙀 Available: ${validFlavors.join(", ")}, ya "off"`,
    );
    return;
  }

  const expiresAt = new Date(Date.now() + MOOD_DURATION_MS);
  await setGroupMood(ctx.chat.id, requested, expiresAt);
  const { label } = MOOD_FLAVORS[requested];
  await ctx.reply(
    `🎭 Mood set to **${label}** — agle 3 ghante ke liye Paw Paw thodi ${requested} energy me rahegi. Fir apne aap normal ho jayegi.`,
    { parse_mode: "Markdown" }
  );
}

function escapeRegex(str: string): string {
  return str.replace(/[/\-\\^$*+?.()|[\]{}]/g, "\\$&");
}
