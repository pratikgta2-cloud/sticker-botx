import zlib from "zlib";
import sharp from "sharp";
import { execFile } from "child_process";
import fs from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { resolveFfmpegPath } from "./anim-encode.js";

export interface ScaleOptions {
  factor: number;
}

/**
 * Checks if buffer is a GZIP file (.tgs animated sticker)
 */
export function isGzipBuffer(buf: Buffer): boolean {
  return buf.length > 2 && buf[0] === 0x1f && buf[1] === 0x8b;
}

/**
 * Checks if buffer is a WEBM/MKV container (video sticker / MP4 animation).
 */
export function isWebmBuffer(buf: Buffer): boolean {
  return buf.length > 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
}

function runFfmpeg(bin: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { maxBuffer: 1024 * 1024 * 8 }, (error, _stdout, stderr) => {
      if (error) {
        console.error("[Scaler] ffmpeg error:", error.message, String(stderr).slice(-500));
        reject(error);
        return;
      }
      resolve();
    });
  });
}

function getVideoDimensions(bin: string, inputPath: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    execFile(bin, ["-i", inputPath], (error, _stdout, stderr) => {
      const output = String(stderr);
      const match = output.match(/Video:.*?\b(\d{2,4})x(\d{2,4})\b/);
      if (match) {
        resolve({ width: parseInt(match[1], 10), height: parseInt(match[2], 10) });
      } else {
        resolve({ width: 512, height: 512 });
      }
    });
  });
}

/**
 * Scales a WEBM video sticker (or MP4/WebM animation) via ffmpeg, preserving
 * the original aspect ratio canvas so cropped non-square stickers do not get
 * a forced 512x512 square canvas with white/opaque background artifacts.
 *
 * Decoding MUST go through the libvpx-vp9 decoder first: ffmpeg's native vp9
 * decoder silently drops the alpha side-stream of transparent WebM stickers,
 * which would re-bake an opaque square background behind the subject. libvpx
 * reads the alpha; we fall back to the default decoder for non-vp9 inputs
 * (GIF / MP4) that libvpx cannot open.
 */
export async function scaleVideoSticker(inputBuffer: Buffer, factor: number): Promise<Buffer> {
  const bin = resolveFfmpegPath();
  const clampFactor = Math.min(Math.max(factor, 0.1), 0.9);

  const randId = Math.floor(Math.random() * 1000000);
  const dir = join(tmpdir(), `vscale_${Date.now()}_${randId}`);
  fs.mkdirSync(dir, { recursive: true });
  const inputPath = join(dir, "input.bin");
  fs.writeFileSync(inputPath, inputBuffer);

  const { width: origW, height: origH } = await getVideoDimensions(bin, inputPath);

  let baseW = origW;
  let baseH = origH;
  if (baseW !== 512 && baseH !== 512) {
    if (baseW >= baseH) {
      baseH = Math.round((baseH * 512) / baseW);
      baseW = 512;
    } else {
      baseW = Math.round((baseW * 512) / baseH);
      baseH = 512;
    }
  }

  // Ensure base canvas dimensions are even numbers (VP9 requirement)
  baseW = Math.floor(baseW / 2) * 2;
  baseH = Math.floor(baseH / 2) * 2;

  const scaledW = Math.max(16, Math.floor((baseW * clampFactor) / 2) * 2);
  const scaledH = Math.max(16, Math.floor((baseH * clampFactor) / 2) * 2);

  const padX = Math.floor((baseW - scaledW) / 4) * 2;
  const padY = Math.floor((baseH - scaledH) / 4) * 2;

  const attempts: Array<{ crf: number; fps: number }> = [
    { crf: 42, fps: 24 },
    { crf: 52, fps: 18 },
  ];

  const inputDecoder = (useLibvpx: boolean) => (useLibvpx ? ["-c:v", "libvpx-vp9"] : []);

  try {
    let smallest: Buffer | null = null;
    let lastErr: any = null;

    // libvpx input decoder first (keeps alpha on transparent WebM stickers),
    // then fall back to the default decoder for GIF/MP4 sources.
    for (const useLibvpx of [true, false]) {
      for (const attempt of attempts) {
        const outputPath = join(dir, `out_${attempt.crf}_${useLibvpx ? "lv" : "def"}.webm`);
        const args = [
          "-y",
          ...inputDecoder(useLibvpx),
          "-i", inputPath,
          "-c:v", "libvpx-vp9",
          "-pix_fmt", "yuva420p",
          "-an",
          "-b:v", "0",
          "-crf", String(attempt.crf),
          "-auto-alt-ref", "0",
          "-lag-in-frames", "0",
          "-deadline", "realtime",
          "-cpu-used", "8",
          "-r", String(attempt.fps),
          "-vf", `scale=${scaledW}:${scaledH}:flags=lanczos+accurate_rnd,pad=${baseW}:${baseH}:${padX}:${padY}:color=0x00000000,format=yuva420p`,
          outputPath,
        ];

        try {
          await runFfmpeg(bin, args);
        } catch (e) {
          lastErr = e;
          continue;
        }

        if (!fs.existsSync(outputPath)) continue;
        const buf = fs.readFileSync(outputPath);
        if (buf.length === 0) continue;

        // Accept anything under 256KB immediately
        if (buf.length <= 256 * 1024) return buf;
        if (!smallest || buf.length < smallest.length) smallest = buf;
      }

      // If libvpx produced a result (even too large), don't try default decoder
      if (smallest) break;
    }

    if (smallest) return smallest;
    throw lastErr || new Error("FFMPEG_OUTPUT_FILE_MISSING");
  } finally {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {}
  }
}

/**
 * Scales an animated TGS (Lottie vector) sticker buffer.
 */
export function scaleTgsSticker(tgsBuffer: Buffer, factor: number): Buffer {
  try {
    const jsonStr = zlib.gunzipSync(tgsBuffer).toString("utf-8");
    const lottie = JSON.parse(jsonStr);

    const scalePercent = factor * 100;
    const origW = lottie.w || 512;
    const origH = lottie.h || 512;

    const offsetX = (origW * (1 - factor)) / 2;
    const offsetY = (origH * (1 - factor)) / 2;

    const parentId = 999999;

    const rootLayer = {
      ddd: 0,
      ind: parentId,
      ty: 3, // Null layer
      name: "ScaleParent",
      sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        r: { a: 0, k: 0 },
        p: { a: 0, k: [offsetX, offsetY, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 0, k: [scalePercent, scalePercent, 100] }
      },
      ao: 0,
      ip: lottie.ip || 0,
      op: lottie.op || 1000,
      st: 0,
      bm: 0
    };

    if (Array.isArray(lottie.layers)) {
      for (const layer of lottie.layers) {
        if (layer.parent === undefined && layer.ind !== parentId) {
          layer.parent = parentId;
        }
      }
      lottie.layers.unshift(rootLayer);
    }

    const modifiedJson = JSON.stringify(lottie);
    return zlib.gzipSync(Buffer.from(modifiedJson, "utf-8"), { level: 9 });
  } catch (e) {
    console.error("[Scaler] TGS scale error:", e);
    throw new Error("Invalid TGS Lottie animation file");
  }
}

/**
 * Scales static & animated raster images (WebP, GIF, PNG, JPG) using Sharp.
 */
export async function scaleRasterImage(imgBuffer: Buffer, factor: number): Promise<Buffer> {
  try {
    const meta = await sharp(imgBuffer, { animated: true }).metadata();
    const origW = meta.width || 512;
    const origH = meta.height || 512;

    let baseW = origW;
    let baseH = origH;
    if (baseW !== 512 && baseH !== 512) {
      if (baseW >= baseH) {
        baseH = Math.round((baseH * 512) / baseW);
        baseW = 512;
      } else {
        baseW = Math.round((baseW * 512) / baseH);
        baseH = 512;
      }
    }

    const scaledW = Math.max(16, Math.round(baseW * factor));
    const scaledH = Math.max(16, Math.round(baseH * factor));

    const resized = await sharp(imgBuffer, { animated: true })
      .ensureAlpha()
      .resize(scaledW, scaledH, {
        fit: "contain",
        background: { r: 0, g: 0, b: 0, alpha: 0 },
        kernel: sharp.kernel.lanczos3
      })
      .toBuffer();

    const padLeft = Math.floor((baseW - scaledW) / 2);
    const padRight = baseW - scaledW - padLeft;
    const padTop = Math.floor((baseH - scaledH) / 2);
    const padBottom = baseH - scaledH - padTop;

    return await sharp(resized, { animated: true })
      .ensureAlpha()
      .extend({
        top: padTop,
        bottom: padBottom,
        left: padLeft,
        right: padRight,
        background: { r: 0, g: 0, b: 0, alpha: 0 }
      })
      .sharpen({ sigma: 0.8, m1: 0.8, m2: 1.2 })
      .webp({ quality: 98, alphaQuality: 100, effort: 6 })
      .toBuffer();
  } catch (e: any) {
    console.error("[Scaler] Sharp scale error:", e);
    throw new Error("Unsupported image/sticker format: " + (e.message || String(e)));
  }
}

/**
 * Universal sticker scaler with automatic format detection.
 */
export async function scaleStickerBuffer(
  buffer: Buffer,
  hintFormat: "static" | "animated" | "video" = "static",
  factor: number = 0.5
): Promise<{ buffer: Buffer; isAnimated: boolean; mime: string }> {
  const clampFactor = Math.min(Math.max(factor, 0.1), 0.9);

  // 1. Detect WEBM / MP4 video sticker or animation
  if (isWebmBuffer(buffer) || hintFormat === "video") {
    try {
      const scaledWebm = await scaleVideoSticker(buffer, clampFactor);
      return { buffer: scaledWebm, isAnimated: false, mime: "video/webm" };
    } catch (e) {
      console.error("[Scaler] Video scale failed, falling back to raster:", e);
    }
  }

  // 2. Detect GZIP TGS Vector animation
  if (isGzipBuffer(buffer) || hintFormat === "animated") {
    try {
      const scaledTgs = scaleTgsSticker(buffer, clampFactor);
      return { buffer: scaledTgs, isAnimated: true, mime: "application/x-tgsticker" };
    } catch (e) {
      // Fallback to raster scaling if TGS gunzip fails
    }
  }

  // 3. Scale Raster image (WebP, GIF, PNG, JPG)
  const scaledWebp = await scaleRasterImage(buffer, clampFactor);
  return { buffer: scaledWebp, isAnimated: false, mime: "image/webp" };
}
