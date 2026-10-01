import { BANNED_WORDS, BANNED_PHRASES } from "../data/banned-words.js";

const bannedWordPatterns = BANNED_WORDS
  .map(w => new RegExp(`\\b${escapeRegex(w)}\\b`, "gi"));

const bannedPhrasePatterns = BANNED_PHRASES
  .map(p => new RegExp(escapeRegex(p), "gi"));

function escapeRegex(str: string): string {
  return str.replace(/[/\-\\^$*+?.()|[\]{}]/g, "\\$&");
}

export interface CleanFilterResult {
  passed: boolean;
  cleaned: string;
  violations: string[];
}

export function cleanFilter(text: string): CleanFilterResult {
  if (!text || !text.trim()) {
    return { passed: false, cleaned: "", violations: ["empty"] };
  }

  const violations: string[] = [];

  for (const pattern of bannedWordPatterns) {
    pattern.lastIndex = 0;
    if (pattern.test(text)) {
      violations.push(`banned_word: ${pattern.source}`);
    }
  }

  for (const pattern of bannedPhrasePatterns) {
    pattern.lastIndex = 0;
    if (pattern.test(text)) {
      violations.push(`banned_phrase: ${pattern.source}`);
    }
  }

  if (violations.length > 0) {
    return { passed: false, cleaned: text, violations };
  }

  return { passed: true, cleaned: text, violations: [] };
}

export function trimReplyLength(text: string, maxWords = 25, hardMaxWords = 60): string {
  const words = text.split(/\s+/);
  if (words.length <= hardMaxWords) return text;
  return words.slice(0, hardMaxWords).join(" ") + "...";
}

export function filterAIRevealPhrases(text: string): string {
  let cleaned = text;
  for (const pattern of bannedPhrasePatterns) {
    pattern.lastIndex = 0;
    cleaned = cleaned.replace(pattern, "");
  }
  return cleaned.replace(/\s{2,}/g, " ").trim();
}

const SAFE_FALLBACK_REPLIES = [
  "Main theek hoon! Tum batao, kya chal raha hai? 😄",
  "Haan bolo na, kya baat karni hai? 😊",
  "Bas sab badhiya! Tum sunao?",
  "Kuch khaas nahi yaar, bas chill kar raha hoon. Tum batao?",
  "Bolo bolo, sun raha hoon! ✨",
];

export function getSafeFallbackReply(): string {
  return SAFE_FALLBACK_REPLIES[Math.floor(Math.random() * SAFE_FALLBACK_REPLIES.length)];
}

export function runPostProcessingPipeline(
  rawReply: string,
  recentBotReplies: string[],
  groupAvgMsgLength?: number
): { reply: string; wasFiltered: boolean } {
  // 1. Clean language filter (hard reject if banned word found)
  const filterResult = cleanFilter(rawReply);
  if (!filterResult.passed && filterResult.violations.some(v => v.startsWith("banned_word"))) {
    return { reply: getSafeFallbackReply(), wasFiltered: true };
  }

  // 2. Filter AI-reveal phrases
  let processed = filterAIRevealPhrases(rawReply);

  // 3. Word count trim (use group avg if available, else default)
  const effectiveMax = groupAvgMsgLength ? Math.max(groupAvgMsgLength * 2, 25) : 25;
  processed = trimReplyLength(processed, effectiveMax, 60);

  // 4. Empty/garbage check
  if (!processed || processed.trim().length < 2) {
    return { reply: getSafeFallbackReply(), wasFiltered: true };
  }

  return { reply: processed, wasFiltered: false };
}
