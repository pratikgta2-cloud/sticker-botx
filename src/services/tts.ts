import ffmpegPath from "ffmpeg-static";
import { execFile } from "child_process";
import fs from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { EdgeTTS } from "edge-tts-universal";
import { GROQ_API_KEY, GROQ_API_KEY_BACKUP, GROQ_API_URL } from "../config.js";

export interface VoiceDef {
  name: string;
  label: string;
  lang: string;
  category: "cute" | "hinglish" | "male" | "horny" | "funny";
  ffmpegFilter?: string;
  emoji: string;
  edgeVoice?: string;
}

export interface VoiceInfo {
  name: string;
  label: string;
  emoji: string;
  category: string;
}

const VOICES: VoiceDef[] = [
  // ── NATURAL HINDI & HINGLISH (HUMAN & EXPRESSIVE) ──
  { name: "swara", label: "Swara (Natural Hindi Female — Warm & Lifelike)", lang: "hi-IN", category: "hinglish", emoji: "🌸", edgeVoice: "hi-IN-SwaraNeural" },
  { name: "madhur", label: "Madhur (Natural Hindi Male — Deep & Clear)", lang: "hi-IN", category: "male", emoji: "👨", edgeVoice: "hi-IN-MadhurNeural" },
  { name: "neerja", label: "Neerja (Indian English / Hinglish Expressive)", lang: "en-IN", category: "hinglish", emoji: "🌺", edgeVoice: "en-IN-NeerjaExpressiveNeural" },
  { name: "ananya", label: "Ananya (Hindi Female — Conversational)", lang: "hi-IN", category: "hinglish", emoji: "✨", edgeVoice: "hi-IN-AnanyaNeural" },
  { name: "aarav", label: "Aarav (Hindi Male — Youthful & Friendly)", lang: "hi-IN", category: "male", emoji: "👦", edgeVoice: "hi-IN-AaravNeural" },
  { name: "prabhat", label: "Prabhat (Indian English Male)", lang: "en-IN", category: "male", emoji: "💼", edgeVoice: "en-IN-PrabhatNeural" },
  { name: "google", label: "Google (Classic Hindi Voice)", lang: "hi-IN", category: "hinglish", emoji: "🌐" },

  // ── NATURAL CUTE & CHEERFUL ──
  { name: "ana", label: "Ana (Cute Anime Style)", lang: "en-US", category: "cute", emoji: "🎀", edgeVoice: "en-US-AnaNeural" },
  { name: "aria", label: "Aria (Expressive Cheerful)", lang: "en-US", category: "cute", emoji: "🎭", edgeVoice: "en-US-AriaNeural" },
  { name: "jenny", label: "Jenny (American Friendly)", lang: "en-US", category: "cute", emoji: "😊", edgeVoice: "en-US-JennyNeural" },
  { name: "sara", label: "Sara (Gentle Warm)", lang: "en-US", category: "cute", emoji: "🌸", edgeVoice: "en-US-EmmaMultilingualNeural" },

  // ── MALE VOICES ──
  { name: "guy", label: "Guy (Natural US Male)", lang: "en-US", category: "male", emoji: "🧔", edgeVoice: "en-US-GuyNeural" },
  { name: "brian", label: "Brian (Deep Storyteller)", lang: "en-US", category: "male", emoji: "🎙️", edgeVoice: "en-US-BrianNeural" },

  // ── SEDUCTIVE & ROMANTIC (Soft natural tones) ──
  { name: "sensual", label: "Sensual (Intimate Soft Tone)", lang: "en-US", category: "horny", emoji: "🔥", edgeVoice: "en-US-JennyNeural", ffmpegFilter: "lowpass=f=4000,volume=1.2" },
  { name: "sultry", label: "Sultry (British Deep Velvet)", lang: "en-GB", category: "horny", emoji: "🍷", edgeVoice: "en-GB-SoniaNeural" },
  { name: "romantic", label: "Romantic (Hindi Soft Tone)", lang: "hi-IN", category: "horny", emoji: "💋", edgeVoice: "hi-IN-SwaraNeural" },

  // ── FUNNY EFFECTS (Clean) ──
  { name: "chipmunk", label: "Chipmunk (Cute Speedup)", lang: "en-US", category: "funny", emoji: "🐹", edgeVoice: "en-US-AnaNeural", ffmpegFilter: "atempo=1.2" },
  { name: "echo", label: "Echo (Stadium Reverb)", lang: "en-US", category: "funny", emoji: "🔊", edgeVoice: "en-US-GuyNeural", ffmpegFilter: "aecho=0.8:0.6:300:0.3" },
];

const CUTE_VOICES = VOICES.filter((v) => v.category === "cute");
const HINGLISH_VOICES = VOICES.filter((v) => v.category === "hinglish");
const HORNY_VOICES = VOICES.filter((v) => v.category === "horny");
const MALE_VOICES = VOICES.filter((v) => v.category === "male");
const FUNNY_VOICES = VOICES.filter((v) => v.category === "funny");

const resolvedFfmpegPath =
  typeof ffmpegPath === "string"
    ? ffmpegPath
    : (ffmpegPath as any).default || String(ffmpegPath);

export function getRandomVoice(category?: string): VoiceDef {
  if (category) {
    const catLower = category.toLowerCase();
    if (catLower === "cute") return CUTE_VOICES[Math.floor(Math.random() * CUTE_VOICES.length)];
    if (catLower === "hinglish") return HINGLISH_VOICES[Math.floor(Math.random() * HINGLISH_VOICES.length)];
    if (catLower === "horny") return HORNY_VOICES[Math.floor(Math.random() * HORNY_VOICES.length)];
    if (catLower === "male") return MALE_VOICES[Math.floor(Math.random() * MALE_VOICES.length)];
    if (catLower === "funny") return FUNNY_VOICES[Math.floor(Math.random() * FUNNY_VOICES.length)];
    const match = VOICES.find((v) => v.name === catLower);
    if (match) return match;
  }

  // Default distribution: heavily prioritize natural Hindi/Hinglish
  const rand = Math.random();
  if (rand < 0.60) return HINGLISH_VOICES[Math.floor(Math.random() * HINGLISH_VOICES.length)];
  if (rand < 0.80) return CUTE_VOICES[Math.floor(Math.random() * CUTE_VOICES.length)];
  return MALE_VOICES[Math.floor(Math.random() * MALE_VOICES.length)];
}

export function findVoice(name: string): VoiceDef | undefined {
  const q = name.toLowerCase().trim();
  if (q === "hindi" || q === "female" || q === "desi") return findVoice("swara");
  if (q === "boy" || q === "ladka") return findVoice("madhur");
  return VOICES.find((v) => v.name === q);
}

export function listVoices(): VoiceInfo[] {
  return VOICES.map((v) => ({
    name: v.name,
    label: v.label,
    emoji: v.emoji,
    category: v.category,
  }));
}

/**
 * Fast transliteration from Roman Hinglish to Devanagari script.
 * When Neural Hindi models receive Devanagari script, they sound 100% human,
 * emotional, and fluent with zero robotic glitches!
 */
export async function toDevanagariIfHinglish(text: string): Promise<string> {
  // If already Devanagari, keep directly
  if (/[\u0900-\u097F]/.test(text)) return text;

  // Check if text has common Hinglish / Hindi words
  const isHinglish = /\b(bhai|kya|nahi|hoga|karein|bolo|sun|haan|yaar|kaise|achha|theek|kuch|tera|mera|hum|aap|tu|chal|aaj|raha|rahi|wala|wali|mat|dekh|baat|kaun|kab|kyu|kyun|ab|suno|bol|karle|karo|arre|arey|oye|namaste|shukriya|alvida|pyaar|ishq|dosti|maza|paas|dil|jaan)\b/i.test(text);
  if (!isHinglish) return text;

  const groqKey = GROQ_API_KEY || GROQ_API_KEY_BACKUP;
  if (!groqKey) return text;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1200);
    const res = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${groqKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "qwen/qwen3.8-27b",
        messages: [
          {
            role: "system",
            content: "Convert Roman script Hindi/Hinglish to natural conversational Devanagari script for realistic Text-To-Speech with correct punctuation (?, !). Output ONLY the Devanagari sentence. No quotes, no intro.",
          },
          { role: "user", content: text },
        ],
        temperature: 0.1,
        max_tokens: 150,
      }),
      signal: controller.signal,
    }).finally(() => clearTimeout(timeout));

    if (res.ok) {
      const data = await res.json();
      const content = data.choices?.[0]?.message?.content?.trim();
      if (content && content.length > 0) return content;
    }
  } catch {}

  return text;
}

async function fetchGoogleTts(text: string, lang = "hi"): Promise<Buffer> {
  const query = encodeURIComponent(text);
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${query}&tl=${lang}&client=tw-ob`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Referer: "https://translate.google.com/",
    },
  });
  if (!res.ok) throw new Error(`Google TTS failed: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function fetchEdgeTts(text: string, voiceName: string): Promise<Buffer> {
  const tts = new EdgeTTS(text, voiceName);
  const result = await tts.synthesize();
  return Buffer.from(await result.audio.arrayBuffer());
}

export async function generateVoice(text: string, voiceName?: string): Promise<Buffer> {
  let voice: VoiceDef;
  if (voiceName) {
    const found = findVoice(voiceName);
    if (found) {
      voice = found;
    } else {
      voice = getRandomVoice(voiceName.toLowerCase());
    }
  } else {
    // If text looks like Hindi/Hinglish, pick Swara
    const isHinglish = /\b(bhai|kya|nahi|hoga|karein|bolo|sun|haan|yaar|kaise|achha|theek|kuch|tera|mera|hum|aap|tu)\b/i.test(text) || /[\u0900-\u097F]/.test(text);
    voice = isHinglish ? findVoice("swara")! : findVoice("neerja")!;
  }

  // 1. If Google voice requested
  if (voice.name === "google") {
    const devanagari = await toDevanagariIfHinglish(text);
    const audio = await fetchGoogleTts(devanagari, "hi");
    return convertToOggOpus(audio);
  }

  // 2. If Neural Hindi Voice, convert Roman Hinglish -> Devanagari for 100% human-quality speech
  let processedText = text;
  if (voice.lang === "hi-IN") {
    processedText = await toDevanagariIfHinglish(text);
  }

  const edgeVoiceName = voice.edgeVoice || "hi-IN-SwaraNeural";
  let audioBuffer: Buffer;
  try {
    audioBuffer = await fetchEdgeTts(processedText, edgeVoiceName);
  } catch (err: any) {
    console.warn(`[TTS] EdgeTTS failed for ${edgeVoiceName}: ${err.message}. Falling back to Google TTS.`);
    audioBuffer = await fetchGoogleTts(processedText, "hi");
  }

  if (!voice.ffmpegFilter) {
    return convertToOggOpus(audioBuffer);
  }

  const effectBuffer = await applyFfmpegEffect(audioBuffer, voice.ffmpegFilter);
  return convertToOggOpus(effectBuffer);
}

function convertToOggOpus(inputBuffer: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    if (!resolvedFfmpegPath) {
      reject(new Error("FFMPEG_BINARY_NOT_FOUND"));
      return;
    }

    const randId = Math.floor(Math.random() * 1000000);
    const inputPath = join(tmpdir(), `tts_in_${Date.now()}_${randId}.mp3`);
    const outputPath = join(tmpdir(), `tts_out_${Date.now()}_${randId}.ogg`);

    fs.writeFileSync(inputPath, inputBuffer);

    const args = [
      "-y",
      "-i", inputPath,
      "-c:a", "libopus",
      "-b:a", "48k",
      "-ar", "24000",
      "-ac", "1",
      outputPath,
    ];

    execFile(resolvedFfmpegPath, args, (error: any, _stdout: string, stderr: string) => {
      try { if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath); } catch {}
      if (error) {
        try { if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath); } catch {}
        reject(new Error(`Opus conversion failed: ${error.message}\n${stderr}`));
        return;
      }
      try {
        if (!fs.existsSync(outputPath)) {
          reject(new Error("OPUS_OUTPUT_FILE_MISSING"));
          return;
        }
        const outputBuffer = fs.readFileSync(outputPath);
        try { fs.unlinkSync(outputPath); } catch {}
        resolve(outputBuffer);
      } catch (e) {
        reject(e);
      }
    });
  });
}

function applyFfmpegEffect(inputBuffer: Buffer, filter: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    if (!resolvedFfmpegPath) {
      resolve(inputBuffer);
      return;
    }

    const randId = Math.floor(Math.random() * 1000000);
    const inputPath = join(tmpdir(), `effect_in_${Date.now()}_${randId}.mp3`);
    const outputPath = join(tmpdir(), `effect_out_${Date.now()}_${randId}.mp3`);

    fs.writeFileSync(inputPath, inputBuffer);

    const args = ["-y", "-i", inputPath, "-af", filter, outputPath];

    execFile(resolvedFfmpegPath, args, (error: any) => {
      try { if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath); } catch {}
      if (error) {
        try { if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath); } catch {}
        resolve(inputBuffer);
        return;
      }
      try {
        if (!fs.existsSync(outputPath)) {
          resolve(inputBuffer);
          return;
        }
        const outputBuffer = fs.readFileSync(outputPath);
        try { fs.unlinkSync(outputPath); } catch {}
        resolve(outputBuffer);
      } catch {
        resolve(inputBuffer);
      }
    });
  });
}
