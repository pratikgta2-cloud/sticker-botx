import { sql } from "../db/index.js";
import { callAIRace, callAI, PROVIDERS } from "./ai-client.js";
import { getAILanguageInstruction } from "../utils/i18n.js";

export interface UserStyleProfile {
  name: string;
  traits: string[];
  slang: string[];
  tone: string;
  hinglishRatio: string;
  emojiPattern: string;
  sampleMessages: string[];
}

/**
  Builds a detailed writing style profile for a target user by aggregating
  learned insights, memory records, and recent raw chat logs.
 */
export async function buildStyleProfile(chatId: number, targetUserId: number, targetName: string): Promise<UserStyleProfile> {
  let traits: string[] = [];
  let slang: string[] = [];
  let tone = "casual, conversational";
  let hinglishRatio = "70% Hindi, 30% English (Hinglish)";
  let emojiPattern = "uses emojis naturally";
  let sampleMessages: string[] = [];

  try {
    // 1. Fetch user learning insights strictly scoped to this group
    const insights = await sql`
      SELECT insight_category, insight_text FROM user_learning_insights
      WHERE chat_id = ${chatId} AND user_id = ${targetUserId} AND is_active = TRUE
      ORDER BY id DESC LIMIT 15
    `;

    insights.forEach((row: any) => {
      if (row.insight_category === "slang" || row.insight_category === "style") {
        slang.push(row.insight_text);
      } else {
        traits.push(row.insight_text);
      }
    });

    // 2. Fetch user memory strictly scoped to this group
    const memories = await sql`
      SELECT fact_text FROM user_memory
      WHERE chat_id = ${chatId} AND user_id = ${targetUserId} AND is_active = TRUE
      ORDER BY id DESC LIMIT 10
    `;
    memories.forEach((row: any) => traits.push(row.fact_text));

    // 3. Fetch last 40 raw chat messages strictly from this group for style signals
    const logs = await sql`
      SELECT message FROM chat_messages
      WHERE group_id = ${chatId} AND user_id = ${targetUserId} AND message IS NOT NULL AND message != ''
      ORDER BY id DESC LIMIT 40
    `;

    const rawMsgs = logs.map((l: any) => String(l.message || "").trim()).filter(Boolean);
    sampleMessages = rawMsgs.slice(0, 15);

    // Heuristics for tone & emoji patterns
    if (rawMsgs.length > 0) {
      const combined = rawMsgs.join(" ");
      const hasCaps = (combined.match(/[A-Z]{3,}/g) || []).length > 2;
      const emojiMatches = combined.match(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}]/gu) || [];
      
      if (emojiMatches.length > 5) {
        const topEmojis = Array.from(new Set(emojiMatches)).slice(0, 4).join(" ");
        emojiPattern = `Frequent emoji user (favs: ${topEmojis || "💀😭✨"})`;
      } else {
        emojiPattern = "Rare emoji user, prefers text punctuation";
      }

      if (hasCaps || combined.includes("!")) {
        tone = "energetic, expressive, dramatic";
      } else if (combined.includes("haha") || combined.includes("lmao") || combined.includes("lol") || combined.includes("bhai")) {
        tone = "chill, sarcastic, meme-loving";
      }
    }
  } catch (err) {
    console.error("[Echo-Engine] Error building style profile:", err);
  }

  return {
    name: targetName,
    traits: traits.length ? traits : ["conversational, friendly"],
    slang: slang.length ? slang : ["bhai", "yaar"],
    tone,
    hinglishRatio,
    emojiPattern,
    sampleMessages: sampleMessages.length ? sampleMessages : ["sahi hai", "haan bhai"],
  };
}

/**
 * Rewrites inputText in target user's exact writing style with fail-safe AI fallbacks.
 */
export async function generateEchoRewrite(
  chatId: number,
  targetUserId: number,
  targetName: string,
  inputText: string,
  lang: "hi" | "en" = "hi"
): Promise<string> {
  const profile = await buildStyleProfile(chatId, targetUserId, targetName);

  const langInstruction = getAILanguageInstruction(lang);

  const systemPrompt = `You are a writing-style mimicry engine inside "Paw Paw AI", a Telegram bot.
${langInstruction}
Your ONLY job: rewrite the given input text so it sounds exactly like how a SPECIFIC user writes — their slang, tone, sentence length, emoji habits, Hinglish/English ratio, and personality quirks.

TARGET USER STYLE PROFILE:
- Name: ${profile.name}
- Learned traits: ${profile.traits.join("; ")}
- Common slang/phrases used: ${profile.slang.join(", ")}
- Typical tone: ${profile.tone}
- Hinglish ratio: ${lang === "en" ? "100% English (no Hindi words)" : profile.hinglishRatio}
- Emoji usage pattern: ${profile.emojiPattern}
- Sample real messages from this user (for style reference only, do NOT copy content):
${profile.sampleMessages.map(m => `• "${m}"`).join("\n")}

RULES:
1. Rewrite the INPUT TEXT below in this user's exact style — same meaning, different voice.
2. Do NOT change the core meaning or add new information.
3. Keep length roughly similar to input (±30%).
4. Output ONLY the rewritten text. No explanation, no quotes, no preamble.

INPUT TEXT:
${inputText}`;

  const messages = [
    { role: "system", content: systemPrompt },
    { role: "user", content: `Please rewrite this text in ${profile.name}'s style: "${inputText}"` },
  ];

  // Try 1: Fast Parallel Race (Groq + Cerebras + Mistral)
  try {
    const rewritten = await callAIRace(
      [PROVIDERS.groq(), PROVIDERS.cerebras(), PROVIDERS.mistral()],
      messages,
      { temperature: 0.7, maxTokens: 400 },
      "EchoEngine"
    );

    if (rewritten && rewritten.trim()) {
      return rewritten.trim().replace(/^["']|["']$/g, "");
    }
  } catch (err: any) {
    console.warn("[Echo-Engine] Race failed, trying sequential fallback:", err?.message);
  }

  // Try 2: Sequential Direct Groq / Mistral / Cloudflare Fallback
  const fallbacks = [PROVIDERS.groq(), PROVIDERS.mistral(), PROVIDERS.cloudflare()];
  for (const provider of fallbacks) {
    try {
      const res = await callAI(provider, messages, { temperature: 0.7, maxTokens: 400 });
      if (res && res.trim()) {
        return res.trim().replace(/^["']|["']$/g, "");
      }
    } catch {}
  }

  // Try 3: Fail-safe rule-based transformation (Guarantees zero crashes)
  const userSlang = lang === "en" ? "Hey" : (profile.slang[0] || "bhai");
  const userEmoji = profile.emojiPattern.includes("💀") ? " 💀" : profile.emojiPattern.includes("😭") ? " 😭" : " ✨";
  return `${userSlang}, ${inputText}${userEmoji}`;
}
