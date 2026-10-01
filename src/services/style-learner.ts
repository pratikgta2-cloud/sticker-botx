import { sql } from "../db/index.js";
import { BANNED_WORDS } from "../data/banned-words.js";

const bannedSet = new Set(BANNED_WORDS.filter(w => !w.startsWith("PLACEHOLDER")).map(w => w.toLowerCase()));

const STOPWORDS = new Set([
  "hai", "hain", "ho", "tha", "thi", "the", "ka", "ki", "ke", "ko", "se",
  "me", "mein", "par", "aur", "ya", "jo", "kya", "yeh", "woh", "is", "in",
  "ne", "nhi", "nahi", "ek", "do", "koi", "bhi", "toh", "ab", "jab", "tab",
  "the", "is", "are", "was", "were", "a", "an", "of", "to", "in", "it",
  "that", "and", "or", "not", "for", "with", "this", "on", "at", "by",
  "i", "you", "we", "he", "she", "they", "my", "your", "our", "his", "her",
  "be", "been", "being", "have", "has", "had", "do", "does", "did",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter(w => w.length >= 2 && !STOPWORDS.has(w) && !bannedSet.has(w) && !/^\d+$/.test(w));
}

function frequencyMap(tokens: string[]): Map<string, number> {
  const freq = new Map<string, number>();
  for (const t of tokens) {
    freq.set(t, (freq.get(t) || 0) + 1);
  }
  return freq;
}

function extractTopN(freq: Map<string, number>, n: number): string[] {
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([word]) => word);
}

function extractEmojis(texts: string[]): string[] {
  const emojiRegex = /\p{Emoji_Presentation}|\p{Extended_Pictographic}/gu;
  const freq = new Map<string, number>();
  for (const t of texts) {
    const matches = t.match(emojiRegex) || [];
    for (const e of matches) {
      freq.set(e, (freq.get(e) || 0) + 1);
    }
  }
  return [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([e]) => e);
}

function avgWordCount(messages: string[]): number {
  if (messages.length === 0) return 8;
  const total = messages.reduce((sum, m) => sum + m.split(/\s+/).filter(Boolean).length, 0);
  return Math.round(total / messages.length);
}

function extractRecentTopics(tokens: string[]): string[] {
  const topicKeywords = tokens.filter(w => w.length >= 4);
  const freq = frequencyMap(topicKeywords);
  return extractTopN(freq, 10);
}

export async function updateGroupStyleProfile(chatId: number): Promise<void> {
  try {
    const rows = await sql`
      SELECT message, created_at FROM chat_messages
      WHERE group_id = ${chatId}
        AND is_from_bot = false
        AND message IS NOT NULL
        AND LENGTH(message) > 2
      ORDER BY created_at DESC
      LIMIT 200
    `;

    if (rows.length < 5) return;

    const messages = rows.map((r: any) => r.message as string);
    const allText = messages.join(" ");
    const allTokens = tokenize(allText);
    const freq = frequencyMap(allTokens);
    const commonPhrases = extractTopN(freq, 15);
    const commonEmojis = extractEmojis(messages);
    const avgLength = avgWordCount(messages);
    const topicTags = extractRecentTopics(allTokens);

    // Enhance group_style table with new columns (idempotent)
    await sql`
      ALTER TABLE group_style
        ADD COLUMN IF NOT EXISTS common_phrases TEXT[],
        ADD COLUMN IF NOT EXISTS common_emojis TEXT[],
        ADD COLUMN IF NOT EXISTS avg_msg_length INTEGER,
        ADD COLUMN IF NOT EXISTS topic_tags TEXT[]
    `.catch(() => {});

    await sql`
      INSERT INTO group_style (group_id, common_phrases, common_emojis, avg_msg_length, topic_tags, last_updated)
      VALUES (
        ${chatId},
        ${commonPhrases},
        ${commonEmojis},
        ${avgLength},
        ${topicTags},
        now()
      )
      ON CONFLICT (group_id) DO UPDATE SET
        common_phrases = ${commonPhrases},
        common_emojis = ${commonEmojis},
        avg_msg_length = ${avgLength},
        topic_tags = ${topicTags},
        last_updated = now()
    `;

    console.log(`[Style-Learner] Updated style profile for chat ${chatId}: avg=${avgLength}w, phrases=${commonPhrases.slice(0, 5).join(",")}`);
  } catch (err: any) {
    console.error("[Style-Learner] Error updating group style profile:", err.message);
  }
}

export async function getGroupStyleProfile(chatId: number): Promise<{
  commonPhrases: string[];
  commonEmojis: string[];
  avgMsgLength: number;
  topicTags: string[];
} | null> {
  try {
    const [row] = await sql`
      SELECT common_phrases, common_emojis, avg_msg_length, topic_tags
      FROM group_style
      WHERE group_id = ${chatId}
    `;
    if (!row) return null;
    return {
      commonPhrases: (row.common_phrases as string[]) || [],
      commonEmojis: (row.common_emojis as string[]) || [],
      avgMsgLength: (row.avg_msg_length as number) || 8,
      topicTags: (row.topic_tags as string[]) || [],
    };
  } catch {
    return null;
  }
}

// Message counter per chat — triggers re-learning every 75 new messages
const msgCounters = new Map<number, number>();

export function trackMessageForLearning(chatId: number): void {
  const count = (msgCounters.get(chatId) || 0) + 1;
  msgCounters.set(chatId, count);
  if (count % 75 === 0) {
    updateGroupStyleProfile(chatId).catch(() => {});
  }
}
