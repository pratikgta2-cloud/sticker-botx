import { Context } from "grammy";
import { BOT_ID } from "../config.js";
import { getCurrentCouple, saveCouple, sql } from "../db/index.js";
import { getLangForContext } from "../utils/i18n.js";

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function escapeHTML(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function seededHash(a: number, b: number, chatId: number): number {
  const dateStr = new Date().toISOString().slice(0, 10);
  let hash = 0;
  const seed = `${Math.min(a, b)}:${Math.max(a, b)}:${chatId}:${dateStr}`;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) - hash + seed.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

function getLoveMeter(score: number): string {
  const filled = Math.round(score / 10);
  const empty = 10 - filled;
  return "█".repeat(filled) + "░".repeat(empty);
}

function getTimerBar(remainingMs: number, totalMs: number): string {
  const pct = Math.max(0, Math.min(1, remainingMs / totalMs));
  const filled = Math.round(pct * 8);
  const empty = 8 - filled;
  return "▓".repeat(filled) + "░".repeat(empty);
}

function formatTimer(remainingMs: number): string {
  const hours = Math.floor(remainingMs / (1000 * 60 * 60));
  const minutes = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60));
  const COUPLE_CYCLE_MS = 20 * 60 * 60 * 1000;
  const bar = getTimerBar(remainingMs, COUPLE_CYCLE_MS);
  return `⏳ <b>${hours}h ${minutes}m</b> baaki  [${bar}]`;
}

function getMatchTitle(score: number): string {
  if (score >= 95) return "💎 LEGENDARY MATCH";
  if (score >= 90) return "🔥 PERFECT PAIR";
  if (score >= 85) return "💘 SOULMATES";
  if (score >= 80) return "✨ POWER COUPLE";
  if (score >= 75) return "💕 CUTE MATCH";
  if (score >= 70) return "🌹 SWEET BOND";
  return "💫 DESTINED DUO";
}

const TAGLINES_HI = [
  "Rab ne bana di jodi! 🤲",
  "Jab ye dono saath hote hain toh duniya jal jaati hai 🔥",
  "Inka chemistry toh breaking bad se bhi zyada hai 💀",
  "Ye log ek dusre ke liye hi bane hain 💑",
  "Inki jodi dekh ke Shahrukh bhi jealous ho jaaye 👑",
  "Aaj ka din inka hai, baki log bas crowd hain 🎭",
  "Ye dono milke toh tabaahi macha dete hain 💣",
  "Love is in the air... aur ye dono proof hain 💨❤️",
  "Inki vibe match karna mushkil hai 🎵",
  "Group ka sabse hot couple award jaata hai inko 🏅",
  "Ye dono ek frame mein aaye toh picture hit hai 🎬",
  "Made for each other — no cap 🧢",
  "Inke beech mein aaya toh woh third wheel hai 🛞",
  "Chemistry itni strong ki science bhi maan le 🧪",
  "Aaj inka din hai, kal bhi inka tha 👑",
  "Group ki sabse iconic jodi 🏆",
  "Destiny ne ye pairing ki hai 🎯",
  "Inko dekh ke couple goals samajh aata hai ✨",
  "Bollywood ko inki kahani pe movie banana chahiye 🎥",
  "Inke beech wali energy toh viral honi chahiye 📱",
];

const TAGLINES_EN = [
  "A match made in heaven! 🤲",
  "When these two are together, the world burns 🔥",
  "Their chemistry is off the charts 📈",
  "These two were literally made for each other 💑",
  "Even Cupid is impressed with this pairing 🏹",
  "Today belongs to them, everyone else is just watching 🎭",
  "Together they're unstoppable 💣",
  "Love is in the air... and these two are proof 💨❤️",
  "Their vibe is unmatched 🎵",
  "Group's hottest couple award goes to them 🏅",
  "Put them in a frame and it's a hit movie 🎬",
  "Made for each other — no cap 🧢",
  "Anyone between them is the third wheel 🛞",
  "Chemistry so strong even science approves 🧪",
  "Today is theirs, tomorrow will be too 👑",
  "The group's most iconic duo 🏆",
  "Destiny handpicked this pairing 🎯",
  "Couple goals personified ✨",
  "Bollywood should make a movie about them 🎥",
  "Their energy together should go viral 📱",
];

async function getActiveChatMembers(chatId: number, days: number = 7) {
  try {
    const rows = await sql`
      SELECT cm.user_id, cm.first_name, cm.username, COUNT(*)::integer AS msg_count
      FROM chat_messages cm
      WHERE cm.group_id = ${chatId}
        AND cm.user_id IS NOT NULL
        AND cm.user_id > 0
        AND cm.is_from_bot = FALSE
        AND cm.sent_at >= NOW() - MAKE_INTERVAL(days => ${days})
      GROUP BY cm.user_id, cm.first_name, cm.username
      ORDER BY msg_count DESC
    `;

    const memberMap = new Map<number, { userId: number; name: string; username?: string; msgCount: number }>();
    for (const r of rows) {
      const uid = Number(r.user_id);
      if (!uid || uid <= 0 || uid === 777000 || uid === 1087968824 || uid === BOT_ID) continue;
      if (!memberMap.has(uid)) {
        memberMap.set(uid, {
          userId: uid,
          name: r.first_name || r.username || "Member",
          username: r.username || undefined,
          msgCount: r.msg_count || 1,
        });
      }
    }
    return Array.from(memberMap.values());
  } catch (err) {
    console.error("[Couple] getActiveChatMembers error:", err);
    return [];
  }
}

function weightedRandomPair(members: { userId: number; name: string; username?: string; msgCount: number }[]): [typeof members[0], typeof members[0]] {
  const totalWeight = members.reduce((sum, m) => sum + Math.sqrt(m.msgCount), 0);

  function pickOne(exclude?: number): typeof members[0] {
    const pool = exclude ? members.filter(m => m.userId !== exclude) : members;
    const poolWeight = pool.reduce((sum, m) => sum + Math.sqrt(m.msgCount), 0);
    let rand = Math.random() * poolWeight;
    for (const m of pool) {
      rand -= Math.sqrt(m.msgCount);
      if (rand <= 0) return m;
    }
    return pool[pool.length - 1];
  }

  const first = pickOne();
  const second = pickOne(first.userId);
  return [first, second];
}

function buildCoupleCard(
  d1: string,
  d2: string,
  matchScore: number,
  tagline: string,
  timerStr: string,
  isNew: boolean
): string {
  const title = getMatchTitle(matchScore);
  const loveMeter = getLoveMeter(matchScore);
  const heart = matchScore >= 90 ? "💞" : matchScore >= 80 ? "💗" : "💕";

  return (
    `${title}\n` +
    `╔══════════════════════╗\n` +
    `║\n` +
    `║  👤 ${d1}\n` +
    `║        ${heart}\n` +
    `║  👤 ${d2}\n` +
    `║\n` +
    `╚══════════════════════╝\n\n` +
    `📊 <b>Love Score:</b> ${matchScore}%\n` +
    `${loveMeter}\n\n` +
    `💬 <i>${tagline}</i>\n\n` +
    `${timerStr}`
  );
}

// ═══════════════════════════════════════
//  AUTO-SEND COUPLE (9 PM trigger)
// ═══════════════════════════════════════
export async function checkAndSendDailyCouple(ctx: Context) {
  if (!ctx.chat || ctx.chat.type === "private") return;

  const chatId = ctx.chat.id;
  const lang = await getLangForContext(ctx);
  const hour = new Date().getHours();
  if (hour < 21 || hour > 23) return;

  const existing = await getCurrentCouple(chatId);
  if (existing) return;

  let members = await getActiveChatMembers(chatId, 7);
  if (members.length < 2) {
    members = await getActiveChatMembers(chatId, 30);
  }
  if (members.length < 2) return;

  const [p1, p2] = weightedRandomPair(members);
  const u1 = { userId: p1.userId, name: p1.name, username: p1.username };
  const u2 = { userId: p2.userId, name: p2.name, username: p2.username };

  await saveCouple(chatId, u1, u2);

  const d1 = u1.username ? `@${u1.username}` : `<a href="tg://user?id=${u1.userId}">${escapeHTML(u1.name)}</a>`;
  const d2 = u2.username ? `@${u2.username}` : `<a href="tg://user?id=${u2.userId}">${escapeHTML(u2.name)}</a>`;
  const matchScore = (seededHash(u1.userId, u2.userId, chatId) % 31) + 70;

  const taglines = lang === "en" ? TAGLINES_EN : TAGLINES_HI;
  const tagline = pickRandom(taglines);

  const fresh = await getCurrentCouple(chatId);
  const timerStr = fresh ? formatTimer(fresh.remainingMs) : "⏳ Next reset in 20h";

  const card = buildCoupleCard(d1, d2, matchScore, tagline, timerStr, true);

  try {
    await ctx.api.sendMessage(chatId, card, { parse_mode: "HTML" });
  } catch {}
}

// ═══════════════════════════════════════
//  /couple — Show current or pick new from ACTIVE group members only
// ═══════════════════════════════════════
export async function coupleHandler(ctx: Context) {
  const lang = await getLangForContext(ctx);

  if (ctx.chat?.type === "private") {
    await ctx.reply(
      lang === "en"
        ? "💑 `/couple` command only works in Telegram Groups!"
        : "💑 `/couple` command sirf Telegram Groups mein kaam karta hai!"
    );
    return;
  }

  const chatId = ctx.chat!.id;

  const existing = await getCurrentCouple(chatId);
  if (existing) {
    const d1 = `<a href="tg://user?id=${existing.user1Id}">${escapeHTML(existing.user1Name)}</a>`;
    const d2 = `<a href="tg://user?id=${existing.user2Id}">${escapeHTML(existing.user2Name)}</a>`;
    const matchScore = (seededHash(existing.user1Id, existing.user2Id, chatId) % 31) + 70;

    const taglines = lang === "en" ? TAGLINES_EN : TAGLINES_HI;
    const tagline = pickRandom(taglines);
    const timerStr = formatTimer(existing.remainingMs);

    const card = buildCoupleCard(d1, d2, matchScore, tagline, timerStr, false);
    await ctx.reply(card, { parse_mode: "HTML" });
    return;
  }

  let members = await getActiveChatMembers(chatId, 7);
  if (members.length < 2) {
    members = await getActiveChatMembers(chatId, 30);
  }

  const senderId = ctx.from!.id;
  const senderName = ctx.from!.first_name || ctx.from!.username || "Member";
  if (!members.some((m) => m.userId === senderId) && senderId !== BOT_ID) {
    members.push({ userId: senderId, name: senderName, username: ctx.from?.username, msgCount: 1 });
  }

  if (members.length < 2) {
    try {
      const admins = await ctx.api.getChatAdministrators(chatId);
      for (const a of admins) {
        if (!a.user.is_bot && a.user.id !== BOT_ID && !members.some((m) => m.userId === a.user.id)) {
          members.push({
            userId: a.user.id,
            name: a.user.first_name || a.user.username || "Admin",
            username: a.user.username,
            msgCount: 1,
          });
        }
      }
    } catch {}
  }

  if (members.length < 2) {
    await ctx.reply(
      lang === "en"
        ? "⚠️ Need at least 2 active members! Send some messages in chat first!"
        : "⚠️ Kam se kam 2 active members chahiye! Pehle group mein thoda chat karo!"
    );
    return;
  }

  const [p1, p2] = weightedRandomPair(members);
  const u1 = { userId: p1.userId, name: p1.name, username: p1.username };
  const u2 = { userId: p2.userId, name: p2.name, username: p2.username };

  await saveCouple(chatId, u1, u2);

  const d1 = u1.username ? `@${u1.username}` : `<a href="tg://user?id=${u1.userId}">${escapeHTML(u1.name)}</a>`;
  const d2 = u2.username ? `@${u2.username}` : `<a href="tg://user?id=${u2.userId}">${escapeHTML(u2.name)}</a>`;
  const matchScore = (seededHash(u1.userId, u2.userId, chatId) % 31) + 70;

  const taglines = lang === "en" ? TAGLINES_EN : TAGLINES_HI;
  const tagline = pickRandom(taglines);

  const fresh = await getCurrentCouple(chatId);
  const timerStr = fresh ? formatTimer(fresh.remainingMs) : "⏳ Next reset in 20h";

  const card = buildCoupleCard(d1, d2, matchScore, tagline, timerStr, true);
  await ctx.reply(card, { parse_mode: "HTML" });
}
