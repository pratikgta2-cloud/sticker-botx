import { Context } from "grammy";
import { getGroupSettings, initGroupSettingsTable, sql } from "../db/index.js";
import { callAIRace, PROVIDERS } from "../services/ai-client.js";
import { isOwner } from "../config.js";

const aiProviders = [
  PROVIDERS.groq("llama-3.3-70b-versatile"),
  PROVIDERS.groq("llama3-8b-8192"),
  PROVIDERS.mistral("open-mistral-nemo"),
  PROVIDERS.cloudflare("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
  PROVIDERS.openrouter("nvidia/nemotron-3-super-120b-a12b:free"),
  PROVIDERS.pollinations("openai"),
];

let tableReady = false;

async function ensureTable() {
  if (!tableReady) {
    await initGroupSettingsTable();
    tableReady = true;
  }
}

const RANDOM_EMOJIS = [
  "😂", "❤️", "🔥", "👍", "💀", "😭", "😍", "🥳", "😎", "🤣",
  "💯", "✨", "👀", "🫡", "💪", "🙌", "🥺", "😤", "🤡", "💜",
  "🎉", "⚡", "🌈", "😏", "🥴", "🤔", "😱", "🤗", "😅", "🤝",
];

// ═══════════════════════════════════════
//  /roulette on|off|smart — Admin toggle
// ═══════════════════════════════════════
export async function rouletteHandler(ctx: Context) {
  if (!ctx.from || !ctx.chat) return;

  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
  if (!isGroup) {
    await ctx.reply("Ye command sirf group me kaam karta hai!");
    return;
  }

  // Only admins can toggle (owner bypass)
  if (isOwner(ctx.from.id)) {
    // owner can always use
  } else {
    try {
      const member = await ctx.api.getChatMember(ctx.chat.id, ctx.from.id);
      if (!["creator", "administrator"].includes(member.status)) {
        await ctx.reply("Sirf admin hi ye command use kar sakte hain! 🛡️");
        return;
      }
    } catch {
      await ctx.reply("Permission check failed. Admin ban ke try karo.");
      return;
    }
  }

  await ensureTable();
  const args = ctx.message?.text?.split(/\s+/);
  const mode = args?.[1]?.toLowerCase();

  if (!mode || !["on", "off", "smart"].includes(mode)) {
    await ctx.reply(
      "🎰 **Reaction Roulette**\n\n" +
      "Usage:\n" +
      "  `/roulette on` — Random emoji reactions (10-15% chance)\n" +
      "  `/roulette smart` — LLM picks best emoji (context-aware)\n" +
      "  `/roulette off` — Disable reactions\n\n" +
      `Current: **${(await getGroupSettings(ctx.chat.id)).roulette_mode}**`,
      { parse_mode: "Markdown" }
    );
    return;
  }

  await sql`
    UPDATE group_settings SET roulette_mode = ${mode}, updated_at = now()
    WHERE chat_id = ${ctx.chat.id}
  `;

  const modeLabel = mode === "on" ? "🎲 Random" : mode === "smart" ? "🧠 Smart (AI)" : "❌ Off";
  await ctx.reply(`✅ Reaction Roulette set to: ${modeLabel}`);
}

// ═══════════════════════════════════════
//  AUTO-REACT MIDDLEWARE
// ═══════════════════════════════════════
export async function autoReactMiddleware(ctx: Context, next: () => Promise<void>) {
  if (!ctx.message || !ctx.from || !ctx.chat) {
    await next();
    return;
  }
  // Don't react to commands or bot's own messages
  if (ctx.message.text?.startsWith("/")) {
    await next();
    return;
  }
  if (ctx.from.is_bot) {
    await next();
    return;
  }

  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
  if (!isGroup) {
    await next();
    return;
  }

  // PERF FIX: non-blocking — table init runs in background, settings are cached (2min TTL)
  void ensureTable().catch(() => { });
  const settings = await getGroupSettings(ctx.chat.id);
  if (settings.roulette_mode === "off") {
    await next();
    return;
  }

  // Random probability: 10-15% chance
  const probability = 0.10 + Math.random() * 0.05;
  if (Math.random() > probability) {
    await next();
    return;
  }

  let emoji: string;

  if (settings.roulette_mode === "smart") {
    // LLM-based emoji selection
    try {
      const msgText = ctx.message.text || ctx.message.caption || "[media message]";
      const messages = [
        {
          role: "system",
          content:
            "You are an emoji selector. Given a message, reply with ONLY a single emoji (no text, no explanation) that best reacts to the message content and tone. Be context-aware and funny. Examples: 😂 for jokes, 🔥 for cool things, 💀 for savage moments, ❤️ for wholesome, 👀 for suspicious.",
        },
        {
          role: "user",
          content: `Message: "${msgText.slice(0, 200)}"`,
        },
      ];
      const result = await callAIRace(aiProviders, messages, {
        temperature: 0.7,
        maxTokens: 10,
      }, "Roulette");
      // Extract just the emoji (first character/emoji from response)
      emoji = result.replace(/[^^\p{Emoji}\u200d\ufe0f]/gu, "").slice(0, 2) || pickRandom(RANDOM_EMOJIS);
    } catch {
      emoji = pickRandom(RANDOM_EMOJIS);
    }
  } else {
    emoji = pickRandom(RANDOM_EMOJIS);
  }

  // React using Telegram Bot API
  try {
    await ctx.api.setMessageReaction(ctx.chat.id, ctx.message.message_id, [
      { type: "emoji", emoji: emoji as any },
    ]);
  } catch {
    // Silently fail — reaction may not be supported in all chats
  }

  await next();
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}
