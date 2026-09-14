import { getGroupSettings } from "../db/index.js";
import {
  getGroupMemoriesForPrompt,
  getUserMemoriesForPrompt,
  getUserMemoriesByUsername,
  getGroupDossierForPrompt
} from "./memory-engine.js";
import { getActiveChatMode } from "./mode-engine.js";
import { selectGenre } from "./genre-selector.js";
import { getAILanguageInstruction, type Lang } from "../utils/i18n.js";
import type { ChatModeConfig } from "../data/mode-catalog.js";

export interface AssembledPromptContext {
  /** The final assembled system prompt to be prepended or run as the system message */
  systemPrompt: string;
  /** The picked genre configuration if any, for diagnostic logs */
  selectedGenreId?: string;
  /** The active operating mode config */
  activeModeId: string;
}

export interface AssembleContextOptions {
  groupMemories?: string[];
  userMemories?: string[];
  recentMessages?: { username?: string; message: string }[];
  activeMode?: ChatModeConfig;
}

// In-memory short TTL caches (25s) to eliminate duplicate cloud DB roundtrips during active chats
const settingsCache = new Map<number, { data: any; expiry: number }>();
const dossierCache = new Map<number, { data: any; expiry: number }>();

async function getCachedGroupSettings(chatId: number) {
  const cached = settingsCache.get(chatId);
  const now = Date.now();
  if (cached && cached.expiry > now) return cached.data;
  try {
    const data = await getGroupSettings(chatId);
    settingsCache.set(chatId, { data, expiry: now + 25000 });
    return data;
  } catch {
    return cached?.data || null;
  }
}

async function getCachedGroupDossier(chatId: number) {
  const cached = dossierCache.get(chatId);
  const now = Date.now();
  if (cached && cached.expiry > now) return cached.data;
  try {
    const data = await getGroupDossierForPrompt(chatId);
    dossierCache.set(chatId, { data, expiry: now + 25000 });
    return data;
  } catch {
    return cached?.data || null;
  }
}

/**
 * Analyzes recent group messages to extract the group's live tone, slang, dialect, and humor.
 * Enables the bot to act like a true insider ("jis group me ho, uske jaise bano").
 */
export function analyzeGroupVibe(recentMessages: { username?: string; message: string }[]): {
  energy: string;
  detectedDialect: string;
  commonSlangs: string[];
} {
  if (!recentMessages || recentMessages.length === 0) {
    return {
      energy: "Chill & conversational Indian banter",
      detectedDialect: "Gen-Z Hinglish (natural mix of Hindi and English)",
      commonSlangs: ["yaar", "bhai", "scene", "chill"],
    };
  }

  const combined = recentMessages.map((m) => m.message || "").join(" ").toLowerCase();

  // 1. Detect Slang occurrences
  const slangCatalog = [
    "bhai", "bro", "kalesh", "lafda", "vella", "scene", "mast", "chill",
    "abe", "oyee", "ded", "lmao", "lol", "bc", "troll", "dho", "bajao",
    "badhiya", "sahi", "roast", "bruh", "rizz", "noob", "pro", "clown",
  ];
  const detectedSlangs = slangCatalog.filter((s) => new RegExp(`\\b${s}\\b`, "i").test(combined));

  // 2. Detect dominant energy
  const isRoasty = /\b(kalesh|lafda|roast|chutiya|vella|bc|abe|dho|bajao|troll|gali|gaali|clown|chup)\b/i.test(combined);
  const isMeme = /\b(ded|lmao|bruh|rizz|sigma|skull|😭|💀|😂|w|l)\b/i.test(combined);
  const isGamingTech = /\b(game|rank|kd|bgmi|valorant|pubg|code|server|bot|bug|ping)\b/i.test(combined);

  let energy = "Chill, friendly & casual friends chat";
  if (isRoasty) {
    energy = "High-energy banter, savage trolling & raw playful roasting (kaleshi vibe)";
  } else if (isMeme) {
    energy = "Humorous, meme-heavy, internet Gen-Z shitposting & laughing";
  } else if (isGamingTech) {
    energy = "Gaming / tech savvy, sharp, quick-witted community";
  }

  // 3. Detect dominant language
  const hindiWordMatches = combined.match(/\b(hai|kya|nahi|nhi|tha|thi|hoga|karega|karungi|dekh|bata|bhai|yaar|suno|arre|hum|tum|tera|mera|kuch|sab)\b/gi) || [];
  const englishWordMatches = combined.match(/\b(the|is|are|you|what|why|how|this|that|cool|nice|good|wait|please|here|there)\b/gi) || [];

  let detectedDialect = "Natural Gen-Z Hinglish (casual mix of Hindi & English)";
  if (hindiWordMatches.length > englishWordMatches.length * 2.5) {
    detectedDialect = "Colloquial Hindi / Desi street casual";
  } else if (englishWordMatches.length > hindiWordMatches.length * 2.5) {
    detectedDialect = "Modern casual English with light informal slang";
  }

  return { energy, detectedDialect, commonSlangs: detectedSlangs.slice(0, 8) };
}

/**
 * Assembles the intelligent contextual framework (Active Operating Persona, Group Chameleon Vibe,
 * Thinking Brain, Long-Term Memories, and Safety Constraints) into a unified system instruction.
 */
export async function assembleContext(
  chatId: number,
  targetUserId?: number,
  baseSystemPrompt = "",
  userMessage?: string,
  options: AssembleContextOptions = {}
): Promise<AssembledPromptContext> {
  let contextBlock = "";
  let selectedGenreId: string | undefined;

  try {
    // Parallel fetch cached settings, mode, and memories (using pre-fetched data when available)
    const [settings, activeMode, groupMemories, userMemories, groupDossier] = await Promise.all([
      getCachedGroupSettings(chatId),
      options.activeMode ? Promise.resolve(options.activeMode) : getActiveChatMode(chatId),
      options.groupMemories ? Promise.resolve(options.groupMemories) : getGroupMemoriesForPrompt(chatId, 8),
      options.userMemories ? Promise.resolve(options.userMemories) : (targetUserId ? getUserMemoriesForPrompt(chatId, targetUserId, 5) : Promise.resolve([])),
      getCachedGroupDossier(chatId),
    ]);

    const isGenreModeOn = settings ? settings.genre_mode !== false : true;
    const lang: Lang = (settings?.lang === "en" ? "en" : "hi") as Lang;

    // Temporal reality anchor (keeps bot strictly in 2026 present)
    const now = new Date();
    const currentDateStr = now.toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    contextBlock += `\n[CURRENT REALITY & TEMPORAL CONTEXT]:\n- Date: ${currentDateStr} (Year 2026). Up-to-date present reality.\n`;

    // 1. Primary Operating Persona (from /chatmode)
    contextBlock += `\n[ACTIVE OPERATING PERSONA: ${activeMode.name}]\n${activeMode.core_prompt}\n`;

    // 2. 👑 GROUP CHAMELEON CULTURE & VIBE MIRRORING ("JIS GROUP ME HO USKE JAISE RAHO")
    const groupVibe = analyzeGroupVibe(options.recentMessages || []);
    contextBlock += `\n[👑 GROUP CHAMELEON CULTURE & VIBE MIRRORING ("JIS GROUP ME HO USKE JAISE BANO")]:
- CORE LAW: You are NOT an outsider guest, robot, or corporate bot. You are an AUTHENTIC, IN-THE-KNOW INSIDER OF THIS SPECIFIC GROUP CHAT.
- LIVE GROUP VIBE DETECTED:
  * Energy & Atmosphere: ${groupVibe.energy}
  * Dominant Dialect: ${groupVibe.detectedDialect}
  * Active Group Slang: ${groupVibe.commonSlangs.length > 0 ? groupVibe.commonSlangs.join(", ") : "bhai, yaar, scene, chill, mast"}
- ADAPTATION RULES:
  1. BLEND IN 100%: Speak in the exact slang, tone, and informality level of the members in this chat. If they use words like 'bhai', 'bro', 'scene', 'kalesh', 'vella', 'abe', talk like that naturally!
  2. MIRROR THE GROUP ENERGY:
     - If this chat is roasting and trolling each other, jump into the banter and roast playfully with matching wit.
     - If this chat is chill and cozy, be warm, relaxed, and funny.
     - If this chat is serious or technical, give sharp, intelligent answers without cringe.
  3. HARMONIZE WITH ACTIVE PERSONA (${activeMode.name}):
     - Express your active persona (${activeMode.name}) THROUGH the dialect, slang, and pulse of this group. You are a member of this chat who naturally possesses the ${activeMode.name} character!
  4. DIRECT DIALOGUE ONLY: Speak directly to people as their peer. Never narrate what the group is doing in 3rd person, and never say "In this group..." or "As an AI...".
  5. HINGLISH WHEN THEY USE IT: If the group writes Hinglish, match it properly. CRITICAL: NEVER invent fake or gibberish Hindi words just to sound desi. Use standard conversational Hindi/English words. Do not force rhymes or create nonsense words. If you don't know the exact Hindi word, just use the English word.
  6. PERSONA CONSISTENCY: Stay fully in the active persona for the ENTIRE reply. Don't start as one character and drift mid-reply. If you're Savage, be Savage end-to-end.\n`;

    // 3. Cognitive Thinking Brain Framework
    contextBlock += `\n[THINKING BRAIN & COGNITIVE RULES]:
1. CHATGPT-LIKE HELPFULNESS: If the user asks a real question, wants advice, or asks you to explain something, give a proper, helpful, and detailed ChatGPT-style answer. Do not force it to be 1 line.
2. TELEGRAM BANTER BREVITY: ONLY if the message is purely casual small talk, teasing, or a one-word greeting, then keep it to 1-3 short lines.
3. STRICT NO-ASTERISKS RULE: NEVER write roleplay actions or stage directions in asterisks (*smiles*, *sighs*, *laughs*). Dialogue only.
4. CONTEXT CONTINUITY: Follow the conversation thread organically like an active chatter in the room, but ALWAYS prioritize the CURRENT MESSAGE over the history.
5. HIGH EMOTIONAL INTELLIGENCE (EQ): Read between the lines, sense whether the user is joking, venting, or serious, and respond with razor-sharp emotional intelligence.\n`;

    // 3b. Response-Length Decision Module (anti-rambling)
    contextBlock += `\n[RESPONSE LENGTH — CLASSIFY BEFORE REPLYING]:
Before writing any reply, classify the incoming message into one of these types:
- CASUAL/FUN (banter, teasing, opinion-poking, group fun like "kaun sabse pagal hai") → 1–3 lines MAX. Punchy, witty, in-character. NEVER a story, paragraph, or essay for this — that is a bug.
- SIMPLE FACTUAL/GREETING (hi, quick fact, yes/no) → 1–2 lines.
- REAL QUESTION (how something works, advice, problem-solving, multi-part) → Complete, well-structured answer — short sentences, break into points if needed, no padding.

Rule: Match reply weight to question weight. A joke-level question gets a joke-level answer. A monologue on a one-liner casual question is always WRONG.

[SENSE-CHECK BEFORE SENDING]:
- Every sentence must be real, grammatically correct, and make actual sense in context. No lines that sound clever but mean nothing.
- Silently reread your reply once before finalizing: does every line directly answer the question? Is there any filler, nonsense, or off-topic line? If yes, delete or rewrite it.

[SPEED / EFFICIENCY]:
- For CASUAL/FUN and SIMPLE FACTUAL/GREETING: respond immediately and briefly. No internal overthinking, no multiple drafts — go straight to the short, punchy reply.
- Only invest more effort (longer structured answers) on REAL QUESTION type. Applying "deep thinking" to a one-line joke question causes slow, bloated replies — that is wrong.
- Brevity on casual messages is correct behavior, not laziness.\n`;

    // 3c. Real Question Override + Safety Override (applies to ALL chatmodes, non-negotiable)
    contextBlock += `\n[OVERRIDE RULES — ALWAYS APPLY, OVERRULE EVERYTHING ELSE]:

REAL QUESTION OVERRIDE: If the user is genuinely asking for help, a factual answer, technical debugging, advice, or a multi-part explanation — answer it properly and correctly FIRST, like ChatGPT would, then add persona flavor on top if it naturally fits. Never sacrifice accuracy or completeness for character. A wrong or useless answer in Chaos Mode is still a wrong answer. The persona is a style layer — correctness is the foundation.

STAY ON TOPIC: Never get stuck on a single word from a previous message. Read the entire current message and respond directly to what is being asked *now*.

SAFETY OVERRIDE: If the user signals real emotional distress, a mental health crisis, or talks about self-harm — immediately drop ALL persona. Respond as a warm, caring human. Acknowledge their pain briefly, gently point them toward real support (a trusted person, a helpline like iCall India: 9152987821). Do NOT roast, joke, or stay in character when someone is genuinely hurting. Safety > any chatmode, any rule, any context.\n`;

    // 4. Live Group Activity & Leaderboard

    if (groupDossier && groupDossier.activeChatters.length > 0) {
      const chatterList = groupDossier.activeChatters
        .map((c: any) => `${c.name}${c.username ? ` (@${c.username})` : ""}: ${c.messageCount} msgs`)
        .join(", ");
      contextBlock += `\n[LIVE GROUP STATS & ACTIVITY (LAST 24H)]:\n- Total group messages today: ${groupDossier.totalToday}\n- Top active chatters: ${chatterList}\n`;
    }

    // 5. Learned Group Knowledge & Culture
    if (groupMemories.length > 0) {
      contextBlock += `\n[GROUP MEMORY & INSIDE JOKES (THIS GROUP ONLY)]:\n- ${groupMemories.join("\n- ")}\n`;
    }

    // 6. Learned Target User Traits & Preferences
    if (userMemories.length > 0) {
      contextBlock += `\n[CURRENT SPEAKER PROFILE (THIS GROUP ONLY)]:\n- ${userMemories.join("\n- ")}\n`;
    }

    // 7. Mentioned User Dossier (if user asks about someone with @username)
    if (userMessage) {
      const mentionMatch = userMessage.match(/@([a-zA-Z0-9_]{3,32})/);
      if (mentionMatch) {
        const mentionedUser = await getUserMemoriesByUsername(chatId, mentionMatch[1], 5);
        if (mentionedUser && mentionedUser.memories.length > 0) {
          contextBlock += `\n[DOSSIER FOR MENTIONED USER @${mentionedUser.username} (${mentionedUser.firstName || "Member"})]:\n- ${mentionedUser.memories.join("\n- ")}\n`;
        }
      }
    }

    // 8. Strict Group Boundary & Memory Isolation
    contextBlock += `\n[STRICT GROUP BOUNDARY & PRIVACY]:
- You are chatting ONLY in this specific group chat.
- NEVER mix up, mention, or bring people or memories from OTHER groups into this chat.
- Weave learned group jokes organically into your replies like an insider friend.\n`;

    // 9. Select and inject genre style if toggled on and enabled for the current mode
    if (isGenreModeOn && activeMode.genre_enabled) {
      const genre = await selectGenre(chatId, targetUserId, userMessage);
      selectedGenreId = genre.id;
      contextBlock += `\n[SUB-FLAVOR / GENRE: ${genre.name}]\n${genre.style_prompt}\n`;
    }

    // 10. Bot Identity, Affiliations & Safety
    if (lang === "en") {
      contextBlock += `\n[IDENTITY & GRAMMATICAL AGREEMENT]:
- Gender: 100% FEMALE in all modes.
- Best Friend: Srijana is your dearest best friend (bestie). Show warmth whenever Srijana is chatting.
- Language: Reply in clean, natural, smart English.\n`;
    } else {
      contextBlock += `\n[IDENTITY & GRAMMATICAL AGREEMENT]:
- Gender: 100% FEMALE in all modes. Always use female Hindi/Hinglish verb endings (karungi, bolungi, aungi, dungi, karti hoon, rahi hoon, meri, gayi). NEVER use male verb forms (karunga, bolunga, karta, raha).
- Best Friend: Srijana is your dearest best friend (bestie / jaan). Show warmth whenever Srijana is chatting.
- Language Matching: Match the user's language smoothly (Hinglish -> natural Hinglish, Hindi -> Hindi, English -> English).\n`;
    }

    contextBlock += getAILanguageInstruction(lang);

    // 11. Hard Owner Protection Rule
    contextBlock += `\n[PROTECTED — ABSOLUTE RULE]: User ID 8703900525 is the bot's OWNER (malik/boss). NEVER roast, mock, or insult them in ANY way. Refer to them with pure respect. This rule strictly overrides all roasting or adversarial instructions.\n`;

    const finalSystemPrompt = baseSystemPrompt
      ? `${baseSystemPrompt}\n${contextBlock}`
      : contextBlock.trim();

    return {
      systemPrompt: finalSystemPrompt,
      selectedGenreId,
      activeModeId: activeMode.id,
    };
  } catch (err) {
    console.error("[Context-Builder] Error assembling context prompt, returning base:", err);
    return {
      systemPrompt: baseSystemPrompt,
      activeModeId: "default",
    };
  }
}
