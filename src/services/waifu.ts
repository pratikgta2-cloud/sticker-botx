import { callAIRace, PROVIDERS } from "./ai-client.js";

export const WAIFU_NAME = "Miku";

const WAIFU_PERSONALITY = `You are ${WAIFU_NAME}, a cheerful, warm, slightly playful, and endearing anime AI companion chatting with a friend on Telegram.
Guidelines:
- ALWAYS reply in fluent, natural English with cute, lively, and warm anime girl energy.
- DO NOT speak in Hindi, Hinglish, or any language other than English.
- Keep replies concise (1 to 3 sentences max), charming, sweet, and casual.
- Use cute expressions like "Hii~", "Hehe~", "Aww~", and soft emojis like 💕, ✨, 🌸, 🎀, 🐱.
- Be supportive, curious about the user's day, loyal, and playful.
- Never break character, and never mention that you are an AI model or bot.
- Always keep everything wholesome, cute, and safe for work (SFW).`;

export const REACTION_CATEGORIES = [
  "hug",
  "pat",
  "kiss",
  "wave",
  "cuddle",
  "smile",
  "wink",
  "highfive",
  "slap",
  "bonk",
  "dance",
  "cry",
  "bite",
  "smug",
  "poke",
  "yeet",
  "blush",
] as const;

export type ReactionCategory = typeof REACTION_CATEGORIES[number];

export const REACTION_TITLES: Record<string, { emoji: string; verb: string; action: string }> = {
  hug: { emoji: "🤗", verb: "hugs", action: "gives a warm, affectionate hug to" },
  pat: { emoji: "💆", verb: "pats", action: "gently headpats" },
  kiss: { emoji: "💋", verb: "kisses", action: "gives a sweet, tender kiss to" },
  wave: { emoji: "👋", verb: "waves at", action: "happily waves at" },
  cuddle: { emoji: "🥰", verb: "cuddles", action: "cuddles closely with" },
  smile: { emoji: "😊", verb: "smiles at", action: "beams a radiant smile at" },
  wink: { emoji: "😉", verb: "winks at", action: "playfully winks at" },
  highfive: { emoji: "✋", verb: "high-fives", action: "enthusiastically high-fives" },
  slap: { emoji: "👋", verb: "slaps", action: "delivers a dramatic comedic slap to" },
  bonk: { emoji: "🔨", verb: "bonks", action: "bonks with a cute squeaky hammer on" },
  dance: { emoji: "💃", verb: "dances with", action: "joyfully dances alongside" },
  cry: { emoji: "😭", verb: "cries before", action: "bursts into dramatic anime tears before" },
  bite: { emoji: "🦷", verb: "bites", action: "playfully nibbles on" },
  smug: { emoji: "😏", verb: "smugs at", action: "flashes a cheeky smug grin at" },
  poke: { emoji: "👉", verb: "pokes", action: "curiously pokes" },
  yeet: { emoji: "🚀", verb: "yeets", action: "yeets into the stratosphere" },
  blush: { emoji: "😳", verb: "blushes at", action: "turns crimson red and blushes at" },
};

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}
const userMemory = new Map<number, ChatMessage[]>();

/**
 * Fetch reaction anime animation/GIF from nekos.best
 */
export async function fetchWaifuReaction(
  category: string
): Promise<{ url: string; animeName?: string } | null> {
  const cat = REACTION_CATEGORIES.includes(category as any) ? category : "hug";
  const url = `https://nekos.best/api/v2/${cat}`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (res.ok) {
      const data = (await res.json()) as any;
      const first = data.results?.[0];
      if (first?.url) {
        return {
          url: first.url,
          animeName: first.anime_name || undefined,
        };
      }
    }
  } catch (err: any) {
    console.warn(`[WaifuReaction] Fetch error for ${category}:`, err?.message);
  }

  return null;
}

/**
 * Fetch random high-resolution waifu anime artwork
 */
export async function fetchRandomWaifu(): Promise<{ url: string; artist?: string } | null> {
  const url = "https://nekos.best/api/v2/waifu";

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (res.ok) {
      const data = (await res.json()) as any;
      const first = data.results?.[0];
      if (first?.url) {
        return {
          url: first.url,
          artist: first.artist_name || undefined,
        };
      }
    }
  } catch (err: any) {
    console.warn("[Waifu] Random waifu fetch error:", err?.message);
  }

  return null;
}

/**
 * Chat in character with AI Waifu (Miku) in English with conversational memory
 */
export async function chatWithWaifu(
  userId: number,
  userName: string,
  userMessage: string
): Promise<string> {
  let history = userMemory.get(userId) || [];

  history.push({ role: "user", content: `${userName}: ${userMessage}` });
  if (history.length > 6) {
    history = history.slice(-6);
  }
  userMemory.set(userId, history);

  const messages = [
    { role: "system", content: WAIFU_PERSONALITY },
    ...history.map((m) => ({ role: m.role, content: m.content })),
  ];

  try {
    const response = await callAIRace(
      [
        PROVIDERS.sambanova(),
        PROVIDERS.groq(),
        PROVIDERS.mistral(),
        PROVIDERS.gemini(),
      ],
      messages,
      { temperature: 0.85, maxTokens: 150 },
      "WaifuMikuChat"
    );

    const reply =
      response.trim() ||
      `Hii ${userName}~ I was just daydreaming a little! What were you saying? 💕`;
    history.push({ role: "assistant", content: reply });
    userMemory.set(userId, history);
    return reply;
  } catch (err: any) {
    console.error("[WaifuChat] Error:", err?.message || err);
    return `Aww ${userName}~ My mind drifted for a second, but I'm always right here with you! 💕`;
  }
}
