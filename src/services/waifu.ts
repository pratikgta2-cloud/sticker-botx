export const REACTION_CATEGORIES = [
  "hug",
  "pat",
  "kiss",
  "cuddle",
  "handhold",
  "feed",
  "tickle",
  "poke",
  "bite",
  "wink",
  "smug",
  "pout",
  "smile",
  "wave",
  "dance",
  "laugh",
  "highfive",
  "cheers",
  "slap",
  "bonk",
  "punch",
  "yeet",
  "stare",
  "blush",
  "cry",
  "sleep",
  "think",
  "shrug",
  "nom",
  "run",
] as const;

export type ReactionCategory = typeof REACTION_CATEGORIES[number];

export interface ReactionMetadata {
  emoji: string;
  verb: string;
  action: string;
  category: "Affection" | "Playful" | "Social" | "Action" | "Mood";
}

export const REACTION_TITLES: Record<ReactionCategory, ReactionMetadata> = {
  hug: { emoji: "🤗", verb: "hugs", action: "gives a warm, affectionate hug to", category: "Affection" },
  pat: { emoji: "💆", verb: "pats", action: "gently headpats", category: "Affection" },
  kiss: { emoji: "💋", verb: "kisses", action: "gives a sweet, tender kiss to", category: "Affection" },
  cuddle: { emoji: "🥰", verb: "cuddles", action: "cuddles closely with", category: "Affection" },
  handhold: { emoji: "🤝", verb: "holds hands with", action: "tenderly holds hands with", category: "Affection" },
  feed: { emoji: "🍰", verb: "feeds", action: "feeds delicious treats to", category: "Affection" },

  tickle: { emoji: "🪶", verb: "tickles", action: "tickles playfully", category: "Playful" },
  poke: { emoji: "👉", verb: "pokes", action: "curiously pokes", category: "Playful" },
  bite: { emoji: "🦷", verb: "bites", action: "playfully nibbles on", category: "Playful" },
  wink: { emoji: "😉", verb: "winks at", action: "playfully winks at", category: "Playful" },
  smug: { emoji: "😏", verb: "smugs at", action: "flashes a cheeky smug grin at", category: "Playful" },
  pout: { emoji: "🥺", verb: "pouts at", action: "pouts adorably at", category: "Playful" },

  smile: { emoji: "😊", verb: "smiles at", action: "beams a radiant smile at", category: "Social" },
  wave: { emoji: "👋", verb: "waves at", action: "happily waves at", category: "Social" },
  dance: { emoji: "💃", verb: "dances with", action: "joyfully dances alongside", category: "Social" },
  laugh: { emoji: "😂", verb: "laughs with", action: "laughs wholeheartedly with", category: "Social" },
  highfive: { emoji: "✋", verb: "high-fives", action: "enthusiastically high-fives", category: "Social" },
  cheers: { emoji: "🥂", verb: "cheers with", action: "clinks glasses and cheers with", category: "Social" },

  slap: { emoji: "👋", verb: "slaps", action: "delivers a dramatic anime slap to", category: "Action" },
  bonk: { emoji: "🔨", verb: "bonks", action: "bonks with a squeaky hammer on", category: "Action" },
  punch: { emoji: "👊", verb: "punches", action: "lands a cinematic anime punch on", category: "Action" },
  yeet: { emoji: "🚀", verb: "yeets", action: "yeets into the stratosphere", category: "Action" },
  stare: { emoji: "👀", verb: "stares at", action: "stares intensely at", category: "Action" },

  blush: { emoji: "😳", verb: "blushes at", action: "turns crimson red and blushes at", category: "Mood" },
  cry: { emoji: "😭", verb: "cries before", action: "bursts into dramatic tears before", category: "Mood" },
  sleep: { emoji: "💤", verb: "sleeps beside", action: "falls asleep peacefully beside", category: "Mood" },
  think: { emoji: "🤔", verb: "thinks about", action: "ponders deeply with", category: "Mood" },
  shrug: { emoji: "🤷", verb: "shrugs at", action: "gives a casual anime shrug to", category: "Mood" },
  nom: { emoji: "🍙", verb: "noms with", action: "munches and noms snacks with", category: "Mood" },
  run: { emoji: "🏃", verb: "runs away from", action: "sprints away dramatically from", category: "Action" },
};

// In-memory reaction prefetch pool for 0ms instant replies
const reactionPool = new Map<string, Array<{ url: string; animeName?: string }>>();

/**
 * Multi-source Anime Reaction Fetcher
 * Races nekos.best, otakugifs.xyz, and purrbot.site simultaneously for lightning speed (<200ms)
 * Uses in-memory prefetch pool for instant zero-latency responses
 */
export async function fetchWaifuReaction(
  rawCategory: string
): Promise<{ url: string; animeName?: string } | null> {
  const cat = (REACTION_CATEGORIES.includes(rawCategory as any)
    ? rawCategory
    : "hug") as ReactionCategory;

  // 1. Check prefetch pool for instant 0ms response
  const pool = reactionPool.get(cat);
  if (pool && pool.length > 0) {
    const item = pool.pop()!;
    // Replenish in background
    setTimeout(() => {
      fetchWaifuReactionFromSources(cat).then((res) => {
        if (res) {
          const p = reactionPool.get(cat) || [];
          p.push(res);
          reactionPool.set(cat, p);
        }
      }).catch(() => {});
    }, 10);
    return item;
  }

  // 2. Race providers in parallel
  const result = await fetchWaifuReactionFromSources(cat);
  return result;
}

async function fetchWaifuReactionFromSources(cat: ReactionCategory): Promise<{ url: string; animeName?: string } | null> {
  const providers = [
    // Source 1: nekos.best
    async () => {
      const res = await fetch(`https://nekos.best/api/v2/${cat}`, {
        signal: AbortSignal.timeout(3500),
      });
      if (!res.ok) throw new Error("NEKOS_FAIL");
      const data = (await res.json()) as any;
      const first = data.results?.[0];
      if (first?.url) return { url: first.url, animeName: first.anime_name || undefined };
      throw new Error("NO_URL");
    },
    // Source 2: OtakuGIFs
    async () => {
      const res = await fetch(`https://api.otakugifs.xyz/gif?reaction=${cat}`, {
        signal: AbortSignal.timeout(3500),
      });
      if (!res.ok) throw new Error("OTAKU_FAIL");
      const data = (await res.json()) as any;
      if (data.url) return { url: data.url };
      throw new Error("NO_URL");
    },
    // Source 3: PurrBot
    async () => {
      const res = await fetch(`https://purrbot.site/api/img/sfw/${cat}/gif`, {
        signal: AbortSignal.timeout(3500),
      });
      if (!res.ok) throw new Error("PURR_FAIL");
      const data = (await res.json()) as any;
      if (data.link) return { url: data.link };
      throw new Error("NO_URL");
    },
  ];

  try {
    const winner = await Promise.any(providers.map((p) => p()));
    if (winner?.url) return winner;
  } catch {
    // If race failed, try single nekos.best fallback
    try {
      const fallbackRes = await fetch(`https://nekos.best/api/v2/${cat}`, {
        signal: AbortSignal.timeout(4000),
      });
      if (fallbackRes.ok) {
        const data = (await fallbackRes.json()) as any;
        const first = data.results?.[0];
        if (first?.url) return { url: first.url, animeName: first.anime_name || undefined };
      }
    } catch {}
  }

  return null;
}

/**
 * Fetch random high-resolution waifu anime artwork
 */
export async function fetchRandomWaifuArtwork(): Promise<{
  url: string;
  artist?: string;
  source?: string;
} | null> {
  const sources = [
    // Source 1: nekos.best waifu
    async () => {
      try {
        const res = await fetch("https://nekos.best/api/v2/waifu", {
          signal: AbortSignal.timeout(6000),
        });
        if (res.ok) {
          const data = (await res.json()) as any;
          const first = data.results?.[0];
          if (first?.url) {
            return {
              url: first.url,
              artist: first.artist_name || undefined,
              source: "nekos.best",
            };
          }
        }
      } catch {}
      return null;
    },
    // Source 2: waifu.im
    async () => {
      try {
        const res = await fetch("https://api.waifu.im/search?is_nsfw=false", {
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          },
          signal: AbortSignal.timeout(6000),
        });
        if (res.ok) {
          const data = (await res.json()) as any;
          const first = data.images?.[0];
          if (first?.url) {
            return {
              url: first.url,
              artist: first.artist?.name || undefined,
              source: "waifu.im",
            };
          }
        }
      } catch {}
      return null;
    },
  ];

  const shuffled = [...sources].sort(() => Math.random() - 0.5);
  for (const fetcher of shuffled) {
    const res = await fetcher();
    if (res?.url) return res;
  }

  return null;
}
