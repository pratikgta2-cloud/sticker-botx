import ffmpegPath from "ffmpeg-static";
import { execFile } from "child_process";
import fs from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { EdgeTTS } from "edge-tts-universal";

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
  // ── HINDI / HINGLISH ──
  { name: "swara", label: "Swara (Hindi female)", lang: "hi-IN", category: "hinglish", emoji: "🌸", edgeVoice: "hi-IN-SwaraNeural" },
  { name: "madhur", label: "Madhur (Hindi male)", lang: "hi-IN", category: "male", emoji: "👨", edgeVoice: "hi-IN-MadhurNeural" },
  { name: "pallavi", label: "Pallavi (Indian English)", lang: "en-IN", category: "hinglish", emoji: "🌺", edgeVoice: "en-IN-NeerjaNeural" },
  { name: "prabhat", label: "Prabhat (Indian English male)", lang: "en-IN", category: "male", emoji: "👨", edgeVoice: "en-IN-PrabhatNeural" },

  // ── FEMALE ENGLISH ──
  { name: "jenny", label: "Jenny (American)", lang: "en-US", category: "cute", emoji: "😊", edgeVoice: "en-US-JennyNeural" },
  { name: "aria", label: "Aria (American expressive)", lang: "en-US", category: "cute", emoji: "🎭", edgeVoice: "en-US-AriaNeural" },
  { name: "mia", label: "Mia (British)", lang: "en-GB", category: "cute", emoji: "🇬🇧", edgeVoice: "en-GB-SoniaNeural" },
  { name: "ana", label: "Ana (child-like cute)", lang: "en-US", category: "cute", emoji: "🎀", edgeVoice: "en-US-AnaNeural" },
  { name: "sara", label: "Sara (American warm)", lang: "en-US", category: "cute", emoji: "😊", edgeVoice: "en-US-EmmaMultilingualNeural" },
  { name: "natasha", label: "Natasha (Australian)", lang: "en-AU", category: "cute", emoji: "🇦🇺", edgeVoice: "en-AU-NatashaNeural" },
  { name: "libby", label: "Libby (British soft)", lang: "en-GB", category: "cute", emoji: "🇬🇧", edgeVoice: "en-GB-LibbyNeural" },
  { name: "michelle", label: "Michelle (American cheerful)", lang: "en-US", category: "cute", emoji: "😊", edgeVoice: "en-US-MichelleNeural" },

  // ── MALE ──
  { name: "guy", label: "Guy (American male)", lang: "en-US", category: "male", emoji: "👨", edgeVoice: "en-US-GuyNeural" },
  { name: "eric", label: "Eric (American male deep)", lang: "en-US", category: "male", emoji: "👨", edgeVoice: "en-US-BrianNeural" },

  // ── HORNY / SEDUCTIVE (uses neural base with filters) ──
  {
    name: "sensual", label: "Sensual — deep seductive", lang: "en-US", category: "horny", emoji: "🔥",
    edgeVoice: "en-US-JennyNeural",
    ffmpegFilter: "asetrate=44100*0.88,aresample=44100,aecho=0.8:0.7:200:0.3",
  },
  {
    name: "breathy", label: "Breathy — intimate whisper", lang: "en-US", category: "horny", emoji: "💨",
    edgeVoice: "en-US-JennyNeural",
    ffmpegFilter: "afftfilt=real='hypot(re,im)*cos((random(0)*2-1)*2*3.14)':imag='hypot(re,im)*sin((random(1)*2-1)*2*3.14)':win_size=128:overlap=0.8",
  },
  {
    name: "sultry", label: "Sultry — British slow & deep", lang: "en-GB", category: "horny", emoji: "🍷",
    edgeVoice: "en-GB-SoniaNeural",
    ffmpegFilter: "asetrate=44100*0.85,aresample=44100,aecho=0.9:0.8:150:0.2",
  },
  {
    name: "moan", label: "Moan — Hindi seductive", lang: "hi-IN", category: "horny", emoji: "😩",
    edgeVoice: "hi-IN-SwaraNeural",
    ffmpegFilter: "asetrate=44100*0.82,aresample=44100,aecho=0.8:0.7:400:0.5",
  },
  {
    name: "bedroom", label: "Bedroom — muffled intimate", lang: "en-US", category: "horny", emoji: "🛏️",
    edgeVoice: "en-US-JennyNeural",
    ffmpegFilter: "lowpass=f=3000,aecho=0.8:0.6:100:0.3",
  },
  {
    name: "vixen", label: "Vixen — playful seductive", lang: "en-US", category: "horny", emoji: "🦊",
    edgeVoice: "en-US-JennyNeural",
    ffmpegFilter: "asetrate=44100*1.1,aresample=44100,aecho=0.7:0.5:300:0.4",
  },
  {
    name: "husky", label: "Husky — deep raspy female", lang: "en-US", category: "horny", emoji: "🎤",
    edgeVoice: "en-US-JennyNeural",
    ffmpegFilter: "asetrate=44100*0.75,aresample=44100,equalizer=f=200:t=q:w=1:g=5",
  },
  {
    name: "naughty", label: "Naughty — Indian seductive", lang: "hi-IN", category: "horny", emoji: "😈",
    edgeVoice: "hi-IN-SwaraNeural",
    ffmpegFilter: "asetrate=44100*0.9,aresample=44100,aecho=0.8:0.7:250:0.35",
  },

  // ── FUNNY EFFECTS ──
  {
    name: "chipmunk", label: "Chipmunk — high pitch", lang: "en-US", category: "funny", emoji: "🐹",
    edgeVoice: "en-US-JennyNeural",
    ffmpegFilter: "asetrate=44100*1.5,aresample=44100",
  },
  {
    name: "pawpaw", label: "Paw Paw — funny distorted", lang: "en-US", category: "funny", emoji: "🐱",
    edgeVoice: "en-US-GuyNeural",
    ffmpegFilter: "asetrate=44100*1.2,aresample=44100,aecho=0.8:0.7:200:0.3",
  },
  {
    name: "bass", label: "Bass — deep heavy", lang: "en-US", category: "funny", emoji: "🔊",
    edgeVoice: "en-US-GuyNeural",
    ffmpegFilter: "asetrate=44100*0.65,aresample=44100",
  },
  {
    name: "echo", label: "Echo — reverb effect", lang: "en-US", category: "funny", emoji: "〰️",
    edgeVoice: "en-US-JennyNeural",
    ffmpegFilter: "aecho=0.8:0.7:500:0.4",
  },
  {
    name: "alien", label: "Alien — robot voice", lang: "en-US", category: "funny", emoji: "👽",
    edgeVoice: "en-US-JennyNeural",
    ffmpegFilter: "afftfilt=real='hypot(re,im)*sin(0)':imag='hypot(re,im)*cos(0)':win_size=512:overlap=0.75",
  },
  {
    name: "cute-girl", label: "Cute Girl — bubbly high", lang: "en-US", category: "funny", emoji: "🎀",
    edgeVoice: "en-US-AnaNeural",
    ffmpegFilter: "asetrate=44100*1.3,aresample=44100",
  },
];

const CUTE_VOICES = VOICES.filter((v) => v.category === "cute");
const HINGLISH_VOICES = VOICES.filter((v) => v.category === "hinglish" || v.category === "cute");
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

  const rand = Math.random();
  if (rand < 0.40) return CUTE_VOICES[Math.floor(Math.random() * CUTE_VOICES.length)];
  if (rand < 0.60) return HINGLISH_VOICES[Math.floor(Math.random() * HINGLISH_VOICES.length)];
  if (rand < 0.75) return HORNY_VOICES[Math.floor(Math.random() * HORNY_VOICES.length)];
  if (rand < 0.85) return MALE_VOICES[Math.floor(Math.random() * MALE_VOICES.length)];
  return FUNNY_VOICES[Math.floor(Math.random() * FUNNY_VOICES.length)];
}

export function findVoice(name: string): VoiceDef | undefined {
  return VOICES.find((v) => v.name === name.toLowerCase());
}

export function listVoices(): VoiceInfo[] {
  return VOICES.map((v) => ({
    name: v.name,
    label: v.label,
    emoji: v.emoji,
    category: v.category,
  }));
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
    voice = getRandomVoice();
  }

  const edgeVoiceName = voice.edgeVoice || "en-US-JennyNeural";
  const audioBuffer = await fetchEdgeTts(text, edgeVoiceName);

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
      "-b:a", "32k",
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
        try { if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath); } catch {}
        resolve(outputBuffer);
      } catch (err: any) {
        reject(err);
      }
    });
  });
}

function applyFfmpegEffect(inputBuffer: Buffer, filter: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    if (!resolvedFfmpegPath) {
      reject(new Error("FFMPEG_BINARY_NOT_FOUND"));
      return;
    }

    const randId = Math.floor(Math.random() * 1000000);
    const inputPath = join(tmpdir(), `fx_in_${Date.now()}_${randId}.mp3`);
    const outputPath = join(tmpdir(), `fx_out_${Date.now()}_${randId}.mp3`);

    fs.writeFileSync(inputPath, inputBuffer);

    const args = [
      "-y",
      "-i", inputPath,
      "-af", filter,
      outputPath,
    ];

    execFile(resolvedFfmpegPath, args, (error: any, _stdout: string, stderr: string) => {
      try { if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath); } catch {}
      if (error) {
        try { if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath); } catch {}
        reject(new Error(`Effect failed: ${error.message}\n${stderr}`));
        return;
      }
      try {
        if (!fs.existsSync(outputPath)) {
          reject(new Error("EFFECT_OUTPUT_FILE_MISSING"));
          return;
        }
        const outputBuffer = fs.readFileSync(outputPath);
        try { if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath); } catch {}
        resolve(outputBuffer);
      } catch (err: any) {
        reject(err);
      }
    });
  });
}
