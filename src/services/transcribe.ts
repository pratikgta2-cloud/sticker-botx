import {
  GROQ_API_KEY,
  GROQ_API_KEY_BACKUP,
  GROQ_API_KEY_BACKUP2,
  GROQ_API_KEY_BACKUP3,
} from "../config.js";

const GROQ_KEYS = [
  GROQ_API_KEY,
  GROQ_API_KEY_BACKUP,
  GROQ_API_KEY_BACKUP2,
  GROQ_API_KEY_BACKUP3,
].filter(Boolean) as string[];

export interface TranscribeOptions {
  language?: string; // ISO 639-1 code like "hi", "en", "ur", "es", "fr", etc.
  prompt?: string;
}

export interface TranscribeResult {
  text: string;
  language?: string;
  duration?: number;
}

// Map common names/aliases to ISO-639-1 language codes
const LANGUAGE_ALIASES: Record<string, string> = {
  // Indian languages & Desi dialects
  hindi: "hi",
  hin: "hi",
  hi: "hi",
  hind: "hi",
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

export function resolveLanguageCode(input?: string): string | undefined {
  if (!input) return undefined;
  const clean = input.trim().toLowerCase();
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
        if (langCode) {
          formData.append("language", langCode);
        }
      }

      if (options?.prompt) {
        formData.append("prompt", options.prompt);
      } else {
        // Helpful prompt context for Hinglish, Hindi, and English slang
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
 * Instant translation to any target language using Google Translate API.
 */
export async function translateText(text: string, targetLang = "hi"): Promise<string> {
  const cleanLang = resolveLanguageCode(targetLang) || targetLang || "hi";
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(cleanLang)}&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      const translated = data[0]?.map((item: any) => item[0]).join("");
      if (translated && translated.trim().length > 0) {
        return translated.trim();
      }
    }
  } catch (err: any) {
    console.warn(`[Translate] Error translating text to ${cleanLang}:`, err?.message || err);
  }
  return text;
}

