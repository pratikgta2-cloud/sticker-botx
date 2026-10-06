import { loadAllFonts } from "../utils/font-loader.js";
import { downloadImage } from "./image-gen.js";
import { processStickerImage } from "./emoji-text-fallback.js";
import { callAIRace, PROVIDERS } from "./ai-client.js";
import { isEmojiOnly } from "../utils/emoji-text.js";

loadAllFonts().catch(() => {});

const FONT_FAMILIES = [
  "Anton", "BebasNeue", "Bangers", "BlackOpsOne", "Creepster", "Lobster",
  "PermanentMarker-Regular", "PressStart2P", "Righteous", "Russo",
  "RubikMonoOne", "Sigmar", "Staatliches-Regular", "Shrikhand",
  "LuckiestGuy-Regular", "Modak", "PatuaOne", "PassionOne",
  "Pacifico", "AlfaSlabOne-Regular", "AbrilFatface", "Bungee",
  "FjallaOne", "Oswald-Regular", "Poppins-Bold", "FredokaOne-Regular",
  "LilitaOne", "BubblegumSans", "ConcertOne", "Lemon",
  "Jost-Regular", "SuezOne", "Baumans", "Acme", "Boogaloo",
  "RacingSansOne", "Audiowide", "Monoton",
  "Fascinate", "Knewave", "Comfortaa-Regular", "Coda", "Baloo2-Regular",
  "PlayfairDisplay-Regular", "Courgette", "BungeeShade",
  "Caveat", "Orbitron", "RubikGlitch", "Silkscreen",
  "Bungee-Inline", "Rowdies",
  "Rubik-Puddles", "Rubik-Wet-Paint", "Nabla", "Tourney",
  "SedgwickAveDisplay", "RubikBurned",
];

// ═══════════════════════════════════════
//  Emoji Detection & Splitting
// ═══════════════════════════════════════

export function splitEmojis(text: string): string[] {
  const trimmed = text.trim();
  const segments: string[] = [];
  try {
    const splitter = new Intl.Segmenter("en", { granularity: "grapheme" });
    for (const { segment } of splitter.segment(trimmed)) {
      const s = segment.trim();
      if (s) segments.push(s);
    }
  } catch {
    return [trimmed];
  }
  return segments.length > 0 ? segments : [trimmed];
}

// ═══════════════════════════════════════
//  Cache (by emoji text)
// ═══════════════════════════════════════

interface CacheEntry { buffer: Buffer; timestamp: number }
const stickerCache = new Map<string, CacheEntry>();
const CACHE_MAX = 100;
const CACHE_TTL = 60 * 60 * 1000;

function getCached(key: string): Buffer | undefined {
  const entry = stickerCache.get(key);
  if (!entry) return undefined;
  if (Date.now() - entry.timestamp > CACHE_TTL) { stickerCache.delete(key); return undefined; }
  return entry.buffer;
}
function setCache(key: string, buffer: Buffer): void {
  if (stickerCache.size >= CACHE_MAX) { const first = stickerCache.keys().next().value; if (first) stickerCache.delete(first); }
  stickerCache.set(key, { buffer, timestamp: Date.now() });
}

// Generate 3D sticker using blazing fast turbo model (1 second generation time)
async function generateStickerFromPrompt(prompt: string): Promise<Buffer | null> {
  const seed = Math.floor(Math.random() * 2147483647);

  // Try models in order of speed: turbo → flux-schnell → flux
  const models = ["turbo", "flux-schnell", "flux"];
  for (const model of models) {
    const timeout = model === "turbo" ? 20000 : 15000;
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?model=${model}&width=512&height=512&nologo=true&seed=${seed}`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(timeout) });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 100) {
          return processStickerImage(buf);
        }
      }
    } catch (err: any) {
      console.error(`[Pollinations] ${model} failed${model !== models[models.length - 1] ? ", trying next model:" : ":"}`, err.message);
    }
  }
  return null;
}

// Helper to separate emojis and text overlay
export function parseEmojiInput(input: string): { emojis: string[]; overlayText: string } {
  const segments = splitEmojis(input);
  const emojis: string[] = [];
  const textSegments: string[] = [];
  
  for (const seg of segments) {
    if (isEmojiOnly(seg)) {
      emojis.push(seg);
    } else {
      textSegments.push(seg);
    }
  }
  
  return {
    emojis,
    overlayText: textSegments.join("").trim()
  };
}

// Ask LLM to expand the emojis into a stunning 3D cartoon prompt
async function generateEmojiPrompt(emojis: string[]): Promise<string> {
  const emojiStr = emojis.join(" and ");
  const systemPrompt = `You are a creative 3D emoji mascot designer.
Your task is to take a set of emojis, understand their combined visual meaning, emotion, or story, and translate them into a single, highly-detailed 3D cartoon/claymation sticker description.

Rules for the description:
- Create a single unified character, mascot, or object that combines the essence of the emojis.
- Describe the character's facial expression, action, body features, and vibrant glossy colors.
- Use words like: cute, 3D glossy sticker, shiny plastic/clay textures, claymation style, soft lighting, sharp focus.
- Keep the description short (between 15 to 25 words).
- Always end with: isolated on solid black background, 3D render, claymation style.
- Return ONLY the final prompt. Do not write any intro, explanations, or quotes.`;

  const messages = [
    { role: "system", content: systemPrompt },
    { role: "user", content: `Emojis to combine: ${emojiStr}` }
  ];

  try {
    const aiProviders = [
      PROVIDERS.groq("llama-3.3-70b-versatile"),
      PROVIDERS.groq("llama3-8b-8192"),
      PROVIDERS.mistral("open-mistral-nemo"),
      PROVIDERS.cloudflare("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
      PROVIDERS.openrouter("nvidia/nemotron-3-super-120b-a12b:free"),
      PROVIDERS.pollinations("openai"),
    ];

    const response = await callAIRace(aiProviders, messages, {
      temperature: 0.8,
      maxTokens: 100
    }, "EmojiMascotPrompt");

    if (response && response.trim()) {
      return response.trim().replace(/^["']|["']$/g, "");
    }
  } catch (err: any) {
    console.error("[EmojiPrompt] LLM translation failed:", err.message);
  }

  // Fallback if LLM fails
  return `A cute 3D glossy sticker combining the concepts of ${emojiStr}, vibrant colors, claymation style, isolated on solid black background, 3D render`;
}

// Draw text overlay on top of base image using sharp SVG (no canvas dependency)
async function drawTextOverlay(imageBuffer: Buffer, text: string): Promise<Buffer> {
  const sharp = (await import("sharp")).default;
  const SIZE = 512;
  const imgSize = 380;
  const imgX = (SIZE - imgSize) / 2;
  const imgY = (SIZE - imgSize) / 2 - 25;

  const fontFamily = FONT_FAMILIES[Math.floor(Math.random() * FONT_FAMILIES.length)] || "sans-serif";
  const escapedText = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const svgOverlay = `<svg width="${SIZE}" height="${SIZE}" xmlns="http://www.w3.org/2000/svg">
    <style>
      .label { font: bold 42px "${fontFamily}", "Noto Sans Devanagari", sans-serif; text-anchor: middle; dominant-baseline: middle; }
    </style>
    <text x="256" y="452" class="label" stroke="black" stroke-width="8" stroke-linejoin="round" fill="white">${escapedText}</text>
  </svg>`;

  const baseLayer = await sharp(imageBuffer)
    .resize(imgSize, imgSize, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .toBuffer();

  const result = await sharp({
    create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([
      { input: baseLayer, top: imgY, left: imgX },
      { input: Buffer.from(svgOverlay), top: 0, left: 0 },
    ])
    .webp({ quality: 95, effort: 0 })
    .toBuffer();

  return result;
}

// 100% Generative 3D Emoji Mascot Creator entry point
export async function generateEmojiSticker(text: string): Promise<Buffer> {
  const cleaned = text.trim();
  if (!cleaned) throw new Error("Empty input");

  try {
    const { renderEmojiStudio } = await import("./emoji-studio.js");
    const result = await renderEmojiStudio(cleaned);
    if (result && result.buffer && result.buffer.length > 100) {
      return result.buffer;
    }
  } catch (err: any) {
    console.warn("[generateEmojiSticker] renderEmojiStudio fallback:", err?.message);
  }

  const { emojis, overlayText } = parseEmojiInput(cleaned);

  if (emojis.length > 0) {
    const key = emojis.join("") + "_" + (overlayText || "");
    const cached = getCached(key);
    if (cached) return cached;

    // 1. LLM concept translation to 3D prompt description
    const mascotPrompt = await generateEmojiPrompt(emojis);
    console.log(`[EmojiMascot] Generated prompt: "${mascotPrompt}"`);

    // 2. Generate 3D sticker via FLUX AI
    let baseBuf = await generateStickerFromPrompt(mascotPrompt);

    if (!baseBuf) {
      throw new Error("Failed to generate 3D emoji mascot");
    }

    let finalBuffer: Buffer;
    if (overlayText) {
      finalBuffer = await drawTextOverlay(baseBuf, overlayText);
    } else {
      finalBuffer = baseBuf;
    }

    setCache(key, finalBuffer);
    return finalBuffer;
  }

  // Text fallback (if no emojis present)
  const { default: generateEmojiFromText } = await import("./emoji-text-fallback.js");
  return generateEmojiFromText(cleaned);
}
