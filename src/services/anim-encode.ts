import ffmpegPath from "ffmpeg-static";
import { execFile } from "child_process";
import fs from "fs";
import { join } from "path";
import { tmpdir } from "os";

/**
 * Encodes PNG frames into a Telegram-compliant WebM video sticker.
 *
 * Telegram rules: VP9, no audio, 512px on the long side, <= 3s, <= 256 KB.
 * Two flags matter for transparency — `-pix_fmt yuva420p` keeps the alpha
 * channel and `-auto-alt-ref 0` stops libvpx from discarding it.
 */

export const TG_STICKER_MAX_BYTES = 256 * 1024;
const SAFE_BYTES = 250 * 1024; // leave headroom under Telegram's hard limit

export function resolveFfmpegPath(): string {
  const resolved =
    typeof ffmpegPath === "string" ? ffmpegPath : (ffmpegPath as any)?.default || String(ffmpegPath || "");
  if (!resolved || resolved === "null" || resolved === "undefined") {
    throw new Error("FFMPEG_BINARY_NOT_FOUND");
  }
  return resolved;
}

function runFfmpeg(bin: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { maxBuffer: 1024 * 1024 * 8 }, (error, _stdout, stderr) => {
      if (error) {
        console.error("[AniEncode] ffmpeg failed:", error.message, String(stderr).slice(-500));
        reject(error);
        return;
      }
      resolve();
    });
  });
}

import type { QualityTier } from "./anim-ir.js";

interface Attempt {
  crf: number;
  fps?: number;
  maxDuration?: number;
  cpuUsed?: number;
}

/** Progressively cheaper encodes — first one under the size limit wins. */
const QUALITY_ATTEMPTS: Record<QualityTier, Attempt[]> = {
  normal: [
    { crf: 34 },
    { crf: 44 },
    { crf: 52, fps: 12 },
    { crf: 60, fps: 10, maxDuration: 1.6 },
  ],
  fast: [
    { crf: 44 },
    { crf: 52, fps: 10 },
    { crf: 60, fps: 8, maxDuration: 1.5 },
  ],
  hd: [
    { crf: 28, cpuUsed: 4 },
    { crf: 34 },
    { crf: 44 },
    { crf: 52, fps: 14 },
  ],
  ultra: [
    { crf: 22, cpuUsed: 3 },
    { crf: 28, cpuUsed: 4 },
    { crf: 34 },
    { crf: 44 },
  ],
};

export async function encodeStickerWebm(frames: Buffer[], fps: number, quality: QualityTier = "normal"): Promise<Buffer> {
  if (frames.length === 0) throw new Error("NO_FRAMES");

  const bin = resolveFfmpegPath();
  const dir = join(tmpdir(), `ani_${Date.now()}_${Math.floor(Math.random() * 1e6)}`);
  fs.mkdirSync(dir, { recursive: true });

  try {
    frames.forEach((buf, i) => {
      fs.writeFileSync(join(dir, `f_${String(i + 1).padStart(4, "0")}.png`), buf);
    });

    let smallest: Buffer | null = null;
    const attempts = QUALITY_ATTEMPTS[quality] ?? QUALITY_ATTEMPTS.normal;

    for (const attempt of attempts) {
      const outPath = join(dir, `out_${attempt.crf}.webm`);
      const args = [
        "-y",
        "-framerate", String(fps),
        "-i", join(dir, "f_%04d.png"),
        "-c:v", "libvpx-vp9",
        "-pix_fmt", "yuva420p",
        "-an",
        "-b:v", "0",
        "-crf", String(attempt.crf),
        "-auto-alt-ref", "0",
        "-lag-in-frames", "0",
        "-deadline", "realtime",
        "-cpu-used", String(attempt.cpuUsed ?? 5),
        "-t", String(attempt.maxDuration ?? 3),
      ];
      if (attempt.fps && attempt.fps < fps) args.push("-r", String(attempt.fps));
      args.push(outPath);

      try {
        await runFfmpeg(bin, args);
      } catch {
        continue;
      }

      if (!fs.existsSync(outPath)) continue;
      const buf = fs.readFileSync(outPath);
      if (buf.length === 0) continue;

      if (buf.length <= SAFE_BYTES) {
        console.log(`[AniEncode] ${frames.length} frames @ crf ${attempt.crf} → ${(buf.length / 1024).toFixed(0)} KB`);
        return buf;
      }

      console.warn(`[AniEncode] crf ${attempt.crf} produced ${(buf.length / 1024).toFixed(0)} KB, retrying smaller`);
      if (!smallest || buf.length < smallest.length) smallest = buf;
    }

    if (smallest) {
      console.warn(`[AniEncode] Falling back to ${(smallest.length / 1024).toFixed(0)} KB (over target)`);
      return smallest;
    }

    throw new Error("ENCODE_FAILED");
  } finally {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {}
  }
}
