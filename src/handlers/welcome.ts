import { Context } from "grammy";
import { callAIRace, PROVIDERS } from "../services/ai-client.js";
import { getGroupSettings, initGroupSettingsTable, logGroupEvent } from "../db/index.js";
import { getWelcomeAIPrompt, getGoodbyeAIPrompt, getWelcomeBanner, WELCOME_FALLBACKS, GOODBYE_FALLBACKS, type Lang } from "../utils/i18n.js";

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

// ═══════════════════════════════════════
//  DEDUP — Prevent double welcome (both new_chat_members + chat_member fire)
// ═══════════════════════════════════════
const recentlyWelcomed = new Map<string, number>();
const DEDUP_TTL_MS = 60_000; // 60 seconds window

function isDuplicate(chatId: number, userId: number): boolean {
  const key = `${chatId}:${userId}`;
  const now = Date.now();
  
  // Clean old entries occasionally
  if (recentlyWelcomed.size > 100) {
    for (const [k, ts] of recentlyWelcomed) {
      if (now - ts > DEDUP_TTL_MS) recentlyWelcomed.delete(k);
    }
  }
  
  const lastTime = recentlyWelcomed.get(key);
  if (lastTime && now - lastTime < DEDUP_TTL_MS) {
    return true; // Already welcomed recently
  }
  
  recentlyWelcomed.set(key, now);
  return false;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function escapeHTML(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Unified helper to welcome a new member
export async function handleNewMember(ctx: Context, memberId: number, firstName: string, username?: string) {
  if (!ctx.chat) return;

  // DEDUP CHECK — skip if already welcomed in last 60s
  if (isDuplicate(ctx.chat.id, memberId)) return;

  await ensureTable();
  const settings = await getGroupSettings(ctx.chat.id);
  if (!settings.welcome_enabled) return;

  const lang: Lang = (settings?.lang === "en" ? "en" : "hi") as Lang;
  const name = firstName || username || "New Member";
  const groupTitle = ctx.chat.title || "this group";

  const tag = username
    ? `@${username}`
    : `<a href="tg://user?id=${memberId}">${escapeHTML(name)}</a>`;

  const randomSeed = Math.floor(Math.random() * 100000);

  try {
    const messages = [
      {
        role: "system",
        content: getWelcomeAIPrompt(lang),
      },
      {
        role: "user",
        content: `"${name}" just joined "${groupTitle}". Write a unique welcome.\nSeed: ${randomSeed}`,
      },
    ];
    const aiMsg = await callAIRace(aiProviders, messages, {
      temperature: 0.95,
      maxTokens: 120,
    }, "Welcome");

    const cleanedAiMsg = aiMsg.trim().replace(/\r\n/g, "\n");
    const banner = getWelcomeBanner(tag, lang);

    const formattedMsg = `${banner}\n\n<i>${escapeHTML(cleanedAiMsg)}</i>`;

    await sendEphemeralWelcome(ctx, memberId, formattedMsg);
  } catch {
    // Fallback if all AI fails
    const fallback = pickRandom(WELCOME_FALLBACKS[lang]).replace("{name}", name);
    const banner = getWelcomeBanner(tag, lang);
    const formattedMsg = `${banner}\n\n<i>${escapeHTML(fallback)}</i>`;
    await sendEphemeralWelcome(ctx, memberId, formattedMsg);
  }
}

async function sendEphemeralWelcome(ctx: Context, memberId: number, formattedMsg: string) {
  if (!ctx.chat) return;
  try {
    await ctx.api.sendMessage(ctx.chat.id, formattedMsg, {
      parse_mode: "HTML",
      ephemeral_message_parameters: {
        receiver_user_id: memberId,
      },
    } as any);
  } catch (err) {
    await ctx.reply(formattedMsg, { parse_mode: "HTML" }).catch(() => {});
  }
}

// ═══════════════════════════════════════
//  WELCOME HANDLERS
// ═══════════════════════════════════════

// Triggered by standard new member service messages
export async function welcomeHandler(ctx: Context) {
  if (!ctx.message) return;
  const newMembers = ctx.message.new_chat_members;
  if (!newMembers || newMembers.length === 0) return;

  for (const member of newMembers) {
    if (member.is_bot) continue;
    await handleNewMember(ctx, member.id, member.first_name, member.username);
  }
}

// Triggered by approved join requests or invites (changes in chat membership)
export async function chatMemberJoinHandler(ctx: Context) {
  if (!ctx.chatMember) return;
  
  const oldStatus = ctx.chatMember.old_chat_member.status;
  const newStatus = ctx.chatMember.new_chat_member.status;
  
  // Welcome users whose status changes to 'member' from 'left' or 'kicked'
  if (oldStatus !== "member" && newStatus === "member") {
    const user = ctx.chatMember.new_chat_member.user;
    if (user.is_bot) return;
    await handleNewMember(ctx, user.id, user.first_name, user.username);
  }
}

// ═══════════════════════════════════════
//  GOODBYE HANDLER
// ═══════════════════════════════════════
export async function goodbyeHandler(ctx: Context) {
  if (!ctx.message || !ctx.chat) return;

  await ensureTable();
  const settings = await getGroupSettings(ctx.chat.id);
  if (!settings.goodbye_enabled) return;

  const lang: Lang = (settings?.lang === "en" ? "en" : "hi") as Lang;
  const leftMember = ctx.message.left_chat_member;
  if (!leftMember || leftMember.is_bot) return;

  logGroupEvent({ chatId: ctx.chat.id, chatTitle: ctx.chat.title, eventType: "member_left", userId: leftMember.id, userName: leftMember.first_name || leftMember.username || "Someone", username: leftMember.username || null });

  const name = leftMember.first_name || leftMember.username || "Someone";
  const groupTitle = ctx.chat.title || "this group";

  try {
    const messages = [
      {
        role: "system",
        content: getGoodbyeAIPrompt(lang),
      },
      {
        role: "user",
        content: `Member "${name}" just left the group "${groupTitle}". Generate a funny goodbye message.`,
      },
    ];
    const aiMsg = await callAIRace(aiProviders, messages, {
      temperature: 0.95,
      maxTokens: 150,
    }, "Goodbye");

    await ctx.reply(aiMsg);
  } catch {
    const fallback = pickRandom(GOODBYE_FALLBACKS[lang]).replace("{name}", name);
    await ctx.reply(fallback);
  }
}
