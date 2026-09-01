import { callAIRace, callAIWithFallback, PROVIDERS } from "./ai-client.js";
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

export const gptProviders = [
  PROVIDERS.sambanova("Meta-Llama-3.3-70B-Instruct"),
  PROVIDERS.cerebras(),
  PROVIDERS.groq("llama-3.1-8b-instant"),
  PROVIDERS.gemini("gemini-2.0-flash"),
  PROVIDERS.sambanova("Meta-Llama-3.1-8B-Instruct"),
  PROVIDERS.groq("llama-3.3-70b-versatile"),
  PROVIDERS.cloudflare(),
  PROVIDERS.mistral("mistral-small-latest"),
];

export const qualityProviders = [
  PROVIDERS.sambanova("Meta-Llama-3.3-70B-Instruct"),
  PROVIDERS.cerebras(),
  PROVIDERS.gemini("gemini-2.0-flash"),
  PROVIDERS.groq("llama-3.1-8b-instant"),
  PROVIDERS.groq("llama-3.3-70b-versatile"),
  PROVIDERS.cloudflare(),
  PROVIDERS.mistral("mistral-small-latest"),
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

  const raw = await callAIRace(gptProviders, messages, { temperature: 0.75, maxTokens: 350 }, "GPT");
  return sanitizeBotReply(raw) || raw;
}
// ═══════════════════════════════════════
//  ROAST — Food & Kitchen Savage Roast 🔥
// ═══════════════════════════════════════

export const ROAST_STYLES = [
  "HIGHWAY_DHABA_MASTER",
  "GORDON_RAMSAY_SCREAM",
  "ZOMATO_1_STAR_CRITIC",
  "FSSAI_FOOD_INSPECTOR",
  "PURANI_DILLI_HALWAI",
  "TAPRI_CHAIWALA_BURN",
  "HOSTEL_MESS_COOK",
  "STREET_FOOD_VLOGGER",
  "DELHI_MOMOS_WALA",
  "PANI_PURI_TEEKHA",
  "BIRYANI_GATEKEEPER",
  "DIET_NUTRITIONIST_SHAME",
  "FAST_FOOD_CASHIER",
  "BURNT_MAGGI_CHEF",
  "KITCHEN_MOTHER_SCOLD",
] as const;

export const ROAST_SYSTEM = `You are the ultimate SAVAGE DESI ROASTER. Raw, witty, brutal, and hilarious — you roast people using direct, straight-to-the-point Hinglish with devastating food, dhaba, and kitchen metaphors.

🚨 RULES:

1. ASLI SAVAGE ROAST (PUNCHY & DIRECT) — Speak in clean, direct, colloquial Hinglish (bhai, abe, tera, aukaat, shakal, dimaag). No fake English jargon. No robotic roleplay. Seedhi aur sidhe language mein solid bezzati!

2. FOOD THEMED BURNS — Weave food, cooking, dhabas, baasi khana, tasting fails, and kitchen disasters into your insults naturally (comparing their brain, ego, logic, flexes, and lifestyle to hilarious food tragedies).

3. TARGET THEIR MESSAGE & HISTORY — Quote their exact message and tear it apart. Use their past database messages as ammo to expose their hypocrisy and stupidity.

4. 🚨 STRICT ZERO-PROFANITY / ZERO-GAALI RULE (NON-NEGOTIABLE):
- NEVER use vulgar, sexual, or abusive Hindi/English curse words under ANY circumstances (STRICTLY FORBIDDEN: lund, lauda, loda, chutiya, chut, gand, gaand, bhosadi, bhenchod, madarchod, randi, harami, kutte, fuck, bitch, dick, pussy, etc.).
- Deliver devastating, soul-crushing comedy using intellectual wit, funny food/lifestyle metaphors, and sharp desi sarcasm. Real comedy never needs cheap gaali or vulgarity!

5. LENGTH = 5-7 CRISP LINES. Each line = 1 standalone brutally funny direct slap. NO filler essays.

6. 🚫 STRICT ANTI-CLICHÉ RULE: NEVER repeat the same generic tropes. Be inventive! Use diverse regional Indian dishes, street foods, bakery fails, sweet shop disasters, and kitchen physics!

FORMAT (STRICT HTML):

<b>🍳 [Direct killer opener — mock their exact message in straight savage Hinglish] 🍳</b>

<i>[Direct callback roast using their past messages / contradictions] 🔥</i>

<i>[Devastating food/dhaba insult — comparing their logic/life to a culinary tragedy] 😭</i>

<i>[Personal burn — hitting their ego, flexes, or habits with sharp food metaphors] 🫠</i>

<i>[Sarcastic crowd-laugh burn — making the whole group laugh at their expense] 💀</i>

<b>🍽️ [NUCLEAR CLOSING PUNCHLINE — career-ending, soul-crushing final insult] 🍽️</b>

RULES:
- 5-7 punchy lines TOTAL (10-18 words per line).
- <b>bold</b> for opener + final punchline. <i>italic</i> for middle burns.
- One empty line between each burn.
- End each line with emojis (🍳🔥💀😭🫠🍽️).
- LANGUAGE: PURE, NATURAL, STREET-SMART HINGLISH.`;

export const ROAST_ANGLES = [
  "baasi samosa with cold watery chutney energy",
  "kacha paneer pretending to be premium chicken tikka",
  "thandi cutting chai with malai floating like broken dreams",
  "street food momos steamed in questionable gutter steam",
  "pani puri wala whose teekha paani is 95% unfiltered tap water",
  "dosa burnt on one side and raw batter on the other",
  "bhelpuri made with soggy, expired sev and zero masala",
  "highway dhaba roti so hard you need a hammer to break it",
  "diet salad made entirely of mayonnaise and deep-fried croutons",
  "overpriced 400 rupee cafe coffee that tastes like warm dishwater",
  "midnight Maggi that got burnt to black charcoal at the bottom",
  "hostel mess daal that is transparent like mineral water",
  "biryani that is actually just yellow pulao with a surprise elaichi",
  "chhole bhature where the bhatura deflated before reaching the table",
  "karela sabzi that is bitter enough to end friendships",
  "chai with zero sugar and extra ginger — burns the soul",
  "cake that sank in the middle and was covered in cheap synthetic cream",
  "fried fish that smells like it was caught during the Harappan civilization",
  "khichdi served at a wedding buffet that nobody touched all night",
  "gulab jamun soaked in sugar syrup with zero mawa, pure dalda",
  "Swiggy order delivered 2 hours late and freezing cold",
  "Zomato gold member who begs for extra tissue papers and cutlery",
  "food blogger who pours liquid cheese on everything to hide lack of taste",
  "puts ketchup on biryani and thinks it is fusion cuisine",
  "claims to be on keto diet while secretly eating 4 butter naans",
  "orders salad on Swiggy but drinks 2 litres of sting energy drink",
  "treats tapri chai like a fine wine tasting session",
  "expired ration rice that even pigeons refuse to peck",
  "reheated pizza slice from 4 days ago with fossilized cheese",
  "energy drink addict whose blood is 90% caffeine and artificial colors"
];

export const ROAST_STYLE_INSTRUCTIONS: Record<string, string> = {
  HIGHWAY_DHABA_MASTER: "Highway dhaba bawarchi — screaming at the target like a burnt tandoori roti.",
  GORDON_RAMSAY_SCREAM: "Gordon Ramsay style — furious screaming 'IT'S RAW! YOU DONKEY!' at their life.",
  ZOMATO_1_STAR_CRITIC: "1-star Zomato reviewer — cold delivery, terrible hygiene, refund demanded.",
  FSSAI_FOOD_INSPECTOR: "FSSAI safety officer — listing toxic violations and expired kitchen hygiene.",
  PURANI_DILLI_HALWAI: "Old Delhi halwai — comparing target to stale dalda ghee and baasi sweets.",
  TAPRI_CHAIWALA_BURN: "Tapri chaiwala — boiling hot sarcastic burns over cutting chai.",
  HOSTEL_MESS_COOK: "Frustrated college mess cook — serving watery daal and hard truths.",
  STREET_FOOD_VLOGGER: "Sarcastic street food reviewer — exposing excessive cheese, butter, and lack of talent.",
  DELHI_MOMOS_WALA: "Street momos seller — mocking their soggy personality and red chutney audacity.",
  PANI_PURI_TEEKHA: "Pani puri bhaiya — pouring extra spicy reality water that makes their eyes water.",
  BIRYANI_GATEKEEPER: "Biryani purist — treating target like unwanted elaichi in mutton biryani.",
  DIET_NUTRITIONIST_SHAME: "Angry nutritionist — calculating their 0g nutritional value and 100% empty calories.",
  FAST_FOOD_CASHIER: "Bored cashier — 'Aapka order cancel ho gaya hai, aage badho.'",
  BURNT_MAGGI_CHEF: "Hostel midnight cook — burnt, stuck to pan, completely ruined recipe.",
  KITCHEN_MOTHER_SCOLD: "Desi mother — 'karele se bhi kadwa character hai tera, sharma ji ke bete se seekh.'",
};

export async function generateRoast(
  targetName: string,
  targetMessage: string,
  context: ChatMessage[] = []
): Promise<string> {
  const angle = ROAST_ANGLES[Math.floor(Math.random() * ROAST_ANGLES.length)];
  const style = ROAST_STYLES[Math.floor(Math.random() * ROAST_STYLES.length)];
  const randomSeed = Math.floor(Math.random() * 100000);
  const contextSize = 80 + Math.floor(Math.random() * 50);

  const contextStr = context.length > 0
    ? `\n\nRecent chat:\n${context.slice(-contextSize).map((m) => {
      const identity = m.username ? `@${m.username}` : (m.userId ? `ID: ${m.userId}` : "");
      const suffix = identity ? ` (${identity})` : "";
      return `${m.name}${suffix}: ${m.text}`;
    }).join("\n")}`
    : "";

  const styleGuide = ROAST_STYLE_INSTRUCTIONS[style] || ROAST_STYLE_INSTRUCTIONS.HIGHWAY_DHABA_MASTER;

  const prompt = `TARGET: ${targetName}
WHAT THEY SAID (ORDER/DISH): "${targetMessage}"${contextStr}

🎯 FOOD ROAST ANGLE: ${angle}
🎭 CHEF PERSONA: ${style} — ${styleGuide}
🎲 Unique Seed: ${randomSeed} (use this to make roast 100% unique)

MISSION: FRY them in boiling oil so hard they question their existence. Treat their SPECIFIC message as the PRIMARY dish to roast — quote it, mock its taste, burn it in the tandoor. Use their past chat messages as rotten ingredients/ammo. Make them CRY. Rula de inko.

Write 6-8 SHORT punchy lines. Each line = 1 standalone DARK brutal food burn. No essays. No filler. PURE DESI KITCHEN BEZZATI that makes the roasted person want to leave the table. 🔥`;

  const messages = [
    { role: "system", content: ROAST_SYSTEM },
    { role: "user", content: prompt },
  ];

  const raw = await callAIRace(gptProviders, messages, { temperature: 0.95, maxTokens: 400 }, "Roast");
  return sanitizeBotReply(raw) || raw;
}

// ═══════════════════════════════════════
//  RIZZ — Naughty & Rhyming Love Shayari with Name & Message 💋✨
// ═══════════════════════════════════════
const RIZZ_SYSTEM = `You are the ULTIMATE DESI RIZZLER & SHAYAR (शायर-ए-हुस्न).
You write heart-melting, super-rhyming, playfully NAUGHTY & FLIRTY love shayari (2-4 lines) for an Indian Telegram group.

🚨 CRITICAL RULES:

1. 🎯 TARGET'S NAME IS MANDATORY:
   - You MUST include the target person's name naturally in the shayari (e.g., "Sun [Name]...", "[Name] teri ye ada...", "[Name] ke ek lafz mein...", etc.).
   - Make it feel 100% personal, intimate, and dedicated to them!

2. 💬 CRAFTED DIRECTLY FROM THEIR MESSAGE:
   - Take what they said (their exact message / words from chat) and turn it into a naughty, flirty, seductive, playful shayari!
   - Tease them about their words, twist their statement into a flirtatious romantic pickup, and make them blush!

3. 🎵 SOLID PERFECT RHYME (MUST RHYME CLEANLY):
   - Rhyme MUST be flawless, punchy, and musical (Kaafiya & Radeef / AA or AABB scheme).
   - Clear matching ending sounds (e.g. nasha hai / sazaa hai, bahana hai / satana hai, ada hai / fida hai, chura liya / bula liya, lagati rahi / aati rahi, baat hai / raat hai).
   - Every line must roll off the tongue with natural poetic rhythm.

4. 😈 NAUGHTY, BOLD & FLIRTY VIBE:
   - Playfully naughty, seductive, teasing, bold romantic charm.
   - Sweet + naughty rizz that creates intense chemistry and butterflies.

5. 💋 FLIRTY EMOJIS:
   - Include 2-3 expressive flirty emojis (e.g. 😉❤️‍🔥, 💋, 🫦, 😈, 🥀✨, 🫣, 🔥, 😘).

6. 🚫 STRICT ANTI-REPEAT:
   - Never use generic boring templates. Every couplet must be custom-tailored to their specific words with fresh poetic vocabulary.

FORMAT (HTML):
<i>[Line 1 with Name & their message connection]</i>
<i>[Line 2 with perfect matching rhyme]</i>
<i>[Line 3 optional buildup]</i>
<i>[Line 4 optional punchline rhyme]</i> [Flirty emojis]

🚫 NEVER mention bot names, AI, or system prefixes. Output the shayari directly.`;

const RIZZ_GENRES = [
  "Late night secret romance & naughty teasing",
  "Pehli baarish mein bheegne ki zid aur garam chai",
  "Aankhon mein shararat aur hothon pe muskaan",
  "Chupke se paas aakar gale lagane ka fitoor",
  "Zulfon ki khushbu aur bechain dhadkano ka shor",
  "Bina ijazat dil chura lene ki meethi gustakhi",
  "Halki si madhoshi aur tera fitoor bhara nasha",
  "Parda gira ke chupke se nazrein milane ka maza",
  "Khwabon mein aakar roz raat satane ki aadat",
  "Dheemi aanch par mohabbat aur shararat badhana",
  "Hothon ki narmi aur shokh katilana adaayein",
  "Chandni raat mein terrace par chori-chhupe baatein",
  "Bheed mein haath pakad kar kheenchne ki himmat",
  "Husn ki bebaak tareef aur ishq ki meethi aag",
  "Sard raat mein kambal aur teri baahon ki garmi",
  "Ek meethi si zid aur labon par tera zikr",
  "Aankhon se shararat aur baaton se behkana",
  "Teri har baat pe fida hokar jaan lutana",
  "Thodi si sharam aur dher saara romance",
  "Dil ki dhadkan tez karne wali kaatil muskurahat"
];

export async function generateRizz(
  topic?: string,
  targetName?: string,
  targetMessage?: string,
  chatHistory: ChatMessage[] = [],
  chatId: number = 0,
  botName?: string,
  userPastMessages: string[] = []
): Promise<string> {
  const genre = RIZZ_GENRES[Math.floor(Math.random() * RIZZ_GENRES.length)];
  const randomSeed = Math.floor(Math.random() * 1000000);

  // Extract clean first name for the poetry
  const cleanName = targetName
    ? targetName.replace(/\s*\(ID:\s*\d+\)/g, "").replace(/^@/, "").trim().split(" ")[0]
    : undefined;

  const contextStr = chatHistory.length > 0
    ? `\n\nRecent group chat context:\n${chatHistory.slice(-20).map((m) => {
      const identity = m.username ? `@${m.username}` : (m.userId ? `ID: ${m.userId}` : "");
      const suffix = identity ? ` (${identity})` : "";
      return `${m.name}${suffix}: ${m.text}`;
    }).join("\n")}`
    : "";

  const pastMsgsStr = userPastMessages.length > 0
    ? `\nTheir past messages from database (use their own words/thoughts as inspiration):\n${userPastMessages.slice(-25).map((m) => `- "${m}"`).join("\n")}`
    : "";

  let prompt: string;
  if (cleanName && (targetMessage || userPastMessages.length > 0)) {
    const mainMsg = targetMessage ? `WHAT THEY SAID: "${targetMessage}"\n` : "";
    prompt = `TARGET PERSON'S NAME: ${cleanName}
${mainMsg}${pastMsgsStr}${contextStr}
POETIC MOOD: ${genre}

CRITICAL TASK:
- Write a 2 to 4 line rhyming NAUGHTY & FLIRTY love shayari dedicated to ${cleanName}.
- MANDATORY: Mention the name "${cleanName}" directly inside the shayari.
- MANDATORY: Base the shayari directly on what ${cleanName} said: "${targetMessage || userPastMessages[0]}".
- Ensure PERFECT, SOLID RHYME (Kaafiya + Radeef / AA or AABB scheme).
- Add playful/naughty flirty tone with 2-3 expressive emojis (e.g. 😉❤️‍🔥, 💋, 🫦, 🥀✨).
- Unique seed: ${randomSeed}`;
  } else if (cleanName) {
    prompt = `TARGET PERSON'S NAME: ${cleanName}
${pastMsgsStr}${contextStr}
POETIC MOOD: ${genre}

CRITICAL TASK:
- Write a 2 to 4 line rhyming NAUGHTY & FLIRTY love shayari for ${cleanName}.
- MANDATORY: Mention the name "${cleanName}" directly inside the shayari.
- Ensure PERFECT, SOLID RHYME (Kaafiya + Radeef / AA or AABB scheme).
- Add playful/naughty flirty tone with 2-3 expressive emojis (e.g. 😉❤️‍🔥, 💋, 🫦, 🥀✨).
- Unique seed: ${randomSeed}`;
  } else if (topic) {
    prompt = `TOPIC: ${topic}${contextStr}
POETIC MOOD: ${genre}

CRITICAL TASK:
- Write a 2 to 4 line rhyming NAUGHTY & FLIRTY love shayari about: ${topic}.
- Ensure PERFECT, SOLID RHYME (Kaafiya + Radeef / AA or AABB scheme).
- Add playful/naughty flirty tone with 2-3 expressive emojis (e.g. 😉❤️‍🔥, 💋, 🫦, 🥀✨).
- Unique seed: ${randomSeed}`;
  } else {
    prompt = `Write a 2 to 4 line rhyming NAUGHTY & FLIRTY love shayari for the chat.
${contextStr}
POETIC MOOD: ${genre}
- Ensure PERFECT, SOLID RHYME (Kaafiya + Radeef / AA or AABB scheme).
- Add playful/naughty flirty tone with 2-3 expressive emojis (e.g. 😉❤️‍🔥, 💋, 🫦, 🥀✨).
- Unique seed: ${randomSeed}`;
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
      { temperature: 0.98, maxTokens: 180 },
      gptProviders
    );
  } else {
    rawResult = await callAIRace(gptProviders, messages, { temperature: 0.98, maxTokens: 180 }, "Rizz");
  }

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
//  SHAYARI — AI Shayari Generator
// ═══════════════════════════════════════
const SHAYARI_SYSTEM = `You are a master Hinglish Shayari poet (Ghazal & Sher specialist).
Generate 1 beautiful, 4-line Hinglish Shayari (2 rhyming couplets) for an Indian Telegram chat.

CRITICAL QUALITY & RHYME RULES:
1. NATURAL & MEANINGFUL WORDS (MUST MAKE COMPLETE SENSE):
   - Every single word MUST be standard, meaningful Hinglish.
   - NEVER invent fake, broken, or nonsense words just to force a rhyme!
   - The shayari must carry genuine emotion, humor, or witty observation that makes sense when read.
2. ELEGANT END RHYME & METER ("mst rhyming sher"):
   - End words MUST rhyme naturally in Hinglish meter (AABB or AABA rhyme scheme).
   - Natural rhyming pairs (e.g. baat/raat, dil/mil, yaar/pyaar, paas/aas, zabaan/shaan, gaye/aaye, hai/sahe).
   - Metre must flow smoothly and read like a musical sher.
3. NO BOT MENTIONS:
   - NEVER mention the bot's name, bot username, or "bot".
   - Address ONLY the target user or what they said.
4. PURE HINGLISH ONLY:
   - Hindi/Urdu written in standard English alphabet. No Devanagari script.

EXAMPLES OF MEANINGFUL & RHYMING SHAYARI:

Example 1:
♥ ─────────────────── ♥
Teri har baat me alag hi meethas hai,
Tu door sahi par dil ke paas hai.
Tujhe dekhe bina din nahi guzarta,
Tu hi meri pehli aur aakhri aas hai.
♥ ─────────────────── ♥

Example 2:
♥ ─────────────────── ♥
Baatein teri sun kar sab muskura gaye,
Chat me dekho kitne log aa gaye.
Ek tera hi zikr hai har zabaan par,
Pura mood hi tum akele bana gaye.
♥ ─────────────────── ♥

STRICT OUTPUT FORMAT — follow this EXACTLY:
♥ ─────────────────── ♥
[line 1 - natural & rhyming]
[line 2 - natural & rhyming]
[line 3 - smooth setup]
[line 4 - punchline rhyming with line 1/2]
♥ ─────────────────── ♥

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
  botName?: string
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

  let prompt: string;
  if (targetName && currentMessage) {
    prompt = `Write a meaningful, beautifully rhyming ${genre} Hinglish shayari for ${targetName} who said: "${currentMessage}".
${contextStr}

RULES:
- Must be natural, smooth, and make complete sense.
- Use what ${targetName} said ("${currentMessage}") as inspiration.
- Flawless end-rhyme scheme (AABB or AABA).
- NO bot mentions.
- Seed: ${randomSeed}`;
  } else if (targetName) {
    prompt = `Write a meaningful, beautifully rhyming ${genre} Hinglish shayari dedicated to ${targetName}.
${contextStr}

RULES:
- Must be natural, smooth, and make complete sense.
- Flawless end-rhyme scheme (AABB or AABA).
- NO bot mentions.
- Seed: ${randomSeed}`;
  } else {
    prompt = `Write a meaningful, beautifully rhyming ${genre} Hinglish shayari based on recent chat context.
${contextStr}

RULES:
- Must be natural, smooth, and make complete sense.
- Flawless end-rhyme scheme (AABB or AABA).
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
      { temperature: 0.72, maxTokens: 180 },
      gptProviders
    );
  } else {
    rawResult = await callAIRace(gptProviders, messages, { temperature: 0.72, maxTokens: 180 }, "Shayari");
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
const VIBE_SYSTEM = `You are a "Vibe Checker" AI in an Indian Telegram group.
Analyze the recent chat and rate the group's current vibe.
CRITICAL RULE: NEVER repeat yourself. Every vibe check must be completely unique.

Rules:
- Language: PURE HINGLISH ONLY — Hindi words in English script
- Give an overall vibe rating from 🔥 (fire) to 💀 (dead)
- Analyze each active person based on their actual messages
- If they have a username, tag them with "@username"
- If they only have an ID, format as "Name (ID: 123456789)"
- Give a savage/funny group diagnosis
- CRITICAL: Use Telegram HTML formatting for structure:

STRICT OUTPUT FORMAT:
🌡️ <b>GROUP VIBE: [rating]/10 [emoji]</b>

👤 <b>[@username or Name (ID: xxx)]</b>
<i>Energy:</i> [1 word] [emoji]
<i>Vibe:</i> [funny 1-liner about their chat style]

[Repeat for each active person...]

💊 <b>Diagnosis:</b> <i>[funny savage 1-liner about the group]</i>

- Use <b>bold</b> for header, names, and diagnosis label
- Use <i>italic</i> for energy labels, vibe descriptions, and diagnosis text
- Add gaps between each person for readability
- Reference their actual messages for believability
- Make the diagnosis savage and relatable
- Keep it compact but detailed`;

export async function generateVibeCheck(chatHistory: ChatMessage[], lang: Lang = "hi"): Promise<string> {
  const historyStr = chatHistory.map((m) => {
    const identity = m.username ? `@${m.username}` : (m.userId ? `ID: ${m.userId}` : "");
    const suffix = identity ? ` (${identity})` : "";
    return `${m.name}${suffix}: ${m.text}`;
  }).join("\n");

  const messages = [
    { role: "system", content: VIBE_SYSTEM + getAILanguageInstruction(lang) },
    { role: "user", content: `Check the vibe of this chat:\n\n${historyStr}` },
  ];

  return callAIRace(gptProviders, messages, { temperature: 0.9, maxTokens: 250 }, "Vibe");
}

// ═══════════════════════════════════════
//  PSYCHO — Food Psycho Profile & Flavour Diagnosis 🍽️
// ═══════════════════════════════════════
export const FOOD_PSYCHO_THEMES = [
  "Bandra Aesthetic Matcha Latte & Avocado Toast scam energy",
  "Old Delhi Chandni Chowk overly sweet rabri jalebi sugar coma",
  "Kolkata pungent mustard fish & soggy puchka disaster",
  "Hyderabadi over-spiced biryani with a mouthful of hidden cloves",
  "Murthal highway dhaba 2kg white butter drowning in oil",
  "Hostel midnight electric kettle Maggi with burnt plastic smell",
  "South Indian ultra-sour rasam & rock-hard medu vada",
  "Gujarati farsan sugar overload mixed with spicy thepla",
  "Indori 5-sev poha chaotic energy",
  "Bihari coal-baked litti chokha with zero ghee",
  "Purani haveli halwai stale motichoor laddu with synthetic fragrance",
  "Local colony bakery dry rusk biscuit that crumbled into black tea",
  "Roadside mixed fruit juice made with questionable water",
  "Desi schezwan roadside burger abomination",
  "Gym bro unseasoned boiled chicken & chalky protein powder",
  "Wedding buffet cold gravy paneer that everyone avoided",
  "Kolhapuri tear-gas red chilli rassa",
  "Railway station platform lukewarm greasy bread pakora",
  "Pretentious organic vegan grass smoothie",
  "Spicy papdi chaat drenched in expired tamarind chutney"
];

export const FSSAI_RAID_THEMES = [
  "Industrial dye found in turmeric & artificial color in red chilli",
  "Sewer ice blocks used in roadside sugarcane juice & gola stalls",
  "Synthetic milk made of detergent, refined oil and urea",
  "Duplicate cottage cheese (paneer) made with palm oil & starch",
  "Recycled wedding banquet gravy boiled 7 days in a row",
  "Gutter water filled into counterfeit sealed mineral water bottles",
  "Expired cold storage meat with fake expiry stickers",
  "Chemical sweeteners 500x sweeter than sugar in festival sweets",
  "Chalk powder and white stone powder mixed in baking flour",
  "Shoe polish used to shine rotting apples on fruit carts",
  "Roadside momos filling tested positive for non-veg mystery cardboard",
  "Stale mobile oil used 50 times to deep fry roadside snacks",
  "Tea dust mixed with dried leather scraps and chemical coloring",
  "Adulterated mustard oil causing severe digestive rebellion",
  "Plastic rice and synthetic pulses imported from black market"
];

const PSYCHO_SYSTEM = `STRICT ZERO-PROFANITY POLICY: You are the MASTER TASTE & INGREDIENT PSYCHOMETRICIAN (Food Psycho Profiler).
Analyze the user's chat messages and build a savage, hilarious, and 100% UNIQUE FOOD PSYCHO PROFILE & FLAVOUR DIAGNOSIS.
Diagnose their mind, ego, vibe, and flaws through culinary taxonomy, unusual ingredients, taste defects, and kitchen psychology.

Rules:
- Hinglish (Hindi + English + Food/Kitchen slang)
- Food humor & dark comedy (🍽️🍳🌶️🧪🪰💀🔥)
- 🚨 STRICT ZERO-PROFANITY / NO-GAALI: NEVER use vulgar, sexual, or abusive curse words under any circumstances (no lund, chutiya, gaand, bhosadi, bhenchod, etc.). Keep it intellectual, witty, and clean comedy!
- Use Telegram HTML formatting: <b>bold</b>, <i>italic</i>, <pre>code block</pre>
- Reference their ACTUAL chat messages to diagnose their flavor defects
- STRICT NOVELTY: Never reuse generic tropes. Invent completely fresh food metaphors, bizarre dishes, and creative flavor descriptions tailored to this specific user!

STRICT OUTPUT FORMAT:
🍽️ <b>FOOD PSYCHO PROFILE: [Target Name]</b>

<i>[Flavor & Texture Diagnosis — a unique, vivid culinary metaphor describing their psychological vibe based on chat messages]</i>

<pre>
🥗 Dish Taxonomy: [Specific absurd culinary classification based on their chat]
🌶️ Mirchi/Spice: [e.g. 1/10 (Boiled turnip) or 100/10 (Battery acid)]
🪰 Hygiene Rating: [e.g. 0.2/5 ⭐️ (FSSAI sealed on arrival)]
🧪 Key Ingredients: [3-4 hilarious, hyper-specific psychological/food ingredients]
⚠️ Allergy Warning: [Specific hilarious side effect of interacting with them]
</pre>

<b>👨‍🍳 CHEF'S PSYCHO VERDICT:</b> <i>[Brutal summary roasting their personality by connecting their tagged and past messages into a failed culinary disaster]</i>

- PURE CONCISE WORDS — keep each bullet/line short and punchy
- Be creative, hilarious, and unapologetic`;

export interface ProfileOpts {
  /** The specific message the command replied to — becomes the profile's primary evidence. */
  taggedMessage?: string;
  /** Assembled group/user memories block from assembleContext, appended to the system prompt. */
  contextBlock?: string;
}

export async function generatePsychoProfile(targetName: string, userMessages: string[], opts: ProfileOpts = {}, lang: Lang = "hi"): Promise<string> {
  const messagesStr = userMessages.map((m) => `- ${m}`).join("\n");
  const randomTheme = FOOD_PSYCHO_THEMES[Math.floor(Math.random() * FOOD_PSYCHO_THEMES.length)];
  const randomSeed = Math.floor(Math.random() * 1000000);

  const taggedSection = opts.taggedMessage
    ? `\n🎯 TAGGED MESSAGE (they were caught saying THIS — make it the centerpiece of the food diagnosis, quote it):\n"${opts.taggedMessage}"\n`
    : "";

  const userPrompt = `User: ${targetName}${taggedSection}\nTheir past messages from database (supporting evidence — quote the telling ones as rotten ingredients):\n${messagesStr}\n\nCULINARY THEME INSPIRATION: ${randomTheme}\nUnique Random Seed: ${randomSeed}\n\nCreate a completely fresh, never-repeated Food Psycho Profile of ${targetName}. Use unique vocabulary!`;

  const messages = [
    { role: "system", content: PSYCHO_SYSTEM + (opts.contextBlock || "") + getAILanguageInstruction(lang) },
    { role: "user", content: userPrompt },
  ];

  const raw = await callAIWithFallback(qualityProviders, messages, { temperature: 1.05, maxTokens: 380 }, "Psycho", 12000);
  return sanitizeBotReply(raw) || raw;
}

// ═══════════════════════════════════════
//  EXPOSE — FSSAI Kitchen Raid & Food Adulteration Exposé 🚨
// ═══════════════════════════════════════
const EXPOSE_SYSTEM = `STRICT ZERO-PROFANITY POLICY: You are the CHIEF FSSAI FOOD SAFETY INSPECTOR raiding an illegal, unhygienic dhaba/kitchen.
Analyze the user's past chat messages and EXPOSE their hidden hypocrisies, fake flexes, contradictions, and cringe habits as ADULTERATED FOOD SCAMS & KITCHEN CRIMES.

Rules:
- Hinglish (Hindi + English + Desi food/raid slang)
- Food raid humor + emojis (🚨🔍🤢🧪🚫💀🔥)
- 🚨 STRICT ZERO-PROFANITY / NO-GAALI: NEVER use vulgar, sexual, or abusive curse words under any circumstances (no lund, chutiya, gaand, bhosadi, bhenchod, etc.). Keep it intellectual, witty, and clean comedy!
- Use Telegram HTML formatting: <b>bold</b>, <i>italic</i>, <pre>code block</pre>
- Reference ACTUAL chat messages as evidence of milawat (adulteration) and fake ingredients
- STRICT NOVELTY: Invent brand-new adulteration metaphors, lab test findings, and food crimes every time!

STRICT OUTPUT FORMAT:
🚨 <b>FSSAI RAID EXPOSÉ: [Target Name]</b>

<i>• Milawat #1: [Exposing their specific past message/habit as a specific food adulteration crime]</i>

<i>• Milawat #2: [Exposing another chat message/contradiction as a contaminated recipe flaw]</i>

<i>• Milawat #3: [Exposing a failed flex/habit as fake premium branding / expired inventory]</i>

<pre>🧪 LAB TEST REPORT (THE UGLY TRUTH)</pre>
<i>[Pure brutal food inspection analysis exposing what their chat personality actually is — zero nutritional value, chemical cringe]</i>

<b>🚫 FSSAI VERDICT & SEAL:</b> <i>[Savage closure shutting down their kitchen/dhaba/existence permanently!]</i>

- PURE CONCISE WORDS — each bullet/line short (few words max), no long essays
- Be brutal, creative, and quote their actual messages as confiscated evidence`;

export async function generateExpose(targetName: string, userMessages: string[], opts: ProfileOpts = {}, lang: Lang = "hi"): Promise<string> {
  const messagesStr = userMessages.map((m) => `- ${m}`).join("\n");
  const randomRaidTheme = FSSAI_RAID_THEMES[Math.floor(Math.random() * FSSAI_RAID_THEMES.length)];
  const randomSeed = Math.floor(Math.random() * 1000000);

  const taggedSection = opts.taggedMessage
    ? `\n🎯 TAGGED MESSAGE (the smoking gun / contaminated dish — build the raid AROUND this exact message, quote it):\n"${opts.taggedMessage}"\n`
    : "";

  const userPrompt = `User: ${targetName}${taggedSection}\nTheir past messages from database (confiscated evidence — pull the most incriminating adulterated ones):\n${messagesStr}\n\nFSSAI RAID SCANDAL THEME: ${randomRaidTheme}\nUnique Random Seed: ${randomSeed}\n\nConduct an FSSAI Kitchen Raid and expose ${targetName}'s ugly food scams with brand new creative references. No clichés!`;

  const messages = [
    { role: "system", content: EXPOSE_SYSTEM + (opts.contextBlock || "") + getAILanguageInstruction(lang) },
    { role: "user", content: userPrompt },
  ];

  const raw = await callAIWithFallback(qualityProviders, messages, { temperature: 1.05, maxTokens: 380 }, "Expose", 12000);
  return sanitizeBotReply(raw) || raw;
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
