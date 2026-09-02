import { Context } from "grammy";
import { isOwner } from "../config.js";
import { isGroupAdmin } from "../handlers/group-admin.js";
import { getLangForContext } from "./i18n.js";

// ═══════════════════════════════════════
//  SMART ANTI-SPAM PER-USER COOLDOWN
// ═══════════════════════════════════════

// userId -> timestamp when their cooldown expires
const userCooldowns = new Map<number, number>();

// userId -> consecutive spam attempt count
const userSpamStreak = new Map<number, number>();

// Admin status cache: "userId:chatId" -> { isAdmin, cachedAt }
const adminStatusCache = new Map<string, { isAdmin: boolean; cachedAt: number }>();
const ADMIN_CACHE_TTL = 60_000; // 60 seconds

// Clean up expired records every 60 seconds
setInterval(() => {
  const now = Date.now();
  for (const [userId, expiresAt] of userCooldowns.entries()) {
    if (now >= expiresAt) {
      userCooldowns.delete(userId);
      userSpamStreak.delete(userId);
    }
  }
  // Clean expired admin cache entries
  for (const [key, entry] of adminStatusCache.entries()) {
    if (now - entry.cachedAt > ADMIN_CACHE_TTL * 2) {
      adminStatusCache.delete(key);
    }
  }
}, 60000);

// Cooldown durations in milliseconds per command category
const HEAVY_COOLDOWN_MS = 4000;   // /gen, /gen1, /ani, /roast, /psycho, /expose, /reel, /yt, /upscale
const MEDIUM_COOLDOWN_MS = 2500;  // /txt, /emoji, /meme, /quote, /q, /rizz, /shayari, /dubu

const HEAVY_COMMANDS = new Set([
  "gen", "gen1", "ani", "roast", "psycho", "expose",
  "reel", "yt", "upscale", "upscayl", "clarity", "anime",
  "rmbg", "rmvg", "rap", "vibe", "fakechat",
  "wanted", "faceswap", "gif", "wrap"
]);

const MEDIUM_COMMANDS = new Set([
  "txt", "emoji", "dubu", "meme", "mmg", "mms", "mmgs", "mmf", "mmfs",
  "quote", "q", "qtop", "qrand", "rizz", "shayari",
  "dare", "commentary", "judge", "voice", "say", "speak", "tr", "v2t", "transcribe", "stt",
  "write", "ship", "crush", "mkk", "couple", "lovequote",
  "flirt", "loveadvice", "valentine", "tnr", "kang", "clonekang",
  "shrink", "shrinkpack", "emojikang", "emojipack"
]);

const COOLDOWN_MESSAGES_HI = [
  "⏳ Bhai thoda ruk! {s}s baad try kar",
  "🐱 Meow! Abhi process ho raha hai, {s}s ruk ja",
  "⚡ Itni jaldi? {s}s ka cooldown hai",
  "🔥 Chill kar bhai! {s}s baad aaja",
  "💀 Spam mat kar bhai, {s}s ruk ja",
];

const COOLDOWN_MESSAGES_EN = [
  "⏳ Please wait a moment! Try again in {s}s",
  "🐱 Meow! Still processing, please wait {s}s",
  "⚡ Too fast! Cooldown active for {s}s",
  "🔥 Chill out! Ready in {s}s",
  "💀 Don't spam, please wait {s}s",
];

/**
 * Get cooldown duration for a command. Returns 0 for instant commands.
 */
function getCooldownMs(command: string): number {
  if (HEAVY_COMMANDS.has(command)) return HEAVY_COOLDOWN_MS;
  if (MEDIUM_COMMANDS.has(command)) return MEDIUM_COOLDOWN_MS;
  return 0;
}

/**
 * Check if a user is on cooldown. Returns remaining ms, or 0 if clear.
 */
export function checkCooldown(userId: number): number {
  const expiresAt = userCooldowns.get(userId);
  if (!expiresAt) return 0;
  const remaining = expiresAt - Date.now();
  if (remaining <= 0) {
    userCooldowns.delete(userId);
    userSpamStreak.delete(userId);
    return 0;
  }
  return remaining;
}

/**
 * Set cooldown for a user based on the command they used.
 */
export function setCooldown(userId: number, command: string): void {
  const duration = getCooldownMs(command);
  if (duration <= 0) return;
  userCooldowns.set(userId, Date.now() + duration);
}

/**
 * Get a random cooldown message with remaining seconds filled in.
 */
export function getCooldownMessage(remainingMs: number, lang: "hi" | "en" = "hi"): string {
  const secs = Math.max(1, Math.ceil(remainingMs / 1000));
  const pool = lang === "en" ? COOLDOWN_MESSAGES_EN : COOLDOWN_MESSAGES_HI;
  const msg = pool[Math.floor(Math.random() * pool.length)];
  return msg.replace("{s}", String(secs));
}

/**
 * Extract command name from message text.
 * e.g. "/gen@PawPawKitten_bot cat" -> "gen"
 */
function extractCommand(text: string): string | null {
  const match = text.match(/^\/([a-zA-Z0-9_]+)/);
  if (!match) return null;
  return match[1].split("@")[0].toLowerCase();
}

/**
 * Cached admin check — avoids Telegram API call on every command.
 * Caches result per user+chat for 60 seconds.
 */
async function cachedIsGroupAdmin(ctx: Context): Promise<boolean> {
  const userId = ctx.from?.id;
  const chatId = ctx.chat?.id;
  if (!userId || !chatId) return false;

  const key = `${userId}:${chatId}`;
  const cached = adminStatusCache.get(key);
  const now = Date.now();

  if (cached && now - cached.cachedAt < ADMIN_CACHE_TTL) {
    return cached.isAdmin;
  }

  // Fetch from Telegram API and cache
  const result = await isGroupAdmin(ctx);
  adminStatusCache.set(key, { isAdmin: result, cachedAt: now });
  return result;
}

/**
 * High-performance, multi-user parallel execution & smart anti-spam middleware.
 * - Allows different users and different groups to execute simultaneously with 0 blocking.
 * - Restricts rapid command spam from the SAME user.
 * - Exempts Owner and Group Admins from cooldowns.
 */
export async function cooldownMiddleware(ctx: Context, next: () => Promise<void>) {
  const text = ctx.message?.text;
  const userId = ctx.from?.id;
  const chatId = ctx.chat?.id;

  // Only process bot commands
  if (!text || !text.startsWith("/") || !userId || !chatId) {
    await next();
    return;
  }

  const command = extractCommand(text);
  if (!command) {
    await next();
    return;
  }

  // 1. Owner & Group Admins bypass all cooldowns (unlimited instant access)
  if (isOwner(userId)) {
    await next();
    return;
  }

  const duration = getCooldownMs(command);

  // 2. Instant / Info commands (start, help, mod, rules, notes, quota, etc.) -> Zero cooldown
  if (duration <= 0) {
    await next();
    return;
  }

  // Group Admins bypass cooldowns in their groups (CACHED — no API call per command)
  if (ctx.chat?.type !== "private" && (await cachedIsGroupAdmin(ctx))) {
    await next();
    return;
  }

  // 3. Per-User Anti-Spam Check
  const remaining = checkCooldown(userId);
  if (remaining > 0) {
    const streak = (userSpamStreak.get(userId) || 0) + 1;
    userSpamStreak.set(userId, streak);

    // Only send warning for the first 2 rapid spam attempts to avoid flooding the group
    if (streak <= 2) {
      try {
        const lang = await getLangForContext(ctx);
        const msg = await ctx.reply(getCooldownMessage(remaining, lang), {
          reply_to_message_id: ctx.message?.message_id,
        });
        // Auto-delete cooldown warning after 2.5 seconds to keep chat clean
        setTimeout(() => {
          ctx.api.deleteMessage(chatId, msg.message_id).catch(() => {});
        }, 2500);
      } catch {}
    }
    return; // Drop spam command
  }

  // Set fresh cooldown for this specific user
  setCooldown(userId, command);

  // 4. Run command in parallel! (No group locks, completely concurrent)
  await next();
}

