import sharp from "sharp";
import { fileURLToPath } from "url";
import { dirname, resolve } from "path";

export interface RemoveBgResult {
  pngBuffer: Buffer;
  stickerBuffer: Buffer;
  modelUsed: string;
}

// Serve the ONNX model from the bundled src/assets/bg-model copy (shipped to
// the Vercel function via vercel.json includeFiles) instead of downloading it
// from unpkg on every cold start. This turns a 30-60s network wait into a
// <50ms local file read.
const MODEL_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../assets/bg-model"
);

/**
 * Executes native Node.js background removal using @imgly/background-removal-node (lazy loaded).
 */
async function removeBgWithNodeAI(
  inputBuffer: Buffer,
  modelName: "small" | "medium" = "small"
): Promise<Buffer> {
  const { removeBackground: imglyRemoveBackground } = await import("@imgly/background-removal-node");
  const blob = new Blob([new Uint8Array(inputBuffer)], { type: "image/png" });

  const config: any = {
    publicPath: `file://${MODEL_DIR}/`,
    model: modelName,
    output: {
      format: "image/png",
      quality: 1
    },
    debug: false
  };

  const resultBlob = await imglyRemoveBackground(blob, config);
  const arrayBuffer = await resultBlob.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

/**
 * Fallback to remove.bg API if key is configured in environment.
 */
async function removeBgWithApi(inputBuffer: Buffer): Promise<Buffer | null> {
  const apiKey = process.env.REMOVE_BG_API_KEY;
  if (!apiKey) return null;

  try {
    const formData = new FormData();
    const blob = new Blob([new Uint8Array(inputBuffer)], { type: "image/png" });
    formData.append("image_file", blob, "image.png");
    formData.append("size", "auto");

    const res = await fetch("https://api.remove.bg/v1.0/removebg", {
      method: "POST",
      headers: {
        "X-Api-Key": apiKey,
      },
      body: formData,
      signal: AbortSignal.timeout(15000),
    });

    if (res.ok) {
      const arr = await res.arrayBuffer();
      return Buffer.from(arr);
    }
  } catch (err: any) {
    console.warn("[BgRemover] remove.bg API failed:", err.message);
  }
  return null;
}

/**
 * Instant edge-aware chroma-key fallback for solid / high-contrast backgrounds.
 */
export async function removeBgWithSharpFallback(inputBuffer: Buffer): Promise<Buffer> {
  const image = sharp(inputBuffer).ensureAlpha();
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const channels = info.channels; // 4 (RGBA)

  // Sample corner pixels to detect dominant background color
  const sampleCorners = [
    0, // Top-Left
    (w - 1) * channels, // Top-Right
    (w * (h - 1)) * channels, // Bottom-Left
    (w * h - 1) * channels, // Bottom-Right
  ];

  let bgR = 0, bgG = 0, bgB = 0;
  for (const idx of sampleCorners) {
    bgR += data[idx];
    bgG += data[idx + 1];
    bgB += data[idx + 2];
  }
  bgR = Math.round(bgR / 4);
  bgG = Math.round(bgG / 4);
  bgB = Math.round(bgB / 4);

  const threshold = 38;
  const fadeLimit = threshold + 20;
  const threshSq = threshold * threshold;
  const fadeSq = fadeLimit * fadeLimit;

  for (let i = 0; i < data.length; i += channels) {
    const dr = data[i] - bgR;
    const dg = data[i + 1] - bgG;
    const db = data[i + 2] - bgB;
    const distSq = dr * dr + dg * dg + db * db;

    if (distSq < threshSq) {
      data[i + 3] = 0; // Transparent
    } else if (distSq < fadeSq) {
      const dist = Math.sqrt(distSq);
      const alpha = ((dist - threshold) / 20) * 255;
      const curAlpha = data[i + 3];
      data[i + 3] = alpha < curAlpha ? Math.round(alpha) : curAlpha;
    }
  }

  return sharp(data, {
    raw: {
      width: w,
      height: h,
      channels: 4,
    },
  })
    .png()
    .toBuffer();
}

/**
 * Removes the background from a single frame using the bundled Node.js AI
 * model first, falling back to the Chroma-Alpha filter only if the model
 * fails. Used by the animated sticker pipeline (/rmvg) where per-frame AI
 * quality matters and Chroma alone cannot handle real-world backgrounds.
 */
export async function removeBgPerFrame(inputBuffer: Buffer): Promise<Buffer> {
  try {
    return await removeBgWithNodeAI(inputBuffer, "small");
  } catch (aiErr: any) {
    console.warn("[BgRemover] Per-frame AI failed, falling back to Chroma:", aiErr.message);
    return removeBgWithSharpFallback(inputBuffer);
  }
}

/**
 * Converts a transparent PNG into a crisp 512x512 Telegram WebP Sticker.
 */
export async function convertToStickerWebp(pngBuffer: Buffer): Promise<Buffer> {
  const meta = await sharp(pngBuffer).metadata();
  const origW = meta.width || 512;
  const origH = meta.height || 512;

  let fitW = 512;
  let fitH = 512;
  if (origW >= origH) {
    fitH = Math.max(16, Math.round((origH * 512) / origW));
  } else {
    fitW = Math.max(16, Math.round((origW * 512) / origH));
  }

  const resized = await sharp(pngBuffer)
    .ensureAlpha()
    .resize(fitW, fitH, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
      kernel: sharp.kernel.lanczos3,
    })
    .toBuffer();

  const padLeft = Math.floor((512 - fitW) / 2);
  const padRight = 512 - fitW - padLeft;
  const padTop = Math.floor((512 - fitH) / 2);
  const padBottom = 512 - fitH - padTop;

  return sharp(resized)
    .ensureAlpha()
    .extend({
      top: padTop,
      bottom: padBottom,
      left: padLeft,
      right: padRight,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .sharpen({ sigma: 0.8, m1: 0.8, m2: 1.2 })
    .webp({ quality: 95, alphaQuality: 100, effort: 4 })
    .toBuffer();
}

/**
 * Universal Background Removal Engine:
 * Node.js AI (@imgly/background-removal-node) -> Cloud API -> Smart Sharp Fallback.
 */
export async function removeBackground(
  inputBuffer: Buffer,
  preferredModel: "u2net" | "u2netp" | "u2net_human_seg" | "small" | "medium" = "small"
): Promise<RemoveBgResult> {
  // 0. Format Validation
  if (inputBuffer.length > 2 && inputBuffer[0] === 0x1f && inputBuffer[1] === 0x8b) {
    throw new Error("Animated vector (.tgs) stickers do not have a raster background.\nPlease use /rmbg on static stickers, photos, or images!");
  }
  if (inputBuffer.length > 4 && inputBuffer[0] === 0x1a && inputBuffer[1] === 0x45 && inputBuffer[2] === 0xdf && inputBuffer[3] === 0xa3) {
    throw new Error("Animated video (.webm) stickers are not supported for background removal.\nPlease use /rmbg on static stickers, photos, or images!");
  }

  // Map legacy model requests to imgly models.
  // "full"/"u2net" and "human" both use the high-accuracy medium model; the
  // default "u2netp"/"small" is the fast model.
  let mappedModel: "small" | "medium" = "small";
  if (
    preferredModel === "u2net" ||
    preferredModel === "medium" ||
    preferredModel === "u2net_human_seg"
  ) {
    mappedModel = "medium";
  }

  // Ensure buffer is a valid static image before processing.
  // Pre-downscale huge photos to max 1600px — the AI model processes at 1024px
  // internally, so this removes wasted pixels and speeds up the whole pipeline.
  let normalizedBuffer: Buffer;
  try {
    const meta = await sharp(inputBuffer).metadata();
    const longest = Math.max(meta.width || 0, meta.height || 0);
    if (longest > 1600) {
      normalizedBuffer = await sharp(inputBuffer)
        .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
        .png()
        .toBuffer();
    } else {
      normalizedBuffer = await sharp(inputBuffer)
        .png()
        .toBuffer();
    }
  } catch (err) {
    throw new Error("Unsupported image format. Please send a valid Photo, PNG, JPG, or Static WebP Sticker.");
  }

  let transparentPng: Buffer | null = null;
  let method = `Node.js AI (${mappedModel})`;

  // 1. Try Native Node.js AI Model (@imgly)
  try {
    transparentPng = await removeBgWithNodeAI(normalizedBuffer, mappedModel);
  } catch (aiErr: any) {
    console.warn("[BgRemover] Node.js AI Model failed:", aiErr.message);
  }

  // 2. Try Cloud remove.bg API if key is present
  if (!transparentPng) {
    const apiResult = await removeBgWithApi(normalizedBuffer);
    if (apiResult) {
      transparentPng = apiResult;
      method = "remove.bg AI API";
    }
  }

  // 3. Fallback to smart Sharp chroma-key
  if (!transparentPng) {
    transparentPng = await removeBgWithSharpFallback(normalizedBuffer);
    method = "Chroma-Alpha Smart Filter";
  }

  if (!transparentPng) {
    throw new Error("Background removal failed. Please try a different image.");
  }

  // Generate 512x512 WebP Telegram sticker
  const stickerBuffer = await convertToStickerWebp(transparentPng);

  return {
    pngBuffer: transparentPng,
    stickerBuffer,
    modelUsed: method,
  };
}