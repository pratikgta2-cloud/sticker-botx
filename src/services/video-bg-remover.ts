import { decodeSource } from "./anim-source.js";
import { removeBgPerFrame } from "./bg-remover.js";
import { encodeStickerWebm } from "./anim-encode.js";
import { isGzipBuffer } from "./sticker-scaler.js";

const MAX_FRAMES = 25; // 2.5 seconds at 10 FPS

/**
 * Removes background from an animated sticker (GIF/WebM/MP4) using the
 * instant Chroma-Alpha filter and returns a transparent WebM Video Sticker.
 */
export async function removeVideoBackground(
  inputBuffer: Buffer,
  onProgress?: (progress: string) => void
): Promise<{ webmBuffer: Buffer; framesProcessed: number; timeSec: number }> {
  if (isGzipBuffer(inputBuffer)) {
    throw new Error("Animated vector (.tgs) stickers do not have a raster background.\nPlease use /rmvg on GIFs, Video Stickers, or Photos!");
  }

  const startTime = Date.now();

  // 1. Decode frames (reuses /ani's decoder: keeps alpha on WebM, handles GIF/MP4)
  onProgress?.("Extracting frames...");
  const decoded = await decodeSource(inputBuffer, { animated: true, crop: false });
  const frames = decoded.frames.slice(0, MAX_FRAMES);

  if (frames.length === 0) {
    throw new Error("Could not extract any frames from the provided video/animation.");
  }

  onProgress?.(`Removing background from ${frames.length} frames...`);

  // 2. AI background removal per frame (small model, instant local load),
  //    Chroma-Alpha fallback, concurrently in chunks of 2 to limit memory.
  const transparentFrames: Buffer[] = [];
  const concurrency = 2;

  for (let i = 0; i < frames.length; i += concurrency) {
    const chunk = frames.slice(i, i + concurrency);
    const processed = await Promise.all(chunk.map((f) => removeBgPerFrame(f)));
    transparentFrames.push(...processed);

    const done = Math.min(i + chunk.length, frames.length);
    onProgress?.(`Processing: ${done}/${frames.length} frames`);
  }

  onProgress?.("Encoding final Video Sticker...");

  // 3. Encode to WebM VP9 Video Sticker
  const webmBuffer = await encodeStickerWebm(transparentFrames, 10);

  const timeSec = (Date.now() - startTime) / 1000;
  return {
    webmBuffer,
    framesProcessed: frames.length,
    timeSec,
  };
}