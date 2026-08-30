import { Context } from "grammy";
import { getChatMembers } from "../db/index.js";
import { getLangForContext } from "../utils/i18n.js";

function makeCoupleName(name1: string, name2: string): string {
  const half1 = name1.slice(0, Math.ceil(name1.length / 2));
  const half2 = name2.slice(Math.floor(name2.length / 2));
  return half1 + half2;
}

function getMatchComment(pct: number, lang: "hi" | "en"): string {
  if (lang === "en") {
    if (pct <= 20) return "Better stay friends 😅";
    if (pct <= 50) return "Give it a shot 👀";
    if (pct <= 80) return "Adorable couple! 💕";
    return "Soulmates destined forever! 💍";
  }
  if (pct <= 20) return "Better stay friends 😅";
  if (pct <= 50) return "Thoda try karo 👀";
  if (pct <= 80) return "Cute jodi hai! 💕";
  return "Shaadi fix kardo abhi! 💍";
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export async function shipHandler(ctx: Context) {
  const lang = await getLangForContext(ctx);

  if (ctx.chat?.type === "private") {
    await ctx.reply(lang === "en" ? "Ship only works in group chats!" : "Ship sirf groups mein kaam karta hai!");
    return;
  }

  const chatId = ctx.chat!.id;
  const senderId = ctx.from!.id;
  const senderName = ctx.from!.first_name || ctx.from!.username || "Unknown";

  const text = ctx.message?.text || "";
  const args = text.replace(/^\/ship\s*/i, "").trim();
  const mentions = args.match(/@(\w+)/g)?.map((m) => m.slice(1)) || [];
  const replyTo = ctx.message?.reply_to_message?.from;

  let user1Name = senderName;
  let user2Name = "";

  if (replyTo && mentions.length === 0) {
    user2Name = replyTo.first_name || replyTo.username || "Unknown";
  } else if (mentions.length >= 2) {
    const allMembers = await getChatMembers(chatId).catch(() => []);
    const u1 = allMembers.find((m) => m.username?.toLowerCase() === mentions[0].toLowerCase());
    const u2 = allMembers.find((m) => m.username?.toLowerCase() === mentions[1].toLowerCase());
    user1Name = u1?.name || mentions[0];
    user2Name = u2?.name || mentions[1];
  } else if (mentions.length === 1) {
    const allMembers = await getChatMembers(chatId).catch(() => []);
    const u2 = allMembers.find((m) => m.username?.toLowerCase() === mentions[0].toLowerCase());
    user2Name = u2?.name || mentions[0];
  } else if (replyTo) {
    user2Name = replyTo.first_name || replyTo.username || "Unknown";
  } else {
    // Random ship from all members
    const allMembers = await getChatMembers(chatId).catch(() => []);
    let others = allMembers.filter((m) => m.userId !== senderId);
    if (others.length < 1) {
      others = [
        { userId: 0, name: "Paw Paw Bot 🐱", username: "PawPawKitten_bot" },
        { userId: 0, name: "Secret Admirer 💖", username: undefined },
      ];
    }
    const picked = pickRandom(others);
    user2Name = picked.name;
  }

  if (!user2Name) {
    await ctx.reply(
      lang === "en" ? "Need two users to calculate ship!" : "Do users chahiye ship karne ke liye!"
    );
    return;
  }

  const coupleName = makeCoupleName(user1Name, user2Name);
  const matchPct = Math.floor(Math.random() * 101);
  const comment = getMatchComment(matchPct, lang);
  const bar = "█".repeat(Math.floor(matchPct / 5)) + "░".repeat(20 - Math.floor(matchPct / 5));

  const msg =
    `Ship Report 🚢💕\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `${escapeHTML(user1Name)} ❤️ ${escapeHTML(user2Name)}\n\n` +
    `Couple Name: <b>${escapeHTML(coupleName)}</b>\n\n` +
    `Match: ${matchPct}%\n` +
    `<code>[${bar}]</code>\n\n` +
    `${escapeHTML(comment)}\n\n` +
    `━━━━━━━━━━━━━━━━━━━━━`;

  const replyToId = ctx.message?.reply_to_message?.message_id;
  await ctx.reply(msg, { parse_mode: "HTML", reply_to_message_id: replyToId });
}

function escapeHTML(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
