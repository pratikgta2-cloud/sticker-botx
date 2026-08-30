import sharp from "sharp";

/**
 * Converts any image buffer (PNG, JPG, GIF, WebP) to an ultra-high-definition,
 * razor-sharp, transparent Telegram static sticker according to Telegram's sticker specs:
 * - One side is 512px, the other side is 512px or less (exact aspect ratio preserved).
 * - Full 100% alpha transparency preserved without artificial letterboxing or black square artifacts.
 */
export async function imageToSticker(imageBuffer: Buffer): Promise<Buffer> {
  const meta = await sharp(imageBuffer, { animated: false }).metadata();
  const origW = meta.width || 512;
  const origH = meta.height || 512;

  let targetW = 512;
  let targetH = 512;
  if (origW >= origH) {
    targetW = 512;
    targetH = Math.max(16, Math.round((origH * 512) / origW));
  } else {
    targetH = 512;
    targetW = Math.max(16, Math.round((origW * 512) / origH));
  }

  const stickerBuffer = await sharp(imageBuffer, { animated: false })
    .ensureAlpha()
    .resize(targetW, targetH, {
      fit: "fill",
      kernel: sharp.kernel.lanczos3,
    })
    .webp({ quality: 95, alphaQuality: 100, effort: 2 })
    .toBuffer();

  return stickerBuffer;
}
