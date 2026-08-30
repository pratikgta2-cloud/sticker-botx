import { Context } from "grammy";
import { getChatMembers } from "../db/index.js";
import { getLangForContext } from "../utils/i18n.js";

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export async function mkkHandler(ctx: Context) {
  const lang = await getLangForContext(ctx);

  if (ctx.chat?.type === "private") {
    await ctx.reply(
      lang === "en"
        ? "MKK command only works in groups!"
        : "MKK command sirf groups mein kaam karta hai!"
    );
    return;
  }

  const chatId = ctx.chat!.id;
  const senderId = ctx.from!.id;

  const allMembers = await getChatMembers(chatId).catch(() => []);
  let others = allMembers.filter((m) => m.userId !== senderId);

  const defaultFallbacks = [
    { userId: 0, name: "Paw Paw Bot 🐱", username: "PawPawKitten_bot" },
    { userId: 0, name: "Group Admin 🛡️", username: undefined },
    { userId: 0, name: "Secret Admirer 💖", username: undefined },
  ];

  for (const fallback of defaultFallbacks) {
    if (others.length < 3) {
      others.push(fallback);
    }
  }

  const picked = shuffle(others).slice(0, 3);
  const roles = shuffle(["💍 Marry", "😘 Kiss", "🔪 Kill"]);

  const lines = picked.map((u, i) => {
    const display = u.username ? `@${u.username}` : u.name;
    return `${roles[i]}: ${display}`;
  });

  const footer = lang === "en" ? "Your turn! Who gets what? 😈" : "Aapki baari! Batao kisko kya doge? 😈";

  const msg =
    `Marry Kiss Kill 🎯\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `${lines[0]}\n` +
    `${lines[1]}\n` +
    `${lines[2]}\n\n` +
    `${footer}\n` +
    `━━━━━━━━━━━━━━━━━━━━━`;

  await ctx.reply(msg);
}
