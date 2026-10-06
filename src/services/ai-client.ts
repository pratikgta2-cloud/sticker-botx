import {
  GROQ_API_KEY, GROQ_API_KEY_BACKUP, GROQ_API_KEY_BACKUP2, GROQ_API_KEY_BACKUP3,
  MISTRAL_API_KEY, CEREBRAS_API_KEY, GEMINI_API_KEY, OPENROUTER_API_KEY,
  CLOUDFLARE_API_KEY, CLOUDFLARE_ACCOUNT_ID, SAMBANOVA_API_KEY,
  OMNIROUTE_API_KEY, OMNIROUTE_BASE_URL,
  APINEX_API_KEY, APINEX_BASE_URL, APINEX_API_KEYS,
} from "../config.js";
import { stripToolCallsAndReasoning } from "../utils/text-sanitizer.js";

export interface AIProvider {
  name: string;
  url: string;
  key: string;
  model: string;
}

export const PROVIDERS = {
  apinex: (model = "free/gpt-6-luna", key?: string): AIProvider => ({
    name: "Apinex",
    url: `${APINEX_BASE_URL || "https://api.apinex.bond/v1"}/chat/completions`,
    key: key || APINEX_API_KEY || "sk-apx465cfbb9f54fec7514a6b9dd2631f686e6ad2783510d139",
    model,
  }),
  omniroute: (model = "claude-opus-5-thinking"): AIProvider => ({
    name: "OmniRoute",
    url: `${OMNIROUTE_BASE_URL || "https://omniroute.nubcoders.com/v1"}/chat/completions`,
    key: OMNIROUTE_API_KEY || "sk-309ce9032024e94b-45904c-0305300e",
    model,
  }),
  groq: (model = "qwen/qwen3.8-27b"): AIProvider => ({
    name: "Groq",
    url: "https://api.groq.com/openai/v1/chat/completions",
    key: GROQ_API_KEY || "",
    model,
  }),
  mistral: (model = "open-mistral-nemo"): AIProvider => ({
    name: "Mistral",
    url: "https://api.mistral.ai/v1/chat/completions",
    key: MISTRAL_API_KEY || "",
    model,
  }),
  cerebras: (model = "gpt-oss-120b"): AIProvider => ({
    name: "Cerebras",
    url: "https://api.cerebras.ai/v1/chat/completions",
    key: CEREBRAS_API_KEY || "",
    model,
  }),
  gemini: (model = "gemini-2.5-flash"): AIProvider => ({
    name: "Gemini",
    url: `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    key: GEMINI_API_KEY || "",
    model,
  }),
  openrouter: (model = "nex-agi/nex-n2.5-mini:free"): AIProvider => ({
    name: "OpenRouter",
    url: "https://openrouter.ai/api/v1/chat/completions",
    key: OPENROUTER_API_KEY || "",
    model,
  }),
  cloudflare: (model = "@cf/meta/llama-3.3-70b-instruct-fp8-fast"): AIProvider => ({
    name: "Cloudflare",
    url: `https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/ai/v1/chat/completions`,
    key: CLOUDFLARE_API_KEY || "",
    model,
  }),
  sambanova: (model = "Meta-Llama-3.3-70B-Instruct"): AIProvider => ({
    name: "SambaNova",
    url: "https://api.sambanova.ai/v1/chat/completions",
    key: SAMBANOVA_API_KEY || "",
    model,
  }),
  pollinations: (model = "openai"): AIProvider => ({
    name: "Pollinations",
    url: "https://text.pollinations.ai/openai",
    key: "none",
    model,
  }),
};

/**
 * Creates an Apinex-only multi-key provider array with automatic key shuffling and model fallback.
 * Distributes quota evenly across all Apinex accounts so no single key gets exhausted!
 */
export function getApinexProviders(
  models: string[] = ["free/gpt-6-luna", "free/glm-5.3-flash", "free/deepseek-v4.1-flash"]
): AIProvider[] {
  const rawKeys = (APINEX_API_KEYS && APINEX_API_KEYS.length > 0)
    ? APINEX_API_KEYS
    : [APINEX_API_KEY || "sk-apx89b1fc6a9089850e6a17fea635abc7cff558eb49e9ef0ea"];

  // Shuffle keys so every invocation spreads load randomly across all keys
  const shuffledKeys = [...rawKeys].sort(() => Math.random() - 0.5);

  const providers: AIProvider[] = [];
  for (const model of models) {
    for (const key of shuffledKeys) {
      providers.push(PROVIDERS.apinex(model, key));
    }
  }
  return providers;
}

export const VISION_PROVIDERS: AIProvider[] = [
  PROVIDERS.mistral("pixtral-12b-2409"),
  PROVIDERS.groq("llama-3.2-11b-vision-preview"),
  PROVIDERS.gemini("gemini-2.5-flash"),
  PROVIDERS.pollinations("openai"),
];

export type ChatMessage = { role: string; content: string | any[] };

const REQUEST_TIMEOUT_MS = 25000;

export function isAIRefusal(text: string): boolean {
  if (!text) return true;
  const trimmed = text.trim();
  return /^(?:I'm sorry|I am sorry|I cannot|I can't|As an AI|My apologies|I am unable|I apologize)/i.test(trimmed) && trimmed.length < 250;
}

async function callGemini(
  provider: AIProvider,
  messages: ChatMessage[],
  temperature: number,
  maxTokens: number,
  signal?: AbortSignal
): Promise<string> {
  const systemMsgs = messages.filter(m => m.role === "system");
  const userMsgs = messages.filter(m => m.role !== "system");

  const contents = userMsgs.map(m => {
    const parts: any[] = [];
    if (typeof m.content === "string") {
      parts.push({ text: m.content });
    } else if (Array.isArray(m.content)) {
      for (const part of m.content) {
        if (part.type === "text") {
          parts.push({ text: part.text });
        } else if (part.type === "image_url") {
          const url = part.image_url?.url || "";
          if (url.startsWith("data:")) {
            const match = url.match(/^data:(.+);base64,(.+)$/);
            if (match) {
              parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
            }
          } else {
            parts.push({ fileData: { mimeType: "image/jpeg", fileUri: url } });
          }
        }
      }
    }
    return { role: m.role === "assistant" ? "model" : "user", parts };
  });

  const systemInstruction = systemMsgs.length > 0
    ? { parts: [{ text: typeof systemMsgs[0].content === "string" ? systemMsgs[0].content : "" }] }
    : undefined;

  const body: any = {
    contents,
    generationConfig: {
      temperature,
      maxOutputTokens: maxTokens,
    },
  };
  if (systemInstruction) body.systemInstruction = systemInstruction;

  const res = await fetch(`${provider.url}?key=${provider.key}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gemini API error: ${res.status} - ${err}`);
  }

  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Gemini returned empty response");
  const trimmed = stripToolCallsAndReasoning(text.trim());
  if (!trimmed) throw new Error("Gemini returned empty response after stripping tool calls");
  if (isAIRefusal(trimmed)) {
    throw new Error(`Gemini returned safety refusal: "${trimmed}"`);
  }
  return trimmed;
}

async function callOpenAICompatible(
  provider: AIProvider,
  messages: ChatMessage[],
  temperature: number,
  maxTokens: number,
  signal?: AbortSignal
): Promise<string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (provider.key) {
    headers["Authorization"] = `Bearer ${provider.key}`;
  }

  const res = await fetch(provider.url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: provider.model,
      messages,
      temperature,
      max_tokens: maxTokens,
      stream: false,
    }),
    signal,
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`${provider.name} API error: ${res.status} - ${err}`);
  }

  const data = await res.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error(`${provider.name} returned empty response`);
  const trimmed = stripToolCallsAndReasoning(content.trim());
  if (!trimmed) throw new Error(`${provider.name} returned empty response after stripping tool calls`);
  if (isAIRefusal(trimmed)) {
    throw new Error(`${provider.name} returned safety refusal: "${trimmed}"`);
  }
  return trimmed;
}

let apinexKeyRoundRobinIndex = 0;

export async function callAI(
  provider: AIProvider,
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number } = {},
  signal?: AbortSignal
): Promise<string> {
  const { temperature = 0.8, maxTokens = 200 } = options;

  if (provider.name === "Gemini") {
    if (!provider.key) throw new Error("Gemini API key is missing");
    return callGemini(provider, messages, temperature, maxTokens, signal);
  }

  if (provider.name === "Apinex") {
    const apinexKeys = (provider.key && provider.key.trim())
      ? [provider.key, ...((APINEX_API_KEYS || []).filter(k => k !== provider.key))]
      : (APINEX_API_KEYS && APINEX_API_KEYS.length > 0)
        ? APINEX_API_KEYS
        : [APINEX_API_KEY].filter(Boolean);

    if (apinexKeys.length === 0) {
      throw new Error("No Apinex keys configured.");
    }

    const startIndex = provider.key ? 0 : (apinexKeyRoundRobinIndex % apinexKeys.length);
    apinexKeyRoundRobinIndex = (apinexKeyRoundRobinIndex + 1) % apinexKeys.length;

    for (let attempt = 0; attempt < apinexKeys.length; attempt++) {
      if (signal?.aborted) throw new Error("AbortError");
      const keyIdx = (startIndex + attempt) % apinexKeys.length;
      const activeKey = apinexKeys[keyIdx];
      try {
        const res = await fetch(provider.url, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${activeKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: provider.model,
            messages,
            temperature,
            max_tokens: maxTokens,
          }),
          signal,
        });

        if (res.ok) {
          const data = await res.json();
          const content = data.choices?.[0]?.message?.content;
          if (content) {
            const trimmed = stripToolCallsAndReasoning(content.trim());
            if (trimmed) {
              if (isAIRefusal(trimmed)) {
                throw new Error(`Apinex returned safety refusal: "${trimmed}"`);
              }
              return trimmed;
            }
          }
        } else {
          const errData = await res.json().catch(() => ({}));
          console.warn(`[AI-CLIENT] Apinex key index ${keyIdx} returned status ${res.status}: ${errData?.error?.message || res.statusText}`);
          continue; // Try next key in round-robin pool
        }
      } catch (err: any) {
        if (signal?.aborted || err.name === "AbortError") throw err;
        console.warn(`[AI-CLIENT] Apinex key index ${keyIdx} failed: ${err.message}`);
        continue;
      }
    }
    throw new Error("All Apinex keys failed or rate-limited.");
  }

  if (provider.name === "Groq") {
    const groqKeys = [
      GROQ_API_KEY, GROQ_API_KEY_BACKUP, GROQ_API_KEY_BACKUP2, GROQ_API_KEY_BACKUP3
    ].filter(k => k && k.trim() !== "");

    if (groqKeys.length > 0) {
      for (let i = 0; i < groqKeys.length; i++) {
        if (signal?.aborted) throw new Error("AbortError");
        const activeKey = groqKeys[i];
        try {
          const res = await fetch(provider.url, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${activeKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: provider.model,
              messages,
              temperature,
              max_tokens: maxTokens,
            }),
            signal,
          });

          if (res.ok) {
            const data = await res.json();
            const content = data.choices?.[0]?.message?.content;
            if (content) {
              const trimmed = stripToolCallsAndReasoning(content.trim());
              if (trimmed) {
                if (isAIRefusal(trimmed)) {
                  throw new Error(`Groq returned safety refusal: "${trimmed}"`);
                }
                return trimmed;
              }
            }
          } else {
            const errData = await res.json().catch(() => ({}));
            // If model is not found, do not waste time retrying other keys with the same invalid model
            if (res.status === 404 || errData?.error?.code === "model_not_found") {
              console.warn(`[AI-CLIENT] Groq model ${provider.model} not found (404). Skipping remaining keys.`);
              break;
            }
          }
        } catch (err: any) {
          if (signal?.aborted || err.name === "AbortError") throw err;
          console.warn(`[AI-CLIENT] Groq key index ${i} failed: ${err.message}. Retrying next key.`);
        }
      }
    }

    if (signal?.aborted) throw new Error("AbortError");

    // Fallback chain: Cloudflare → Mistral → Pollinations
    const fallbacks = [];
    if (CLOUDFLARE_API_KEY) fallbacks.push(() => callOpenAICompatible(PROVIDERS.cloudflare(), messages, temperature, maxTokens, signal));
    if (MISTRAL_API_KEY) fallbacks.push(() => callOpenAICompatible(PROVIDERS.mistral("open-mistral-nemo"), messages, temperature, maxTokens, signal));
    fallbacks.push(() => callOpenAICompatible(PROVIDERS.pollinations("openai"), messages, temperature, maxTokens, signal));

    for (const fb of fallbacks) {
      if (signal?.aborted) throw new Error("AbortError");
      try {
        const result = await fb();
        if (result) return result;
      } catch (fbErr: any) {
        if (signal?.aborted || fbErr.name === "AbortError") throw fbErr;
      }
    }

    throw new Error("All Groq fallback providers failed.");
  }

  if (!provider.key && provider.name !== "Pollinations") {
    throw new Error(`API key missing for provider ${provider.name}`);
  }

  return callOpenAICompatible(provider, messages, temperature, maxTokens, signal);
}

/**
 * RACE MODE — Fire configured providers simultaneously, first success wins.
 */
export async function callAIRace(
  providers: AIProvider[],
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number } = {},
  label = "AI",
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<string> {
  const validProviders = providers.filter((p) => (p.key && p.key.trim() !== "") || p.name === "Pollinations");

  // If no provided race models have active keys, fallback to Gemini
  if (validProviders.length === 0 && GEMINI_API_KEY) {
    validProviders.push(PROVIDERS.gemini());
  }

  if (validProviders.length === 0) {
    // If still empty, return simple default reply
    return "";
  }

  const hasSlowProvider = validProviders.some((p) => p.name === "Apinex" || p.name === "OmniRoute");
  // Respect explicit caller timeout; only inflate if default timeout was passed, up to 7000ms max to stay under webhook threshold
  const effectiveTimeout = timeoutMs !== REQUEST_TIMEOUT_MS
    ? timeoutMs
    : (hasSlowProvider ? 7000 : timeoutMs);

  const controllers = validProviders.map(() => new AbortController());
  const timeouts = controllers.map((ctrl) =>
    setTimeout(() => ctrl.abort(), effectiveTimeout)
  );

  console.log(`[${label}] Racing ${validProviders.map((p) => p.name).join(" vs ")} (timeout ${effectiveTimeout}ms)...`);

  try {
    const result = await Promise.any(
      validProviders.map(async (provider, i) => {
        try {
          const result = await callAI(provider, messages, options, controllers[i].signal);
          console.log(`[${label}] 🏆 ${provider.name} won the race`);
          return result;
        } catch (err: any) {
          if (err.name !== "AbortError") {
            console.error(`[${label}] ${provider.name} failed:`, err.message);
          }
          throw err;
        }
      })
    );

    controllers.forEach((ctrl) => ctrl.abort());
    return result;
  } catch (err) {
    throw new Error(`[${label}] All race providers failed. Try again later.`);
  } finally {
    timeouts.forEach((t) => clearTimeout(t));
  }
}

/**
 * Sequential fallback — tries each provider in order.
 */
export async function callAIWithFallback(
  providers: AIProvider[],
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number } = {},
  label = "AI",
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<string> {
  const validProviders = providers.filter((p) => (p.key && p.key.trim() !== "") || p.name === "Pollinations");

  for (let i = 0; i < validProviders.length; i++) {
    const provider = validProviders[i];
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      console.log(`[${label}] Trying ${provider.name} (${provider.model})...`);
      const result = await callAI(provider, messages, options, controller.signal);
      console.log(`[${label}] ✅ ${provider.name} (${provider.model}) succeeded`);
      return result;
    } catch (err: any) {
      console.error(`[${label}] ${provider.name} (${provider.model}) failed:`, err.message);
      continue;
    } finally {
      clearTimeout(timeout);
    }
  }

  throw new Error(`[${label}] All AI providers failed. Try again later.`);
}

/**
 * Prioritized mode — tries primary model first (e.g. Claude Opus 5 Thinking).
 * If primary fails or exceeds timeout, falls back to race / fallback providers.
 */
export async function callAIPrioritized(
  primary: AIProvider,
  fallbacks: AIProvider[],
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number } = {},
  label = "AI",
  primaryTimeoutMs = 18000
): Promise<string> {
  if (primary.key && primary.key.trim() !== "") {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), primaryTimeoutMs);
    try {
      console.log(`[${label}] Priority 1: Trying ${primary.name} (${primary.model})...`);
      const result = await callAI(primary, messages, options, controller.signal);
      console.log(`[${label}] 🏆 Priority 1 ${primary.name} (${primary.model}) succeeded`);
      return result;
    } catch (err: any) {
      console.warn(`[${label}] Priority 1 ${primary.name} (${primary.model}) failed: ${err.message}. Falling back...`);
    } finally {
      clearTimeout(timeout);
    }
  }

  // Fallback to racing or sequential fallbacks
  return callAIRace(fallbacks, messages, options, label);
}

