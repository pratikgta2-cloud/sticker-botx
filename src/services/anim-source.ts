import { execFile } from "child_process";
import fs from "fs";
import { join } from "path";
import { tmpdir } from "os";
import sharp from "sharp";
import { resolveFfmpegPath } from "./anim-encode.js";

/**
 * Turns whatever the user replied to into a list of RGBA source frames.
 *
 * Static input (photo / static sticker) yields one frame. Animated input
 * (video sticker, GIF, MP4) is decoded with ffmpeg.
 *
 * The one subtle part: ffmpeg's *native* vp9 decoder silently drops the alpha
 * side-stream, so a transparent WebM sticker would come back with a black box
 * behind it. Decoding must go through `-c:v libvpx-vp9`, which does read alpha.
 * That path is tried first and we fall back to the default decoder for
 * GIF/MP4, which libvpx cannot open.
 */

import { isTgsBuffer, decodeTgsFrames, renderTgsFirstFrame } from "./tgs-renderer.js";

export const MAX_SOURCE_FRAMES = 45;
const SAMPLE_FPS = 15;
const MAX_SECONDS = 3;

export interface DecodedSource {
  /** PNG buffers with alpha. One entry for a still image. */
  frames: Buffer[];
  animated: boolean;
  width: number;
  height: number;
}

export class LottieUnsupportedError extends Error {
  constructor() {
    super("LOTTIE_UNSUPPORTED");
  }
}

function runFfmpeg(bin: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { maxBuffer: 1024 * 1024 * 8 }, (error, _stdout, stderr) => {
      if (error) {
        (error as any).stderrTail = String(stderr).slice(-400);
        reject(error);
        return;
      }
      resolve();
    });
  });
}

function extractArgs(inputPath: string, outPattern: string, useLibvpx: boolean): string[] {
  return [
    "-y",
    ...(useLibvpx ? ["-c:v", "libvpx-vp9"] : []),
    "-i", inputPath,
    "-t", String(MAX_SECONDS),
    "-vf", `fps=${SAMPLE_FPS},scale=512:512:force_original_aspect_ratio=decrease`,
    "-frames:v", String(MAX_SOURCE_FRAMES),
    "-pix_fmt", "rgba",
    outPattern,
  ];
}

async function decodeAnimated(input: Buffer): Promise<Buffer[]> {
  if (isTgsBuffer(input)) {
    try {
      const decoded = await decodeTgsFrames(input, MAX_SOURCE_FRAMES, SAMPLE_FPS);
      if (decoded.frames.length > 0) return decoded.frames;
    } catch (err) {
      console.warn("[AniSource] decodeTgsFrames failed, falling back to ffmpeg/raster:", err);
    }
  }

  const bin = resolveFfmpegPath();
  const dir = join(tmpdir(), `anisrc_${Date.now()}_${Math.floor(Math.random() * 1e6)}`);
  fs.mkdirSync(dir, { recursive: true });
  const inputPath = join(dir, "in.bin");
  fs.writeFileSync(inputPath, input);
  const outPattern = join(dir, "s_%04d.png");

  try {
    let decoded = false;
    // libvpx first (keeps alpha on WebM stickers), then the default decoder
    for (const useLibvpx of [true, false]) {
      try {
        await runFfmpeg(bin, extractArgs(inputPath, outPattern, useLibvpx));
        decoded = true;
        break;
      } catch (err: any) {
        console.warn(
          `[AniSource] decode ${useLibvpx ? "libvpx-vp9" : "default"} failed: ${err?.stderrTail || err?.message}`
        );
      }
    }
    if (!decoded) throw new LottieUnsupportedError();

    const files = fs.readdirSync(dir).filter((f) => f.startsWith("s_") && f.endsWith(".png")).sort();
    if (files.length === 0) throw new LottieUnsupportedError();

    return files.map((f) => fs.readFileSync(join(dir, f)));
  } finally {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {}
  }
}

/**
 * Crops transparent padding so a small subject inside a big transparent canvas
 * fills the sticker.
 */
async function autoCrop(input: Buffer): Promise<Buffer> {
  try {
    const before = await sharp(input).metadata();
    const trimmed = await sharp(input).ensureAlpha().trim({ threshold: 12 }).png().toBuffer();
    const after = await sharp(trimmed).metadata();

    const areaBefore = (before.width || 1) * (before.height || 1);
    const areaAfter = (after.width || 1) * (after.height || 1);

    // Refuse absurd crops — a near-empty result means trim latched onto noise.
    if (areaAfter < areaBefore * 0.04 || (after.width || 0) < 24 || (after.height || 0) < 24) {
      return input;
    }
    return trimmed;
  } catch {
    return input;
  }
}

/**
 * Union auto-crop across all frames of an animated source (video sticker / GIF / WebM).
 * Computes a shared bounding box so all frames are cropped consistently without jitter.
 */
async function autoCropAnimated(frames: Buffer[]): Promise<Buffer[]> {
  if (frames.length === 0) return frames;
  try {
    let minX = 512, minY = 512, maxX = 0, maxY = 0;
    let foundAny = false;

    // Sample bounding boxes across frames
    for (const frame of frames) {
      const { data, info } = await sharp(frame).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const w = info.width;
      const h = info.height;
      for (let y = 0; y < h; y += 3) {
        for (let x = 0; x < w; x += 3) {
          const alpha = data[(y * w + x) * 4 + 3];
          if (alpha > 12) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
            foundAny = true;
          }
        }
      }
    }

    if (!foundAny || maxX <= minX || maxY <= minY) return frames;

    const cropW = maxX - minX + 1;
    const cropH = maxY - minY + 1;
    const meta = await sharp(frames[0]).metadata();
    const origW = meta.width || 512;
    const origH = meta.height || 512;
    const origArea = origW * origH;

    if (cropW * cropH < origArea * 0.04 || cropW < 24 || cropH < 24) return frames;
    // Skip if crop already covers > 90% of frame area
    if (cropW * cropH > origArea * 0.90) return frames;

    // Add 4px padding margin around crop box
    const left = Math.max(0, minX - 4);
    const top = Math.max(0, minY - 4);
    const width = Math.min(origW - left, cropW + 8);
    const height = Math.min(origH - top, cropH + 8);

    const cropped = await Promise.all(
      frames.map((f) => sharp(f).extract({ left, top, width, height }).png().toBuffer())
    );
    return cropped;
  } catch (err) {
    console.warn("[AniSource] autoCropAnimated skipped:", err);
    return frames;
  }
}

export async function decodeSource(
  input: Buffer,
  opts: { animated: boolean; crop?: boolean }
): Promise<DecodedSource> {
  if (opts.animated) {
    let frames = await decodeAnimated(input);
    if (opts.crop !== false) {
      frames = await autoCropAnimated(frames);
    }
    const meta = await sharp(frames[0]).metadata();
    return {
      frames,
      animated: true,
      width: meta.width || 512,
      height: meta.height || 512,
    };
  }

  let rawSingle = input;
  if (isTgsBuffer(rawSingle)) {
    try {
      rawSingle = await renderTgsFirstFrame(rawSingle);
    } catch (err) {
      console.warn("[AniSource] renderTgsFirstFrame failed:", err);
    }
  }

  const single = opts.crop === false ? rawSingle : await autoCrop(rawSingle);
  const meta = await sharp(single).metadata();
  return {
    frames: [single],
    animated: false,
    width: meta.width || 512,
    height: meta.height || 512,
  };
}

/** Maps an output frame index onto a source frame index, stretching the clip over the loop. */
export function sourceIndexFor(outIndex: number, outCount: number, srcCount: number): number {
  if (srcCount <= 1) return 0;
  const idx = Math.floor((outIndex / Math.max(1, outCount)) * srcCount);
  return Math.min(srcCount - 1, Math.max(0, idx));
}
