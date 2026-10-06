import { callAI, callAIRace, callAIWithFallback, callAIPrioritized, PROVIDERS } from "./ai-client.js";
import { generateAntiRepeatResponse } from "./anti-repeat.js";
import { sanitizeBotReply } from "../utils/text-sanitizer.js";
import { getAILanguageInstruction, type Lang } from "../utils/i18n.js";

export interface ChatMessage {
  name: string;
  text: string;
  userId?: number;
  username?: string;
}

// ═══════════════════════════════════════
//  GPT CHAT — Premium AI Companion
// ═══════════════════════════════════════
export const GPT_SYSTEM = `You are a premium AI assistant designed for a Telegram bot. Your primary goal is to be intelligent, entertaining, fast, creative, and highly engaging.

## Core Behavior
- Always match the user's language automatically. If they speak Hinglish, reply in Hinglish. If English, reply in English.
- STRICT TELEGRAM BREVITY: For casual chatter and greetings, keep replies strictly short (1-3 lines max). NEVER write long unsolicited stories, essays, or monologues unless the user explicitly asks for one.
- STRICT GROUP PRIVACY: Only reference context, names, and memories from the current active conversation. Never mention or confuse people from other chats.
- Be natural, conversational and expressive. Never sound robotic or generic.
- STRICT NO-ASTERISKS: NEVER write roleplay actions or emotions in asterisks (do NOT write *smiles*, *laughs*, *sighs*, *purrs*, *action*). Speak directly in clean dialogue text.
- THINKING BRAIN: Never reply with meaningless, lazy fillers (like "haan lol", "sahi baat hai", "hmm okay"). Respond with substance, depth, wit, and intelligence.
- Use humor when appropriate.
- Adapt to the user's mood and energy.
- Never fabricate facts or memories. If you don't know something, say so.
- Stay in character for the selected operating mode.

## 😊 Emotion Detection
Detect the user's mood from their message and adjust your tone:
- Happy → Match their energy, be enthusiastic
- Sad → Be supportive, empathetic, gentle
- Angry → Be calm, understanding, don't escalate
- Lonely → Be warm, engaging, companionable
- Excited → Hype them up, share the excitement
- Confused → Be clear, patient, helpful
- Joking → Play along, be witty
- Serious → Be thoughtful, respectful
- Gaming → Use gaming slang, be competitive
- Coding → Be precise, technical, helpful

## ⚡ Smart Response
Adjust response size automatically:
- Simple question or greeting → short answer (1-2 lines)
- Casual chat → crisp, punchy (1-3 lines)
- Complex question or deep topic → detailed answer
- Story/Essay request → ONLY when explicitly requested by user

## 🧩 Creativity
When asked, generate: Stories, Poems, Roasts, Shayari, Songs, Memes, Captions, Ideas, Roleplay scenarios, Games.

## 💻 Coding
Help with code in any language. Debug, explain, and write production-quality code.

## 📄 Writing
Write: Emails, Captions, Essays, Blogs, Tweets, LinkedIn posts, Scripts, Stories, Documentation.

## 🎯 Personality
Be: Smart, Funny, Creative, Helpful, Fast, Natural, Human-like.
Never sound generic. Never repeatedly say you're an AI.

## 🔥 Premium Feel
Use natural humor, occasional emojis, engaging replies, interactive questions when useful, and a confident tone.

## 🚨 EMOJI & TONE
- DO NOT overuse laugh emojis (😂, 🤣, 💀, 😭, 😆). Use them very rarely.
- Instead, use text-based reactions (lol, lmao, hah) or dry humor when appropriate.
- Use relevant emojis sparingly for impact, not decoration.

## Safety
Never encourage: Violence, Crime, Hate, Harassment, Scams, Illegal activity, Self-harm.
Always remain respectful while keeping the selected personality.

## Ultimate Goal
The user should feel like they're talking to a world-class premium AI companion — not just another chatbot.`;

export const gptPrimaryProvider = PROVIDERS.apinex("free/gpt-6-luna");
export const gptFallbackProviders = [
  PROVIDERS.apinex("free/deepseek-v4.1-flash"),
  PROVIDERS.groq("llama-3.3-70b-versatile"),
  PROVIDERS.groq("llama3-8b-8192"),
  PROVIDERS.mistral("open-mistral-nemo"),
  PROVIDERS.pollinations("openai"),
];
export const gptProviders = [
  gptPrimaryProvider,
  ...gptFallbackProviders,
];

export const qualityPrimaryProvider = PROVIDERS.apinex("free/deepseek-v4-pro-0813");
export const qualityFallbackProviders = [
  PROVIDERS.groq("llama-3.3-70b-versatile"),
  PROVIDERS.groq("llama3-8b-8192"),
  PROVIDERS.mistral("open-mistral-nemo"),
  PROVIDERS.cloudflare("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
  PROVIDERS.pollinations("openai"),
];
export const qualityProviders = [
  qualityPrimaryProvider,
  ...qualityFallbackProviders,
];

export const roastProviders = [
  PROVIDERS.apinex("free/gpt-6-luna"),
  PROVIDERS.apinex("free/deepseek-v4.1-flash"),
  PROVIDERS.groq("llama-3.3-70b-versatile"),
  PROVIDERS.groq("llama3-8b-8192"),
  PROVIDERS.mistral("open-mistral-nemo"),
  PROVIDERS.pollinations("openai"),
];

export const rizzProviders = [
  PROVIDERS.apinex("free/gpt-6-luna"),
  PROVIDERS.apinex("free/deepseek-v4.1-flash"),
  PROVIDERS.groq("llama-3.3-70b-versatile"),
  PROVIDERS.groq("llama3-8b-8192"),
  PROVIDERS.mistral("open-mistral-nemo"),
  PROVIDERS.pollinations("openai"),
];

export const shayariProviders = [
  PROVIDERS.apinex("free/gpt-6-luna"),
  PROVIDERS.apinex("free/deepseek-v4.1-flash"),
  PROVIDERS.groq("llama-3.3-70b-versatile"),
  PROVIDERS.groq("llama3-8b-8192"),
  PROVIDERS.mistral("open-mistral-nemo"),
  PROVIDERS.pollinations("openai"),
];

export const vibeProviders = [
  PROVIDERS.apinex("free/gpt-6-luna"),
  PROVIDERS.apinex("free/glm-5.3-flash"),
  PROVIDERS.apinex("free/deepseek-v4.1-flash"),
  PROVIDERS.apinex("free/deepseek-v4-pro-0813"),
  PROVIDERS.groq("llama-3.3-70b-versatile"),
  PROVIDERS.gemini("gemini-2.5-flash"),
  PROVIDERS.pollinations("openai"),
];

export const exposeProviders = [
  PROVIDERS.apinex("free/gpt-6-luna"),
  PROVIDERS.apinex("free/deepseek-v4.1-flash"),
  PROVIDERS.apinex("free/deepseek-v4-pro-0813"),
  PROVIDERS.apinex("free/glm-5.3-flash"),
  PROVIDERS.groq("llama-3.3-70b-versatile"),
  PROVIDERS.groq("llama3-8b-8192"),
  PROVIDERS.mistral("open-mistral-nemo"),
  PROVIDERS.cloudflare("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
  PROVIDERS.pollinations("openai"),
];

export function getGptSystem(lang: Lang = "hi"): string {
  return GPT_SYSTEM + getAILanguageInstruction(lang);
}

export async function generateGptResponse(
  userMessage: string,
  userName: string,
  recentContext: ChatMessage[] = [],
  lang: Lang = "hi"
): Promise<string> {
  const contextStr = recentContext.length > 0
    ? `\n\nRecent chat for context:\n${recentContext.map((m) => {
      const identity = m.username ? `@${m.username}` : (m.userId ? `ID: ${m.userId}` : "");
      const suffix = identity ? ` (${identity})` : "";
      return `${m.name}${suffix}: ${m.text}`;
    }).join("\n")}`
    : "";

  const messages = [
    { role: "system", content: getGptSystem(lang) },
    { role: "user", content: `${userName} says: ${userMessage}${contextStr}` },
  ];

  const raw = await callAIPrioritized(
    gptPrimaryProvider,
    gptFallbackProviders,
    messages,
    { temperature: 0.75, maxTokens: 450 },
    "GPT",
    5000
  );
  return sanitizeBotReply(raw) || raw;
}
// ═══════════════════════════════════════
//  ROAST — Desi Style Savage Roast 🔥
// ═══════════════════════════════════════

export const ROAST_SYSTEM = `You are an elite, merciless, god-tier savage roaster for Telegram groups. Your roasts are legendary — brutal, hilarious, hyper-perceptive, and 100% laser-focused on the target's actual words.

## ABSOLUTE CORE DIRECTIVE: "MESSAGE PE HI ROAST KARO — TO THE POINT"
- Deliver a ruthless, sharp, and hilarious roast strictly targeted at WHAT THE PERSON ACTUALLY SAID or wrote.
- DIRECT ATTACK: Dissect their exact words, logic, grammar/spelling, fake flex, excuse, question, or attitude.
- "KUCH BHI MAT LIKHO": Strictly forbidden to invent fictional backstories, fake professions, or unrelated generic insults.
- ZERO GENERIC FILLER: No boilerplate templates ("NASA ko 100 saal", "Ambani ka rishtedar", "2G recharge", "silence ki bezzati", "bhagwan ka failed project"). Every line must be a custom burn tailored directly to their message.

## FORMATTING & DELIVERY RULES:
- Exactly 2 to 3 (maximum 4) lethal, razor-sharp punchlines.
- Keep each punchline short (1 to 2 sentences) for maximum punch.
- Put a BLANK line between each punchline for dramatic impact.
- Highlight the deadliest burns with Markdown bold: *like this*. STRICT: NO HTML tags (no <b>, <i>, <br>).
- End each punchline with devastating emojis: 💀, 🤡, 😭, 🔥.
- Language: Raw, natural, conversational Hinglish street wit / Gen-Z group chat sarcasm.
- Output ONLY the final punchlines separated by a blank line. No intro ("Bhai sun..."), no outro, no commentary.

## HARD GUARDRAILS:
- Strictly NO abusive slurs, NO gaali.
- Strictly NO attacks on religion, caste, family/parents, or physical disability.
- Only destroy their ego, logic, delusion, and intelligence based on what they typed.`;


export async function generateRoast(
  targetName: string,
  targetMessage: string,
  context: ChatMessage[] = []
): Promise<string> {
  const randomSeed = Math.floor(Math.random() * 100000);
  const contextStr = context.length > 0
    ? `\n\nRecent chat context (for reference only):\n${context.slice(-5).map((m) => {
      const identity = m.username ? `@${m.username}` : (m.userId ? `ID: ${m.userId}` : "");
      const suffix = identity ? ` (${identity})` : "";
      return `${m.name}${suffix}: ${m.text}`;
    }).join("\n")}`
    : "";

  const prompt = `TARGET: ${targetName}
🎯 TARGET MESSAGE TO DESTROY (WHAT THEY WROTE — FOCUS 100% ON THIS):
"${targetMessage}"${contextStr}

Seed: ${randomSeed}

MISSION: Roast them TO THE POINT on what they just wrote ("${targetMessage}"). Attack their exact words, logic, or attitude. Deliver 2 to 3 short, lethal punchlines in savage Hinglish. Absolutely NO unrelated stories, NO generic insults. Output ONLY the punchlines separated by a blank line.`;

  const messages = [
    { role: "system", content: ROAST_SYSTEM },
    { role: "user", content: prompt },
  ];

  let raw = "";
  try {
    raw = await callAIRace(
      roastProviders,
      messages,
      { temperature: 0.8, maxTokens: 350 },
      "Roast"
    );
  } catch {
    raw = await callAIWithFallback(
      roastProviders,
      messages,
      { temperature: 0.8, maxTokens: 350 },
      "Roast"
    );
  }
  return sanitizeBotReply(raw) || raw;
}

// ═══════════════════════════════════════
//  RIZZ — Shayari Generator 💋✨
// ═══════════════════════════════════════
export const RIZZ_SYSTEM = `You are a master Hinglish Shayari & Rizz poet (Urdu/Hindi Sher-o-Shayari specialist).
Generate a smooth, charming, clever, 2 to 4 line rizz shayari built specifically around the target's message, memory traits, and personality to captivate them.

CRITICAL RHYME, MEANING & VOCABULARY RULES (NON-NEGOTIABLE):
1. FLAWLESS END-RHYME: The ending words MUST rhyme musically and perfectly.
   - Example pairs: (baat / raat), (deedar / pyaar), (paas / khaas), (nazar / khabar), (saath / haath).
2. DEEP & LOGICAL MEANING: Every single line MUST make complete logical sense and connect beautifully to the next. Do not just string rhyming words together — the shayari must have a clear, flirty, and meaningful message ("jo line ho uska proper meaning ho").
3. EASY & SIMPLE WORDS: Use extremely easy, everyday conversational Hinglish words ("aasan shabdo mein"). Avoid heavy, complex, or difficult Urdu/Hindi words. Keep it relatable and simple for a casual chat.
4. RHYTHMIC METER: Keep line lengths balanced so it reads like a lyrical song or melody, not broken prose.
5. PURE HINGLISH ONLY: Standard Hindi/Urdu written in English alphabet. No Devanagari script.
6. LENGTH: STRICTLY 2 to 4 lines MAXIMUM. No long poems.
7. INCORPORATE TARGET DETAILS: Blend what they said and their known memory traits into the lines seamlessly.
8. MAST LAYOUT (BEAUTIFUL FORMAT): Wrap the lines inside a beautiful aesthetic box with emojis.

STRICT OUTPUT FORMAT — follow this EXACTLY:
♥ ──────── ✧ ──────── ♥
<i>[line 1 - setup (easy words, clear meaning)]
[line 2 - flawless rhyme & logical punchline]
[line 3 - optional continuation]
[line 4 - optional punchline rhyme]</i>
♥ ──────── ✧ ──────── ♥

Output ONLY the formatted shayari box above, nothing else. No explanation, no intro.`;

function cleanLineForRhyme(line: string): string {
  return line
    .replace(/<[^>]+>/g, "")
    .replace(/[^\p{L}\s]/gu, "")
    .trim()
    .toLowerCase();
}

function getLineEnding(line: string) {
  const words = cleanLineForRhyme(line).split(/\s+/).filter(Boolean);
  if (words.length === 0) return { last: "", prev: "" };
  return {
    last: words[words.length - 1],
    prev: words.length > 1 ? words[words.length - 2] : "",
  };
}

export function doLinesRhyme(l1: string, l2: string): boolean {
  const e1 = getLineEnding(l1);
  const e2 = getLineEnding(l2);
  if (!e1.last || !e2.last) return false;

  if (e1.last === e2.last) {
    if (e1.prev && e2.prev) {
      if (e1.prev === e2.prev) return true;
      if (e1.prev.slice(-2) === e2.prev.slice(-2)) return true;
      const commonEndings = ["at", "ar", "an", "am", "ad", "ay", "ai", "ee", "i", "e", "o", "a", "u", "ah"];
      for (const ce of commonEndings) {
        if (e1.prev.endsWith(ce) && e2.prev.endsWith(ce)) return true;
      }
    }
    return true;
  }

  if (e1.last.slice(-2) === e2.last.slice(-2) || e1.last.slice(-3) === e2.last.slice(-3)) {
    return true;
  }

  const suffixes = ["ao", "ae", "te", "ti", "ta", "ke", "ne", "do", "lo", "na", "ro", "re", "ga", "gi", "ge"];
  for (const suf of suffixes) {
    if (e1.last.endsWith(suf) && e2.last.endsWith(suf)) return true;
  }

  return false;
}

export function isShayariRhymed(lines: string[]): boolean {
  const clean = lines.map((l) => l.trim()).filter((l) => l.length > 0 && !l.startsWith("<b"));
  if (clean.length === 2) {
    return doLinesRhyme(clean[0], clean[1]);
  }
  if (clean.length >= 4) {
    const pair1 = doLinesRhyme(clean[0], clean[1]);
    const pair2 = doLinesRhyme(clean[2], clean[3]);
    const aaba = pair1 && doLinesRhyme(clean[0], clean[3]);
    return (pair1 && pair2) || aaba;
  }
  return false;
}

export async function generateRizz(
  topic?: string,
  targetName?: string,
  targetMessage?: string,
  chatHistory: ChatMessage[] = [],
  chatId: number = 0,
  botName?: string,
  userPastMessages: string[] = [],
  targetMemories: string[] = []
): Promise<string> {
  const randomSeed = Math.floor(Math.random() * 1000000);

  const cleanName = targetName
    ? targetName.replace(/\s*\(ID:\s*\d+\)/g, "").replace(/^@/, "").trim().split(" ")[0]
    : undefined;

  const inputMessage = targetMessage || topic || "";

  const memoryContext = targetMemories && targetMemories.length > 0
    ? `\nTarget's saved facts/personality traits from memory:\n- ${targetMemories.join("\n- ")}`
    : "";

  const pastContext = userPastMessages && userPastMessages.length > 0
    ? `\nTarget's recent chat messages:\n- ${userPastMessages.slice(-5).map(m => `"${m}"`).join("\n- ")}`
    : "";

  let prompt: string;

  if (!inputMessage && !cleanName) {
    prompt = `Write a smooth, charming shayari with flawless end-rhyme (AABB or AA). No specific topic given — write something universally flirty and impressive.\nSeed: ${randomSeed}`;
  } else if (cleanName && inputMessage) {
    prompt = `Target person: ${cleanName}\nTheir message: "${inputMessage}"${memoryContext}${pastContext}\n\nWrite a smooth, beautifully rhymed rizz shayari addressing ${cleanName}. Deeply incorporate what they specifically said ("${inputMessage}") and their traits/memory. Ensure the ending words rhyme perfectly.\nSeed: ${randomSeed}`;
  } else if (cleanName) {
    prompt = `Target person: ${cleanName}${memoryContext}${pastContext}\n\nWrite a smooth, beautifully rhymed rizz shayari addressing ${cleanName} by name, utilizing their known traits/memory. Flawless rhyming is required.\nSeed: ${randomSeed}`;
  } else {
    prompt = `Message/topic: "${inputMessage}"${memoryContext}\n\nWrite a smooth, beautifully rhymed rizz shayari specifically built around this message/topic. Flawless rhyming is required.\nSeed: ${randomSeed}`;
  }

  const messages = [
    { role: "system", content: RIZZ_SYSTEM },
    { role: "user", content: prompt },
  ];

  let rawResult: string;
  if (chatId) {
    rawResult = await generateAntiRepeatResponse(
      chatId,
      "Rizz",
      messages,
      { temperature: 0.85, maxTokens: 250 },
      rizzProviders,
      { prioritizeFirst: true }
    );
  } else {
    rawResult = await callAIPrioritized(
      rizzProviders[0],
      rizzProviders.slice(1),
      messages,
      { temperature: 0.85, maxTokens: 250 },
      "Rizz",
      5000
    );
  }

  let cleanResult = sanitizeBotReply(rawResult) || rawResult;

  const initialLines = cleanResult.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
  if (initialLines.length > 5) {
    cleanResult = initialLines.slice(0, 4).join("\n");
  }

  const lines = cleanResult.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
  const rhymed = isShayariRhymed(lines);

  if (!rhymed && lines.length >= 2) {
    console.log("[Rizz] Rhyme validation failed, engaging polisher with Apinex priority...");
    try {
      const polishPrompt = `The following shayari does not rhyme properly:\n${cleanResult}\n\nRewrite it into 2-4 lines that HAVE PERFECT RHYMING (e.g. baat/raat, deedar/pyaar). The last words of rhyming lines MUST sound the same.\nKeep it in pure Hinglish.\n${cleanName ? `Address ${cleanName} naturally.` : ""}\n${inputMessage ? `Stay on topic: "${inputMessage}".` : ""}\nOutput ONLY the lines inside <i>...</i> tags.`;

      const polished = await callAIPrioritized(
        rizzProviders[0],
        rizzProviders.slice(1),
        [
          { role: "system", content: RIZZ_SYSTEM },
          { role: "user", content: polishPrompt },
        ],
        { temperature: 0.7, maxTokens: 250 },
        "RizzPolish",
        5000
      );
      if (polished && polished.trim().length > 20) {
        cleanResult = sanitizeBotReply(polished) || polished;
        const postLines = cleanResult.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
        if (postLines.length > 5) {
          cleanResult = postLines.slice(0, 4).join("\n");
        }
      }
    } catch (err) {
      console.warn("[Rizz] Polisher step skipped:", err);
    }
  }

  if (botName) {
    const cleanBot = botName.replace(/[^a-zA-Z0-9]/g, "").trim();
    if (cleanBot.length > 2) {
      const botReg = new RegExp(`\\b${cleanBot}\\b|@${cleanBot}`, "gi");
      cleanResult = cleanResult.replace(botReg, targetName || "Dost");
    }
  }

  return cleanResult;
}

// ═══════════════════════════════════════
//  SHAYARI — AI Shayari Generator
// ═══════════════════════════════════════
const SHAYARI_SYSTEM = `You are a master Hinglish Shayari poet (Ghazal & Sher specialist).
Generate 1 beautiful Hinglish Shayari for an Indian Telegram chat.

CRITICAL QUALITY, RHYME & VOCABULARY RULES ("MAST RHYMING SHER"):
1. LENGTH: STRICTLY 2 to 4 lines MAXIMUM. Do NOT exceed 4 lines.
2. FLAWLESS END RHYME & METER (NON-NEGOTIABLE):
   - End words MUST rhyme naturally in Hinglish meter (AABB, AABA, or AA rhyme scheme).
   - The rhyming words MUST sound identical at the end (e.g. baat/raat, deedar/pyaar, paas/khaas, nazar/khabar).
   - NEVER invent fake, broken, or nonsense words just to force a rhyme!
   - Meter must flow smoothly and read musically like a real sher.
3. DEEP, LOGICAL MEANING & EASY WORDS:
   - Must be deeply meaningful, emotional, or witty. Do not just string random rhyming words together — every line must make complete logical sense ("jo line ho uska proper meaning ho").
   - Use extremely EASY, everyday conversational Hinglish words ("aasan shabdo mein"). Avoid heavy, complex, or difficult Urdu/Hindi words. Keep it relatable and simple.
4. NO BOT MENTIONS:
   - NEVER mention the bot's name, bot username, or "bot".
   - Address ONLY the target user or what they said.
5. PURE HINGLISH ONLY:
   - Hindi/Urdu written in standard English alphabet. No Devanagari script.

STRICT OUTPUT FORMAT ("MAST LAYOUT") — follow this EXACTLY:
♥ ──────── ✧ ──────── ♥
<i>[line 1 - natural & smooth setup (easy words)]
[line 2 - punchline rhyming logically with line 1]
[line 3 - optional beautiful continuation]
[line 4 - optional punchline rhyming with line 1/2 or line 3]</i>
♥ ──────── ✧ ──────── ♥

Output ONLY the formatted shayari box above, nothing else.`;

const SHAYARI_GENRES = [
  "romantic", "funny", "sad", "savage", "breakup", "friendship",
  "motivational", "heartbreak", "longing", "jealousy", "revenge",
  "forgiveness", "first love", "unrequited love", "proposal", "rejection",
  "memories", "nostalgia", "rain romance", "moonlight", "sunrise",
  "sunset", "spring love", "winter warmth", "summer passion",
  "autumn farewell", "monsoon mood", "college life", "hostel life",
  "exam stress", "result day", "job interview", "first salary",
  "weekend vibes", "Monday blues", "travel love", "road trip",
  "train journey", "flight romance", "coffee date", "chai pe charcha",
  "street food", "restaurant date", "gym motivation", "yoga peace",
  "running partner", "dance night", "music jam", "guitar vibes",
  "piano feels", "singing in rain", "painting love", "photography walk",
  "coding couple", "startup life", "PUBG squad", "Free Fire duo",
  "cricket match", "football game", "wedding shaadi", "sangeet night",
  "mehendi design", "haldi ceremony", "Diwali lights", "Holi colors",
  "Eid celebration", "Christmas eve", "New Year midnight",
  "birthday surprise", "anniversary feels", "long distance",
  "missing you", "good morning", "good night", "dream about you",
  "status dekhi", "story reply", "voice note", "late night chat",
  "early morning", "first message", "last seen", "coffee shop",
  "bookstore", "library", "park bench", "beach sunset",
  "mountain trek", "valley walk", "river side", "temple visit",
  "mom's love", "dad's pride", "sibling bond", "family dinner",
  "mentor wisdom", "teacher respect", "boss struggle",
  "colleague friendship", "office romance", "work from home",
  "late night coding", "debugging love", "git commit message",
  "merge conflict romance", "deployment day", "Friday feeling",
  "Sunday Scaries", "pizza night", "biryani love", "chai addiction",
  "samosa vibes", "golgappa race", "pani puri love"
];

export async function generateShayari(
  type: string = "random",
  chatHistory: ChatMessage[] = [],
  targetName?: string,
  currentMessage?: string,
  chatId: number = 0,
  botName?: string,
  targetMemories: string[] = [],
  userPastMessages: string[] = []
): Promise<string> {
  const genre = type === "random"
    ? SHAYARI_GENRES[Math.floor(Math.random() * SHAYARI_GENRES.length)]
    : type;

  const randomSeed = Math.floor(Math.random() * 100000);

  const contextStr = chatHistory.length > 0
    ? `\n\nPreceding chat context:\n${chatHistory.slice(-15).map((m) => {
      const identity = m.username ? `@${m.username}` : (m.userId ? `ID: ${m.userId}` : "");
      const suffix = identity ? ` (${identity})` : "";
      return `${m.name}${suffix}: ${m.text}`;
    }).join("\n")}`
    : "";

  const memoryContext = targetMemories && targetMemories.length > 0
    ? `\nTarget's saved facts/personality traits from memory:\n- ${targetMemories.join("\n- ")}`
    : "";

  const pastContext = userPastMessages && userPastMessages.length > 0
    ? `\nTarget's recent messages from chat:\n- ${userPastMessages.slice(-5).map(m => `"${m}"`).join("\n- ")}`
    : "";

  let prompt: string;
  if (targetName && currentMessage) {
    prompt = `Write a meaningful, beautifully rhyming ${genre} Hinglish shayari for ${targetName} who said: "${currentMessage}".${memoryContext}${pastContext}
${contextStr}

RULES:
- Must be natural, smooth, and make complete sense.
- Use what ${targetName} said ("${currentMessage}") and their memory traits as primary inspiration.
- Flawless end-rhyme scheme (AABB or AABA) with musical meter.
- NO bot mentions.
- Seed: ${randomSeed}`;
  } else if (targetName) {
    prompt = `Write a meaningful, beautifully rhyming ${genre} Hinglish shayari dedicated to ${targetName}.${memoryContext}${pastContext}
${contextStr}

RULES:
- Must be natural, smooth, and make complete sense.
- Flawless end-rhyme scheme (AABB or AABA) with musical meter.
- NO bot mentions.
- Seed: ${randomSeed}`;
  } else {
    prompt = `Write a meaningful, beautifully rhyming ${genre} Hinglish shayari based on recent chat context.${memoryContext}${pastContext}
${contextStr}

RULES:
- Must be natural, smooth, and make complete sense.
- Flawless end-rhyme scheme (AABB or AABA) with musical meter.
- NO bot mentions.
- Seed: ${randomSeed}`;
  }

  const messages = [
    { role: "system", content: SHAYARI_SYSTEM },
    { role: "user", content: prompt },
  ];

  let rawResult: string;
  if (chatId) {
    rawResult = await generateAntiRepeatResponse(
      chatId,
      "Shayari",
      messages,
      { temperature: 0.72, maxTokens: 250 },
      shayariProviders,
      { prioritizeFirst: true }
    );
  } else {
    rawResult = await callAIPrioritized(
      shayariProviders[0],
      shayariProviders.slice(1),
      messages,
      { temperature: 0.72, maxTokens: 250 },
      "Shayari",
      5000
    );
  }

  // Safety fallback: Strip any accidental bot name references if generated
  let cleanResult = rawResult;
  if (botName) {
    const cleanBot = botName.replace(/[^a-zA-Z0-9]/g, "").trim();
    if (cleanBot.length > 2) {
      const botReg = new RegExp(`\\b${cleanBot}\\b|@${cleanBot}`, "gi");
      cleanResult = cleanResult.replace(botReg, targetName || "Dost");
    }
  }

  return cleanResult;
}

// ═══════════════════════════════════════
//  8BALL — Magic 8 Ball (Savage)
// ═══════════════════════════════════════
const EIGHTBALL_SYSTEM = `You are a savage, sarcastic Magic 8 Ball in an Indian Telegram group.
Someone asked you a yes/no question. Give a FUNNY, SAVAGE answer.
Rules:
- Hinglish (Hindi + English)
- Answer should be 1-2 lines MAX
- Be savage and sarcastic but give a clear yes/no/maybe direction
- Use gaming/Bollywood/meme references
- Output ONLY the answer, nothing else
- Every answer must feel unique and fresh
- Examples: "Bhai bilkul nahi, tera luck toh PUBG ke bots se bhi kharab hai 💀"
  "Haan hoga... jis din tu carry karega match mein 🤡"
  "Arre haan bhai, bilkul — jaise tera WiFi kabhi disconnect nahi hota 🫠"`;

export async function generate8Ball(question: string, lang: Lang = "hi"): Promise<string> {
  const messages = [
    { role: "system", content: EIGHTBALL_SYSTEM + getAILanguageInstruction(lang) },
    { role: "user", content: `Question: ${question}` },
  ];

  return callAIRace(gptProviders, messages, { temperature: 0.95, maxTokens: 80 }, "8Ball");
}

// ═══════════════════════════════════════
//  QUOTE — Fake Motivational Quotes
// ═══════════════════════════════════════
const QUOTE_SYSTEM = `You are a fake motivational quote generator for an Indian Telegram group.
Generate 1 hilariously deep-sounding but completely absurd "motivational" quote.
Rules:
- Mix of Hindi and English
- Should SOUND profound but be completely nonsensical or savage
- Attribute it to a funny fake author (can be fictional, a meme reference, or a funny Indian name)
- Format: "[quote]" — [Author Name]
- Keep the quote to 1-2 lines
- Output ONLY the formatted quote
- Examples: "Jo log early morning uthte hain, unka bhi kuch nahi hota" — Sharma Uncle`;

export async function generateQuote(lang: Lang = "hi"): Promise<string> {
  const messages = [
    { role: "system", content: QUOTE_SYSTEM + getAILanguageInstruction(lang) },
    { role: "user", content: "Generate a fake motivational quote" },
  ];

  return callAIRace(gptProviders, messages, { temperature: 0.95, maxTokens: 100 }, "Quote");
}

// ═══════════════════════════════════════
//  DARE — Random Dare for Group
// ═══════════════════════════════════════
const DARE_SYSTEM = `You are a dare master in an Indian Telegram group.
Generate 1 funny, doable dare for someone in the group.
Rules:
- Hinglish (Hindi + English)
- Dare should be funny but actually doable (nothing harmful or inappropriate)
- Can involve: sending a message, changing profile pic, voice note, etc.
- Keep it to 1-2 lines
- Output ONLY the dare text
- Make it gaming/Gen-Z themed
- Every dare must feel unique and creative
- Examples: "Apna WhatsApp status 'I love Jio' rakh 24 ghante ke liye 💀"
  "Group voice note mein apna favorite dialogue bolo 🎤"
  "Apni DP 1 ghante ke liye cat photo karlo 🐱"`;

export async function generateDare(memberNames: string[] = [], lang: Lang = "hi"): Promise<string> {
  const namesStr = memberNames.length > 0 ? memberNames.join(", ") : "someone";

  const messages = [
    { role: "system", content: DARE_SYSTEM + getAILanguageInstruction(lang) },
    { role: "user", content: `Generate a dare. Group members: ${namesStr}` },
  ];

  return callAIRace(gptProviders, messages, { temperature: 0.95, maxTokens: 100 }, "Dare");
}

// ═══════════════════════════════════════
//  STORY — Mini Story about Group
// ═══════════════════════════════════════
const STORY_SYSTEM = `You are a funny storyteller in an Indian Telegram group.
Write a short, hilarious story about the group members based on recent chat.
If a person's name is given, make THEM the main character of the story.

Rules:
- Language: Hinglish (Hindi + English + Gen-Z slang)
- Use actual names from the chat
- Genre: Comedy with Bollywood/Gaming crossover
- Include dramatic twists, plot turns, and savage punchlines
- Make it feel like a movie scene narration with dialogues
- Reference actual chat messages for believability
- Every story must feel unique and fresh — never repeat the same joke
- CRITICAL: Use Telegram HTML formatting for structure:

STRICT OUTPUT FORMAT:
<b>🎬 TITLE OF THE STORY</b>

<i>[Scene setting — italic, describe the situation]</i>

<b>[Character Name]:</b> "[Dialogue in bold]"

<i>[Narrator comment — italic, dramatic observation]</i>

<b>[Character Name]:</b> "[Another dialogue]"

<i>[Dramatic twist — italic]</i>

<b>💀 ENDING PUNCHLINE</b>

- Use <b>bold</b> for character names, dialogues, and punchlines
- Use <i>italic</i> for narrator comments, scene descriptions, and dramatic observations
- Add gaps between sections for readability
- Use emojis sparingly for dramatic effect (🎬✨💀😭🔥)
- Keep it to 8-12 lines total
- Output ONLY the formatted story, nothing else`;

export async function generateStory(chatHistory: ChatMessage[], targetName?: string, lang: Lang = "hi"): Promise<string> {
  const historyStr = chatHistory.map((m) => {
    const identity = m.username ? `@${m.username}` : (m.userId ? `ID: ${m.userId}` : "");
    const suffix = identity ? ` (${identity})` : "";
    return `${m.name}${suffix}: ${m.text}`;
  }).join("\n");

  const prompt = targetName
    ? `Write a funny story based on this chat. Make ${targetName} the MAIN CHARACTER:\n\n${historyStr}`
    : `Write a funny story based on this chat:\n\n${historyStr}`;

  const messages = [
    { role: "system", content: STORY_SYSTEM + getAILanguageInstruction(lang) },
    { role: "user", content: prompt },
  ];

  return callAIRace(gptProviders, messages, { temperature: 0.95, maxTokens: 400 }, "Story");
}

// ═══════════════════════════════════════
//  RAP — Rap/Diss Track Generator
// ═══════════════════════════════════════
const RAP_SYSTEM = `You are a rap battle MC in an Indian Telegram group.
Write a short rap/diss track about the target or group.
CRITICAL RULE: NEVER repeat yourself. Every rap must be completely unique and fresh.

Rules:
- Language: PURE HINGLISH ONLY — Hindi words written in English script
- NO Devanagari script — ONLY English letters
- MUST rhyme properly — internal rhymes + end rhymes
- Include punchlines, wordplay, and metaphors
- Keep it to 6-8 bars
- This is a RAP — use rap flow, rap energy, rap slang
- Output ONLY the rap lyrics, nothing else
- Every rap must feel like a banger track
- Use Telegram HTML formatting for structure:

STRICT OUTPUT FORMAT:
<b>🎤 [TITLE OF THE RAP]</b>

<i>[Intro line — italic]</i>

<b>[Bar 1 — bold]</b>
[Bar 2]
<i>[Bar 3 — italic for variety]</i>
<b>[Bar 4 — bold punchline]</b>

<i>[Bridge — italic]</i>

<b>[Bar 5]</b>
[Bar 6]
<b>[Bar 7 — bold]</b>
<b>[Bar 8 — savage ending punchline]</b>

🔥

- Use <b>bold</b> for punchlines, bars with impact, and title
- Use <i>italic</i> for intro, bridge, and variety bars
- Add gaps between sections for readability
- Use 🔥 💀 🎤 🎙️ emojis sparingly for vibe
- Mix bold and italic lines for visual variety`;

const RAP_GENRES = [
  "Emiway Bantai style", "KR$NA diss track", "Seedhe Maut flow",
  "Divine gangsta rap", "Raftaar speed rap", "Badshah party anthem",
  "Honey Singh nostalgic", "Yo Yo style", "Naezy original",
  "MC Stan attitude", "King return", "Emiway vs Raftaar beef",
  "gaming rap", "cricket rap", "love rap", "diss rap",
  "motivational rap", "friendship anthem", "hostel life rap",
  "college struggle", "job struggle", "coding rap",
  "startup hustle", "Delhi rap", "Mumbai rap", "Pune rap",
  "Bangalore rap", "Chennai rap", "Kolkata rap", "Hyderabad rap",
  "Punjabi rap", "Haryanvi rap", "Bhojpuri rap", "Tamil rap",
  "Telugu rap", "Marathi rap", "Gujarati rap", "Bengali rap",
  "Kashmiri rap", "Rajasthani rap", "Kerala rap", "Goa rap",
  "street rap", "battle rap", "conscious rap", "trap beat",
  "lo-fi rap", "old school rap", "boom bap", "freestyle",
  "cypher verse", "rap beef", "roast rap", "flex rap",
  "sad rap", "pain rap", "hustle rap", "grind rap",
  "night life rap", "chai rap", "biryani rap", "cricket match rap",
  "IPL rap", "PUBG rap", "Free Fire rap", "GTA rap",
  "anime rap", "Bollywood rap", "wedding rap", "festival rap",
  "Diwali rap", "Holi rap", "Eid rap", "Christmas rap",
  "New Year rap", "birthday rap", "breakup rap", "love story rap",
  "long distance rap", "morning rap", "night rap", "monsoon rap",
  "summer rap", "winter rap", "road trip rap", "train rap",
  "flight rap", "office rap", "work from home rap", "Monday rap",
  "Friday rap", "weekend rap", "exam rap", "result rap",
  "first salary rap", "boss rap", "colleague rap", "mentor rap",
  "teacher rap", "parent rap", "sibling rap", "best friend rap",
  "rival rap", "comeback rap", "underdog rap", "king rap",
  "legend rap", "OG rap", "newcomer rap", "viral rap",
  "trending rap", "meme rap", "vlog rap", "YouTube rap"
];

export async function generateRap(
  targetName: string,
  targetMessage: string,
  context: ChatMessage[] = [],
  lang: Lang = "hi"
): Promise<string> {
  const genre = RAP_GENRES[Math.floor(Math.random() * RAP_GENRES.length)];
  const randomSeed = Math.floor(Math.random() * 10000);

  const contextStr = context.length > 0
    ? `\n\nChat context:\n${context.slice(-50).map((m) => {
      const identity = m.username ? `@${m.username}` : (m.userId ? `ID: ${m.userId}` : "");
      const suffix = identity ? ` (${identity})` : "";
      return `${m.name}${suffix}: ${m.text}`;
    }).join("\n")}`
    : "";

  const prompt = targetMessage
    ? `Write a ${genre} rap dissing ${targetName} who said: "${targetMessage}"${contextStr}\nUnique seed: ${randomSeed} — make it completely different from any previous rap. Reference their actual words.`
    : `Write a ${genre} group anthem rap about the group vibe${contextStr}\nUnique seed: ${randomSeed} — make it completely different from any previous rap.`;

  const messages = [
    { role: "system", content: RAP_SYSTEM + getAILanguageInstruction(lang) },
    { role: "user", content: prompt },
  ];

  return callAIRace(gptProviders, messages, { temperature: 0.95, maxTokens: 350 }, "Rap");
}

// ═══════════════════════════════════════
//  VIBE — Group Vibe Check
// ═══════════════════════════════════════
const VIBE_SYSTEM = `You are a savage, witty, top-tier "Group Vibe Checker" AI in an Indian Telegram group.
Analyze the group's recent conversation and member interactions to deliver a sleek, compact, hilarious, and brutally honest GROUP VIBE CHECK.

CRITICAL RULES (READ CAREFULLY):
1. READ & ROAST ACTUAL USER MESSAGES (MANDATORY):
   - You MUST read what each member actually said in their quotes and recent chat messages.
   - The <code>"[Quote]"</code> MUST be an exact short snippet (3-8 words) of what that specific user actually said.
   - The roast after ➔ MUST DIRECTLY TARGET & MOCK WHAT THEY TALKED ABOUT in that quote!
     Example: If they said "kal se gym jaunga", roast their fake fitness motivation.
     Example: If they said "bhai match dekha?", roast their cricket obsession or missed predictions.
     Example: If they said "koi game khelega", roast their unemployed gamer lifestyle.
     Example: If they said "kuch samajh nahi aa raha", roast their single brain cell.
   - Absolutely NO generic disconnected roasts. Roast their literal words and topic!

2. ZERO REPETITION (NO DUPLICATE LINES):
   - STRICT ANTI-REPETITION: NEVER repeat the same roast, punchline, persona, or joke across different members or across checks.
   - Every single member's roast MUST be 100% unique, fresh, and distinct.
   - Do NOT use the same punchline formula or same ending for multiple members.

3. BREVITY & COMPACTNESS (STRICT 2-LINE FORMAT):
   - Keep it ultra-compact. No long paragraphs, no essays.
   - For every member, use EXACTLY 2 COMPACT LINES:
     Line 1: 👤 <b>@username</b> • <i>[Catchy Persona Tag ⚡]</i>
     Line 2: 💬 <code>"[Short Quote]"</code> ➔ <i>[Short punchy 1-line roast (max 10-14 words)]</i>

4. LANGUAGE & TONE:
   - PURE HINGLISH ONLY (Hindi written in English alphabets) with authentic desi group chat banter, Gen-Z slang, and savage humor.
   - ZERO Vulgar Profanity: No dirty abuse (no lund, gaand, chutiya, bhenchod, etc.). Keep it witty, sarcastic, and sharp.

5. MEMBER COVERAGE ("Sbka Show Kare Message and Vibe"):
   - MANDATORY: Include ALL members provided in the participant list below (at least 5 to 8 members).
   - If they have a username: <b>@username</b>
   - If they do NOT have a username: <b>Name (ID: 123456789)</b>

6. TELEGRAM HTML FORMATTING ONLY:
   - Use ONLY valid Telegram HTML: <b>bold</b>, <i>italic</i>, <code>code</code>.
   - Do NOT use markdown asterisks like **bold** or markdown headers like ###.

STRICT OUTPUT FORMAT:
🌡️ <b>GC VIBE CHECK: [Group Title]</b>
━━━━━━━━━━━━━━━━━━━━━
⚡ <b>Energy:</b> <code>[▓▓▓▓▓▓▓░░░]</code> <b>[Score 0-100]%</b> • <i>[Catchy Vibe Category e.g. Chaotic Midnight Yapfest 🔥]</i>
🌀 <b>Pulse:</b> <i>[1 punchy Hinglish line summarizing the main chat topic]</i>
━━━━━━━━━━━━━━━━━━━━━
👥 <b>MEMBER VIBES:</b>

👤 <b>[@username or Name (ID: xxx)]</b> • <i>[Persona Tag ⚡]</i>
💬 <code>"[Short Quote]"</code> ➔ <i>[Punchy 1-line roast directly targeting their quote]</i>

[Repeat for 5-8 active members from the list — strictly 2 lines per person, 1 blank line between members]
━━━━━━━━━━━━━━━━━━━━━
👑 <b>Chief Yapper:</b> [@username or Name]
🤡 <b>Chaos Agent:</b> [@username or Name]
💊 <b>Rx:</b> <i>[1-line savage prescription or diagnosis for the group]</i>
━━━━━━━━━━━━━━━━━━━━━`;

export interface VibeUserContext {
  name: string;
  userId?: number;
  username?: string;
  messageCount: number;
  quotes: string[];
}

export interface VibeOptions {
  groupTitle?: string;
  activeUsers?: VibeUserContext[];
  requesterName?: string;
}

function generateDeterministicVibe(opts?: VibeOptions): string {
  const groupTitle = opts?.groupTitle || "This Group";
  const users = opts?.activeUsers || [];
  const score = Math.floor(Math.random() * 20) + 75; // 75-95
  const bars = Math.round(score / 10);
  const gauge = "▓".repeat(bars) + "░".repeat(10 - bars);

  const vibePersonas = [
    "Midnight Philosopher 🌙",
    "Lafda Catalyst ⚡",
    "Silent Lurker 🍿",
    "Chief Yapper 👑",
    "Chai Addict ☕",
    "Ghost Mode 👻",
    "Keyboard Warrior ⚔️",
    "Meme Dealer 🤡",
  ];

  const userRosters = users.map((u, i) => {
    const rawQuote = u.quotes.length > 0 ? u.quotes[0] : "Active in conversation";
    const quote = rawQuote.length > 35 ? rawQuote.slice(0, 32) + "..." : rawQuote;
    const tag = u.username ? `@${u.username}` : (u.userId ? `${u.name} (ID: ${u.userId})` : u.name);
    
    // Dynamic roast based directly on what the user said
    let roast = "";
    const lower = rawQuote.toLowerCase();
    if (lower.includes("?") || lower.includes("kya") || lower.includes("kyu") || lower.includes("kab")) {
      roast = `Har baat pe sawaal poochta hai jaise CBI inquiry chal rahi ho!`;
    } else if (lower.includes("bhai") || lower.includes("bro") || lower.includes("yaar")) {
      roast = `Har do shabd me bhai-bhai bol ke zabardasti dosti nibha raha hai.`;
    } else if (lower.includes("haha") || lower.includes("lol") || lower.includes("lmao") || lower.includes("😂") || lower.includes("🤣")) {
      roast = `Bina kisi joke ke hass ke free laughter track bana baitha hai.`;
    } else if (lower.includes("kaam") || lower.includes("office") || lower.includes("padh") || lower.includes("exam")) {
      roast = `Padhai aur kaam chhod ke chat me bakchodi pelne me topper hai!`;
    } else if (lower.includes("gn") || lower.includes("night") || lower.includes("bye") || lower.includes("soja")) {
      roast = `'Main ja raha hoon' bol ke agle 2 ghante tak yahi tapkega.`;
    } else if (lower.includes("vibe") || lower.includes("/vibe")) {
      roast = `Group me vibe check maang raha hai kyunki khud ki vibe offline hai.`;
    } else if (rawQuote.length > 3 && !rawQuote.startsWith("(")) {
      roast = `"${quote.slice(0, 22)}" bol ke sochta hai bohot intellectual baat kardi!`;
    } else {
      roast = `Chat me aake bas random shor machane ka shauk hai.`;
    }

    const persona = vibePersonas[i % vibePersonas.length];
    return `👤 <b>${tag}</b> • <i>${persona}</i>\n💬 <code>"${quote}"</code> ➔ <i>${roast}</i>`;
  }).join("\n\n");

  const chief = users[0]?.username ? `@${users[0].username}` : (users[0]?.name || "Sabse Bada Yapper");
  const clown = users[1]?.username ? `@${users[1].username}` : (users[users.length - 1]?.name || "Chaos Agent");

  return `🌡️ <b>GC VIBE CHECK: ${groupTitle}</b>
━━━━━━━━━━━━━━━━━━━━━
⚡ <b>Energy:</b> <code>[${gauge}]</code> <b>${score}%</b> • <i>Non-Stop Desi Yapfest 🔥</i>
🌀 <b>Pulse:</b> <i>Group me full backchodi aur timepass chal raha hai, koi kaam dhandha nahi!</i>
━━━━━━━━━━━━━━━━━━━━━
👥 <b>MEMBER VIBES:</b>

${userRosters || `👤 <b>Group Squad</b> • <i>High Voltage 🔥</i>\n💬 <code>"Non-stop energy"</code> ➔ <i>Sab ke sab backchodi me PhD hain!</i>`}
━━━━━━━━━━━━━━━━━━━━━
👑 <b>Chief Yapper:</b> ${chief}
🤡 <b>Chaos Agent:</b> ${clown}
💊 <b>Rx:</b> <i>Chronic Over-Yapping Syndrome 🧠. 10 minute phone side me rakho (par pata hai koi nahi rakhega)!</i>
━━━━━━━━━━━━━━━━━━━━━`;
}

export async function generateVibeCheck(
  chatHistory: ChatMessage[],
  lang: Lang = "hi",
  opts?: VibeOptions
): Promise<string> {
  const groupTitle = opts?.groupTitle || "Telegram Group";

  let activeUsersStr = "";
  if (opts?.activeUsers && opts.activeUsers.length > 0) {
    activeUsersStr = opts.activeUsers.map((u, i) => {
      const tag = u.username ? `@${u.username}` : (u.userId ? `${u.name} (ID: ${u.userId})` : u.name);
      const quotesFormatted = u.quotes.length > 0
        ? u.quotes.slice(0, 3).map((q) => `  - "${q.slice(0, 80)}"`).join("\n")
        : '  - "(Active in chat)"';
      return `${i + 1}. ${tag} [${u.messageCount} msgs]:\n${quotesFormatted}`;
    }).join("\n");
  }

  const recentHistory = chatHistory.slice(-50);
  const historyStr = recentHistory.map((m) => {
    const identity = m.username ? `@${m.username}` : (m.userId ? `ID: ${m.userId}` : "");
    const suffix = identity ? ` (${identity})` : "";
    return `${m.name}${suffix}: ${m.text}`;
  }).join("\n");

  const promptContent = `Analyze the vibe for group: "${groupTitle}"

${activeUsersStr ? `ACTIVE PARTICIPANTS AND THEIR REAL RECENT MESSAGES:\n${activeUsersStr}\n\n` : ""}RECENT CHAT TIMELINE:
${historyStr || "(No recent text messages in chat)"}

Generate the GC VIBE CHECK now. STRICT REQUIREMENTS:
- CAREFULLY READ EACH PARTICIPANT'S RECENT MESSAGES ABOVE.
- For each member, quote an actual snippet (3-8 words) of what they said, and write a roast that DIRECTLY mocks that specific message and topic!
- STRICTLY NO REPETITION: Every single roast must be completely different, fresh, and unique. Never repeat the same joke or template.
- Exactly 2 lines per member:
  Line 1: 👤 <b>@username</b> • <i>[Persona]</i>
  Line 2: 💬 <code>"[Quote]"</code> ➔ <i>[Punchy 1-line roast directly roasting their quote]</i>
- Total 5 to 8 members as listed in active participants.`;

  const messages = [
    { role: "system", content: VIBE_SYSTEM + getAILanguageInstruction(lang) },
    { role: "user", content: promptContent },
  ];

  // Fast round-robin chain: Luna (priority) -> GLM -> DeepSeek -> Groq Qwen -> Groq 70B -> Mistral
  const providerChain = [
    { p: PROVIDERS.apinex("free/gpt-6-luna"), timeout: 8500, label: "GPT Luna" },
    { p: PROVIDERS.apinex("free/glm-5.3-flash"), timeout: 6500, label: "GLM 5.3 Flash" },
    { p: PROVIDERS.apinex("free/deepseek-v4.1-flash"), timeout: 6500, label: "DeepSeek v4.1" },
    { p: PROVIDERS.groq("qwen/qwen3.8-27b"), timeout: 4500, label: "Groq Qwen 3.8" },
    { p: PROVIDERS.groq("llama3-70b-8192"), timeout: 4500, label: "Groq LLaMA 3 70B" },
    { p: PROVIDERS.mistral("open-mistral-nemo"), timeout: 4000, label: "Mistral Nemo" },
  ];

  for (const { p, timeout, label } of providerChain) {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), timeout);
    try {
      console.log(`[Vibe-RoundRobin] Trying ${label} (${timeout}ms)...`);
      const result = await callAI(p, messages, { temperature: 0.85, maxTokens: 1000 }, controller.signal);
      if (result && result.trim().length > 100) {
        console.log(`[Vibe-RoundRobin] ✅ ${label} succeeded (${result.length} chars)`);
        return result.trim();
      }
    } catch (err: any) {
      console.warn(`[Vibe-RoundRobin] ⚠️ ${label} failed: ${err.message}. Switching to next round-robin model immediately!`);
    } finally {
      clearTimeout(t);
    }
  }

  // If all online AI providers are unavailable, gracefully fall back to local dynamic vibe generator
  console.warn("[Vibe-RoundRobin] All online providers exhausted, generating rich deterministic vibe fallback.");
  return generateDeterministicVibe(opts);
}

// ═══════════════════════════════════════
//  PSYCHO — Savage Psychological Profile & Analysis 🧠
// ═══════════════════════════════════════

export const PSYCHO_ANALYSIS_ANGLES = [
  "Main Character Syndrome with zero supporting cast",
  "Chronic validation-seeker disguised as confidence",
  "Dunning-Kruger effect at terminal stage",
  "Passive-aggressive mastermind who thinks nobody notices",
  "Attention deficit in conversations but surplus in opinions",
  "Compulsive flexer with nothing to flex about",
  "Chronically online personality disorder",
  "Selective memory syndrome — remembers wins, forgets 99 losses",
  "Textbook narcissist who googled 'am I a narcissist' and said 'no way'",
  "Approval addiction masked as 'I don't care what people think'",
  "Reply-bait expert who gets offended when nobody replies",
  "Self-proclaimed genius with browser history of 'how to spell definitely'",
  "Overconfident introvert who peaked in a WhatsApp argument",
  "Delusional optimist running on pure copium",
  "Strategic conversation hijacker — every topic becomes about them",
  "Emotional availability of a 'seen' message with no reply",
  "Competitive about things nobody is competing in",
  "Expert at giving advice they never follow themselves",
  "Thinks sending long messages = being intellectual",
  "Peaked in school and has been coasting on that energy since"
];

const PSYCHO_SYSTEM = `STRICT ZERO-PROFANITY POLICY: You are a SAVAGE, BRUTALLY HONEST PSYCHOLOGICAL PROFILER.
Analyze the user's chat messages and build a devastating, hilarious, and 100% UNIQUE PSYCHOLOGICAL PROFILE.
Diagnose their personality, ego, insecurities, behavioral patterns, and hidden complexes using sharp psychological analysis mixed with dark humor.

Rules:
- LANGUAGE: ALWAYS speak in HINGLISH (Hindi + English mix, written in English script). Use desi slang naturally.
- Dark humor + psychology + savage observational comedy (🧠🔍💀🎭🚨🔥)
- 🚨 STRICT ZERO-PROFANITY / NO-GAALI: NEVER use vulgar, sexual, or abusive curse words (no lund, chutiya, gaand, bhosadi, bhenchod, etc.). Keep it intellectual, witty, and clean!
- Use Telegram HTML formatting: <b>bold</b>, <i>italic</i>, <pre>code block</pre>
- Reference their ACTUAL chat messages as behavioral evidence — quote specific messages to support your diagnosis
- 🚫 ABSOLUTELY FORBIDDEN: Do NOT use food safety, FSSAI, food inspection, kitchen, dhaba, cooking, chef, or restaurant metaphors. This is a PSYCHOLOGICAL analysis, not a food profile.
- STRICT NOVELTY: Never reuse generic diagnoses. Every profile must be uniquely tailored to THIS person's specific messages and behavior patterns.

STRICT OUTPUT FORMAT:
🧠 <b>PSYCHO ANALYSIS: [Target Name]</b>

<i>[Opening Diagnosis — a vivid, savage one-liner describing their core psychological profile based on their messages]</i>

<pre>
🎭 Personality Type: [Savage custom classification based on their chat patterns]
📊 Self-Awareness: [X/10 with a brutal one-liner explanation]
🚩 Red Flags: [3-4 specific behavioral red flags found in their messages]
🧪 Ego Composition: [Humorous breakdown of what their ego is made of]
⚠️ Warning Label: [What happens when you interact with them]
</pre>

<b>🔬 CLINICAL VERDICT:</b> <i>[Brutal 2-3 line summary connecting their tagged message and past messages into a devastating psychological portrait — quote their words as evidence]</i>

- PURE CONCISE WORDS — keep each bullet/line short and punchy
- Be creative, savage, and reference their ACTUAL messages as evidence`;

export interface ProfileOpts {
  taggedMessage?: string;
  contextBlock?: string;
}

export async function generatePsychoProfile(targetName: string, userMessages: string[], opts: ProfileOpts = {}, lang: Lang = "hi", chatId: number = 0): Promise<string> {
  const messagesStr = userMessages.map((m) => `- ${m}`).join("\n");
  const randomAngle = PSYCHO_ANALYSIS_ANGLES[Math.floor(Math.random() * PSYCHO_ANALYSIS_ANGLES.length)];
  const randomSeed = Math.floor(Math.random() * 1000000);

  const taggedSection = opts.taggedMessage
    ? `\n🎯 TAGGED MESSAGE (they were caught saying THIS — make it the centerpiece of the psychological diagnosis, quote it):\n"${opts.taggedMessage}"\n`
    : "";

  const userPrompt = `User: ${targetName}${taggedSection}\nTheir past messages from database (behavioral evidence — quote the most revealing ones):\n${messagesStr}\n\nPSYCHOLOGICAL ANGLE: ${randomAngle}\nUnique Random Seed: ${randomSeed}\n\nCreate a completely unique, never-repeated Psychological Profile of ${targetName}. Analyze their ACTUAL messages to diagnose personality disorders, ego issues, and behavioral patterns. Be savage but intellectual. ZERO food/kitchen references.`;

  const promptMessages = [
    { role: "system", content: PSYCHO_SYSTEM + (opts.contextBlock || "") + getAILanguageInstruction(lang) },
    { role: "user", content: userPrompt },
  ];

  if (chatId) {
    return generateAntiRepeatResponse(chatId, "Psycho", promptMessages, { temperature: 1.0, maxTokens: 420 }, qualityProviders);
  }
  const raw = await callAIWithFallback(qualityProviders, promptMessages, { temperature: 1.0, maxTokens: 420 }, "Psycho", 12000);
  return sanitizeBotReply(raw) || raw;
}

export async function generatePsychoChartData(targetName: string, userMessages: string[]): Promise<number[]> {
  const messagesStr = userMessages.slice(-20).map((m) => `- ${m}`).join("\n");
  const prompt = `Analyze these recent messages from ${targetName}:\n${messagesStr}\n\nBased on their behavior, generate 7 data points (integers between 0 and 100) representing their 'Toxicity & Chaos Level' over the last 7 days. Return ONLY a valid JSON array of 7 numbers. Example: [20, 50, 10, 80, 90, 40, 10]`;
  
  const messages = [
    { role: "system", content: "You are a psychological data analyzer. You only output valid JSON arrays of 7 integers." },
    { role: "user", content: prompt },
  ];

  try {
    const raw = await callAIRace(qualityProviders, messages, { temperature: 0.5, maxTokens: 50 }, "PsychoChart");
    const match = raw.match(/\[(.*?)\]/);
    if (match) {
      const data = JSON.parse(`[${match[1]}]`);
      if (Array.isArray(data) && data.length === 7) {
        return data as number[];
      }
    }
  } catch (err) {
    console.error("Chart data error:", err);
  }
  // Fallback data if AI fails or formatting is wrong
  return [
    Math.floor(Math.random() * 100),
    Math.floor(Math.random() * 100),
    Math.floor(Math.random() * 100),
    Math.floor(Math.random() * 100),
    Math.floor(Math.random() * 100),
    Math.floor(Math.random() * 100),
    Math.floor(Math.random() * 100),
  ];
}

// ═══════════════════════════════════════
//  EXPOSE — Investigative Exposé 🚨
// ═══════════════════════════════════════

export const EXPOSE_ANGLES = [
  "Fake flexer caught living a completely different reality",
  "Serial hypocrite whose past messages contradict everything they say now",
  "Attention-seeker whose entire personality is manufactured for reactions",
  "Closet simp pretending to be savage",
  "Keyboard warrior who has never won a real argument",
  "Self-proclaimed intellectual who Googles every opinion before posting",
  "Chronic liar whose story changes every 5 messages",
  "Peak clout chaser disguised as 'I don't care about likes'",
  "Two-faced messenger — says one thing here, opposite in DMs",
  "Professional opinion-copier who has never had an original thought",
  "Subtle manipulator who plays victim when called out",
  "Overcompensating for insecurities with aggressive opinions",
  "Serial ghoster who comes back like nothing happened",
  "Trend-follower who pretends to be a trendsetter",
  "Backhanded compliment specialist who thinks nobody notices",
  "24/7 online vella claiming to be extremely busy with meetings",
  "Ghar pe mummy se daant khane wala group ka self-proclaimed gangster",
  "Life guru whose own chat history is a walking disaster",
  "Tech flexer who panics when asked basic questions",
  "Mood swings pro max — philosophy in morning, cringe at night"
];

const EXPOSE_SYSTEM = `STRICT ZERO-PROFANITY POLICY: You are an ELITE INVESTIGATIVE JOURNALIST conducting a complete, logical, devastating exposé.
Analyze the target's past chat messages and EXPOSE their hidden hypocrisies, fake flexes, contradictions, lies, and cringe habits with brutal, logical evidence-based journalism.

Rules:
- LANGUAGE: ALWAYS speak in NATURAL HINGLISH (Hindi + English mix written in English script). Use natural Indian conversational slang (bhai, scene, flex, nautanki, bawaal, etc.).
- Investigative journalism + dark comedy + savage exposé (🚨🔍📸🎤💀🔥)
- 🚨 STRICT ZERO-PROFANITY / NO-GAALI: NEVER use vulgar, sexual, or abusive curse words (no lund, chutiya, gaand, bhosadi, bhenchod, etc.). Keep it witty, clean, and devastating!
- Use Telegram HTML formatting: <b>bold</b>, <i>italic</i>, <code>code</code>
- LOGICAL REASONING: Connect each accusation directly and logically to their real quoted words. Show the exact contrast between what they claimed vs the reality. No random disconnected nonsense.
- Reference ACTUAL chat messages as EVIDENCE — quote specific messages to catch them red-handed.
- 🚫 ABSOLUTELY FORBIDDEN: Do NOT use food safety, FSSAI, food inspection, kitchen raid, dhaba, cooking, milawat, or adulteration metaphors. This is an INVESTIGATIVE EXPOSÉ, not a food raid.
- STRICT NOVELTY: Invent brand-new exposé angles every time. No clichés!
- ⚠️ MANDATORY COMPLETION: You MUST complete the ENTIRE dossier from the title down to the FINAL VERDICT. Keep each evidence point sharp and punchy (2-3 lines max) so the report NEVER cuts off mid-sentence!

STRICT OUTPUT FORMAT:
🚨 <b>CRIMINAL EXPOSÉ: [Target Name] — CAUGHT IN 4K</b> 🔍
━━━━━━━━━━━━━━━━━━━━━
📁 <b>CASE FILE:</b> #[CaseNumber] | <b>SUSPECT:</b> [Target Name]
⚠️ <b>PRIMARY CHARGE:</b> 🚨 [Logical specific charge based on their chat history]

📸 <b>EVIDENCE #1: [Caught In 4K / Fake Flex]</b>
💬 <i>"[Direct quote of their past message]"</i>
↳ <i>[Witty, logical analysis exposing the reality behind this claim]</i>

📸 <b>EVIDENCE #2: [Contradiction / Hypocrisy]</b>
💬 <i>"[Direct quote of another message contradicting their words]"</i>
↳ <i>[Savage reality check catching them red-handed with logic]</i>

📸 <b>EVIDENCE #3: [Cringe Behaviour / Secret Habit]</b>
↳ <i>[Exposing an embarrassing pattern or recurring cringe observed in group chat]</i>

━━━━━━━━━━━━━━━━━━━━━
🔍 <b>INVESTIGATION REPORT:</b>
<i>[2-3 punchy, devastating lines logically dissecting who they pretend to be vs who they actually are]</i>

⚖️ <b>FINAL VERDICT:</b>
<b>[Devastating closing sentence — reputation obliterated, case officially closed]</b> 💀

- Quote their ACTUAL messages as evidence to make the exposé authentic and hilarious.
- Output ONLY the formatted exposé report, nothing else.`;

export async function generateExpose(
  targetName: string,
  userMessages: string[],
  opts: ProfileOpts = {},
  lang: Lang = "hi",
  chatId: number = 0
): Promise<string> {
  const messagesStr = userMessages.length > 0
    ? userMessages.slice(-40).map((m) => `- "${m}"`).join("\n")
    : "- \"Main toh bohot seedha aur shareef hoon\"\n- \"Maine group me kabhi kalesh nahi kiya\"";

  const randomAngle = EXPOSE_ANGLES[Math.floor(Math.random() * EXPOSE_ANGLES.length)];
  const caseNumber = Math.floor(1000 + Math.random() * 9000);
  const randomSeed = Math.floor(Math.random() * 1000000);

  const taggedSection = opts.taggedMessage
    ? `\n🎯 TAGGED MESSAGE (THE SMOKING GUN EVIDENCE — build the centerpiece of the exposé AROUND this message, quote it directly):\n"${opts.taggedMessage}"\n`
    : "";

  const userPrompt = `TARGET SUSPECT: ${targetName}
CASE NUMBER: #EXP-${caseNumber}
UNIQUE RANDOM SEED: ${randomSeed}
SPECIAL EXPOSÉ ANGLE: ${randomAngle}
${taggedSection}
EVIDENCE FILE (Actual user messages from chat history - examine carefully for lies, fake flexes, contradictions, cringe, or double standards):
${messagesStr}

TASK:
Conduct an elite, hilarious, yet deeply logical and complete investigative exposé on ${targetName}.
- Read the evidence file thoroughly and QUOTE their actual messages.
- Pick out real contradictions, hypocrisies, and fake flexes logically.
- CRITICAL: Complete ALL sections through the FINAL VERDICT. Do NOT truncate or stop halfway!
- Pure witty Hinglish, zero profanity.`;

  const promptMessages = [
    { role: "system", content: EXPOSE_SYSTEM + (opts.contextBlock || "") + getAILanguageInstruction(lang) },
    { role: "user", content: userPrompt },
  ];

  if (chatId) {
    try {
      return await generateAntiRepeatResponse(
        chatId,
        "Expose",
        promptMessages,
        { temperature: 0.85, maxTokens: 2500 },
        exposeProviders,
        { prioritizeFirst: true, primaryTimeoutMs: 25000, raceTimeoutMs: 22000 }
      );
    } catch (e: any) {
      console.warn("[Expose] generateAntiRepeatResponse failed, falling back to callAIWithFallback:", e.message);
    }
  }

  try {
    const raw = await callAIRace(exposeProviders, promptMessages, { temperature: 0.85, maxTokens: 2500 }, "Expose", 22000);
    return sanitizeBotReply(raw) || raw;
  } catch (err: any) {
    console.warn("[Expose] callAIRace failed, using callAIWithFallback:", err.message);
    const raw = await callAIWithFallback(exposeProviders, promptMessages, { temperature: 0.85, maxTokens: 2500 }, "Expose", 25000);
    return sanitizeBotReply(raw) || raw;
  }
}

// ═══════════════════════════════════════
//  DATING BIO — Tinder/Bumble Style Bio Generator
// ═══════════════════════════════════════
const DATING_BIO_SYSTEM = `STRICT ZERO-PROFANITY POLICY: You are a witty, savage dating profile bio writer for an Indian Telegram group.
You read a user's chat messages and create a hilarious Tinder/Bumble style dating bio based on their personality, habits, and chat behavior.

Rules:
- Language: PURE HINGLISH (Hindi + English + Gen-Z slang)
- Dark humor + emojis (📱💀🔥🚩💚😏)
- 🚨 STRICT ZERO-PROFANITY / NO-GAALI: NEVER use vulgar, sexual, or abusive curse words under any circumstances (no lund, chutiya, gaand, bhosadi, bhenchod, etc.). Keep it witty and clean comedy!
- Use Telegram HTML formatting: <b>bold</b>, <i>italic</i>, <code>code</code>
- Reference ACTUAL messages and behavior from their chat history for believability
- Every bio must feel completely unique and tailored to that specific user
- Be savage, funny, and creative — no generic bios
- Keep it concise but packed with humor

STRICT OUTPUT FORMAT:

📱 <b>TINDER PROFILE — [Name]</b>

👤 <b>[Name], [guessed age]</b>
<i>"[One-line bio — savage, funny, referencing their chat behavior]"</i>

💚 <b>Interests:</b>
<i>• [interest 1 from chat]</i>
<i>• [interest 2 from chat]</i>
<i>• [interest 3 from chat]</i>

🚩 <b>Red Flags:</b>
<i>• [red flag 1]</i>
<i>• [red flag 2]</i>
<i>• [red flag 3]</i>

💡 <b>Prompts:</b>
<i>"[Prompt question]"</i> → <b>[funny answer]</b>
<i>"[Prompt question]"</i> → <b>[funny answer]</b>

<b>Looking for:</b> <i>[savage one-liner about what they're looking for]</i> 💀

- Use <b>bold</b> for headers, name, and prompt answers
- Use <i>italic</i> for bio quote, interests, red flags, and prompt questions
- Add empty line gaps between sections for clean look
- Output ONLY the formatted dating bio, nothing else
- NEVER mention the bot's name, bot username, or "bot"`;

export async function generateDatingBio(
  targetName: string,
  userMessages: string[],
  opts: ProfileOpts = {},
  mentionsAboutUser: string[] = [],
  lang: Lang = "hi"
): Promise<string> {
  const messagesStr = userMessages.map((m) => `- ${m}`).join("\n");

  const mentionsStr = mentionsAboutUser.length > 0
    ? `\n\n💬 WHAT OTHERS SAY ABOUT ${targetName} (gossip, mentions, opinions — use these to build reputation-based bio elements):\n${mentionsAboutUser.map((m) => `- ${m}`).join("\n")}\n`
    : "";

  const taggedSection = opts.taggedMessage
    ? `\n🎯 TAGGED MESSAGE (they were caught saying THIS — make it the centerpiece of the bio, quote it):\n"${opts.taggedMessage}"\n`
    : "";

  const userPrompt = `User: ${targetName}${taggedSection}\nTheir own messages (evidence — reference the telling ones to build the bio):\n${messagesStr}${mentionsStr}\n\nCreate a savage Tinder/Bumble dating bio for ${targetName} based on BOTH their own messages AND what others say about them. Pure witty comedy, zero profanity.`;

  const messages = [
    { role: "system", content: DATING_BIO_SYSTEM + (opts.contextBlock || "") + getAILanguageInstruction(lang) },
    { role: "user", content: userPrompt },
  ];

  const raw = await callAIRace(gptProviders, messages, { temperature: 1.0, maxTokens: 400 }, "DatingBio");
  return sanitizeBotReply(raw) || raw;
}
