export const BANNED_WORDS: string[] = [
  // ── Hindi core gaalis ────────────────────────────────────────
  "madarchod", "madarchood", "madarc hod", "m a d a r c h o d",
  "behenchod", "behenc hod", "bc", "b.c",
  "chutiya", "chutiye", "chutiye", "chut",
  "bhosdike", "bhosdika", "bhosdi",
  "gandu", "gaandu", "gand",
  "harami", "haraami",
  "randi", "raandi",
  "kamina", "kamine",
  "kutiya", "kutti",
  "sala", "saala", "saali",
  "laude", "lund", "lavde", "lavda", "loda",

  // ── Common Hinglish shorthand ─────────────────────────────────
  "maa ki", "maa ka", "maa ke",
  "teri maa", "teri behen", "tera baap",
  "bhad me jao", "bhad mein jao",
  "chut ke dhakkan",
  "gaand marao", "gaand mara",
  "bhen ke lode", "bhen ke laude",

  // ── Leetspeak / spacing variants ─────────────────────────────
  "ch0tiya", "chut1ya", "chut!ya",
  "m@darchod", "b3henchod",
  "g4ndu", "l@ude", "lund0",
  "r@ndi", "rand1",

  // ── English abusive words ─────────────────────────────────────
  "fuck", "f*ck", "f**k", "fvck", "fuk", "fuq",
  "shit", "sh1t", "sh!t",
  "bitch", "b1tch", "b!tch",
  "bastard", "asshole", "ass hole",
  "cunt", "c*nt",
  "motherfucker", "mf",
  "dick", "d!ck", "d1ck",
  "pussy", "p*ssy",
  "whore", "slut",
  "nigga", "nigger",
  "rape", "raping",

  // ── Sexual slang (vulgar) ─────────────────────────────────────
  "sex karte", "chodna", "chod", "chodke", "choda",
  "boobs", "boob", "b00b",
  "penis", "vagina",
  "nange", "nangi",
];

export const BANNED_PHRASES: string[] = [
  // AI-reveal phrases the bot should never say
  "I am an AI",
  "As an AI",
  "I'm a language model",
  "I am a language model",
  "I cannot help",
  "I'm sorry, but as",
  "main ek AI hoon",
  "main ek bot hoon",
  "haan main bot hoon",
  "I am a bot",
  "I'm just a bot",
  "as an AI assistant",
  "main AI hoon",
  "mujhe ek bot ki tarah",
];

const SEVERITY_MAP: Record<string, "mild" | "strong"> = {};

// Mark sexual/core gaalis as strong, rest as mild
const STRONG_WORDS = new Set([
  "madarchod", "behenchod", "chutiya", "bhosdike", "randi",
  "fuck", "cunt", "motherfucker", "nigga", "nigger", "rape",
  "chodna", "chod", "choda",
]);

for (const w of BANNED_WORDS) {
  SEVERITY_MAP[w.toLowerCase()] = STRONG_WORDS.has(w.toLowerCase()) ? "strong" : "mild";
}

export function getBannedWordSeverity(word: string): "mild" | "strong" | null {
  return SEVERITY_MAP[word.toLowerCase()] || null;
}
