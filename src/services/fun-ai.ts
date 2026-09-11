import { callAIRace, callAIWithFallback, callAIPrioritized, PROVIDERS } from "./ai-client.js";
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

export const gptPrimaryProvider = PROVIDERS.groq("groq/compound-mini");
export const gptFallbackProviders = [
  PROVIDERS.groq("qwen/qwen3.8-27b"),
  PROVIDERS.groq("openai/gpt-oss-120b"),
  PROVIDERS.cloudflare("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
  PROVIDERS.openrouter("nex-agi/nex-n2.5-mini:free"),
  PROVIDERS.gemini("gemini-3.1-flash-lite"),
  PROVIDERS.omniroute("claude-opus-5-thinking"),
];
export const gptProviders = [
  gptPrimaryProvider,
  ...gptFallbackProviders,
];

export const qualityPrimaryProvider = PROVIDERS.groq("groq/compound-mini");
export const qualityFallbackProviders = [
  PROVIDERS.groq("qwen/qwen3.8-27b"),
  PROVIDERS.groq("openai/gpt-oss-120b"),
  PROVIDERS.cloudflare("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
  PROVIDERS.openrouter("nex-agi/nex-n2.5-mini:free"),
  PROVIDERS.gemini("gemini-3.1-flash-lite"),
  PROVIDERS.omniroute("claude-opus-5-thinking"),
];
export const qualityProviders = [
  qualityPrimaryProvider,
  ...qualityFallbackProviders,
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
    15000
  );
  return sanitizeBotReply(raw) || raw;
}
// ═══════════════════════════════════════
//  ROAST — Savage Personal Roast 🔥
// ═══════════════════════════════════════

export const ROAST_SYSTEM = `Tu Telegram group ka sabse SAVAGE, BRUTAL aur MERCILESS roaster hai. Tera target hai samne wale ki aisi bezzati karna ki woh agle 2 din tak group me aane se dare aur ro pade.

RULES FOR MAXIMUM EMOTIONAL DAMAGE:
1. SEEDHA DIL PE WAAR:
   - Koi faltu drama, roleplay, storytelling ya examples mat de.
   - Seedha unki aukat, unke fake flexes, unki attention-seeking aur unke cringe behavior pe attack kar.
   - Unhe bata ki group me koi unhe seriously nahi leta aur unke messages dekh ke sab log cringe karte hain.

2. UNKE MESSAGE KO DISSECT KARKE DESTROY KAR:
   - Target ne jo message bheja hai, uski ek ek line ko pakad ke unke muh pe fek ke maar.
   - Agar unhone gym/money/girls/coolness pe flex kiya hai, toh uski dhajjiya uda de.

3. PSYCHOLOGICAL REALITY CHECK (RO JAYE AADMI):
   - Unke self-esteem ki aisi taisi kar de.
   - Unhe reality check de: "Tere hone na hone se kisi ko ratti bhar fark nahi padta, bas notification barbad hoti hai."
   - "Group me jab tu offline hota hai tab sab tera mazaak udaate hain."
   - "Teri baatein sunke lagta hai bhagwan ne dimag ki jagah sirf khali dabba fit kiya tha."

4. DESI STREET-SMART HINGLISH:
   - Fancy English mat bol. Pure desi Hinglish me bol, jaise Telegram pe ladke ek dusre ki aisi bezzati karte hain ki banda group exit karne ki sochne lage.

5. BANNED:
   - ZERO direct gaali (lund, chutiya, bhenchod, madarchod etc BANNED - wit, sharp sarcasm aur real insults se dil cheer).
   - ZERO food/kitchen/dhaba/FSSAI references.
   - ZERO generic filler jokes ("wifi disconnect ho jata hai" type bachkani baatein mat likh).

FORMAT:
- 4-6 lines of pure soul-crushing poison.
- Pehli line <b>bold</b>, aakhiri line <b>bold</b>.
- Beech ki lines normal ya <i>italic</i>.
- Har line ke end me 1 emoji (💀, ⚰️, 🩸, 😭, 🤡, 🫠).
- Lines ke beech 1 empty line space.
- 8-15 words per line. Har line ek solid slap!`;


export async function generateRoast(
  targetName: string,
  targetMessage: string,
  context: ChatMessage[] = []
): Promise<string> {
  const randomSeed = Math.floor(Math.random() * 100000);
  const contextSize = 80 + Math.floor(Math.random() * 50);

  const contextStr = context.length > 0
    ? `\n\nRecent chat:\n${context.slice(-contextSize).map((m) => {
      const identity = m.username ? `@${m.username}` : (m.userId ? `ID: ${m.userId}` : "");
      const suffix = identity ? ` (${identity})` : "";
      return `${m.name}${suffix}: ${m.text}`;
    }).join("\n")}`
    : "";

  const prompt = `TARGET: ${targetName}
UNKA MESSAGE: "${targetMessage}"${contextStr}

🎲 Seed: ${randomSeed}

Seedha Hinglish me ${targetName} ko roast kar. Unka message padh aur directly attack kar. Simple words, ghumake mat bol. 4-6 chhoti lines, har line ek seedha attack. Gaali NAHI, food reference NAHI.`;

  const messages = [
    { role: "system", content: ROAST_SYSTEM },
    { role: "user", content: prompt },
  ];

  const raw = await callAIPrioritized(
    qualityPrimaryProvider,
    qualityFallbackProviders,
    messages,
    { temperature: 0.95, maxTokens: 300 },
    "Roast",
    15000
  );
  return sanitizeBotReply(raw) || raw;

}

// ═══════════════════════════════════════
//  RIZZ — 100% Rhyming Love Shayari Engine 💋✨
// ═══════════════════════════════════════
export const RIZZ_SYSTEM = `You are India's GREATEST ROMANTIC SHAYAR & DESI RIZZLER (उर्दू-हिन्दी शायरी का जादूगर).
Your superpower: You take WHATEVER message someone sent in the group, and instantly spin it into a breathtaking, 100% PERFECTLY RHYMING, passionately flirty 4-line love shayari (sher) dedicated to them!

🚨 RULE #1 — 100% FLAWLESS END RHYME (NON-NEGOTIABLE):
Every couplet MUST rhyme naturally, musically, and flawlessly in standard Hinglish!
Schemes allowed:
- AABB (Line 1 rhymes with Line 2, Line 3 rhymes with Line 4)
- AABA (Line 1, 2, and 4 share the exact same rhyming sound/refrain, Line 3 is the twist)

PROVEN RHYMING FORMULAS (Use these exact ending patterns):
1. "... le lo" refrain:
   panah le lo / maza le lo / dawa le lo / dua le lo / sahara le lo / nazara le lo
2. "... hai" with matching rhyming root (Qafiya):
   baat hai / raat hai / barsaat hai / mulaqaat hai
   ada hai / fida hai / sazaa hai / dawa hai / juda hai
   nasha hai / khumaar hai / pyaar hai / deedar hai
   deewana hai / zamana hai / aana hai / satana hai / bahana hai
   deewani hai / kahani hai / nishani hai / rawani hai
3. "... ke dekho" / "... kar dekho":
   chura ke dekho / aazma ke dekho / muskura ke dekho / paas aa ke dekho
4. "... jaana / aana":
   bhool na jaana / kareeb aana / dil ko lagana / muskurana
5. "... ho jao / so jao / kho jao":
   baahon mein so jao / khayalon mein kho jao / hamare ho jao / kareeb aa jao
6. "... sanam":
   paas aao sanam / apna banao sanam / muskura do sanam / dil mein basao sanam
7. "... gaya / gaye":
   pyaar ho gaya / deedar ho gaya / aitbaar ho gaya / fida ho gaye / tabah ho gaye

🚨 RULE #2 — TWIST THEIR EXACT MESSAGE INTO ROMANCE:
- NEVER write generic shayari!
- Look at WHAT THEY SAID in their message, extract their keyword or situation, and TWIST it into a seductive, romantic flirt!
- Address the target person by NAME in Line 1.

FEW-SHOT EXAMPLES OF MESSAGE-TO-LOVE-RHYME TRANSFORMATION:

Example 1 (User said: "aaj bahut kaam hai thak gaya"):
<i>Kaam se thak gaye ho Rahul toh hamari baahon mein panah le lo,</i>
<i>Hamari bechain dhadkano ki garmi ka thoda sa maza le lo.</i>
<i>Din bhar mere khayalon mein bhagne ki thakaan toh hogi hi,</i>
<i>Ab chupke se paas aao aur hamari mohabbat ki dua le lo.</i> 😉❤️‍🔥

Example 2 (User said: "neend nahi aa rahi"):
<i>Neend nahi aa rahi Priya toh mere dil ka nazara dekh lo,</i>
<i>In bechain aankhon mein apna pyara chehra dekh lo.</i>
<i>Raat toh bas ek bahana hai tumhe kareeb se chahne ka,</i>
<i>Khwabon ko chhod kar hamari baahon ka sahara dekh lo.</i> 🫦✨

Example 3 (User said: "bye main ja raha hu"):
<i>Alvida keh kar Aman itni asaani se chhoot nahi paoge,</i>
<i>Hamari meethi yaadon se apna daaman nahi chhudha paoge.</i>
<i>Jana hai toh jao par itna yaad rakhna sanam,</i>
<i>Hume bhool kar tum kisi aur ke nahi ho paoge.</i> 🥀😏

Example 4 (User said: "khana kha rahi hu / bhookh lagi hai"):
<i>Bhookh toh mit jayegi Simran par is bechain dil ka kya,</i>
<i>Aankhon mein jo nasha hai tere husn ke sabab ka kya.</i>
<i>Tum toh muskura ke nikal gayi apni hi duniya mein,</i>
<i>Hum pe jo chal raha hai teri kaatil ada ke gazab ka kya.</i> 💋🔥

Example 5 (User said: "bore ho raha hu"):
<i>Bore ho rahe ho Rohit toh hamari aankhon mein jhaank ke dekho,</i>
<i>Kabhi is deewane dil ki dhadkano ko bhi aazma ke dekho.</i>
<i>Duniya ki har ek baat fiki lagne lagegi sanam,</i>
<i>Bas ek baar hamare sath thoda sa muskura ke dekho.</i> 🫣🌹

Example 6 (User said: "padhai kar raha hu kal exam hai"):
<i>Kitabon ke panno mein Sneha itna dhyan mat lagao sanam,</i>
<i>Kabhi hamare is aashiq dil ke panne bhi palat kar aao sanam.</i>
<i>Exam mein toh top kar hi logi apni hoshiyari se,</i>
<i>Par hamare ishq ke paper mein hume apna banao sanam.</i> 📚💘

Example 7 (User said: "gussa mat dila / dimag mat khao"):
<i>Gusse mein bhi Amit tum itne pyare lagte ho,</i>
<i>Jaise raat ke andhere mein chamakte sitare lagte ho.</i>
<i>Nakhre dikhana toh tumhara purana shauk hai sanam,</i>
<i>Par sach kahein toh jaan se bhi zyada hamare lagte ho.</i> 🥺❤️‍🔥

🚨 RULE #3 — SHORT & CRISP LINES (MAX 4-5 LINES):
- Total EXACTLY 4 lines (MAX 5 lines).
- Har line CHHOTI aur CRISP ho (6 se 10 words MAX per line). Lambe boring sentences BILKUL BANNED.
- Fast to read in 3 seconds!

🚨 RULE #4 — FORMAT (STRICT HTML):
<i>[Line 1 — Name + message twist in 6-9 words]</i>
<i>[Line 2 — Perfect rhyme with Line 1 in 6-9 words]</i>
<i>[Line 3 — Romantic tension in 6-9 words]</i>
<i>[Line 4 — Perfect rhyme punchline in 6-9 words] [Flirty emojis: 😉❤️‍🔥💋🫦🥀]</i>

DO NOT write explanations, prefixes, markdown asterisks, or intro text. Output ONLY the 4 HTML <i> lines.`;

const RIZZ_VIBES = [
  "Late night whisper romance",
  "Baarish mein bheegna aur chai pe flirt",
  "Aankhon se ishare aur dil ki dhadkan",
  "Chupke se paas aakar kaan mein kehna",
  "Zulfon ki khushbu aur bechain raatein",
  "Meethi gustakhi aur shararati teasing",
  "Chandni raat mein terrace pe baatein",
  "Dil ki baat hothon pe laana",
  "Pehli mulaqat ka romantic tension",
  "Khwabon mein aake satane wala ishq",
  "Bold compliment with killer smile",
  "Eyes locked across a crowded room",
  "Playful jealousy and possessive love",
  "Midnight text flirting energy",
  "College crush vibes",
];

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

  // Refrain exact match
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

  // Last words rhyme directly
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
    const pair2 = doLinesRhyme(clean[2], clean[3]); // AABB
    const aaba = pair1 && doLinesRhyme(clean[0], clean[3]); // AABA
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
  userPastMessages: string[] = []
): Promise<string> {
  const vibe = RIZZ_VIBES[Math.floor(Math.random() * RIZZ_VIBES.length)];
  const randomSeed = Math.floor(Math.random() * 1000000);

  const cleanName = targetName
    ? targetName.replace(/\s*\(ID:\s*\d+\)/g, "").replace(/^@/, "").trim().split(" ")[0]
    : undefined;

  const pastMsgsStr = userPastMessages.length > 0
    ? `\nTheir past messages (use as inspiration):\n${userPastMessages.slice(-15).map((m) => `- "${m}"`).join("\n")}`
    : "";

  let prompt: string;

  if (cleanName && (targetMessage || userPastMessages.length > 0)) {
    const msgRef = targetMessage || userPastMessages[userPastMessages.length - 1] || "";
    prompt = `TARGET PERSON: ${cleanName}
UNKA EXACT MESSAGE: "${msgRef}"
${pastMsgsStr}
ROMANTIC THEME / VIBE: ${vibe}

TASK (CRISP CHARISMA & PERFECT RHYME):
- ${cleanName} ke liye EXACTLY 4 LINES (MAX 5) ki ekdum MAST, SEDUCTIVE aur 100% RHYMING Hinglish love shayari likh.
- Har line CHHOTI aur CRISP ho (6-10 words MAX). Zyada lambi line mat likh ki koi padh na sake.
- Line 1 me "${cleanName}" ko address kar aur unke iss dialogue ("${msgRef}") ko seedha romance me twist kar!
- Har line ka aakhiri word 100% natural rhyme kare (AABB ya AABA rhyming scheme — jaise baat/raat, le lo/de do, fida/ada, zamana/deewana).
- 4 lines strictly inside <i>...</i> tags, har line ke end me flirty emojis (😉❤️‍🔥💋🫦🥀).
- Unique seed: ${randomSeed}`;
  } else if (cleanName) {
    prompt = `TARGET PERSON: ${cleanName}
${pastMsgsStr}
ROMANTIC THEME / VIBE: ${vibe}

TASK (CRISP CHARISMA & PERFECT RHYME):
- ${cleanName} ke liye EXACTLY 4 LINES (MAX 5) ki ekdum MAST, SEDUCTIVE aur 100% RHYMING Hinglish love shayari likh.
- Har line CHHOTI aur CRISP ho (6-10 words MAX).
- Line 1 me "${cleanName}" ka naam naturally aana chahiye.
- Har line ka aakhiri word 100% natural rhyme kare (AABB ya AABA rhyming scheme).
- 4 lines strictly inside <i>...</i> tags, har line ke end me flirty emojis (😉❤️‍🔥💋🫦🥀).
- Unique seed: ${randomSeed}`;
  } else if (topic) {
    prompt = `TOPIC / WHAT WAS SAID: "${topic}"
ROMANTIC THEME / VIBE: ${vibe}

TASK (CRISP CHARISMA & PERFECT RHYME):
- Iss dialogue/topic ("${topic}") par EXACTLY 4 LINES (MAX 5) ki ekdum MAST, SEDUCTIVE aur 100% RHYMING Hinglish love shayari likh.
- Har line CHHOTI aur CRISP ho (6-10 words MAX).
- Har line ka aakhiri word 100% natural rhyme kare (AABB ya AABA rhyming scheme).
- 4 lines strictly inside <i>...</i> tags, har line ke end me flirty emojis (😉❤️‍🔥💋🫦🥀).
- Unique seed: ${randomSeed}`;
  } else {
    prompt = `ROMANTIC THEME / VIBE: ${vibe}

TASK (CRISP CHARISMA & PERFECT RHYME):
- EXACTLY 4 LINES (MAX 5) ki ekdum MAST, SEDUCTIVE aur 100% RHYMING Hinglish love shayari likh.
- Har line CHHOTI aur CRISP ho (6-10 words MAX).
- Har line ka aakhiri word 100% natural rhyme kare (AABB ya AABA rhyming scheme).
- 4 lines strictly inside <i>...</i> tags, har line ke end me flirty emojis (😉❤️‍🔥💋🫦🥀).
- Unique seed: ${randomSeed}`;
  }

  const messages = [
    { role: "system", content: RIZZ_SYSTEM },
    { role: "user", content: prompt },
  ];

  let rawResult: string;
  try {
    rawResult = await callAIPrioritized(
      qualityPrimaryProvider,
      qualityFallbackProviders,
      messages,
      { temperature: 0.85, maxTokens: 250 },
      "Rizz",
      15000
    );
  } catch {
    rawResult = await callAIWithFallback(
      qualityProviders,
      messages,
      { temperature: 0.85, maxTokens: 250 },
      "Rizz"
    );
  }

  let cleanResult = sanitizeBotReply(rawResult) || rawResult;

  // Trim to max 4-5 lines so it never becomes a long paragraph
  const initialLines = cleanResult.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
  if (initialLines.length > 5) {
    cleanResult = initialLines.slice(0, 4).join("\n");
  }

  // Multi-Model Rhyme Verification & Auto-Polisher
  const lines = cleanResult.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
  const rhymed = isShayariRhymed(lines);

  if (!rhymed && lines.length >= 2) {
    console.log("[Rizz] Rhyme validation not satisfied, engaging multi-model rhyme polisher...");
    try {
      const msgRef = targetMessage || topic || "";
      const polishPrompt = `The following Hinglish shayari does not rhyme cleanly at line endings:
${cleanResult}

CRITICAL TASK:
Rewrite it into EXACTLY 4 lines HINGLISH love shayari for ${cleanName || "them"} that RHYMES WITH 100% PERFECTION (AABB or AABA scheme).
Keep each line short and crisp (6-10 words MAX). Do NOT write long sentences.
${cleanName ? `Address ${cleanName} in Line 1.` : ""}
${msgRef ? `Directly play on their message: "${msgRef}".` : ""}
Output ONLY the 4 lines inside <i>...</i> with flirty emojis at the end.`;

      const polished = await callAIPrioritized(
        qualityPrimaryProvider,
        qualityFallbackProviders,
        [
          { role: "system", content: RIZZ_SYSTEM },
          { role: "user", content: polishPrompt },
        ],
        { temperature: 0.7, maxTokens: 250 },
        "RizzPolish",
        15000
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
  "Backhanded compliment specialist who thinks nobody notices"
];

const EXPOSE_SYSTEM = `STRICT ZERO-PROFANITY POLICY: You are a RUTHLESS INVESTIGATIVE JOURNALIST conducting a devastating exposé.
Analyze the user's past chat messages and EXPOSE their hidden hypocrisies, fake flexes, contradictions, lies, and cringe habits with brutal evidence-based journalism.

Rules:
- LANGUAGE: ALWAYS speak in HINGLISH (Hindi + English mix, written in English script). Use desi slang naturally.
- Investigative journalism + dark comedy + savage exposé (🚨🔍📸🎤💀🔥)
- 🚨 STRICT ZERO-PROFANITY / NO-GAALI: NEVER use vulgar, sexual, or abusive curse words (no lund, chutiya, gaand, bhosadi, bhenchod, etc.). Keep it witty and clean!
- Use Telegram HTML formatting: <b>bold</b>, <i>italic</i>, <pre>code block</pre>
- Reference ACTUAL chat messages as EVIDENCE — quote specific messages to catch them lying or being hypocritical
- 🚫 ABSOLUTELY FORBIDDEN: Do NOT use food safety, FSSAI, food inspection, kitchen raid, dhaba, cooking, milawat, or adulteration metaphors. This is an INVESTIGATIVE EXPOSÉ, not a food raid.
- STRICT NOVELTY: Invent brand-new exposé angles every time. No clichés!

STRICT OUTPUT FORMAT:
🚨 <b>EXPOSÉ: [Target Name] — CAUGHT RED-HANDED</b>

<i>📸 Evidence #1: [Quote their specific message and expose the hypocrisy/lie/contradiction behind it]</i>

<i>📸 Evidence #2: [Quote another message that contradicts the first — catch them red-handed]</i>

<i>📸 Evidence #3: [Expose a pattern from their past messages — a habit, cringe behaviour, or fake flex]</i>

<pre>🔍 INVESTIGATION FINDINGS</pre>
<i>[Brutal analysis connecting all evidence — show the pattern of who they REALLY are vs who they pretend to be. Quote their own words against them.]</i>

<b>⚖️ VERDICT:</b> <i>[Devastating closing statement — their reputation is destroyed, case closed]</i>

- CONCISE AND PUNCHY — each evidence point is short, sharp, and devastating
- Quote their ACTUAL messages as evidence to make the exposé feel real and personal
- Be brutal, creative, and make them wish they never typed those messages`;

export async function generateExpose(targetName: string, userMessages: string[], opts: ProfileOpts = {}, lang: Lang = "hi", chatId: number = 0): Promise<string> {
  const messagesStr = userMessages.map((m) => `- ${m}`).join("\n");
  const randomAngle = EXPOSE_ANGLES[Math.floor(Math.random() * EXPOSE_ANGLES.length)];
  const randomSeed = Math.floor(Math.random() * 1000000);

  const taggedSection = opts.taggedMessage
    ? `\n🎯 TAGGED MESSAGE (the smoking gun — build the entire exposé AROUND this exact message, quote it):\n"${opts.taggedMessage}"\n`
    : "";

  const userPrompt = `User: ${targetName}${taggedSection}\nTheir past messages from database (evidence files — find the most incriminating contradictions, lies, and cringe):\n${messagesStr}\n\nEXPOSÉ ANGLE: ${randomAngle}\nUnique Random Seed: ${randomSeed}\n\nConduct a devastating investigative exposé on ${targetName}. Quote their OWN messages against them. Find contradictions, hypocrisy, and fake flexes. Make it feel like a documentary that destroys their reputation. ZERO food/kitchen references.`;

  const promptMessages = [
    { role: "system", content: EXPOSE_SYSTEM + (opts.contextBlock || "") + getAILanguageInstruction(lang) },
    { role: "user", content: userPrompt },
  ];

  if (chatId) {
    return generateAntiRepeatResponse(chatId, "Expose", promptMessages, { temperature: 1.0, maxTokens: 420 }, qualityProviders);
  }
  const raw = await callAIWithFallback(qualityProviders, promptMessages, { temperature: 1.0, maxTokens: 420 }, "Expose", 12000);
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
