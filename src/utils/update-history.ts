import { InlineKeyboard } from "grammy";

export interface UpdateEntry {
  date: string;
  title: string;
  description: string;
}

const UPDATE_HISTORY: UpdateEntry[] = [
  {
    date: "July 24, 2026 — 14:00 UTC",
    title: "Mistral AI Vision & NSFW Shield 🔞",
    description:
      "👁️ Mistral AI Vision (Pixtral) + 🔞 Strict Private Parts Detection + 🔒 2-letter Word Masking (br***, pe***, va***) + ⚡ Anti-Duplicate Lock & User Mentions",
  },
  {
    date: "July 23, 2026 — 18:00 UTC",
    title: "Group Wrapped & Leaderboard 📊",
    description:
      "🎁 /wrap Spotify-style Group Wrapped Cards + 📊 /leaderboard & /mycount Daily Ranking + 💑 /couple Match of the Day",
  },
  {
    date: "July 22, 2026 — 12:00 UTC",
    title: "AI Memory Engine & Anti-Nuke 🛡️",
    description:
      "🧠 AI Group Memory Engine (/chatmode, /genremode) + 🛡️ Anti-Flood, Anti-Link & Scam Guard",
  },
  {
    date: "July 19, 2026 — 14:30 UTC",
    title: "/qs + /kang Revamp",
    description:
      "🎨 /qs + 📎 /kang revamp + 🐛 bug fixes",
  },
  {
    date: "July 18, 2026 — 11:00 UTC",
    title: "AI Image Enhancements",
    description:
      "🧠 AI Memory + 🎨 500 Styles + 🤖 Chatmode 2.0",
  },
  {
    date: "July 17, 2026 — 09:00 UTC",
    title: "Initial Bot Launch",
    description:
      "🚀 Bot launch — 30+ commands (AI Image, Stickers, Meme, Chat, Fun & more)",
  },
];

export function getAllUpdates(): UpdateEntry[] {
  return UPDATE_HISTORY;
}

export function getUpdatePage(index: number): { text: string; keyboard: InlineKeyboard } {
  const total = UPDATE_HISTORY.length;
  const clamped = Math.max(0, Math.min(index, total - 1));
  const entry = UPDATE_HISTORY[clamped];

  const text =
    `🔄 **UPDATE ${clamped + 1}/${total}**\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `📅 ${entry.date}\n` +
    `🔖 ${entry.title}\n` +
    `${entry.description}`;

  const kb = new InlineKeyboard();

  if (clamped > 0) {
    kb.text("◀️", `upd:${clamped - 1}`);
  }

  if (clamped < total - 1) {
    if (clamped > 0) kb.text("│");
    kb.text("▶️", `upd:${clamped + 1}`);
  }

  kb.row().text("🏠 Menu", "menu:back");

  return { text, keyboard: kb };
}
