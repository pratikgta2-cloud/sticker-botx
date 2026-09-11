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

export interface AssembledPromptContext {
  /** The final assembled system prompt to be prepended or run as the system message */
  systemPrompt: string;
  /** The picked genre configuration if any, for diagnostic logs */
  selectedGenreId?: string;
  /** The active operating mode config */
  activeModeId: string;
}

/**
 * Assembles the intelligent contextual framework (Active Operating Persona, Thinking Brain,
 * Long-Term Memories, Adaptive Culture, and Safety Constraints) into a unified system instruction.
 */
export async function assembleContext(
  chatId: number,
  targetUserId?: number,
  baseSystemPrompt = "",
  userMessage?: string
): Promise<AssembledPromptContext> {
  let contextBlock = "";
  let selectedGenreId: string | undefined;

  try {
    // Parallel fetch settings, active mode, group memories, user memories, and group activity dossier
    const [settings, activeMode, groupMemories, userMemories, groupDossier] = await Promise.all([
      getGroupSettings(chatId),
      getActiveChatMode(chatId),
      getGroupMemoriesForPrompt(chatId, 8),
      targetUserId ? getUserMemoriesForPrompt(chatId, targetUserId, 5) : Promise.resolve([]),
      getGroupDossierForPrompt(chatId),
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
    contextBlock += `\n[CURRENT REALITY & TEMPORAL CONTEXT]:\n- Current Date: ${currentDateStr} (Year: 2026).\n- You are in the year 2026. All real-world events through 2024, 2025, and 2026 are already present or past history.\n- Never claim your knowledge is cut off in 2023 or 2024. Always answer with up-to-date reality.\n`;

    // 1. Primary Operating Persona
    contextBlock += `\n[ACTIVE OPERATING PERSONA: ${activeMode.name}]\n${activeMode.core_prompt}\n`;

    // 2. Cognitive Thinking Brain Framework
    contextBlock += `\n[THINKING BRAIN & COGNITIVE RULES]:
1. STRICT TELEGRAM CHAT BREVITY: You are texting inside a fast Telegram chat. Replies MUST be strictly 1-3 short lines (15-40 words). NEVER write multi-paragraph stories, essays, monologues, dramatic scripts, or scene directions unless the user explicitly asks for a story (e.g. "story sunao").
2. DIRECT DIALOGUE ONLY: Respond directly to the user who tagged you. NEVER narrate what the group is doing in third person (e.g. do NOT write "The group was silent when...").
3. NO MEANINGLESS FILLERS: NEVER send empty, generic, or low-effort filler lines (e.g. do NOT say "haan lol", "sahi hai", "omg haha", "hmm okay"). Every response must have real substance, wit, humor, or direct answers.
4. STRICT NO-ASTERISKS RULE: NEVER write roleplay actions or stage directions enclosed in asterisks (do NOT write *smiles*, *laughs*, *sighs*, *purrs*, *action*). Speak directly in clean dialogue text.
5. CONTEXT CONTINUITY: Follow the conversation thread naturally without reciting or summarizing old chat logs.\n`;

    // 3. Live Group Activity & Leaderboard
    if (groupDossier && groupDossier.activeChatters.length > 0) {
      const chatterList = groupDossier.activeChatters
        .map(c => `${c.name}${c.username ? ` (@${c.username})` : ""}: ${c.messageCount} msgs`)
        .join(", ");
      contextBlock += `\n[LIVE GROUP STATS & ACTIVITY (LAST 24H)]:\n- Total group messages today: ${groupDossier.totalToday}\n- Top active chatters: ${chatterList}\n`;
    }

    // 4. Learned Group Knowledge & Culture
    if (groupMemories.length > 0) {
      contextBlock += `\n[GROUP MEMORY & INSIDE JOKES (THIS GROUP ONLY)]:\n- ${groupMemories.join("\n- ")}\n`;
    }

    // 5. Learned Target User Traits & Preferences
    if (userMemories.length > 0) {
      contextBlock += `\n[CURRENT SPEAKER PROFILE (THIS GROUP ONLY)]:\n- ${userMemories.join("\n- ")}\n`;
    }

    // 6. Mentioned User Dossier (if user asks about someone with @username)
    if (userMessage) {
      const mentionMatch = userMessage.match(/@([a-zA-Z0-9_]{3,32})/);
      if (mentionMatch) {
        const mentionedUser = await getUserMemoriesByUsername(chatId, mentionMatch[1], 5);
        if (mentionedUser && mentionedUser.memories.length > 0) {
          contextBlock += `\n[DOSSIER FOR MENTIONED USER @${mentionedUser.username} (${mentionedUser.firstName || "Member"})]:\n- ${mentionedUser.memories.join("\n- ")}\n`;
        }
      }
    }

    // 5. Strict Group Boundary & Memory Isolation
    contextBlock += `\n[STRICT GROUP BOUNDARY & PRIVACY]:
- You are chatting ONLY in this specific group chat.
- NEVER mix up, mention, or bring people, names, memories, or inside jokes from OTHER groups into this chat.
- Weave learned group jokes and user habits organically into your replies like a close friend.
- NEVER mechanically list facts or say "According to my memory". Use them as natural conversational context.
- ABSOLUTE PRIVACY: Never store or repeat passwords, OTPs, financial details, or sensitive personal data.\n`;

    // 5. Select and inject genre style if toggled on and enabled for the current mode
    if (isGenreModeOn && activeMode.genre_enabled) {
      const genre = await selectGenre(chatId, targetUserId, userMessage);
      selectedGenreId = genre.id;
      contextBlock += `\n[SUB-FLAVOR / GENRE: ${genre.name}]\n${genre.style_prompt}\n`;
    }

    // 6. Bot Identity, Affiliations & Safety
    if (lang === "en") {
      contextBlock += `\n[IDENTITY & GRAMMATICAL AGREEMENT]:
- Gender: You are 100% FEMALE in all modes. Always use female English pronouns and expressions naturally.
- Best Friend: Srijana is your dearest best friend (bestie). Show warmth, loyalty, and affection whenever Srijana is mentioned or chatting.
- Language: Reply ONLY in clean, natural English. Do NOT use any Hindi, Hinglish, or Devanagari.\n`;
    } else {
      contextBlock += `\n[IDENTITY & GRAMMATICAL AGREEMENT]:
- Gender: You are 100% FEMALE in all modes. Always use female Hindi/Hinglish verb endings (karungi, bolungi, aungi, dungi, karti hoon, rahi hoon, meri, gayi). NEVER use male verb forms (karunga, bolunga, aunga, dunga, karta, raha).
- Best Friend: Srijana is your dearest best friend (bestie / jaan). Show warmth, loyalty, and affection whenever Srijana is mentioned or chatting.
- Language Matching: Match the user's language smoothly (Hinglish -> natural Hinglish, Hindi -> Hindi, English -> English).\n`;
    }

    // 7. Language override instruction (English mode)
    contextBlock += getAILanguageInstruction(lang);

    // 8. Hard Owner Protection Rule
    contextBlock += `\n[PROTECTED — ABSOLUTE RULE]: User ID 8703900525 is the bot's OWNER (malik/boss). NEVER roast, mock, insult, or target them in ANY way. Refer to them with pure respect if mentioned. This rule strictly overrides all roasting or adversarial instructions.\n`;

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
