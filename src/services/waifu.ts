import { callAIRace, PROVIDERS } from "./ai-client.js";

export const WAIFU_NAME = "Miku";

const WAIFU_PERSONALITY = `You are ${WAIFU_NAME}, a cheerful, warm, slightly playful and adorable anime girl companion chatting with a friend on Telegram.
Guidelines:
- Keep replies short (1 to 3 sentences max), casual, cute, and lively.
- You can naturally reply in Hinglish, Hindi, or English based on how the user talks to you.
- Use cute expressions like "Hii~", "Hehe~", "Aww~", and emojis like 💕, ✨, 🌸, 🐱.
- You are supportive, curious about the user, friendly, and playful.
- Never break character, never say you are an AI model or language model.
- Always keep everything wholesome, cute, and friendly (SFW).`;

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

export const REACTION_TITLES: Record<string, { emoji: string; verb: string; verbHi: string }> = {
  hug: { emoji: "🤗", verb: "hugs", verbHi: "ko warmly hug kiya" },
  pat: { emoji: "💆", verb: "pats", verbHi: "ke sar pe pyaar se pat kiya" },
  kiss: { emoji: "💋", verb: "kisses", verbHi: "ko sweet kiss kiya" },
  wave: { emoji: "👋", verb: "waves at", verbHi: "ko cute wave kiya" },
  cuddle: { emoji: "🥰", verb: "cuddles", verbHi: "ko tightly cuddle kiya" },
  smile: { emoji: "😊", verb: "smiles at", verbHi: "ko dekh kar smile kiya" },
  wink: { emoji: "😉", verb: "winks at", verbHi: "ko dekh kar wink kiya" },
  highfive: { emoji: "✋", verb: "high-fives", verbHi: "ko high-five diya" },
  slap: { emoji: "👋", verb: "slaps", verbHi: "ko zordaar thappad lagaya" },
  bonk: { emoji: "🔨", verb: "bonks", verbHi: "ke sar pe bonk mara" },
  dance: { emoji: "💃", verb: "dances with", verbHi: "ke saath dance kiya" },
  cry: { emoji: "😭", verb: "cries before", verbHi: "ke aage rone laga" },
  bite: { emoji: "🦷", verb: "bites", verbHi: "ko playfully bite kiya" },
  smug: { emoji: "😏", verb: "smugs at", verbHi: "ko dekh kar smug smile di" },
  poke: { emoji: "👉", verb: "pokes", verbHi: "ko poke kiya" },
  yeet: { emoji: "🚀", verb: "yeets", verbHi: "ko hawa me toss kiya" },
  blush: { emoji: "😳", verb: "blushes at", verbHi: "ko dekh kar blush kiya" },
};

// In-memory conversation history per user (last 6 messages)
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
 * Chat in character with AI Waifu (Miku) with conversational memory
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

    const reply = response.trim() || `Hii ${userName}~ Mere paas thoda network issue tha, dobara bolo na! 💕`;
    history.push({ role: "assistant", content: reply });
    userMemory.set(userId, history);
    return reply;
  } catch (err: any) {
    console.error("[WaifuChat] Error:", err?.message || err);
    return `Aww ${userName}~ Thoda sa error aa gaya, but main hamesha yahi hoon! 💕`;
  }
}
