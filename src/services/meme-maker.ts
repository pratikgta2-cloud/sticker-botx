import sharp from "sharp";
import { loadAllFonts, loadFontByName } from "../utils/font-loader.js";
import { applyFxFilter, FxFilterType } from "./image-fx.js";
import { splitRuns, TextRun } from "../utils/emoji-text.js";
import { getEmojiImage } from "../utils/emoji-image.js";

let createCanvas: any, loadImage: any;
try {
  const canvas = await import("canvas");
  createCanvas = canvas.createCanvas;
  loadImage = canvas.loadImage;
} catch {
  createCanvas = () => { throw new Error("canvas module not available"); };
  loadImage = () => { throw new Error("canvas module not available"); };
}

loadAllFonts().catch(() => {});

export type MemeStyle =
  | "classic"
  | "neon"
  | "gradient"
  | "rainbow"
  | "shadow"
  | "extrude"
  | "comic";

export interface MemeOptions {
  style?: MemeStyle;
  font?: string;
  color?: string;
  filter?: FxFilterType;
}

function resolveFont(fontSize: number, options: MemeOptions): string {
  const family = options.font && options.font.trim() ? options.font.trim() : "Anton";
  return `bold ${fontSize}px "${family}", "Noto Sans Devanagari", sans-serif`;
}

/** Width of a run — resolved emoji runs are square glyphs (~1 font size wide). */
function runWidth(
  ctx: any,
  run: TextRun,
  fontSize: number,
  options: MemeOptions,
  emojiImg: Set<string>
): number {
  if (run.type === "emoji" && emojiImg.has(run.value)) return fontSize * 1.05;
  ctx.font = resolveFont(fontSize, options);
  return ctx.measureText(run.value).width;
}

/** Total width of a sequence of runs. */
function runsWidth(
  ctx: any,
  runs: TextRun[],
  fontSize: number,
  options: MemeOptions,
  emojiImg: Set<string>
): number {
  let w = 0;
  for (const r of runs) w += runWidth(ctx, r, fontSize, options, emojiImg);
  return w;
}

/** Split text into words, measure each word run-aware, and wrap into lines of runs. */
function wrapTextRuns(
  ctx: any,
  text: string,
  maxWidth: number,
  fontSize: number,
  options: MemeOptions,
  emojiImg: Set<string>
): TextRun[][] {
  const words = text.split(" ");
  const lines: TextRun[][] = [];
  let cur: TextRun[] = [];
  let curW = 0;
  const spaceW = ctx.measureText(" ").width;

  for (const word of words) {
    const runs = splitRuns(word);
    const w = runsWidth(ctx, runs, fontSize, options, emojiImg);
    const testW = curW + (cur.length > 0 ? spaceW + w : w);
    if (testW > maxWidth && cur.length > 0) {
      lines.push(cur);
      cur = [];
      curW = 0;
      cur.push(...runs);
      curW = w;
    } else {
      if (cur.length > 0) {
        cur.push({ type: "text", value: " " });
        curW += spaceW;
      }
      cur.push(...runs);
      curW += w;
    }
  }
  if (cur.length > 0) lines.push(cur);
  return lines;
}

function fitFontSize(
  ctx: any,
  text: string,
  maxWidth: number,
  maxFont: number,
  minFont: number,
  options: MemeOptions,
  emojiImg: Set<string>
): number {
  let size = maxFont;
  for (; size >= minFont; size -= 4) {
    ctx.font = resolveFont(size, options);
    const lines = wrapTextRuns(ctx, text.toUpperCase(), maxWidth, size, options, emojiImg);
    const fits = lines.every((ln) => runsWidth(ctx, ln, size, options, emojiImg) <= maxWidth);
    if (fits) break;
  }
  return Math.max(minFont, size);
}

/** Compute per-run x positions for a line, centered on cx. */
function layoutRuns(
  ctx: any,
  line: TextRun[],
  cx: number,
  fontSize: number,
  options: MemeOptions,
  emojiImg: Set<string>
): Array<{ run: TextRun; x: number }> {
  ctx.font = resolveFont(fontSize, options);
  const total = runsWidth(ctx, line, fontSize, options, emojiImg);
  let x = cx - total / 2;
  const positioned: Array<{ run: TextRun; x: number }> = [];
  for (const run of line) {
    positioned.push({ run, x });
    x += runWidth(ctx, run, fontSize, options, emojiImg);
  }
  return positioned;
}

async function drawStyledLine(
  ctx: any,
  line: TextRun[],
  x: number,
  y: number,
  fontSize: number,
  lineWidth: number,
  options: MemeOptions,
  color: string,
  index: number,
  totalLines: number,
  emojiImg: Set<string>
): Promise<void> {
  const style = options.style || "classic";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";

  const positioned = layoutRuns(ctx, line, x, fontSize, options, emojiImg);
  const textRuns = positioned.filter(
    (p) => p.run.type === "text" || !emojiImg.has(p.run.value)
  );
  const emojiRuns = positioned.filter((p) => p.run.type === "emoji" && emojiImg.has(p.run.value));

  const total = runsWidth(ctx, line, fontSize, options, emojiImg);
  const startX = x - total / 2;
  const endX = x + total / 2;
  const activeColor = color && color.trim() ? color.trim() : "#FFFFFF";

  switch (style) {
    case "neon": {
      ctx.save();
      const glowColor = activeColor !== "#FFFFFF" ? activeColor : "#00FFFF";
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = fontSize * 1.2;
      ctx.fillStyle = activeColor;
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = Math.max(3, lineWidth * 0.8);
      for (const p of textRuns) {
        ctx.strokeText(p.run.value, p.x, y);
        ctx.fillText(p.run.value, p.x, y);
      }
      ctx.shadowBlur = fontSize * 2.2;
      for (const p of textRuns) ctx.fillText(p.run.value, p.x, y);
      ctx.restore();
      break;
    }
    case "gradient": {
      const grad = ctx.createLinearGradient(startX, y, endX, y);
      if (activeColor !== "#FFFFFF") {
        grad.addColorStop(0, activeColor);
        grad.addColorStop(0.5, "#FFFFFF");
        grad.addColorStop(1, activeColor);
      } else {
        grad.addColorStop(0, "#FFD700");
        grad.addColorStop(0.5, "#FF3366");
        grad.addColorStop(1, "#A78BFA");
      }
      ctx.fillStyle = grad;
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = lineWidth;
      for (const p of textRuns) {
        ctx.strokeText(p.run.value, p.x, y);
        ctx.fillText(p.run.value, p.x, y);
      }
      break;
    }
    case "rainbow": {
      const grad = ctx.createLinearGradient(startX, y, endX, y);
      grad.addColorStop(0, "#FF0000");    // Red
      grad.addColorStop(0.17, "#FF7F00"); // Orange
      grad.addColorStop(0.33, "#FFFF00"); // Yellow
      grad.addColorStop(0.5, "#00FF00");  // Green
      grad.addColorStop(0.67, "#00FFFF"); // Cyan
      grad.addColorStop(0.83, "#0000FF"); // Blue
      grad.addColorStop(1, "#8B00FF");    // Violet
      ctx.fillStyle = grad;
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = lineWidth;
      for (const p of textRuns) {
        ctx.strokeText(p.run.value, p.x, y);
        ctx.fillText(p.run.value, p.x, y);
      }
      break;
    }
    case "shadow": {
      const off = Math.max(5, Math.round(fontSize / 8));
      ctx.fillStyle = "rgba(0, 0, 0, 0.95)";
      for (const p of textRuns) ctx.fillText(p.run.value, p.x + off, y + off);
      ctx.fillStyle = activeColor;
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = lineWidth;
      for (const p of textRuns) {
        ctx.strokeText(p.run.value, p.x, y);
        ctx.fillText(p.run.value, p.x, y);
      }
      break;
    }
    case "extrude": {
      const depth = Math.max(6, Math.round(fontSize / 7));
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = lineWidth;
      for (let d = depth; d >= 1; d--) {
        ctx.fillStyle = "#0A0E1A";
        for (const p of textRuns) {
          ctx.strokeText(p.run.value, p.x + d, y + d);
          ctx.fillText(p.run.value, p.x + d, y + d);
        }
      }
      ctx.fillStyle = activeColor;
      for (const p of textRuns) {
        ctx.strokeText(p.run.value, p.x, y);
        ctx.fillText(p.run.value, p.x, y);
      }
      break;
    }
    case "comic": {
      const comicColor = activeColor !== "#FFFFFF" ? activeColor : "#FFDE00";
      const off = Math.max(3, Math.round(fontSize / 14));
      ctx.fillStyle = "#000000";
      for (const p of textRuns) ctx.fillText(p.run.value, p.x + off, y + off);
      ctx.fillStyle = comicColor;
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = Math.max(6, Math.round(fontSize / 4.5));
      for (const p of textRuns) {
        ctx.strokeText(p.run.value, p.x, y);
        ctx.fillText(p.run.value, p.x, y);
      }
      break;
    }
    case "classic":
    default: {
      ctx.fillStyle = activeColor;
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = lineWidth;
      for (const p of textRuns) {
        ctx.strokeText(p.run.value, p.x, y);
        ctx.fillText(p.run.value, p.x, y);
      }
      break;
    }
  }

  // Emojis drawn on top as color images (no stroke)
  for (const p of emojiRuns) {
    const imgBuf = await getEmojiImage(p.run.value, Math.round(fontSize * 1.1));
    if (!imgBuf) continue;
    try {
      const img = await loadImage(imgBuf);
      const size = Math.round(fontSize * 1.05);
      ctx.drawImage(img, p.x, y, size, size);
    } catch {}
  }
}

async function drawStyledText(
  ctx: any,
  text: string,
  canvasWidth: number,
  canvasHeight: number,
  isTop: boolean,
  options: MemeOptions
): Promise<void> {
  const maxWidth = canvasWidth - 40;
  const color = options.color && options.color.trim() ? options.color.trim() : "#FFFFFF";

  const baseFont = Math.max(38, Math.floor(canvasWidth / 10.5));

  // Pre-fetch every emoji grapheme (parallel + cached) so layout only reserves
  // width for emojis that will actually render. Emojis that fail to resolve
  // fall back to plain text runs instead of leaving holes in the text.
  const upper = text.toUpperCase();
  const emojiGraphemes = [...new Set(splitRuns(upper).filter((r) => r.type === "emoji").map((r) => r.value))];
  const emojiImg = new Set<string>();
  if (emojiGraphemes.length > 0) {
    const probeSize = Math.max(40, Math.round(baseFont * 1.1));
    const results = await Promise.all(
      emojiGraphemes.map(async (e) => ({ e, ok: (await getEmojiImage(e, probeSize)) !== null }))
    );
    for (const { e, ok } of results) if (ok) emojiImg.add(e);
  }

  const fontSize = fitFontSize(ctx, upper, maxWidth, baseFont, 26, options, emojiImg);
  ctx.font = resolveFont(fontSize, options);

  const lines = wrapTextRuns(ctx, upper, maxWidth, fontSize, options, emojiImg);
  const lineHeight = fontSize * 1.2;
  const totalHeight = lines.length * lineHeight;

  let y: number;
  if (isTop) {
    y = Math.max(8, Math.min(25, Math.floor(canvasHeight * 0.05)));
  } else {
    y = Math.max(8, canvasHeight - totalHeight - Math.max(8, Math.floor(canvasHeight * 0.05)));
  }

  ctx.lineJoin = "round";
  const lineWidth = Math.max(4, fontSize / 7.5);

  for (let i = 0; i < lines.length; i++) {
    await drawStyledLine(
      ctx,
      lines[i],
      canvasWidth / 2,
      y + i * lineHeight,
      fontSize,
      lineWidth,
      options,
      color,
      i,
      lines.length,
      emojiImg
    );
  }
}

/**
 * Convert any image buffer to PNG using sharp with full alpha channel preservation.
 * Fixes the "Unsupported image type" error with WebP stickers and preserves transparent backgrounds.
 */
async function toPngBuffer(imageBuffer: Buffer): Promise<Buffer> {
  try {
    return await sharp(imageBuffer, { animated: false })
      .ensureAlpha()
      .png({ compressionLevel: 6 })
      .toBuffer();
  } catch {
    // If sharp fails, return original and hope canvas can handle it
    return imageBuffer;
  }
}

export async function createMeme(
  imageBuffer: Buffer,
  topText: string,
  bottomText: string,
  options: MemeOptions = {}
): Promise<Buffer> {
  await loadAllFonts();
  if (options.font) {
    await loadFontByName(options.font);
  }

  // Convert to PNG first (fixes WebP/AVIF/other format issues)
  let basePng = await toPngBuffer(imageBuffer);

  // Optional image filter applied before text overlay
  if (options.filter) {
    const filtered = await applyFxFilter(basePng, options.filter);
    basePng = await toPngBuffer(filtered);
  }

  const image = await loadImage(basePng);

  const canvas = createCanvas(image.width, image.height);
  const ctx = canvas.getContext("2d");

  // Ensure canvas has clean transparent surface
  ctx.clearRect(0, 0, image.width, image.height);

  // High quality rendering options
  ctx.imageSmoothingEnabled = true;

  ctx.drawImage(image, 0, 0);

  if (topText) {
    await drawStyledText(ctx, topText, canvas.width, canvas.height, true, options);
  }

  if (bottomText) {
    await drawStyledText(ctx, bottomText, canvas.width, canvas.height, false, options);
  }

  return canvas.toBuffer("image/png");
}

/**
 * Render ONLY the meme text as a transparent PNG overlay.
 * Used to burn text onto every frame of an animated video sticker.
 */
export async function createMemeOverlay(
  width: number,
  height: number,
  topText: string,
  bottomText: string,
  options: MemeOptions = {}
): Promise<Buffer> {
  await loadAllFonts();
  if (options.font) {
    await loadFontByName(options.font);
  }

  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, width, height);

  if (topText) {
    await drawStyledText(ctx, topText, width, height, true, options);
  }

  if (bottomText) {
    await drawStyledText(ctx, bottomText, width, height, false, options);
  }

  return canvas.toBuffer("image/png");
}

export async function generateMemeFromUrl(
  imageUrl: string,
  topText: string,
  bottomText: string,
  options: MemeOptions = {}
): Promise<Buffer> {
  const response = await fetch(imageUrl);
  const arrayBuffer = await response.arrayBuffer();
  const imageBuffer = Buffer.from(arrayBuffer);

  return createMeme(imageBuffer, topText, bottomText, options);
}