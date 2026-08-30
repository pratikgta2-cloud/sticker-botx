import { Context } from "grammy";
import { getChatMembers } from "../db/index.js";
import { getLangForContext } from "../utils/i18n.js";

const captionsHi = [
  "Aaj ka crush hai",
  "Dil ki dhadkan hai",
  "Aaj ka pyaar hai",
  "Dil mein basa hai",
  "Nazron se nazre mili",
  "Aaj ka dil garden garden hai",
  "Kiska dil dhadak raha hai",
  "Aaj ka secret admirer hai",
];

const captionsEn = [
  "Today's crush is",
  "Heartthrob of the day",
  "Today's sweetheart is",
  "Living rent-free in hearts",
  "Eyes met across the chat",
  "Making hearts flutter",
  "Secret admirer of the day",
];

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export async function crushHandler(ctx: Context) {
  const lang = await getLangForContext(ctx);

  if (ctx.chat?.type === "private") {
    await ctx.reply(
      lang === "en"
        ? "Crush command only works in groups!"
        : "Crush command sirf groups mein kaam karta hai!"
    );
    return;
  }

  const chatId = ctx.chat!.id;
  const senderId = ctx.from!.id;

  const allMembers = await getChatMembers(chatId).catch(() => []);
  let others = allMembers.filter((m) => m.userId !== senderId);

  if (others.length === 0) {
    others = [
      { userId: 0, name: "Paw Paw Bot 🐱", username: "PawPawKitten_bot" },
      { userId: 0, name: "Secret Admirer 💖", username: undefined },
    ];
  }

  const target = pickRandom(others);
  const caption = pickRandom(lang === "en" ? captionsEn : captionsHi);
  const display = target.username ? `@${target.username}` : target.name;
  const heart = pickRandom(["❤️", "💕", "💘", "💗", "💖"]);

  const footer = lang === "en" ? `Today belongs to ${display}!` : `Aaj ka din hai ${display} ka!`;

  const msg =
    `${heart} ${caption}: ${display} ${heart}\n\n` +
    `${footer}\n` +
    `━━━━━━━━━━━━━━━━━━━━━`;

  const replyToId = ctx.message?.reply_to_message?.message_id;
  await ctx.reply(msg, { reply_to_message_id: replyToId });
}
