import { Context } from "grammy";
import { getChatMembers, getCurrentCouple, saveCouple } from "../db/index.js";
import { getLangForContext } from "../utils/i18n.js";

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function formatTimer(remainingMs: number): string {
  const hours = Math.floor(remainingMs / (1000 * 60 * 60));
  const minutes = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60));
  return `⏱️ Next reset in ${hours}h ${minutes}m`;
}

function escapeHTML(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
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

  let allMembers = await getChatMembers(chatId).catch(() => []);
  allMembers = allMembers.filter((m) => m.userId > 0 && m.userId !== 8758582365);

  if (allMembers.length < 2) return;

  const shuffled = [...allMembers].sort(() => Math.random() - 0.5);
  const couple = shuffled.slice(0, 2);
  const u1 = { userId: couple[0].userId, name: couple[0].name, username: couple[0].username };
  const u2 = { userId: couple[1].userId, name: couple[1].name, username: couple[1].username };

  await saveCouple(chatId, u1, u2);

  const d1 = u1.username ? `@${u1.username}` : `<a href="tg://user?id=${u1.userId}">${escapeHTML(u1.name)}</a>`;
  const d2 = u2.username ? `@${u2.username}` : `<a href="tg://user?id=${u2.userId}">${escapeHTML(u2.name)}</a>`;
  const matchScore = ((u1.userId + u2.userId) % 35) + 65;

  const msgsHi = [
    `🏆 <b>Best Couple of the Day</b> 🏆\n━━━━━━━━━━━━━━━━━━━━━\n\n🥇 ${d1}\n❤️ ${d2}\n\n🔥 <b>Love Match:</b> ${matchScore}%\nAaj ka din inka hai! 💑`,
    `💑 <b>Couple of the Day</b> 💑\n━━━━━━━━━━━━━━━━━━━━━\n\n${d1} ❤️ ${d2}\n\n🔥 <b>Love Match:</b> ${matchScore}%\nLog kehte hain ye jodi nahi banegi... hum kehte hain banegi! 🔥`,
    `👑 <b>Royal Couple</b> 👑\n━━━━━━━━━━━━━━━━━━━━━\n\n${d1} x ${d2}\n\n🔥 <b>Love Match:</b> ${matchScore}%\nAaj ka award jaata hai in dono ko! 🎉`,
  ];

  const msgsEn = [
    `🏆 <b>Best Couple of the Day</b> 🏆\n━━━━━━━━━━━━━━━━━━━━━\n\n🥇 ${d1}\n❤️ ${d2}\n\n🔥 <b>Love Match:</b> ${matchScore}%\nToday belongs to this iconic pair! 💑`,
    `💑 <b>Couple of the Day</b> 💑\n━━━━━━━━━━━━━━━━━━━━━\n\n${d1} ❤️ ${d2}\n\n🔥 <b>Love Match:</b> ${matchScore}%\nThey doubted this bond... but true love prevails! 🔥`,
    `👑 <b>Royal Couple</b> 👑\n━━━━━━━━━━━━━━━━━━━━━\n\n${d1} x ${d2}\n\n🔥 <b>Love Match:</b> ${matchScore}%\nToday's crown officially belongs to them! 🎉`,
  ];

  const msgs = lang === "en" ? msgsEn : msgsHi;

  try {
    const fresh = await getCurrentCouple(chatId);
    const timer = fresh ? formatTimer(fresh.remainingMs) : "";
    await ctx.api.sendMessage(chatId, `${pickRandom(msgs)}\n\n${timer}`, { parse_mode: "HTML" });
  } catch {}
}

// ═══════════════════════════════════════
//  /couple — Show current or pick new from real group members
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

  // Check if there's already a valid couple within 24-hour window
  const existing = await getCurrentCouple(chatId);
  if (existing) {
    const d1 = `<a href="tg://user?id=${existing.user1Id}">${escapeHTML(existing.user1Name)}</a>`;
    const d2 = `<a href="tg://user?id=${existing.user2Id}">${escapeHTML(existing.user2Name)}</a>`;
    const matchScore = ((existing.user1Id + existing.user2Id) % 35) + 65;

    const sub = lang === "en" ? "✨ Today's official group couple! 💑" : "✨ Aaj ka official group couple ye hain! 💑";

    const msg =
      `🏆 <b>COUPLE OF THE DAY</b> 🏆\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `${d1} ❤️ ${d2}\n\n` +
      `🔥 <b>Love Match:</b> ${matchScore}% (Perfect Duo)\n` +
      `${sub}\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      formatTimer(existing.remainingMs);
    await ctx.reply(msg, { parse_mode: "HTML" });
    return;
  }

  // Pick new couple strictly from real group members
  let allMembers = await getChatMembers(chatId).catch(() => []);
  allMembers = allMembers.filter((m) => m.userId > 0 && m.userId !== 8758582365);

  const senderId = ctx.from!.id;
  const senderName = ctx.from!.first_name || ctx.from!.username || "Member";
  if (!allMembers.some((m) => m.userId === senderId) && senderId !== 8758582365) {
    allMembers.push({ userId: senderId, name: senderName, username: ctx.from?.username });
  }

  if (allMembers.length < 2) {
    try {
      const admins = await ctx.api.getChatAdministrators(chatId);
      for (const a of admins) {
        if (!a.user.is_bot && a.user.id !== 8758582365 && !allMembers.some((m) => m.userId === a.user.id)) {
          allMembers.push({
            userId: a.user.id,
            name: a.user.first_name || a.user.username || "Admin",
            username: a.user.username,
          });
        }
      }
    } catch {}
  }

  if (allMembers.length < 2) {
    await ctx.reply(
      lang === "en"
        ? "⚠️ Need at least 2 real members in the group to pick a couple! Send a few messages in chat first!"
        : "⚠️ Group me kam se kam 2 real members hone chahiye couple banane ke liye! Group chat me thoda message karein!"
    );
    return;
  }

  const shuffled = [...allMembers].sort(() => Math.random() - 0.5);
  const u1 = { userId: shuffled[0].userId, name: shuffled[0].name, username: shuffled[0].username };
  const u2 = { userId: shuffled[1].userId, name: shuffled[1].name, username: shuffled[1].username };

  await saveCouple(chatId, u1, u2);

  const d1 = u1.username ? `@${u1.username}` : `<a href="tg://user?id=${u1.userId}">${escapeHTML(u1.name)}</a>`;
  const d2 = u2.username ? `@${u2.username}` : `<a href="tg://user?id=${u2.userId}">${escapeHTML(u2.name)}</a>`;
  const matchScore = ((u1.userId + u2.userId) % 35) + 65;

  const fresh = await getCurrentCouple(chatId);
  const timer = fresh ? formatTimer(fresh.remainingMs) : "⏱️ Next reset in 24h 0m";
  const sub = lang === "en" ? "✨ Destined match made in heaven! 💑" : "✨ Rab ne bana di jodi! 💑";

  const msg =
    `🏆 <b>COUPLE OF THE DAY</b> 🏆\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `${d1} ❤️ ${d2}\n\n` +
    `🔥 <b>Love Match:</b> ${matchScore}% (Destined Pair)\n` +
    `${sub}\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    timer;

  await ctx.reply(msg, { parse_mode: "HTML" });
}

