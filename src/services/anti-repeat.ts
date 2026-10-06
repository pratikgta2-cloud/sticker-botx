import { sql } from "../db/index.js";
import { callAI, callAIRace, callAIWithFallback, callAIPrioritized, PROVIDERS, ChatMessage } from "./ai-client.js";
import { sanitizeBotReply } from "../utils/text-sanitizer.js";

/**
 * Normalizes text for shingle creation.
 */
function normalizeForShingles(text: string): string {
  return text.toLowerCase().replace(/[^\w\s]/g, "").replace(/\s+/g, " ").trim();
}

/**
 * Generates 3-word shingles from a string.
 */
export function get3WordShingles(text: string): string[] {
  const norm = normalizeForShingles(text);
  const words = norm.split(" ");
  if (words.length < 3) {
    return [norm]; // Fallback if text is too short
  }

  const shingles: string[] = [];
  for (let i = 0; i < words.length - 2; i++) {
    shingles.push(words.slice(i, i + 3).join(" "));
  }
  return shingles;
}

/**
 * Computes Jaccard similarity between two shingle arrays.
 */
function getJaccardSimilarity(shingles1: string[], shingles2: string[]): number {
  if (shingles1.length === 0 || shingles2.length === 0) return 0;
  const s1 = new Set(shingles1);
  const s2 = new Set(shingles2);

  const intersection = new Set([...s1].filter((x) => s2.has(x)));
  const union = new Set([...s1, ...s2]);

  return intersection.size / union.size;
}

const recentResponsesMemory = new Map<string, string[]>();

/**
 * Log a bot response to the in-memory ring buffer and database log.
 */
export async function logBotResponse(chatId: number, agent: string, text: string) {
  if (!text) return;
  const clean = text.trim();
  const key = `${chatId}:${agent}`;
  const list = recentResponsesMemory.get(key) || [];
  list.unshift(clean);
  if (list.length > 10) list.pop();
  recentResponsesMemory.set(key, list);

  try {
    const shingles = get3WordShingles(clean);
    await sql`
      INSERT INTO bot_response_log (chat_id, agent, response_text, normalized_shingles)
      VALUES (${chatId}, ${agent}, ${clean}, ${shingles})
    `;
  } catch (err) {
    console.error("[Anti-Repeat] logBotResponse error:", err);
  }
}

/**
 * Get recent bot responses for prompt injection to prevent repetitive lines/phrases.
 */
export async function getRecentBotResponses(chatId: number, agent = "chatbot", limit = 5): Promise<string[]> {
  const key = `${chatId}:${agent}`;
  const inMem = recentResponsesMemory.get(key);
  if (inMem && inMem.length > 0) {
    return inMem.slice(0, limit);
  }

  try {
    const rows = await sql`
      SELECT response_text FROM bot_response_log
      WHERE chat_id = ${chatId} AND agent = ${agent}
      ORDER BY created_at DESC
      LIMIT ${limit}
    `;
    const fetched = rows.map((r) => r.response_text as string).filter(Boolean);
    if (fetched.length > 0) {
      recentResponsesMemory.set(key, fetched);
    }
    return fetched;
  } catch {
    return [];
  }
}

/**
 * Enforces anti-repetition checking, retrying generation if similarity bounds are breached.
 */
export async function generateAntiRepeatResponse(
  chatId: number,
  agent: string,
  basePromptMessages: ChatMessage[],
  aiCallConfig: { temperature: number; maxTokens: number },
  aiProvidersList: any[],
  options?: { prioritizeFirst?: boolean; primaryTimeoutMs?: number; raceTimeoutMs?: number }
): Promise<string> {
  const maxRetries = 1;
  let currentRetry = 0;
  let currentTemperature = aiCallConfig.temperature;
  let avoidPhrases: string[] = [];

  // Fetch last 25 responses of this chat/agent for strict checking
  let recentLogs: { response_text: string; normalized_shingles: string[] }[] = [];
  try {
    const rows = await sql`
      SELECT response_text, normalized_shingles FROM bot_response_log
      WHERE chat_id = ${chatId} AND agent = ${agent}
      ORDER BY created_at DESC
      LIMIT 25
    `;
    recentLogs = rows.map((r) => ({
      response_text: r.response_text,
      normalized_shingles: r.normalized_shingles || [],
    }));
  } catch (err) {
    console.error("[Anti-Repeat] Failed to retrieve logs, skipping check:", err);
  }

  let outputText = "";

  while (currentRetry <= maxRetries) {
    // 1. Compile prompt messages
    const finalMessages = [...basePromptMessages];
    if (avoidPhrases.length > 0) {
      const avoidInstruction = `[CRITICAL NEVER-REPEAT INSTRUCTION]: Avoid reusing these exact phrasings, metaphors, or punchlines (STRICTLY NEVER SAME):\n- "${avoidPhrases.join('"\n- "')}"`;
      // Insert as a system modifier
      finalMessages.push({ role: "user", content: avoidInstruction });
    }

    // 2. Generate response via prioritized provider or instant race
    console.log(`[Anti-Repeat] Generating response for chat ${chatId} (Attempt: ${currentRetry + 1}/${maxRetries + 1}, Temp: ${currentTemperature.toFixed(2)})`);
    let rawOutput = "";

    if (options?.prioritizeFirst && aiProvidersList.length > 0) {
      try {
        console.log(`[Anti-Repeat] Trying prioritized primary provider ${aiProvidersList[0].name} (${aiProvidersList[0].model})...`);
        const ctrl = new AbortController();
        const primaryTimeout = options?.primaryTimeoutMs || 10000;
        const timeout = setTimeout(() => ctrl.abort(), primaryTimeout);
        try {
          rawOutput = await callAI(
            aiProvidersList[0],
            finalMessages,
            { temperature: currentTemperature, maxTokens: aiCallConfig.maxTokens },
            ctrl.signal
          );
        } finally {
          clearTimeout(timeout);
        }
      } catch (err: any) {
        console.warn(`[Anti-Repeat] Prioritized ${aiProvidersList[0].name} failed: ${err.message}. Falling back to rest of providers.`);
      }
    }

    if (!rawOutput) {
      const fallbackList = options?.prioritizeFirst && aiProvidersList.length > 1
        ? aiProvidersList.slice(1)
        : aiProvidersList;
      try {
        rawOutput = await callAIRace(
          fallbackList,
          finalMessages,
          { temperature: currentTemperature, maxTokens: aiCallConfig.maxTokens },
          agent,
          options?.raceTimeoutMs || 10000
        );
      } catch {
        rawOutput = await callAIWithFallback(
          fallbackList,
          finalMessages,
          { temperature: currentTemperature, maxTokens: aiCallConfig.maxTokens },
          agent
        );
      }
    }
    outputText = sanitizeBotReply(rawOutput) || rawOutput;

    // If there is no logs history, accept the response immediately
    if (recentLogs.length === 0) {
      await logBotResponse(chatId, agent, outputText);
      return outputText;
    }

    // 3. Compare similarity
    const newShingles = get3WordShingles(outputText);
    let maxSimilarity = 0;
    const matchingSnippets: string[] = [];

    for (const log of recentLogs) {
      const similarity = getJaccardSimilarity(newShingles, log.normalized_shingles);
      if (similarity > maxSimilarity) {
        maxSimilarity = similarity;
      }
      if (similarity > 0.40) {
        matchingSnippets.push(log.response_text);
      }
    }

    console.log(`[Anti-Repeat] Jaccard Similarity index: ${maxSimilarity.toFixed(3)}`);

    // If similarity is within strict bounds, accept and log
    if (maxSimilarity <= 0.55) {
      void logBotResponse(chatId, agent, outputText).catch(() => {});
      return outputText;
    }

    // 4. Too similar: add to avoidance list and retry with higher temperature
    currentRetry++;
    currentTemperature = Math.min(1.25, currentTemperature + 0.15);
    // Take top 4 offending snippets
    avoidPhrases = Array.from(new Set(matchingSnippets)).slice(0, 4);
  }

  // Fallback: If still repetitive after max retries, return the last output anyway
  console.warn(`[Anti-Repeat] Similarity ceiling exceeded after ${maxRetries} retries. Accepting fallback result.`);
  void logBotResponse(chatId, agent, outputText).catch(() => {});
  return outputText;
}
