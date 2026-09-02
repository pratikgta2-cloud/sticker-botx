import {
  GROQ_API_KEY,
  GROQ_API_KEY_BACKUP,
  GROQ_API_KEY_BACKUP2,
  GROQ_API_KEY_BACKUP3,
} from "../config.js";
import { callAIRace, PROVIDERS } from "./ai-client.js";

const GROQ_KEYS = [
  GROQ_API_KEY,
  GROQ_API_KEY_BACKUP,
  GROQ_API_KEY_BACKUP2,
  GROQ_API_KEY_BACKUP3,
].filter(Boolean) as string[];

export interface TranscribeOptions {
  language?: string;
  prompt?: string;
}

export interface TranscribeResult {
  text: string;
  language?: string;
  duration?: number;
}

// Map common names/aliases to language codes
const LANGUAGE_ALIASES: Record<string, string> = {
  // Indian languages & Desi dialects
  hinglish: "hi",
  hi: "hi",
  hin: "hin",
  hindi: "hin",
  shuddhhindi: "hin",
  devanagari: "hin",
  english: "en",
  eng: "en",
  en: "en",
  angrezi: "en",
  angreji: "en",
  urdu: "ur",
  ur: "ur",
  punjabi: "pa",
  panjabi: "pa",
  pa: "pa",
  pn: "pa",
  bengali: "bn",
  bangla: "bn",
  bn: "bn",
  marathi: "mr",
  mr: "mr",
  gujarati: "gu",
  gujrati: "gu",
  gu: "gu",
  tamil: "ta",
  ta: "ta",
  telugu: "te",
  te: "te",
  kannada: "kn",
  kn: "kn",
  malayalam: "ml",
  ml: "ml",
  odia: "or",
  oriya: "or",
  or: "or",
  bhojpuri: "bho",
  bho: "bho",
  sanskrit: "sa",
  sa: "sa",
  assamese: "as",
  as: "as",
  nepali: "ne",
  ne: "ne",
  sindhi: "sd",
  sd: "sd",
  maithili: "mai",
  dogri: "doi",
  konkani: "kok",

  // Global languages
  spanish: "es",
  esp: "es",
  es: "es",
  french: "fr",
  fr: "fr",
  german: "de",
  deutsch: "de",
  de: "de",
  japanese: "ja",
  jap: "ja",
  ja: "ja",
  arabic: "ar",
  ar: "ar",
  russian: "ru",
  ru: "ru",
  italian: "it",
  it: "it",
  chinese: "zh",
  mandarin: "zh",
  zh: "zh",
  cn: "zh",
  korean: "ko",
  ko: "ko",
  turkish: "tr",
  portuguese: "pt",
  pt: "pt",
  indonesian: "id",
  id: "id",
  thai: "th",
  th: "th",
  persian: "fa",
  farsi: "fa",
  fa: "fa",
};

const LANGUAGE_FULL_NAMES: Record<string, string> = {
  hi: "Hinglish (conversational Roman-script Hindi)",
  hin: "Hindi (strictly in Devanagari script)",
  en: "fluent English (translating Indian slang accurately)",
  ur: "Urdu",
  pa: "Punjabi",
  bn: "Bengali",
  mr: "Marathi",
  gu: "Gujarati",
  ta: "Tamil",
  te: "Telugu",
  kn: "Kannada",
  ml: "Malayalam",
  or: "Odia",
  bho: "Bhojpuri",
  sa: "Sanskrit",
  as: "Assamese",
  ne: "Nepali",
  es: "Spanish",
  fr: "French",
  de: "German",
  ja: "Japanese",
  ru: "Russian",
  ar: "Arabic",
  ko: "Korean",
  zh: "Chinese",
  it: "Italian",
  pt: "Portuguese",
  tr: "Turkish",
};

export function resolveLanguageCode(input?: string): string | undefined {
  if (!input) return undefined;
  const clean = input.trim().toLowerCase();
  // "hi" or "hinglish" -> Hinglish
  if (clean === "hi" || clean === "hinglish") return "hi";
  // "hin" or "hindi" -> Pure Devanagari Hindi
  if (clean === "hin" || clean === "hindi" || clean === "shuddhhindi" || clean === "devanagari") return "hin";
  if (clean === "en" || clean === "english" || clean === "eng" || clean === "angrezi" || clean === "angreji") return "en";
  return LANGUAGE_ALIASES[clean] || clean;
}

function normalizeAudioFilename(filename: string): string {
  if (!filename) return "audio.ogg";
  const clean = filename.trim();
  if (clean.toLowerCase().endsWith(".oga")) {
    return clean.replace(/\.oga$/i, ".ogg");
  }
  const ext = clean.split(".").pop()?.toLowerCase();
  const allowed = ["flac", "mp3", "mp4", "mpeg", "mpga", "m4a", "ogg", "opus", "wav", "webm"];
  if (!ext || !allowed.includes(ext)) {
    return `${clean}.ogg`;
  }
  return clean;
}

export async function transcribeAudio(
  audioBuffer: Buffer,
  filename = "audio.ogg",
  options?: TranscribeOptions
): Promise<TranscribeResult> {
  if (!GROQ_KEYS.length) {
    throw new Error("GROQ_API_KEY is not configured.");
  }

  const safeFilename = normalizeAudioFilename(filename);
  const mimeType = safeFilename.endsWith(".mp3")
    ? "audio/mpeg"
    : safeFilename.endsWith(".wav")
    ? "audio/wav"
    : safeFilename.endsWith(".m4a")
    ? "audio/mp4"
    : "audio/ogg";

  let lastError: any = null;

  for (let i = 0; i < GROQ_KEYS.length; i++) {
    const key = GROQ_KEYS[i];
    try {
      const formData = new FormData();
      const blob = new Blob([new Uint8Array(audioBuffer)], { type: mimeType });
      formData.append("file", blob, safeFilename);
      formData.append("model", "whisper-large-v3-turbo");
      formData.append("response_format", "verbose_json");

      if (options?.language) {
        const langCode = resolveLanguageCode(options.language);
        if (langCode && langCode !== "hi" && langCode !== "hin") {
          formData.append("language", langCode);
        } else if (langCode === "hin") {
          formData.append("language", "hi");
        }
      }

      if (options?.prompt) {
        formData.append("prompt", options.prompt);
      } else {
        formData.append("prompt", "Hinglish, Hindi, conversational Indian slang, clear natural speech.");
      }

      const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
        },
        body: formData,
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`Groq Whisper error ${res.status}: ${errText}`);
      }

      const data = (await res.json()) as any;
      return {
        text: (data.text || "").trim(),
        language: data.language || options?.language || "auto",
        duration: data.duration ? Math.round(Number(data.duration)) : undefined,
      };
    } catch (err: any) {
      console.warn(`[Whisper] Key index ${i} failed:`, err?.message || err);
      lastError = err;
    }
  }

  throw lastError || new Error("All Groq Whisper keys failed to transcribe audio.");
}

/**
 * Intelligent AI translation engine with fallback.
 * - "hi" / "hinglish": Converts into natural conversational Roman-script Hinglish!
 * - "hin" / "hindi": Converts into pure Devanagari Hindi!
 * - "en" / "english": Converts Hinglish/Hindi slang into fluent, accurate English!
 * - other languages: Translates into target language using AI model + Google fallback.
 */
export async function translateText(text: string, targetType = "hi"): Promise<string> {
  const clean = targetType.trim().toLowerCase();
  const langCode = resolveLanguageCode(clean) || clean;

  let systemPrompt = "";
  if (langCode === "hi") {
    // User requested /tr hi -> Conversational Roman Hinglish!
    systemPrompt =
      "You are an expert Indian Hinglish translator. Translate the given text or speech into natural, conversational everyday Roman-script Hinglish (the way Indian youth chat on WhatsApp and Telegram, e.g., 'Bhai tu kidhar hai? Shaam ko milte hain'). Use Roman English alphabet ONLY. Do NOT use Devanagari script. Output ONLY the translated Hinglish sentence. No quotes, no explanations, no intro.";
  } else if (langCode === "hin") {
    // User requested /tr hin -> Pure Devanagari Hindi!
    systemPrompt =
      "You are an expert Hindi translator. Translate the given text or speech into clear, natural Hindi written strictly in Devanagari script (e.g., 'नमस्ते भाई, क्या हाल-चाल हैं?'). Output ONLY the Devanagari translation. No quotes, no explanations, no intro.";
  } else if (langCode === "en") {
    // User requested /tr en -> Proper AI translation with Desi slang & idiom understanding!
    systemPrompt =
      "You are a master translator specializing in converting Indian Hinglish, colloquial Hindi, youth slang (e.g., lafda, jugaad, footage, bakchodi, bawaal, scene, vella, mast), and regional expressions into fluent, natural English. Accurately capture the context, emotion, and meaning. Output ONLY the translated English sentence. No quotes, no explanations, no intro.";
  } else {
    const langName = LANGUAGE_FULL_NAMES[langCode] || langCode;
    systemPrompt = `You are a professional translator. Translate the given text into fluent, natural ${langName}. Output ONLY the translated sentence. No quotes, no explanations, no intro.`;
  }

  // Use top AI models for fast, human-quality translation
  try {
    const providers = [
      PROVIDERS.mistral("mistral-small-latest"),
      PROVIDERS.groq("qwen/qwen3.8-27b"),
      PROVIDERS.gemini("gemini-2.5-flash"),
    ];

    const translated = await callAIRace(
      providers,
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: text },
      ],
      { temperature: 0.2, maxTokens: 300 },
      "TranslateAI"
    );

    if (translated && translated.trim().length > 0) {
      return translated.trim();
    }
  } catch (err: any) {
    console.warn("[TranslateAI] AI translation failed, falling back to Google:", err?.message || err);
  }

  // Fallback to Google Translate if all AI providers fail
  try {
    const googleCode = langCode === "hin" ? "hi" : (langCode === "hi" ? "hi" : (LANGUAGE_ALIASES[langCode] || langCode));
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(googleCode)}&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      const translated = data[0]?.map((item: any) => item[0]).join("");
      if (translated && translated.trim().length > 0) {
        return translated.trim();
      }
    }
  } catch {}

  return text;
}
