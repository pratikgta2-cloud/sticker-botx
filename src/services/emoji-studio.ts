import sharp from "sharp";
import { downloadImage, generateImage } from "./image-gen.js";
import { callAIRace, PROVIDERS } from "./ai-client.js";
import { isEmojiOnly } from "../utils/emoji-text.js";
import { loadAllFonts } from "../utils/font-loader.js";
import { processStickerImage } from "./emoji-text-fallback.js";

loadAllFonts().catch(() => {});

export type EmojiStyle =
  | "3d"
  | "claymation"
  | "anime"
  | "neon"
  | "cyberpunk"
  | "gold"
  | "pixel"
  | "retro"
  | "kitchen"
  | "apple"
  | "google"
  | "twitter";

export interface EmojiStudioResult {
  buffer: Buffer;
  mode: "kitchen" | "brand" | "ai";
  style: EmojiStyle;
  emojis: string[];
  rawQuery: string;
  sourceLabel: string;
}

const STYLE_PROMPTS: Record<string, (concept: string) => string> = {
  "3d": (c) =>
    `A cute glossy 3D claymation sticker of ${c}, shiny plastic and smooth clay textures, vibrant saturated colors, soft studio lighting, sharp focus, isolated on solid black background, 3D render, claymation style`,
  claymation: (c) =>
    `A handcrafted Aardman style claymation stop-motion figure sticker of ${c}, authentic clay fingerprint texture, cute expressive eyes, vibrant colors, isolated on solid black background, 3D clay render`,
  anime: (c) =>
    `A cute vibrant Japanese anime chibi sticker of ${c}, bold clean dark line art, big expressive sparkling eyes, colorful cel shading, kawaii aesthetic, sticker cutout, isolated on solid black background`,
  neon: (c) =>
    `A futuristic glowing neon light vector sticker of ${c}, dark cyberpunk aesthetic, vibrant electric cyan and hot pink neon glow, high voltage contrast, isolated on solid black background`,
  cyberpunk: (c) =>
    `A high-tech cyberpunk mech sticker of ${c}, mechanical details, glowing LED accents, futuristic armor, vibrant holographic colors, isolated on solid black background, 3D render`,
  gold: (c) =>
    `A luxurious solid metallic gold figurine sticker of ${c}, polished reflective golden chrome texture, sparkling diamonds, royal luxury aesthetic, isolated on solid black background, 3D render`,
  pixel: (c) =>
    `A vibrant 8-bit retro arcade pixel art sticker of ${c}, crisp pixel grid, colorful 16-bit video game mascot aesthetic, isolated on solid black background`,
  retro: (c) =>
    `An 80s synthwave retro pop sticker of ${c}, vaporwave aesthetics, chrome reflections, vibrant neon grid sunset colors, retro 1980s aesthetic, isolated on solid black background`,
};

// In-memory LRU cache
interface CacheEntry {
  result: EmojiStudioResult;
  timestamp: number;
}
const studioCache = new Map<string, CacheEntry>();
const CACHE_MAX = 150;
const CACHE_TTL = 3600 * 1000;

function getFromCache(key: string): EmojiStudioResult | null {
  const hit = studioCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.timestamp > CACHE_TTL) {
    studioCache.delete(key);
    return null;
  }
  return hit.result;
}

function setToCache(key: string, result: EmojiStudioResult): void {
  if (studioCache.size >= CACHE_MAX) {
    const oldest = studioCache.keys().next().value;
    if (oldest) studioCache.delete(oldest);
  }
  studioCache.set(key, { result, timestamp: Date.now() });
}

/** Grapheme-aware emoji splitting */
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

/** Parses user input into emojis, keywords, custom overlay text, and optional style flags */
export function parseEmojiStudioInput(rawInput: string): {
  emojis: string[];
  keywords: string;
  overlayText: string;
  requestedStyle?: EmojiStyle;
} {
  const tokens = rawInput.trim().split(/\s+/);
  let requestedStyle: EmojiStyle | undefined;
  const remainingTokens: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const lower = token.toLowerCase();

    if (lower === "-style" || lower === "-s") {
      const next = tokens[i + 1]?.toLowerCase();
      if (next) {
        if (STYLE_PROMPTS[next] || ["kitchen", "apple", "google", "twitter"].includes(next)) {
          requestedStyle = next as EmojiStyle;
          i++;
          continue;
        }
      }
    } else if (lower === "-apple") {
      requestedStyle = "apple";
    } else if (lower === "-google" || lower === "-noto") {
      requestedStyle = "google";
    } else if (lower === "-twitter" || lower === "-twemoji") {
      requestedStyle = "twitter";
    } else if (lower === "-kitchen" || lower === "-mashup") {
      requestedStyle = "kitchen";
    } else if (lower === "-3d" || lower === "-clay") {
      requestedStyle = "3d";
    } else if (lower === "-anime" || lower === "-chibi") {
      requestedStyle = "anime";
    } else if (lower === "-neon" || lower === "-glow") {
      requestedStyle = "neon";
    } else if (lower === "-gold" || lower === "-golden") {
      requestedStyle = "gold";
    } else if (lower === "-pixel") {
      requestedStyle = "pixel";
    } else if (lower === "-retro" || lower === "-synthwave") {
      requestedStyle = "retro";
    } else {
      remainingTokens.push(token);
    }
  }

  const cleanedText = remainingTokens.join(" ").trim();
  const words = cleanedText.split(/\s+/);
  const emojis: string[] = [];
  const textWords: string[] = [];

  for (const word of words) {
    const segments = splitEmojis(word);
    let allEmoji = true;
    for (const seg of segments) {
      if (isEmojiOnly(seg)) {
        emojis.push(seg);
      } else {
        allEmoji = false;
      }
    }
    if (!allEmoji) {
      textWords.push(word);
    }
  }

  const nonEmojiText = textWords.join(" ").trim();
  const keywords = emojis.length === 0 ? cleanedText : "";
  const overlayText = emojis.length > 0 && nonEmojiText ? nonEmojiText : "";

  return {
    emojis,
    keywords,
    overlayText,
    requestedStyle,
  };
}

// High-speed RAM caches for 0ms instant sticker serving
const kitchenCache = new Map<string, Buffer>();
const brandCache = new Map<string, Buffer>();

/** Fetches Google Emoji Kitchen mashup sticker */
export async function fetchEmojiKitchen(e1: string, e2: string): Promise<Buffer | null> {
  const cacheKey = `${e1}_${e2}`;
  if (kitchenCache.has(cacheKey)) return kitchenCache.get(cacheKey)!;

  const enc1 = encodeURIComponent(e1);
  const enc2 = encodeURIComponent(e2);

  const urls = [
    `https://emojik.vercel.app/s/${enc1}_${enc2}?size=512`,
    `https://emojik.vercel.app/s/${enc2}_${enc1}?size=512`,
  ];

  for (const url of urls) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
      if (res.ok) {
        const raw = Buffer.from(await res.arrayBuffer());
        if (raw.length > 500) {
          const buf = await sharp(raw)
            .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
            .webp({ quality: 90, effort: 0 })
            .toBuffer();
          kitchenCache.set(cacheKey, buf);
          if (kitchenCache.size > 250) {
            const first = kitchenCache.keys().next().value;
            if (first) kitchenCache.delete(first);
          }
          return buf;
        }
      }
    } catch {}
  }

  return null;
}

/** Fetches official high-res brand emoji sticker (Apple, Google, Twitter) */
export async function fetchBrandEmoji(
  emoji: string,
  brand: "apple" | "google" | "twitter"
): Promise<Buffer | null> {
  const cacheKey = `${emoji}_${brand}`;
  if (brandCache.has(cacheKey)) return brandCache.get(cacheKey)!;

  const enc = encodeURIComponent(emoji);
  const url = `https://emojicdn.elk.sh/${enc}?style=${brand}`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (res.ok) {
      const raw = Buffer.from(await res.arrayBuffer());
      if (raw.length > 300) {
        const buf = await sharp(raw)
          .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
          .webp({ quality: 90, effort: 0 })
          .toBuffer();
        brandCache.set(cacheKey, buf);
        if (brandCache.size > 250) {
          const first = brandCache.keys().next().value;
          if (first) brandCache.delete(first);
        }
        return buf;
      }
    }
  } catch {}

  // Twemoji vector fallback
  if (brand === "twitter") {
    try {
      const codePoints = [...emoji]
        .map((c) => c.codePointAt(0)!.toString(16))
        .filter((h) => h !== "fe0f")
        .join("-");
      const twUrl = `https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/${codePoints}.svg`;
      const twRes = await fetch(twUrl, { signal: AbortSignal.timeout(3500) });
      if (twRes.ok) {
        const svgBuf = Buffer.from(await twRes.arrayBuffer());
        const buf = await sharp(svgBuf)
          .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
          .webp({ quality: 90, effort: 0 })
          .toBuffer();
        brandCache.set(cacheKey, buf);
        return buf;
      }
    } catch {}
  }

  return null;
}

/** Craft high-yield 3D/stylized mascot description using fastest LLM */
async function craftMascotPrompt(concept: string, style: EmojiStyle): Promise<string> {
  const styleFormatter = STYLE_PROMPTS[style] || STYLE_PROMPTS["3d"];
  const systemPrompt = `You are a master 3D emoji mascot designer for Telegram stickers.
Translate the user's emoji or concept into a single, cohesive, vivid mascot description.
Rules:
- Create ONE unified cute character or object.
- Specify clear facial expression, glossy surfaces, and vibrant colors.
- Keep description between 15 and 25 words.
- Always end with: isolated on solid black background, 3D render, claymation style.
- Output ONLY the final prompt, no explanations.`;

  try {
    const response = await callAIRace(
      [
        PROVIDERS.cerebras(),
        PROVIDERS.sambanova(),
        PROVIDERS.groq(),
        PROVIDERS.mistral(),
        PROVIDERS.gemini(),
      ],
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Concept to turn into sticker: ${concept}` },
      ],
      { temperature: 0.7, maxTokens: 90 },
      "EmojiMascotPrompt"
    );

    if (response && response.trim()) {
      return response.trim().replace(/^["']|["']$/g, "");
    }
  } catch (err: any) {
    console.warn("[EmojiStudio] LLM prompt crafting fallback:", err?.message);
  }

  return styleFormatter(concept);
}

/** Composite custom text overlay at the bottom */
async function applyTextOverlay(stickerBuf: Buffer, text: string): Promise<Buffer> {
  const SIZE = 512;
  const imgSize = 400;
  const imgX = (SIZE - imgSize) / 2;
  const imgY = 25;

  const escaped = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  const svg = `<svg width="${SIZE}" height="${SIZE}" xmlns="http://www.w3.org/2000/svg">
    <style>
      .txt { font: bold 44px "Anton", "Bangers", "Noto Sans Devanagari", sans-serif; text-anchor: middle; dominant-baseline: middle; }
    </style>
    <text x="256" y="465" class="txt" stroke="#000000" stroke-width="10" stroke-linejoin="round" fill="#FFFFFF">${escaped}</text>
  </svg>`;

  const baseLayer = await sharp(stickerBuf)
    .resize(imgSize, imgSize, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .toBuffer();

  return await sharp({
    create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([
      { input: baseLayer, top: imgY, left: imgX },
      { input: Buffer.from(svg), top: 0, left: 0 },
    ])
    .webp({ quality: 95, effort: 1 })
    .toBuffer();
}

/**
 * Main Emoji Studio Generation Pipeline
 */
export async function renderEmojiStudio(rawInput: string): Promise<EmojiStudioResult> {
  const { emojis, keywords, overlayText, requestedStyle } = parseEmojiStudioInput(rawInput);
  const cacheKey = `${emojis.join("")}_${keywords}_${requestedStyle || "auto"}_${overlayText}`;

  const cached = getFromCache(cacheKey);
  if (cached) return cached;

  // ── 1. Brand Request (Apple, Google, Twitter) ──
  if (
    emojis.length > 0 &&
    (requestedStyle === "apple" || requestedStyle === "google" || requestedStyle === "twitter")
  ) {
    const brandBuf = await fetchBrandEmoji(emojis[0], requestedStyle);
    if (brandBuf) {
      const finalBuf = overlayText ? await applyTextOverlay(brandBuf, overlayText) : brandBuf;
      const res: EmojiStudioResult = {
        buffer: finalBuf,
        mode: "brand",
        style: requestedStyle,
        emojis,
        rawQuery: rawInput,
        sourceLabel: requestedStyle.toUpperCase(),
      };
      setToCache(cacheKey, res);
      return res;
    }
  }

  // ── 2. Emoji Kitchen Mashup (When 2 emojis provided or kitchen requested) ──
  if (emojis.length >= 2 || (emojis.length === 1 && requestedStyle === "kitchen")) {
    const e1 = emojis[0];
    const e2 = emojis[1] || emojis[0];

    const kitchenBuf = await fetchEmojiKitchen(e1, e2);
    if (kitchenBuf) {
      const finalBuf = overlayText ? await applyTextOverlay(kitchenBuf, overlayText) : kitchenBuf;
      const res: EmojiStudioResult = {
        buffer: finalBuf,
        mode: "kitchen",
        style: "kitchen",
        emojis: [e1, e2],
        rawQuery: rawInput,
        sourceLabel: "Emoji Kitchen",
      };
      setToCache(cacheKey, res);
      return res;
    }
  }

  // ── 3. Single Emoji Default (Instant 100% Reliable HD Sticker from Apple / Google / Twitter) ──
  if (emojis.length === 1 && !requestedStyle) {
    for (const brand of ["apple", "google", "twitter"] as const) {
      const brandBuf = await fetchBrandEmoji(emojis[0], brand);
      if (brandBuf) {
        const finalBuf = overlayText ? await applyTextOverlay(brandBuf, overlayText) : brandBuf;
        const res: EmojiStudioResult = {
          buffer: finalBuf,
          mode: "brand",
          style: brand,
          emojis,
          rawQuery: rawInput,
          sourceLabel: `${brand.toUpperCase()} HD`,
        };
        setToCache(cacheKey, res);
        return res;
      }
    }
  }

async function resolveConceptToEmoji(concept: string): Promise<string> {
  try {
    const res = await callAIRace(
      [PROVIDERS.cerebras(), PROVIDERS.groq(), PROVIDERS.sambanova()],
      [
        { role: "system", content: "Reply with ONLY 1 single unicode emoji that represents this concept. No text." },
        { role: "user", content: concept }
      ],
      { temperature: 0.2, maxTokens: 10 },
      "ConceptToEmoji"
    );
    const cleaned = res.replace(/[^\p{Emoji}\u200d\ufe0f]/gu, "").trim();
    if (cleaned) return cleaned.slice(0, 2);
  } catch {}
  return "✨";
}

async function fetchPollinationsImage(prompt: string): Promise<Buffer | null> {
  const seed = Math.floor(Math.random() * 2147483647);
  const userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
  const models = ["flux", "turbo", "flux-schnell"];

  for (const model of models) {
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?model=${model}&width=512&height=512&nologo=true&seed=${seed}`;
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": userAgent },
        signal: AbortSignal.timeout(model === "flux" ? 22000 : 12000),
      });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 500) return buf;
      }
    } catch {}
  }
  return null;
}

  // ── 3. AI Generative 3D Mascot / Multi-Style Engine ──
  const style = requestedStyle && STYLE_PROMPTS[requestedStyle] ? requestedStyle : "3d";
  const concept = emojis.length > 0 ? emojis.join(" and ") : keywords || "cute mascot";

  const aiPrompt = await craftMascotPrompt(concept, style);
  console.log(`[EmojiStudio] AI Mascot Prompt (${style}): "${aiPrompt}"`);

  // Fast sequential image generation with Chrome user-agent
  let rawAiImage = await fetchPollinationsImage(aiPrompt);

  if (!rawAiImage) {
    const primaryUrl = generateImage(aiPrompt, false, "turbo");
    try {
      rawAiImage = await downloadImage(primaryUrl, aiPrompt, false);
    } catch (err: any) {
      console.warn("[EmojiStudio] Primary image download fallback failed:", err?.message);
    }
  }

  if (rawAiImage && rawAiImage.length > 500) {
    const transparentSticker = await processStickerImage(rawAiImage);
    const finalBuf = overlayText ? await applyTextOverlay(transparentSticker, overlayText) : transparentSticker;

    const res: EmojiStudioResult = {
      buffer: finalBuf,
      mode: "ai",
      style,
      emojis,
      rawQuery: rawInput,
      sourceLabel: `AI ${style.toUpperCase()}`,
    };
    setToCache(cacheKey, res);
    return res;
  }

  // ── 4. Bulletproof Fallback: Resolve to Emoji & Brand Render ──
  let fallbackEmoji = emojis[0];
  if (!fallbackEmoji) {
    fallbackEmoji = await resolveConceptToEmoji(concept);
  }

  for (const brand of ["apple", "google", "twitter"] as const) {
    const fallback = await fetchBrandEmoji(fallbackEmoji, brand);
    if (fallback) {
      const finalBuf = overlayText ? await applyTextOverlay(fallback, overlayText) : fallback;
      const res: EmojiStudioResult = {
        buffer: finalBuf,
        mode: "brand",
        style: brand,
        emojis: [fallbackEmoji],
        rawQuery: rawInput,
        sourceLabel: `${brand.toUpperCase()} HD`,
      };
      setToCache(cacheKey, res);
      return res;
    }
  }

  throw new Error("EMOJI_STUDIO_FAILED");
}
