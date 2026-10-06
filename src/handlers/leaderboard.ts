import { Context } from "grammy";
import {
  incrementMessageCount,
  getLeaderboard,
  getUserMessageCount,
  initMessageCountTable,
  updateGroupMetadata,
  extractAndSaveInviteLink,
  trackDbWrite,
  sql,
} from "../db/index.js";
import { callAIRace, PROVIDERS } from "../services/ai-client.js";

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
    await initMessageCountTable();
    tableReady = true;
  }
}

async function refreshGroupMetadataThrottled(ctx: Context) {
  const chatId = ctx.chat!.id;
  try {
    const [existing] = await sql`
      SELECT last_updated FROM group_metadata WHERE chat_id = ${chatId}
    `;
    const threeHoursAgo = new Date(Date.now() - 3 * 60 * 60 * 1000);
    if (existing && new Date(existing.last_updated) > threeHoursAgo) {
      return;
    }

    const chatInfo = await ctx.api.getChat(chatId) as any;
    const title = chatInfo.title || "Group Chat";
    const membersCount = await ctx.api.getChatMemberCount(chatId);

    let adminName: string | null = null;
    let adminUsername: string | null = null;
    try {
      const admins = await ctx.api.getChatAdministrators(chatId);
      const creator = admins.find(a => a.status === "creator");
      const chosenAdmin = creator || admins[0];
      if (chosenAdmin) {
        adminName = chosenAdmin.user.first_name || null;
        adminUsername = chosenAdmin.user.username || null;
      }
    } catch (e) {
      console.warn("[Leaderboard] Failed to get administrators for chat", chatId);
    }

    const inviteLink = chatInfo.invite_link || null;
    await updateGroupMetadata(chatId, title, membersCount, adminName, adminUsername, inviteLink);
  } catch (err) {
    console.error("[Leaderboard] Error refreshing group metadata:", err);
  }
}

// ═══════════════════════════════════════
//  MESSAGE TRACKING MIDDLEWARE
// ═══════════════════════════════════════
export async function messageCounterMiddleware(ctx: Context, next: () => Promise<void>) {
  if (!ctx.message || !ctx.from || !ctx.chat) {
    await next();
    return;
  }
  // Ignore commands, only count regular messages
  if (ctx.message.text?.startsWith("/")) {
    await next();
    return;
  }

  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
  if (!isGroup) {
    await next();
    return;
  }

  // Refresh metadata (throttled)
  refreshGroupMetadataThrottled(ctx).catch(() => { });

  // Scrape invite links (gc link tracking)
  const text = ctx.message.text || ctx.message.caption || "";
  if (text) {
    trackDbWrite(extractAndSaveInviteLink(ctx.chat.id, text).catch(() => { }));
  }

  // PERF FIX: fire-and-forget — previously this awaited a remote DB write
  // (to 1-2 databases) on EVERY group message before any handler could run,
  // adding 60-400ms latency per message. Now fully non-blocking.
  const from = ctx.from!;
  const chat = ctx.chat!;
  trackDbWrite(
    ensureTable()
      .then(() => incrementMessageCount(from.id, chat.id, from.username, from.first_name))
      .catch(() => { })
  );

  await next();
}

// ═══════════════════════════════════════
//  /leaderboard — Today's top 10
// ═══════════════════════════════════════
export async function leaderboardHandler(ctx: Context) {
  if (!ctx.chat) return;
  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
  if (!isGroup) {
    await ctx.reply("Ye command sirf group me kaam karta hai!");
    return;
  }

  await ensureTable();
  const today = new Date().toISOString().slice(0, 10);
  const rows = await getLeaderboard(ctx.chat.id, today, 10);

  if (rows.length === 0) {
    await ctx.reply("Aaj abhi tak kisi ne message nahi kiya! Koi baat nahi, kal se start karo 💪");
    return;
  }

  const medals = ["🥇", "🥈", "🥉"];
  const list = rows
    .map((r, i) => {
      const medal = medals[i] || `${i + 1}.`;
      const name = r.first_name || r.username || "Unknown";
      const tag = r.username ? `@${r.username}` : `<a href="tg://user?id=${r.telegram_id}">${escapeHTML(name)}</a>`;
      return `${medal} ${tag} — <b>${r.daily_count}</b> messages`;
    })
    .join("\n");

  const { getLangForContext } = await import("../utils/i18n.js");
  const lang = await getLangForContext(ctx);
  const isEn = lang === "en";
  const header = isEn
    ? `📊 <b>Today's Leaderboard</b>\n━━━━━━━━━━━━━━━━━━━━━\n\n${list}`
    : `📊 <b>Aaj Ka Leaderboard</b>\n━━━━━━━━━━━━━━━━━━━━━\n\n${list}`;

  // Generate funny AI commentary
  try {
    const topUser = rows[0];
    const topName = topUser.first_name || topUser.username || "Someone";
    const systemContent = isEn
      ? "You are a funny commentator for a Telegram group leaderboard. Give ONE short witty one-liner (max 1 line, English only, casual/funny tone, no Hindi words) about who's topping the chart today. Use emoji. Be playful and friendly."
      : "You are a funny Hinglish commentator for a Telegram group leaderboard. Give ONE short funny one-liner (max 1 line, Hinglish, casual/funny tone) about who's topping the chart today. Use emoji. Be savage but friendly.";

    const messages = [
      {
        role: "system",
        content: systemContent,
      },
      {
        role: "user",
        content: `Today's leaderboard top member: ${topName} with ${topUser.daily_count} messages. Total ${rows.length} active members. Give a funny one-liner commentary.`,
      },
    ];
    const commentary = await callAIRace(aiProviders, messages, {
      temperature: 0.9,
      maxTokens: 100,
    }, "Leaderboard");
    await ctx.reply(`${header}\n\n💬 ${escapeHTML(commentary)}`, { parse_mode: "HTML" });
  } catch {
    await ctx.reply(header, { parse_mode: "HTML" });
  }
}

// ═══════════════════════════════════════
//  /mycount — Personal message count
// ═══════════════════════════════════════
export async function mycountHandler(ctx: Context) {
  if (!ctx.from || !ctx.chat) return;
  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
  if (!isGroup) {
    await ctx.reply("Ye command sirf group me kaam karta hai!");
    return;
  }

  await ensureTable();
  const today = new Date().toISOString().slice(0, 10);
  const counts = await getUserMessageCount(ctx.from.id, ctx.chat.id, today);

  const name = ctx.from.first_name || "User";
  const text =
    `📈 <b>Tera Count, ${escapeHTML(name)}!</b>\n\n` +
    `📅 Aaj: <b>${counts.daily_count}</b> messages\n` +
    `📊 Total: <b>${counts.total_count}</b> messages\n\n` +
    (counts.daily_count === 0
      ? "Aaj toh kuch bole nahi tu! Chal kuch likh 😄"
      : counts.daily_count < 5
        ? "Thoda aur active ho ja bhai! 💪"
        : counts.daily_count < 15
          ? "Acha chal raha hai, keep going! 🔥"
          : "Waah bhai, aaj toh tu hi king hai! 👑");

  await ctx.reply(text, { parse_mode: "HTML" });
}

function escapeHTML(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
