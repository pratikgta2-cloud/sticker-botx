import { execFile } from "child_process";
import fs from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { resolveFfmpegPath } from "./anim-encode.js";

/**
 * Converts a GIF or MP4 buffer to a Telegram-compliant WebM video sticker.
 * Telegram video sticker specifications:
 * - VP9 video codec
 * - No audio track
 * - Exactly 512px on one side, other side <= 512px (must be even numbers for VP9)
 * - Transparent background preserved (yuva420p + auto-alt-ref off, or alpha is dropped)
 * - Max 30 frames per second (fps)
 * - Max 3 seconds duration
 * - Max 256 KB file size
 */

const SAFE_BYTES = 250 * 1024;

/** Progressively cheaper encodes — the first result under the size cap wins. */
const ATTEMPTS: Array<{ crf: number; fps: number }> = [
  { crf: 28, fps: 30 },
  { crf: 34, fps: 30 },
  { crf: 42, fps: 24 },
  { crf: 50, fps: 20 },
];

function runFfmpeg(bin: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { maxBuffer: 1024 * 1024 * 8 }, (error, _stdout, stderr) => {
      if (error) {
        console.error("[FfmpegConverter] Error:", error.message, String(stderr).slice(-500));
        reject(error);
        return;
      }
      resolve();
    });
  });
}

export async function convertToVideoSticker(inputBuffer: Buffer): Promise<Buffer> {
  const bin = resolveFfmpegPath();

  const randId = Math.floor(Math.random() * 1000000);
  const dir = join(tmpdir(), `vsticker_${Date.now()}_${randId}`);
  fs.mkdirSync(dir, { recursive: true });

  const inputPath = join(dir, "input.bin");
  fs.writeFileSync(inputPath, inputBuffer);

  try {
    let smallest: Buffer | null = null;

    for (const attempt of ATTEMPTS) {
      const outputPath = join(dir, `out_${attempt.crf}.webm`);
      const args = [
        "-y",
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
        "-threads", "0",
        "-row-mt", "1",
        "-r", String(attempt.fps),
        "-t", "3",
        "-vf", "scale='if(gt(iw,ih),512,-2)':'if(gt(iw,ih),-2,512)':flags=lanczos+accurate_rnd,unsharp=luma_msize_x=5:luma_msize_y=5:luma_amount=0.8:chroma_msize_x=5:chroma_msize_y=5:chroma_amount=0.4,format=yuva420p",
        outputPath,
      ];

      try {
        await runFfmpeg(bin, args);
      } catch {
        continue;
      }

      if (!fs.existsSync(outputPath)) continue;
      const buf = fs.readFileSync(outputPath);
      if (buf.length === 0) continue;

      if (buf.length <= SAFE_BYTES) {
        console.log(`[FfmpegConverter] crf ${attempt.crf} @ ${attempt.fps}fps → ${(buf.length / 1024).toFixed(0)} KB`);
        return buf;
      }

      console.warn(`[FfmpegConverter] crf ${attempt.crf} produced ${(buf.length / 1024).toFixed(0)} KB, retrying smaller`);
      if (!smallest || buf.length < smallest.length) smallest = buf;
    }

    if (smallest) {
      console.warn(`[FfmpegConverter] Falling back to ${(smallest.length / 1024).toFixed(0)} KB (over target)`);
      return smallest;
    }

    throw new Error("FFMPEG_OUTPUT_FILE_MISSING");
  } finally {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {}
  }
}
