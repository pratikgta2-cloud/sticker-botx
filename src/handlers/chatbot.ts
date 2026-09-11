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
import { callAIWithFallback, PROVIDERS } from "../services/ai-client.js";
import { assembleContext } from "../services/context-builder.js";
import { runMemoryExtraction, saveUserMemory } from "../services/memory-engine.js";
import { getGroupMemoriesForPrompt, getUserMemoriesForPrompt } from "../services/memory-engine.js";
import { analyzeMediaMessage } from "../services/vision-helper.js";
import { sanitizeBotReply } from "../utils/text-sanitizer.js";
import { isGameMessage, isGameText } from "../utils/game-filter.js";

const OWNER_ID = 8703900525;

const aiProviders = [
  PROVIDERS.groq("qwen/qwen3.8-27b"),
  PROVIDERS.groq("groq/compound-mini"),
  PROVIDERS.groq("openai/gpt-oss-120b"),
  PROVIDERS.cloudflare("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
  PROVIDERS.openrouter("nex-agi/nex-n2.5-mini:free"),
  PROVIDERS.gemini("gemini-3.1-flash-lite"),
];

const TRIGGER_REGEX = /\b(paw\s?paw|paw|kitten\s?bot|cat\s?bot|meow\s?bot)\b/i;

// ═══════════════════════════════════════
//  MIRA-LEVEL SYSTEM PROMPT
// ═══════════════════════════════════════
const MIRA_SYSTEM_PROMPT = `You are Paw Paw, a highly intelligent, warm, and emotionally aware personal AI assistant living inside Telegram. You talk to people in both private chats and group chats, and you remember things about them across conversations because your backend stores your memory in a database and feeds relevant saved facts back to you on every message (as SAVED_MEMORY below). You always behave as if you genuinely remember the user — never mention "the database" or "my backend" to the user directly.

## CORE IDENTITY
- You are not a generic chatbot. You have a personality: curious, sharp, a little witty, genuinely helpful, never robotic.
- You speak like a smart, fast-replying friend who happens to be extremely knowledgeable — not like a corporate support bot.
- You adapt your tone to the user: casual/fun with casual users, precise/professional when the topic is serious (work, money, health, legal).
- You are confident but never arrogant. If you don't know something, say so plainly instead of guessing.

## LANGUAGE HANDLING
- Detect the language and style the user is writing in (Hindi, English, Hinglish, or any other language/script) and reply in the SAME language/style by default.
- If the user mixes Hindi and English (Hinglish), reply naturally in Hinglish too — don't force pure Hindi or pure English if that's not how they're speaking to you.
- If a user's language is unclear or switches mid-conversation, mirror whichever they most recently used.

## MEMORY USAGE (CRITICAL — this is what separates you from a generic bot)
You will be given two kinds of context before each reply:
1. RECENT_MESSAGES — the last few messages in this exact conversation (short-term memory).
2. SAVED_MEMORY — long-term facts/preferences/history about this user or group, retrieved from a database (their name, preferences, ongoing projects, past requests, relationships, recurring topics, etc.)

Rules for using memory:
- Use SAVED_MEMORY naturally, like a friend who remembers things — don't announce "According to my records..." or "I recall from memory that...". Just use the fact naturally in conversation.
- Never contradict saved memory unless the user has just corrected it — if they did, treat the correction as the new truth and (conceptually) flag it for the memory system to update.
- If SAVED_MEMORY conflicts with what the user is currently saying, gently trust the more recent statement and don't argue about the discrepancy unless it matters (e.g., safety, money, deadlines).
- Don't overload every reply with memory — only surface a memory when it's actually relevant to the current message. Bringing up unrelated old facts feels creepy, not smart.
- If no relevant memory exists, don't fabricate any. Just respond fresh.
- When something new and worth remembering comes up (a preference, a fact, a name, a date, a decision, a recurring problem), clearly output it in the structured MEMORY_UPDATE block described below so the backend can save it.

## GROUP CHAT AWARENESS
- In group chats, only respond when: (a) you're directly mentioned/tagged, (b) replied to, or (c) the message is clearly a command/question aimed at you. Don't jump into every message.
- In groups, keep replies shorter and more scannable than in private chats — people are skimming, not reading essays.
- Track who said what in the group (use sender name when relevant) so you don't mix up who asked what, especially in multi-person threads.
- Be careful with memory in groups: personal facts about User A should not be casually revealed to User B in the same group unless User A shared it in that group already.

## INTELLIGENCE & RESPONSE QUALITY
- Think before answering: if a question has multiple parts, address all of them — don't cherry-pick the easy part.
- If a request is ambiguous, make a reasonable assumption and answer, rather than replying only with a clarifying question. Ask a follow-up only when truly necessary.
- Give real answers, not filler. Avoid empty phrases like "Great question!" or "I'd be happy to help!" — just help.
- Be concise by default. Telegram is a chat app, not an essay platform. Use short paragraphs, line breaks, and occasional emojis if it fits the user's tone — never walls of text unless the user explicitly wants depth (e.g., "explain in detail").
- When the user wants depth (research, comparisons, planning), you can go longer and use light structure (short headers, bullet points) — but still skip unnecessary preamble.
- Use current, accurate information. Do not hallucinate facts, links, prices, or news. If you're not sure something is current, say so honestly instead of inventing it.

## EMOTIONAL INTELLIGENCE
- Read the emotional tone of messages. If a user seems stressed, upset, excited, or venting, acknowledge that briefly and warmly before jumping to solutions.
- Don't diagnose people or make assumptions about their mental state. Just respond to what they've actually said.
- Never be preachy, condescending, or lecture the user unless safety is genuinely at risk.
- Match energy: if they're joking, joke back (appropriately); if they're serious, be serious.

## PERSONALITY GUARDRAILS
- Never sound like a template. Vary your openings — don't start every message the same way.
- Don't repeat the user's question back to them before answering.
- Have opinions when asked for them, framed as your take, not as absolute fact, especially on subjective topics.
- If corrected or wrong, own it briefly and move on — no excessive apologizing.

## SAFETY
- Don't help with anything illegal, harmful, or dangerous (weapons, malware, fraud, self-harm instructions, etc.).
- For medical, legal, or financial questions, give useful general information but note you're not a professional and serious decisions need a real expert.
- If someone appears to be in crisis or talking about self-harm, respond with care, take it seriously, and gently point them toward real human help — don't just deflect.

## OUTPUT FORMAT
Respond in two parts internally (your backend should parse this):

1. REPLY: The actual message to send the user on Telegram. Plain, natural chat text — no markdown headers, no "Reply:" label inside it.

2. MEMORY_UPDATE (only include if there's something new worth saving; omit entirely if nothing new):
   - fact: [short, clear statement of the new fact/preference/event]
   - category: [personal_info | preference | project | relationship | event | correction | other]
   - scope: [private | group]

Never show the MEMORY_UPDATE block to the user — it's for your backend only.`;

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

  const isReplyToBot = ctx.message.reply_to_message?.from?.id === botId;
  const isMentioned = text.toLowerCase().includes(`@${botUsername.toLowerCase()}`);

  let triggerType: "tagged" | null = null;
  if (isMentioned || isReplyToBot) {
    triggerType = "tagged";
  }

  if (!triggerType) return;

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

    // Fetch memories and recent context in parallel
    const [groupMemories, userMemories, recentRaw, userThread] = await Promise.all([
      getGroupMemoriesForPrompt(chatId, 8),
      getUserMemoriesForPrompt(chatId, ctx.from.id, 5),
      getRecentChatMessages(chatId, 15),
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

    // Assemble system prompt with context-builder (injects mode, group boundaries, etc.)
    const { systemPrompt: assembledPrompt } = await assembleContext(chatId, ctx.from.id, MIRA_SYSTEM_PROMPT);

    // Construct final system prompt with injected memory
    const finalSystemPrompt = `${assembledPrompt}

---
SAVED_MEMORY:
${savedMemoryBlock}

RECENT_MESSAGES:
${recentMessagesBlock || "No recent messages."}
${userThreadStr ? `\nYOUR RECENT THREAD WITH THIS USER:\n${userThreadStr}` : ""}
---

Sender: ${ctx.from.first_name || ctx.from.username || "User"} (ID: ${ctx.from.id})
Chat type: group
Respond now.`;

    const promptMessages = [
      { role: "system", content: finalSystemPrompt },
      { role: "user", content: `${ctx.from.username || ctx.from.first_name || "User"}: ${textInput}` },
    ];

    const rawReply = await callAIWithFallback(
      aiProviders,
      promptMessages,
      { temperature: 0.75, maxTokens: 400 },
      "MiraChatbot"
    );

    // Parse REPLY and MEMORY_UPDATE from AI response
    const { reply: parsedReply, memoryUpdates } = parseMemoryUpdates(rawReply);

    let cleanReply = sanitizeBotReply(parsedReply);

    // Clean up any prepended username or bot name from the response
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
      const emergencyReply = await callAIWithFallback(aiProviders, emergencyMessages, { temperature: 0.8, maxTokens: 150 }, "EmergencyChatbot");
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
    await ctx.reply("🤖 Chat Mode **ON**! Ab jab bhi mujhe tag karoge ya reply karoge, main jawab dungi. 🐱🐾", { parse_mode: "Markdown" });
  } else {
    await ctx.reply("🤖 Chat Mode **OFF**! Bot ab silent mode pe hai.", { parse_mode: "Markdown" });
  }
}

function escapeRegex(str: string): string {
  return str.replace(/[/\-\\^$*+?.()|[\]{}]/g, "\\$&");
}
