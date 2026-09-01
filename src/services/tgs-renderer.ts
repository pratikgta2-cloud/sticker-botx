import zlib from "zlib";
import { parse, svg } from "lottie.js";
import sharp from "sharp";
import { encodeStickerWebm } from "./anim-encode.js";
import { createMemeOverlay, MemeOptions } from "./meme-maker.js";

/** Checks if buffer is a GZIP-compressed Lottie (.tgs) */
export function isTgsBuffer(buffer: Buffer): boolean {
  return buffer.length > 2 && buffer[0] === 0x1f && buffer[1] === 0x8b;
}

export interface DecodedTgs {
  frames: Buffer[];
  fps: number;
  width: number;
  height: number;
}

/**
 * Decodes a .tgs (Lottie vector) buffer into 512x512 RGBA PNG frames.
 */
export async function decodeTgsFrames(
  tgsBuffer: Buffer,
  maxFrames = 25,
  targetFps = 15
): Promise<DecodedTgs> {
  const jsonStr = zlib.gunzipSync(tgsBuffer).toString("utf-8");
  const lottieData = JSON.parse(jsonStr);

  const anim = parse(lottieData);
  const origFps = anim.frameRate || 30;
  const inPoint = anim.inPoint || 0;
  const outPoint = anim.outPoint || 60;
  const totalLottieFrames = Math.max(1, outPoint - inPoint);
  const durationSec = Math.min(3.0, totalLottieFrames / origFps);

  // Determine frame count within Telegram 3-second limit
  const count = Math.min(maxFrames, Math.max(10, Math.round(durationSec * targetFps)));
  const step = totalLottieFrames / count;

  const frames: Buffer[] = [];
  for (let i = 0; i < count; i++) {
    const frameIndex = Math.min(outPoint - 1, inPoint + Math.floor(i * step));
    try {
      const svgStr = await svg(anim, frameIndex);
      const pngBuf = await sharp(Buffer.from(svgStr))
        .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .ensureAlpha()
        .png({ compressionLevel: 4 })
        .toBuffer();
      frames.push(pngBuf);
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
  const jsonStr = zlib.gunzipSync(tgsBuffer).toString("utf-8");
  const lottieData = JSON.parse(jsonStr);
  const anim = parse(lottieData);
  const svgStr = await svg(anim, anim.inPoint || 0);
  return await sharp(Buffer.from(svgStr))
    .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .ensureAlpha()
    .png({ compressionLevel: 6 })
    .toBuffer();
}

/**
 * Renders an animated .tgs sticker into an animated WebM video sticker with meme text.
 */
export async function renderTgsMeme(
  tgsBuffer: Buffer,
  top: string,
  bottom: string,
  options: MemeOptions = {}
): Promise<Buffer> {
  const { frames, fps } = await decodeTgsFrames(tgsBuffer, 25, 15);
  const overlay = await createMemeOverlay(512, 512, top, bottom, options);

  // Composite meme text overlay on each frame
  const compositedFrames = await Promise.all(
    frames.map((frame) =>
      sharp(frame)
        .composite([{ input: overlay, top: 0, left: 0 }])
        .png({ compressionLevel: 4 })
        .toBuffer()
    )
  );

  return await encodeStickerWebm(compositedFrames, fps);
}
