import zlib from "zlib";
import { parse, svg, png } from "lottie.js";
import sharp from "sharp";
import { encodeStickerWebm } from "./anim-encode.js";
import { createMemeOverlay, MemeOptions } from "./meme-maker.js";
import { applyFxFilter } from "./image-fx.js";

/** Checks if buffer is a GZIP-compressed Lottie (.tgs) or uncompressed Lottie JSON */
export function isTgsBuffer(buffer: Buffer): boolean {
  if (buffer.length > 2 && buffer[0] === 0x1f && buffer[1] === 0x8b) return true;
  if (buffer.length > 20 && buffer[0] === 0x7b) {
    const head = buffer.subarray(0, 300).toString("utf-8");
    return head.includes('"v"') && (head.includes('"layers"') || head.includes('"fr"'));
  }
  return false;
}

export interface DecodedTgs {
  frames: Buffer[];
  fps: number;
  width: number;
  height: number;
}

/** Safely extracts JSON from either gzipped .tgs or raw JSON buffer */
export function parseLottieData(tgsBuffer: Buffer): any {
  let jsonStr: string;
  if (tgsBuffer.length > 2 && tgsBuffer[0] === 0x1f && tgsBuffer[1] === 0x8b) {
    try {
      jsonStr = zlib.gunzipSync(tgsBuffer).toString("utf-8");
    } catch {
      jsonStr = tgsBuffer.toString("utf-8");
    }
  } else {
    jsonStr = tgsBuffer.toString("utf-8");
  }
  return JSON.parse(jsonStr);
}

/**
 * Decodes a .tgs (Lottie vector) buffer into 512x512 RGBA PNG frames
 * with dual-engine rendering (svg + sharp, with fallback to lottie native png).
 */
export async function decodeTgsFrames(
  tgsBuffer: Buffer,
  maxFrames = 22,
  targetFps = 15
): Promise<DecodedTgs> {
  const lottieData = parseLottieData(tgsBuffer);
  const anim = parse(lottieData);
  const origFps = anim.frameRate || 30;
  const inPoint = anim.inPoint || 0;
  const outPoint = anim.outPoint || 60;
  const totalLottieFrames = Math.max(1, outPoint - inPoint);
  const durationSec = Math.min(3.0, totalLottieFrames / origFps);

  // Keep frame count within Telegram 3-second limit
  const count = Math.min(maxFrames, Math.max(10, Math.round(durationSec * targetFps)));
  const step = totalLottieFrames / count;

  const frames: Buffer[] = [];
  for (let i = 0; i < count; i++) {
    const frameIndex = Math.min(outPoint - 1, inPoint + Math.floor(i * step));
    try {
      let pngBuf: Buffer | null = null;
      try {
        const svgStr = await svg(anim, frameIndex);
        pngBuf = await sharp(Buffer.from(svgStr))
          .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
          .ensureAlpha()
          .png({ compressionLevel: 4 })
          .toBuffer();
      } catch {
        // Fallback to lottie.js native PNG renderer if Sharp SVG rasterization fails
        const rawPng = await png(anim, frameIndex);
        pngBuf = await sharp(rawPng)
          .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
          .ensureAlpha()
          .png({ compressionLevel: 4 })
          .toBuffer();
      }
      if (pngBuf) frames.push(pngBuf);
    } catch (err) {
      console.warn(`[TgsRenderer] Error rendering frame ${frameIndex}:`, err);
    }
  }

  if (frames.length === 0) {
    throw new Error("TGS_DECODE_FAILED");
  }

  const fps = Math.round(frames.length / durationSec) || targetFps;
  return { frames, fps, width: 512, height: 512 };
}

/**
 * Renders the first frame of a .tgs animation as a 512x512 PNG.
 */
export async function renderTgsFirstFrame(tgsBuffer: Buffer): Promise<Buffer> {
  const lottieData = parseLottieData(tgsBuffer);
  const anim = parse(lottieData);
  try {
    const svgStr = await svg(anim, anim.inPoint || 0);
    return await sharp(Buffer.from(svgStr))
      .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .ensureAlpha()
      .png({ compressionLevel: 6 })
      .toBuffer();
  } catch {
    const rawPng = await png(anim, anim.inPoint || 0);
    return await sharp(rawPng)
      .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .ensureAlpha()
      .png({ compressionLevel: 6 })
      .toBuffer();
  }
}

/**
 * Renders an animated .tgs sticker into an animated WebM video sticker with meme text.
 * If cachedFrames and cachedFps are passed, skips vector decoding for instant interactive updates.
 */
export async function renderTgsMeme(
  tgsBuffer: Buffer,
  top: string,
  bottom: string,
  options: MemeOptions = {},
  cachedFrames?: Buffer[],
  cachedFps?: number
): Promise<{ buffer: Buffer; frames: Buffer[]; fps: number }> {
  let frames: Buffer[];
  let fps: number;

  if (cachedFrames && cachedFrames.length > 0 && cachedFps) {
    frames = cachedFrames;
    fps = cachedFps;
  } else {
    const decoded = await decodeTgsFrames(tgsBuffer, 22, 15);
    frames = decoded.frames;
    fps = decoded.fps;
  }

  const overlay = await createMemeOverlay(512, 512, top, bottom, options);

  // Composite meme text overlay and optional FX filter on each frame
  const compositedFrames = await Promise.all(
    frames.map(async (frame) => {
      let base = frame;
      if (options.filter && options.filter !== ("none" as any)) {
        try {
          base = await applyFxFilter(base, options.filter);
        } catch {}
      }
      return sharp(base)
        .composite([{ input: overlay, top: 0, left: 0 }])
        .png({ compressionLevel: 4 })
        .toBuffer();
    })
  );

  const buffer = await encodeStickerWebm(compositedFrames, fps);
  return { buffer, frames, fps };
}
