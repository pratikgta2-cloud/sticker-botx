import ffmpegPath from "ffmpeg-static";
import { execFile } from "child_process";
import fs from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { EdgeTTS } from "edge-tts-universal";
import { createRequire } from "module";
import {
  PUTER_AUTH_TOKENS,
  SARVAM_API_KEYS,
  ELEVENLABS_API_KEYS,
} from "../config.js";

const require = createRequire(import.meta.url);

let puterInitFn: any;
try {
  puterInitFn = require("@heyputer/puter.js/src/init.cjs")?.init;
} catch (e: any) {
  console.warn("[TTS] Could not load Puter init function:", e?.message || e);
}

export interface VoiceDef {
  name: string;
  label: string;
  engine: "elevenlabs" | "sarvam" | "edge";
  voiceId: string;
  gender: "female" | "male";
  lang: string;
  category: "ultra" | "desi" | "cute" | "male" | "horny" | "funny";
  emoji: string;
  description: string;
  ffmpegFilter?: string;
}

export interface VoiceInfo {
  name: string;
  label: string;
  emoji: string;
  category: string;
  engine: string;
  gender: "female" | "male";
  description: string;
}

// ── MULTI-ACCOUNT PUTER TOKEN POOL ──
class PuterTokenPool {
  private tokens: string[] = [];
  private clients: Map<string, any> = new Map();
  private currentIndex = 0;

  constructor(tokens: string[]) {
    this.tokens = tokens.filter(Boolean);
  }

  public get hasTokens(): boolean {
    return this.tokens.length > 0;
  }

  public get count(): number {
    return this.tokens.length;
  }

  public getClient(token: string): any {
    if (!this.clients.has(token)) {
      if (!puterInitFn) throw new Error("PUTER_INIT_NOT_AVAILABLE");
      this.clients.set(token, puterInitFn(token));
    }
    return this.clients.get(token);
  }

  public async executeWithRotation<T>(fn: (client: any, token: string) => Promise<T>): Promise<T> {
    if (this.tokens.length === 0) {
      throw new Error("NO_PUTER_TOKENS_CONFIGURED");
    }

    let attempts = 0;
    const maxAttempts = this.tokens.length;
    let lastError: any = null;

    while (attempts < maxAttempts) {
      const token = this.tokens[this.currentIndex];
      try {
        const client = this.getClient(token);
        const result = await fn(client, token);
        return result;
      } catch (err: any) {
        lastError = err;
        const msg = err?.message || err?.error || String(err);
        console.warn(`[TTS PuterPool] Token index ${this.currentIndex} failed (${msg}). Rotating to next token...`);
        this.currentIndex = (this.currentIndex + 1) % this.tokens.length;
        attempts++;
      }
    }

    throw new Error(`ALL_PUTER_TOKENS_EXHAUSTED: ${lastError?.message || lastError}`);
  }
}

// ── MULTI-ACCOUNT SARVAM KEY POOL ──
class SarvamKeyPool {
  private keys: string[] = [];
  private currentIndex = 0;

  constructor(keys: string[]) {
    this.keys = keys.filter(Boolean);
  }

  public get hasKeys(): boolean {
    return this.keys.length > 0;
  }

  public get count(): number {
    return this.keys.length;
  }

  public async executeWithRotation<T>(fn: (key: string) => Promise<T>): Promise<T> {
    if (this.keys.length === 0) {
      throw new Error("NO_SARVAM_KEYS_CONFIGURED");
    }

    let attempts = 0;
    const maxAttempts = this.keys.length;
    let lastError: any = null;

    while (attempts < maxAttempts) {
      const key = this.keys[this.currentIndex];
      try {
        const result = await fn(key);
        return result;
      } catch (err: any) {
        lastError = err;
        const msg = err?.message || String(err);
        console.warn(`[TTS SarvamPool] Key index ${this.currentIndex} failed (${msg}). Rotating to next key...`);
        this.currentIndex = (this.currentIndex + 1) % this.keys.length;
        attempts++;
      }
    }

    throw new Error(`ALL_SARVAM_KEYS_EXHAUSTED: ${lastError?.message || lastError}`);
  }
}

// Global Pools
const puterPool = new PuterTokenPool(PUTER_AUTH_TOKENS);
const sarvamPool = new SarvamKeyPool(SARVAM_API_KEYS);

// Direct ElevenLabs keys if available
const directElevenLabsKeys = ELEVENLABS_API_KEYS.filter(Boolean);
let directElevenIndex = 0;

export const VOICES: VoiceDef[] = [
  {
    name: "shweta",
    label: "Shweta (Native Sweet Hindi Female)",
    engine: "sarvam",
    voiceId: "shreya",
    gender: "female",
    lang: "hi-IN",
    category: "desi",
    emoji: "🌺",
    description: "Sweet, fluent native Indian Hindi female voice",
  },
  {
    name: "rachel",
    label: "Rachel (Ultra-Realistic Natural Female)",
    engine: "elevenlabs",
    voiceId: "21m00Tcm4TlvDq8ikWAM",
    gender: "female",
    lang: "hi-IN",
    category: "ultra",
    emoji: "👩",
    description: "Warm, lifelike, ultra-realistic conversational female",
  },
  {
    name: "adam",
    label: "Adam (Deep & Charismatic Male)",
    engine: "elevenlabs",
    voiceId: "pNInz6obpgDQGcFmaJgB",
    gender: "male",
    lang: "hi-IN",
    category: "male",
    emoji: "👨",
    description: "Deep, narrative, podcast-grade realistic male voice",
  },
];

const resolvedFfmpegPath =
  typeof ffmpegPath === "string"
    ? ffmpegPath
    : (ffmpegPath as any)?.default || String(ffmpegPath);

export function getRandomFemaleVoice(): VoiceDef {
  const femaleVoices = VOICES.filter((v) => v.gender === "female"); // [shweta, rachel]
  const available: VoiceDef[] = [];

  for (const v of femaleVoices) {
    if (v.engine === "elevenlabs" && (puterPool.hasTokens || directElevenLabsKeys.length > 0)) {
      available.push(v);
    } else if (v.engine === "sarvam" && sarvamPool.hasKeys) {
      available.push(v);
    }
  }

  if (available.length > 0) {
    return available[Math.floor(Math.random() * available.length)];
  }

  return femaleVoices[0] || VOICES[0];
}

export function findVoice(name: string): VoiceDef | undefined {
  const q = name.toLowerCase().trim();
  if (q === "adm" || q === "adam" || q === "male" || q === "boy" || q === "ladka") {
    return VOICES.find((v) => v.name === "adam");
  }
  if (q === "rachel" || q === "rachael" || q === "rach") {
    return VOICES.find((v) => v.name === "rachel");
  }
  if (
    q === "shweta" ||
    q === "sweta" ||
    q === "swara" ||
    q === "shreya" ||
    q === "priya" ||
    q === "desi" ||
    q === "hindi"
  ) {
    return VOICES.find((v) => v.name === "shweta");
  }
  if (q === "girl" || q === "female" || q === "ladki" || q === "random") {
    return getRandomFemaleVoice();
  }
  return VOICES.find((v) => v.name === q);
}

export function getRandomVoice(category?: string): VoiceDef {
  if (category) {
    const catLower = category.toLowerCase();
    if (catLower === "male" || catLower === "adm" || catLower === "adam") {
      return findVoice("adam")!;
    }
    const matches = VOICES.filter((v) => v.category === catLower);
    if (matches.length > 0) return matches[Math.floor(Math.random() * matches.length)];
    const direct = findVoice(catLower);
    if (direct) return direct;
  }
  return getRandomFemaleVoice();
}

export function listVoices(): VoiceInfo[] {
  return VOICES.map((v) => ({
    name: v.name,
    label: v.label,
    emoji: v.emoji,
    category: v.category,
    engine: v.engine,
    gender: v.gender,
    description: v.description,
  }));
}

// ── SYNTHESIZERS ──

async function fetchElevenLabsTts(text: string, voiceId = "21m00Tcm4TlvDq8ikWAM"): Promise<Buffer> {
  // Option A: Direct ElevenLabs API keys if configured
  if (directElevenLabsKeys.length > 0) {
    let attempts = 0;
    while (attempts < directElevenLabsKeys.length) {
      const apiKey = directElevenLabsKeys[directElevenIndex];
      try {
        const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "xi-api-key": apiKey,
          },
          body: JSON.stringify({
            text,
            model_id: "eleven_multilingual_v2",
            voice_settings: { stability: 0.5, similarity_boost: 0.75 },
          }),
        });
        if (res.ok) {
          return Buffer.from(await res.arrayBuffer());
        }
        console.warn(`[ElevenLabs Direct] Key ${directElevenIndex} returned ${res.status}. Rotating...`);
        directElevenIndex = (directElevenIndex + 1) % directElevenLabsKeys.length;
        attempts++;
      } catch {
        directElevenIndex = (directElevenIndex + 1) % directElevenLabsKeys.length;
        attempts++;
      }
    }
  }

  // Option B: Puter.js multi-account token pool
  return puterPool.executeWithRotation(async (client) => {
    let audio: any;
    try {
      audio = await client.ai.txt2speech(text, {
        provider: "elevenlabs",
        model: "eleven_flash_v2_5",
        voice: voiceId,
      });
    } catch {
      audio = await client.ai.txt2speech(text, {
        provider: "elevenlabs",
        model: "eleven_multilingual_v2",
        voice: voiceId,
      });
    }

    if (!audio?.src) throw new Error("NO_AUDIO_SRC_FROM_PUTER");
    const b64 = audio.src.replace(/^data:audio\/\w+;base64,/, "");
    return Buffer.from(b64, "base64");
  });
}

async function fetchSarvamTts(text: string, speaker = "shreya", langCode = "hi-IN"): Promise<Buffer> {
  const sarvamSpeaker = (speaker === "shweta" || speaker === "sweta") ? "shreya" : speaker;
  return sarvamPool.executeWithRotation(async (key) => {
    const res = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-subscription-key": key,
      },
      body: JSON.stringify({
        inputs: [text],
        target_language_code: langCode,
        speaker: sarvamSpeaker,
        model: "bulbul:v3",
        enable_preprocessing: true,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Sarvam API HTTP ${res.status}: ${errText}`);
    }

    const data: any = await res.json();
    const b64 = data?.audios?.[0] || data?.audio;
    if (!b64) throw new Error("NO_AUDIO_RETURNED_FROM_SARVAM");
    return Buffer.from(b64, "base64");
  });
}

async function fetchEdgeTts(text: string, voiceName: string): Promise<Buffer> {
  const tts = new EdgeTTS(text, voiceName);
  const result = await tts.synthesize();
  return Buffer.from(await result.audio.arrayBuffer());
}

/**
 * High-resilience voice generator:
 * 1. Default: ONLY realistic female voices (Shweta & Rachel), randomly shuffled
 * 2. Failover: If chosen engine fails, falls back to the OTHER realistic engine (Rachel <-> Shweta)
 * 3. Microsoft Edge Neural is STRICTLY LAST RESORT: Only invoked if BOTH ElevenLabs and Sarvam AI fail/exhaust all keys
 */
export async function generateVoice(text: string, voiceName?: string): Promise<Buffer> {
  let voice: VoiceDef | undefined;
  if (voiceName) {
    voice = findVoice(voiceName);
    if (!voice) {
      voice = getRandomFemaleVoice();
    }
  }

  // DEFAULT: Pick randomly between Shweta & Rachel
  if (!voice) {
    voice = getRandomFemaleVoice();
  }

  let rawAudioBuffer: Buffer | null = null;
  const attemptedEngines = new Set<string>();

  // ── STAGE 1: Try the chosen voice engine ──
  try {
    attemptedEngines.add(voice.engine);
    if (voice.engine === "elevenlabs") {
      rawAudioBuffer = await fetchElevenLabsTts(text, voice.voiceId);
    } else if (voice.engine === "sarvam") {
      rawAudioBuffer = await fetchSarvamTts(text, voice.voiceId, voice.lang);
    } else {
      rawAudioBuffer = await fetchEdgeTts(text, voice.voiceId);
    }
  } catch (primaryErr: any) {
    console.warn(`[TTS] Primary engine (${voice.engine}) failed for ${voice.name}:`, primaryErr?.message || primaryErr);
  }

  // ── STAGE 2: Try the OTHER realistic engine BEFORE touching Microsoft ──
  if (!rawAudioBuffer) {
    if (voice.gender === "female") {
      // If primary was ElevenLabs (Rachel) and failed, try Sarvam (Shweta / Shreya)
      if (!attemptedEngines.has("sarvam") && sarvamPool.hasKeys) {
        try {
          console.log("[TTS] Failover Stage 2: Trying Sarvam AI female (shreya)...");
          attemptedEngines.add("sarvam");
          rawAudioBuffer = await fetchSarvamTts(text, "shreya", "hi-IN");
        } catch (err: any) {
          console.warn("[TTS] Sarvam AI female failover failed:", err?.message || err);
        }
      }

      // If primary was Sarvam (Shweta) and failed, try ElevenLabs (Rachel)
      if (!rawAudioBuffer && !attemptedEngines.has("elevenlabs") && (puterPool.hasTokens || directElevenLabsKeys.length > 0)) {
        try {
          console.log("[TTS] Failover Stage 2: Trying ElevenLabs female (Rachel)...");
          attemptedEngines.add("elevenlabs");
          rawAudioBuffer = await fetchElevenLabsTts(text, "21m00Tcm4TlvDq8ikWAM");
        } catch (err: any) {
          console.warn("[TTS] ElevenLabs female failover failed:", err?.message || err);
        }
      }
    } else {
      // Male voice (Adam): try Sarvam male first
      if (!attemptedEngines.has("sarvam") && sarvamPool.hasKeys) {
        try {
          console.log("[TTS] Failover Stage 2: Trying Sarvam AI male (shubh)...");
          attemptedEngines.add("sarvam");
          rawAudioBuffer = await fetchSarvamTts(text, "shubh", "hi-IN");
        } catch (err: any) {
          console.warn("[TTS] Sarvam AI male failover failed:", err?.message || err);
        }
      }
    }
  }

  // ── STAGE 3: ABSOLUTE LAST RESORT — Microsoft Edge Neural ──
  // STRICT RULE: Only invoked if BOTH ElevenLabs and Sarvam AI failed/exhausted all keys
  if (!rawAudioBuffer) {
    console.warn("[TTS] ABSOLUTE LAST RESORT: Both ElevenLabs & Sarvam AI failed/exhausted. Falling back to Microsoft Edge Neural...");
    const edgeVoice = voice.gender === "male" ? "hi-IN-MadhurNeural" : "hi-IN-SwaraNeural";
    rawAudioBuffer = await fetchEdgeTts(text, edgeVoice);
  }

  // Apply optional audio filter (e.g. echo or chipmunk)
  if (voice?.ffmpegFilter) {
    rawAudioBuffer = await applyFfmpegEffect(rawAudioBuffer, voice.ffmpegFilter);
  }

  // Convert to high-compatibility Telegram Voice Note OGG Opus
  return convertToOggOpus(rawAudioBuffer);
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
        reject(new Error(`Opus conversion failed: ${error?.message}\n${stderr}`));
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
  return new Promise((resolve) => {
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
