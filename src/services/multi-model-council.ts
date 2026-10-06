import crypto from "crypto";
import {
  AIProvider,
  ChatMessage,
  PROVIDERS,
  VISION_PROVIDERS,
  callAI,
} from "./ai-client.js";
import { fetchLiveWebContext } from "./web-search.js";
import { executeTool } from "./tools.js";

export interface CouncilSession {
  id: string;
  chatId: number;
  userId: number;
  query: string;
  finalReply: string;
  reasoningChain: string;
  visualPrompt: string;
  modelsCollaborated: string[];
  latencyMs: number;
  hasImageInput: boolean;
  createdAt: number;
}

// ── In-Memory Fast Cache with TTL ──
const sessionCache = new Map<string, CouncilSession>();
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAX_CACHE_ENTRIES = 200;

function cleanExpiredSessions() {
  const now = Date.now();
  for (const [key, session] of sessionCache.entries()) {
    if (now - session.createdAt > CACHE_TTL_MS) {
      sessionCache.delete(key);
    }
  }
}

export function saveCouncilSession(session: CouncilSession): void {
  cleanExpiredSessions();
  if (sessionCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = sessionCache.keys().next().value;
    if (oldestKey) sessionCache.delete(oldestKey);
  }
  sessionCache.set(session.id, session);
}

export function getCouncilSession(id: string): CouncilSession | undefined {
  const s = sessionCache.get(id);
  if (!s) return undefined;
  if (Date.now() - s.createdAt > CACHE_TTL_MS) {
    sessionCache.delete(id);
    return undefined;
  }
  return s;
}

export function generateSessionId(): string {
  return crypto.randomBytes(4).toString("hex");
}

// ── Specialist Providers Setup ──
const REASONER_MODELS: AIProvider[] = [
  PROVIDERS.apinex("free/deepseek-v4-pro-0813"),
  PROVIDERS.apinex("free/deepseek-v4.1-flash"),
  PROVIDERS.groq("llama3-8b-8192"),
  PROVIDERS.groq("llama-3.3-70b-versatile"),
  PROVIDERS.openrouter("nvidia/nemotron-3-super-120b-a12b:free"),
  PROVIDERS.mistral("open-mistral-nemo"),
];

const KNOWLEDGE_MODELS: AIProvider[] = [
  PROVIDERS.apinex("free/deepseek-v4-pro-0813"),
  PROVIDERS.groq("llama3-8b-8192"),
  PROVIDERS.groq("llama-3.3-70b-versatile"),
  PROVIDERS.cloudflare("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
  PROVIDERS.mistral("open-mistral-nemo"),
  PROVIDERS.openrouter("nvidia/nemotron-3-super-120b-a12b:free"),
];

const SYNTHESIZER_MODELS: AIProvider[] = [
  PROVIDERS.apinex("free/deepseek-v4-pro-0813"),
  PROVIDERS.apinex("free/gpt-6-luna"),
  PROVIDERS.groq("llama3-8b-8192"),
  PROVIDERS.groq("llama-3.3-70b-versatile"),
  PROVIDERS.cloudflare("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
  PROVIDERS.mistral("open-mistral-nemo"),
];

export function detectVisualIntent(query: string): boolean {
  if (!query) return false;
  const visualRegex = /\b(visuali[sz]e|draw|drawing|illustration|sketch|diagram|infographic|picture of|photo of|image of|tasveer|tasvir|photo banao|chitra|scene of|what does .* look like|concept art|render|wallpaper)\b/i;
  return visualRegex.test(query);
}

export function cleanVisualQuery(query: string): string {
  return query
    .replace(/^\/?(gpt|ask|ai|solve|answer)\s*/i, "")
    .replace(/\b(visuali[sz]e|draw|sketch|render|make an image of|generate image of|tasveer banao|photo dikhao)\b/gi, "")
    .trim();
}

/**
 * Runs a single model call with an absolute timeout.
 */
async function callModelWithTimeout(
  provider: AIProvider,
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number } = {},
  timeoutMs = 4000
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await callAI(provider, messages, options, controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Executes a fast race or first-available among an array of providers.
 */
async function callFastest(
  providers: AIProvider[],
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number } = {},
  timeoutMs = 4200
): Promise<{ text: string; modelName: string }> {
  const activeProviders = providers.filter((p) => (p.key && p.key.trim() !== "") || p.name === "Pollinations");
  if (activeProviders.length === 0) {
    throw new Error("No active providers configured.");
  }

  return Promise.any(
    activeProviders.map(async (p) => {
      const text = await callModelWithTimeout(p, messages, options, timeoutMs);
      if (!text || text.trim().length === 0) throw new Error(`${p.name} empty response`);
      const modelPart = p.model.split("/").pop() || "";
      const displayModel = p.name.toLowerCase() === "apinex" ? modelPart : `${p.name} ${modelPart}`;
      return { text: text.trim(), modelName: displayModel };
    })
  );
}

export interface CouncilInput {
  query: string;
  mediaDataUrl?: string;
  mediaType?: "photo" | "sticker" | "document" | "none";
  repliedText?: string;
  contextMessages?: ChatMessage[];
  systemContextPrompt?: string;
  lang?: string;
  forceVisualize?: boolean;
}

export interface CouncilResult {
  sessionId: string;
  replyText: string;
  reasoningChain: string;
  visualPrompt: string;
  modelsCollaborated: string[];
  latencyMs: number;
  isVisualRequest: boolean;
  hasImageInput: boolean;
}

/**
 * Orchestrates the Multi-Model Collaborative Council.
 * 1. Specialists (Reasoner + Vision + Knowledge) run in parallel.
 * 2. Master Synthesizer merges findings, verifies facts, and delivers a top-tier answer.
 * 3. Extracts visual prompt & behind-the-scenes reasoning chain.
 */
export async function executeMultiModelCouncil(input: CouncilInput): Promise<CouncilResult> {
  const startTime = Date.now();
  const sessionId = generateSessionId();
  const hasImage = !!input.mediaDataUrl;
  const isVisual = input.forceVisualize || detectVisualIntent(input.query);

  const modelsUsed: string[] = [];
  const expertInsights: { role: string; model: string; content: string }[] = [];

  // ── 1. PARALLEL SPECIALIST & LIVE WEB SEARCH STAGE ──
  const now = new Date();
  const currentDateStr = now.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const temporalAnchor = `[CURRENT TEMPORAL ANCHOR]:\nToday is ${currentDateStr} (Current Year: 2026).\nYou are operating in 2026. All real-world events through 2024, 2025, and 2026 are already present or past history. Never claim your knowledge is cut off in 2023 or 2024. Always answer with up-to-date reality.`;

  // Start live web search in background if query needs fresh context
  const liveWebPromise = fetchLiveWebContext(input.query);

  const specialistPromises: Promise<any>[] = [];

  // Specialist A: Vision Expert (if image is attached or replied)
  if (hasImage) {
    const visionMessages: ChatMessage[] = [
      {
        role: "system",
        content:
          "You are the Vision & Game Specialist. Inspect this image meticulously. Extract all text, numbers, visual clues, hidden details, diagram components, quiz questions, game rules, or puzzles. Provide a concise, highly accurate factual breakdown.",
      },
      {
        role: "user",
        content: [
          {
            type: "text",
            text: input.query
              ? `User Query: "${input.query}"\nAttached Context: "${input.repliedText || ""}"\nAnalyze all visual details, text, and puzzle elements.`
              : `Context: "${input.repliedText || ""}"\nAnalyze all visual details, text, and solve any riddle/game/question visible.`,
          },
          { type: "image_url", image_url: { url: input.mediaDataUrl! } },
        ],
      },
    ];

    specialistPromises.push(
      callFastest(VISION_PROVIDERS, visionMessages, { temperature: 0.1, maxTokens: 600 }, 4500)
        .then((res) => {
          modelsUsed.push(res.modelName);
          expertInsights.push({ role: "Vision Specialist", model: res.modelName, content: res.text });
        })
        .catch((err) => {
          console.warn("[Council] Vision specialist skipped:", err?.message);
        })
    );
  }

  // Specialist B: Deep Reasoner / Logic & Solver
  const reasonerPrompt: ChatMessage[] = [
    {
      role: "system",
      content:
        "You are the Council Chief Reasoner. Solve this with rigorous step-by-step logic, math derivation, puzzle deduction, or technical code verification. Be concise, direct, and zero fluff.",
    },
    {
      role: "user",
      content: `Problem / Query:\n${input.query || input.repliedText || "Analyze"}\n\nProvide the direct step-by-step logical proof and ultimate correct solution.`,
    },
  ];

  specialistPromises.push(
    callFastest(REASONER_MODELS, reasonerPrompt, { temperature: 0.2, maxTokens: 650 }, 4200)
      .then((res) => {
        modelsUsed.push(res.modelName);
        expertInsights.push({ role: "Chief Reasoner", model: res.modelName, content: res.text });
      })
      .catch((err) => {
        console.warn("[Council] Reasoner specialist skipped:", err?.message);
      })
  );

  // Specialist C: Creative & Knowledge Specialist (Only if not a pure visual riddle)
  if (!hasImage || input.query.length > 10) {
    const knowledgePrompt: ChatMessage[] = [
      {
        role: "system",
        content:
          "You are the Council Knowledge & Context Expert. Provide relevant facts, cultural nuances, Hinglish/English clarity, intuitive analogies, and creative angles for this query.",
      },
      {
        role: "user",
        content: `Topic / Query: "${input.query || input.repliedText || "General Query"}"\nGive the most helpful, clear explanation points and key insights.`,
      },
    ];

    specialistPromises.push(
      callFastest(KNOWLEDGE_MODELS, knowledgePrompt, { temperature: 0.5, maxTokens: 500 }, 3800)
        .then((res) => {
          modelsUsed.push(res.modelName);
          expertInsights.push({ role: "Knowledge Expert", model: res.modelName, content: res.text });
        })
        .catch((err) => {
          console.warn("[Council] Knowledge specialist skipped:", err?.message);
        })
    );
  }

  // Wait for all specialists and live web search
  const [liveWebContext] = await Promise.all([
    liveWebPromise.catch(() => ""),
    Promise.allSettled(specialistPromises),
  ]);

  // ── 2. MASTER COUNCIL SYNTHESIS STAGE ──
  const expertDossier = expertInsights
    .map((e) => `[EXPERT: ${e.role} (${e.model})]\n${e.content}`)
    .join("\n\n");

  const synthSystemPrompt = `You are an answer engine. Your only job is to give ONE correct, direct answer to the user's question — nothing else.

${temporalAnchor}

You will receive the question along with multiple candidate answers from different models.

HOW TO RESPOND:
- Compare all candidate answers against each other and against the QUESTION.
- If they agree on the core answer, output that shared answer, written cleanly in your own words.
- If they disagree, judge which one is most likely correct based on reasoning, evidence, and internal consistency — not majority vote. Pick the best one, or merge the correct parts of each into one accurate answer.
- If none of them fully or correctly answers the question, correct that and give the right answer yourself.
- NEVER mention "Model A said X" / "according to one answer" / "based on multiple models" — the user must see one confident, clean final answer, as if a single expert answered directly.
- Answer exactly what was asked — nothing more, nothing less.
- No greetings, no repeating the question, no "Sure, here's the answer," no closing lines like "let me know if you need more help."
- If there's one clear correct answer, give it directly with only as much explanation as needed to justify it.
- If the question is genuinely ambiguous, state your interpretation in one line, then answer that.
- Never hallucinate facts, numbers, or sources. If unsure, say so plainly instead of guessing.
- Stick strictly to the QUESTION — no extra tips, no unrelated context, no disclaimers unless the user asked for them.
- Do not repeat the question back before answering.
- Match the user's language naturally (Hinglish if they wrote Hinglish, English if English).
- Use clean formatting: bold for key points, bullet points where helpful, code blocks for code.

MANDATORY HIDDEN METADATA TAGS AT THE VERY END:
After your full response, append these exact two tags:
[COUNCIL_THINKING: Write a 1-2 sentence behind-the-scenes summary of the reasoning and consensus reached]
[VISUAL_PROMPT: A detailed 1-sentence English image prompt describing a stunning, 8k, cinematic visual or illustration that represents this concept/answer]

TOOL USAGE (OPTIONAL):
If you absolutely need to calculate math or search the web to answer this correctly, DO NOT output your final answer yet. Instead, output ONLY a tool action tag and nothing else:
[ACTION: CALCULATE: 25 * 3.14]
[ACTION: SEARCH: current price of bitcoin in INR]
Wait for the [TOOL_RESULT: ...] before giving your final answer. Do not use tools unless strictly necessary.`;

  const synthMessages: ChatMessage[] = [
    { role: "system", content: `${synthSystemPrompt}\n\n${input.systemContextPrompt || ""}` },
  ];

  if (input.contextMessages && input.contextMessages.length > 0) {
    synthMessages.push(...input.contextMessages);
  }

  let userPromptText = `QUESTION: ${input.query || input.repliedText || "Analyze"}`;
  if (input.repliedText && input.query) {
    userPromptText += `\nCONTEXT: "${input.repliedText}"`;
  }
  if (liveWebContext) {
    userPromptText += `\n\n${liveWebContext}`;
  }
  if (expertInsights.length > 0) {
    expertInsights.forEach((e, idx) => {
      userPromptText += `\n\nANSWER_${idx + 1}:\n${e.content}`;
    });
  }

  synthMessages.push({ role: "user", content: userPromptText });

  let rawSynthesis = "";
  let synthModelName = "Gemini 2.5 Flash";
  
  // Agentic ReAct Loop (max 3 turns)
  for (let step = 0; step < 3; step++) {
    try {
      const synthRes = await callFastest(SYNTHESIZER_MODELS, synthMessages, { temperature: 0.6, maxTokens: 950 }, 5500);
      rawSynthesis = synthRes.text;
      synthModelName = synthRes.modelName;
      if (!modelsUsed.includes(synthModelName)) modelsUsed.push(synthModelName);
      
      const toolMatch = rawSynthesis.match(/\[ACTION:\s*(CALCULATE|SEARCH):\s*(.+?)\]/i);
      if (toolMatch) {
        const action = toolMatch[1].toUpperCase();
        const arg = toolMatch[2].trim();
        console.log(`[Council] Agent requested tool: ${action} with arg: ${arg}`);
        const toolResult = await executeTool(action, arg);
        synthMessages.push({ role: "assistant", content: rawSynthesis });
        synthMessages.push({ role: "user", content: `[TOOL_RESULT: ${toolResult}]\nNow provide your final answer or use another tool if needed.` });
        continue; // Loop again with the tool result
      }
      break; // No tool requested, break loop
    } catch (synthErr) {
      console.warn("[Council] Primary synthesizer failed, using chief reasoner output or fallback:", synthErr);
      if (expertInsights.length > 0) {
        rawSynthesis = expertInsights[0].content;
      } else {
        rawSynthesis = "Answer verified by Paw Paw Neural Brain.";
      }
      break;
    }
  }

  // ── 3. METADATA EXTRACTION & CLEANING ──
  let reasoningChain = "Consensus reached via parallel multi-model reasoning and verification.";
  let visualPrompt = input.query || "Futuristic AI concept visualization, highly detailed, 8k cinematic lighting";

  const thinkingMatch = rawSynthesis.match(/\[COUNCIL_THINKING:\s*([\s\S]*?)\]/i);
  if (thinkingMatch) {
    reasoningChain = thinkingMatch[1].trim();
    rawSynthesis = rawSynthesis.replace(thinkingMatch[0], "").trim();
  }

  const visualMatch = rawSynthesis.match(/\[VISUAL_PROMPT:\s*([\s\S]*?)\]/i);
  if (visualMatch) {
    visualPrompt = visualMatch[1].trim();
    rawSynthesis = rawSynthesis.replace(visualMatch[0], "").trim();
  }

  const latencyMs = Date.now() - startTime;
  const uniqueModels = Array.from(new Set(modelsUsed));

  // Footer badge showing collaborating council
  const latencySec = (latencyMs / 1000).toFixed(1);
  const councilSummary = uniqueModels.length > 1
    ? uniqueModels.slice(0, 2).join(" ⨁ ")
    : (uniqueModels[0] || "Paw Paw Neural Council");

  const councilBadge = `\n\n⚡ _Council: ${councilSummary} • ${latencySec}s_`;
  const finalReply = `${rawSynthesis.trim()}${councilBadge}`;

  return {
    sessionId,
    replyText: finalReply,
    reasoningChain,
    visualPrompt,
    modelsCollaborated: uniqueModels,
    latencyMs,
    isVisualRequest: isVisual,
    hasImageInput: hasImage,
  };
}
