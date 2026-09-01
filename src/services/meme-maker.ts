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
  | "comic"
  | "cyberpunk"
  | "firestorm"
  | "toxic"
  | "goldglitz"
  | "retro"
  | "highlighter";

export type MemeLayout =
  | "classic"
  | "header"
  | "subtitle"
  | "speech"
  | "tweet";

export type MemePosition = "top" | "center" | "bottom" | "both";

export type MemeFontSize = "s" | "m" | "l" | "xl";

export type MemeCase = "upper" | "lower" | "title" | "sponge";

export interface MemeOptions {
  style?: MemeStyle;
  font?: string;
  color?: string;
  filter?: FxFilterType;
  layout?: MemeLayout;
  position?: MemePosition;
  fontSize?: MemeFontSize;
  textCase?: MemeCase;
  headerBg?: "white" | "black";
  authorName?: string;
  authorUsername?: string;
  authorAvatar?: Buffer;
}

export function applyCaseTransform(text: string, memeCase?: MemeCase): string {
  if (!text) return "";
  const c = memeCase || "upper";
  switch (c) {
    case "lower":
      return text.toLowerCase();
    case "title":
      return text.replace(/\b\w/g, (char) => char.toUpperCase());
    case "sponge":
      return text
        .split("")
        .map((ch, i) => (i % 2 === 0 ? ch.toLowerCase() : ch.toUpperCase()))
        .join("");
    case "upper":
    default:
      return text.toUpperCase();
  }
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

function getFontSizeMultiplier(sizeOpt?: MemeFontSize): number {
  switch (sizeOpt) {
    case "s": return 0.72;
    case "l": return 1.25;
    case "xl": return 1.55;
    case "m":
    default: return 1.0;
  }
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
  const scale = getFontSizeMultiplier(options.fontSize);
  const adjustedMax = Math.round(maxFont * scale);
  const adjustedMin = Math.round(minFont * Math.min(1.0, scale));

  let size = adjustedMax;
  for (; size >= adjustedMin; size -= 3) {
    ctx.font = resolveFont(size, options);
    const lines = wrapTextRuns(ctx, text, maxWidth, size, options, emojiImg);
    const fits = lines.every((ln) => runsWidth(ctx, ln, size, options, emojiImg) <= maxWidth);
    if (fits) break;
  }
  return Math.max(adjustedMin, size);
}

/** Compute per-run x positions for a line, centered on cx. */
function layoutRuns(
  ctx: any,
  line: TextRun[],
  cx: number,
  fontSize: number,
  options: MemeOptions,
  emojiImg: Set<string>,
  align: "center" | "left" = "center"
): Array<{ run: TextRun; x: number }> {
  ctx.font = resolveFont(fontSize, options);
  const total = runsWidth(ctx, line, fontSize, options, emojiImg);
  let x = align === "left" ? cx : cx - total / 2;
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
  emojiImg: Set<string>,
  align: "center" | "left" = "center"
): Promise<void> {
  const style = options.style || "classic";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";

  const positioned = layoutRuns(ctx, line, x, fontSize, options, emojiImg, align);
  const textRuns = positioned.filter(
    (p) => p.run.type === "text" || !emojiImg.has(p.run.value)
  );
  const emojiRuns = positioned.filter((p) => p.run.type === "emoji" && emojiImg.has(p.run.value));

  const total = runsWidth(ctx, line, fontSize, options, emojiImg);
  const startX = align === "left" ? x : x - total / 2;
  const endX = align === "left" ? x + total : x + total / 2;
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
    case "cyberpunk": {
      ctx.save();
      ctx.shadowColor = "#FF007F";
      ctx.shadowBlur = fontSize * 0.8;
      ctx.fillStyle = activeColor !== "#FFFFFF" ? activeColor : "#00F0FF";
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = Math.max(4, lineWidth);
      for (const p of textRuns) {
        ctx.strokeText(p.run.value, p.x, y);
        ctx.fillText(p.run.value, p.x, y);
      }
      // Magenta double shadow
      ctx.fillStyle = "#FF007F";
      for (const p of textRuns) {
        ctx.fillText(p.run.value, p.x + Math.max(3, fontSize * 0.08), y + Math.max(3, fontSize * 0.08));
      }
      ctx.fillStyle = activeColor !== "#FFFFFF" ? activeColor : "#00F0FF";
      for (const p of textRuns) ctx.fillText(p.run.value, p.x, y);
      ctx.restore();
      break;
    }
    case "firestorm": {
      const grad = ctx.createLinearGradient(startX, y, startX, y + fontSize * 1.2);
      grad.addColorStop(0, "#FFFF00"); // Yellow top
      grad.addColorStop(0.5, "#FF5500"); // Orange mid
      grad.addColorStop(1, "#FF0000"); // Red bottom
      ctx.fillStyle = grad;
      ctx.strokeStyle = "#1A0000";
      ctx.lineWidth = Math.max(5, lineWidth * 1.2);
      for (const p of textRuns) {
        ctx.strokeText(p.run.value, p.x, y);
        ctx.fillText(p.run.value, p.x, y);
      }
      break;
    }
    case "toxic": {
      ctx.save();
      ctx.shadowColor = "#39FF14";
      ctx.shadowBlur = fontSize * 1.0;
      ctx.fillStyle = "#CCFF00";
      ctx.strokeStyle = "#052205";
      ctx.lineWidth = Math.max(5, lineWidth);
      for (const p of textRuns) {
        ctx.strokeText(p.run.value, p.x, y);
        ctx.fillText(p.run.value, p.x, y);
      }
      ctx.restore();
      break;
    }
    case "goldglitz": {
      const grad = ctx.createLinearGradient(startX, y, endX, y + fontSize);
      grad.addColorStop(0, "#FFEE88");
      grad.addColorStop(0.35, "#FFD700");
      grad.addColorStop(0.7, "#D4AF37");
      grad.addColorStop(1, "#AA771C");
      ctx.fillStyle = grad;
      ctx.strokeStyle = "#2A1800";
      ctx.lineWidth = Math.max(5, lineWidth);
      for (const p of textRuns) {
        ctx.strokeText(p.run.value, p.x, y);
        ctx.fillText(p.run.value, p.x, y);
      }
      break;
    }
    case "retro": {
      const grad = ctx.createLinearGradient(startX, y, startX, y + fontSize);
      grad.addColorStop(0, "#FF61D2");
      grad.addColorStop(0.5, "#FE9000");
      grad.addColorStop(1, "#FFDD00");
      // Drop cyan shadow
      ctx.fillStyle = "#00FFFF";
      for (const p of textRuns) {
        ctx.fillText(p.run.value, p.x + 4, y + 4);
      }
      ctx.fillStyle = grad;
      ctx.strokeStyle = "#050014";
      ctx.lineWidth = Math.max(4, lineWidth);
      for (const p of textRuns) {
        ctx.strokeText(p.run.value, p.x, y);
        ctx.fillText(p.run.value, p.x, y);
      }
      break;
    }
    case "highlighter": {
      ctx.save();
      ctx.fillStyle = activeColor !== "#FFFFFF" ? activeColor : "rgba(255, 235, 59, 0.9)";
      const padX = Math.max(6, fontSize * 0.15);
      const padY = Math.max(2, fontSize * 0.08);
      ctx.fillRect(startX - padX, y - padY, total + padX * 2, fontSize * 1.15);
      ctx.fillStyle = "#000000";
      ctx.strokeStyle = "transparent";
      for (const p of textRuns) {
        ctx.fillText(p.run.value, p.x, y);
      }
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

  // Emojis drawn on top as color images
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

async function prepareEmojiGraphemes(text: string, baseFont: number): Promise<Set<string>> {
  const emojiGraphemes = [...new Set(splitRuns(text).filter((r) => r.type === "emoji").map((r) => r.value))];
  const emojiImg = new Set<string>();
  if (emojiGraphemes.length > 0) {
    const probeSize = Math.max(40, Math.round(baseFont * 1.1));
    const results = await Promise.all(
      emojiGraphemes.map(async (e) => ({ e, ok: (await getEmojiImage(e, probeSize)) !== null }))
    );
    for (const { e, ok } of results) if (ok) emojiImg.add(e);
  }
  return emojiImg;
}

// ══════════════════════════════════════════════════════════════
//  LAYOUT RENDERERS
// ══════════════════════════════════════════════════════════════

/** Standard Top & Bottom text meme rendering */
async function drawClassicStyledText(
  ctx: any,
  text: string,
  canvasWidth: number,
  canvasHeight: number,
  pos: "top" | "center" | "bottom",
  options: MemeOptions
): Promise<void> {
  const formatted = applyCaseTransform(text, options.textCase);
  const maxWidth = canvasWidth - 40;
  const color = options.color && options.color.trim() ? options.color.trim() : "#FFFFFF";
  const baseFont = Math.max(28, Math.floor(canvasWidth / 12));

  const emojiImg = await prepareEmojiGraphemes(formatted, baseFont);
  const fontSize = fitFontSize(ctx, formatted, maxWidth, baseFont, 18, options, emojiImg);
  ctx.font = resolveFont(fontSize, options);

  const lines = wrapTextRuns(ctx, formatted, maxWidth, fontSize, options, emojiImg);
  const lineHeight = fontSize * 1.2;
  const totalHeight = lines.length * lineHeight;

  let y: number;
  if (pos === "top") {
    y = Math.max(8, Math.min(25, Math.floor(canvasHeight * 0.05)));
  } else if (pos === "center") {
    y = Math.max(8, Math.floor((canvasHeight - totalHeight) / 2));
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
      emojiImg,
      "center"
    );
  }
}

/** Subtitle layout (Anime / Netflix style yellow/white text in semi-transparent pill) */
async function drawSubtitleLayout(
  ctx: any,
  text: string,
  canvasWidth: number,
  canvasHeight: number,
  options: MemeOptions
): Promise<void> {
  const formatted = applyCaseTransform(text, options.textCase || "title");
  const maxWidth = canvasWidth - 60;
  const baseFont = Math.max(26, Math.floor(canvasWidth / 15));

  const emojiImg = await prepareEmojiGraphemes(formatted, baseFont);
  const fontSize = fitFontSize(ctx, formatted, maxWidth, baseFont, 18, options, emojiImg);
  ctx.font = resolveFont(fontSize, options);

  const lines = wrapTextRuns(ctx, formatted, maxWidth, fontSize, options, emojiImg);
  const lineHeight = fontSize * 1.3;
  const totalTextHeight = lines.length * lineHeight;

  const padX = 20;
  const padY = 12;
  const boxHeight = totalTextHeight + padY * 2;
  const boxY = canvasHeight - boxHeight - Math.max(16, Math.floor(canvasHeight * 0.06));

  let maxLineW = 0;
  for (const ln of lines) {
    const w = runsWidth(ctx, ln, fontSize, options, emojiImg);
    if (w > maxLineW) maxLineW = w;
  }
  const boxWidth = Math.min(canvasWidth - 30, maxLineW + padX * 2);
  const boxX = (canvasWidth - boxWidth) / 2;

  // Draw semi-transparent dark pill
  ctx.save();
  ctx.fillStyle = "rgba(10, 10, 15, 0.82)";
  ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
  ctx.lineWidth = 1.5;
  const r = 12;
  ctx.beginPath();
  ctx.moveTo(boxX + r, boxY);
  ctx.arcTo(boxX + boxWidth, boxY, boxX + boxWidth, boxY + boxHeight, r);
  ctx.arcTo(boxX + boxWidth, boxY + boxHeight, boxX, boxY + boxHeight, r);
  ctx.arcTo(boxX, boxY + boxHeight, boxX, boxY, r);
  ctx.arcTo(boxX, boxY, boxX + boxWidth, boxY, r);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  const color = options.color && options.color.trim() ? options.color.trim() : "#FFEB3B"; // Subtitle Yellow default

  for (let i = 0; i < lines.length; i++) {
    await drawStyledLine(
      ctx,
      lines[i],
      canvasWidth / 2,
      boxY + padY + i * lineHeight,
      fontSize,
      Math.max(2, fontSize / 9),
      options,
      color,
      i,
      lines.length,
      emojiImg,
      "center"
    );
  }
}

/** Comic Speech Bubble Layout */
async function drawSpeechBubbleLayout(
  ctx: any,
  text: string,
  canvasWidth: number,
  canvasHeight: number,
  options: MemeOptions
): Promise<void> {
  const formatted = applyCaseTransform(text, options.textCase || "title");
  const maxWidth = canvasWidth - 70;
  const baseFont = Math.max(24, Math.floor(canvasWidth / 14));

  const emojiImg = await prepareEmojiGraphemes(formatted, baseFont);
  const fontSize = fitFontSize(ctx, formatted, maxWidth, baseFont, 18, options, emojiImg);
  ctx.font = resolveFont(fontSize, options);

  const lines = wrapTextRuns(ctx, formatted, maxWidth, fontSize, options, emojiImg);
  const lineHeight = fontSize * 1.25;
  const totalTextHeight = lines.length * lineHeight;

  const padX = 22;
  const padY = 16;
  const bubbleHeight = totalTextHeight + padY * 2;
  const bubbleY = 16;

  let maxLineW = 0;
  for (const ln of lines) {
    const w = runsWidth(ctx, ln, fontSize, options, emojiImg);
    if (w > maxLineW) maxLineW = w;
  }
  const bubbleWidth = Math.min(canvasWidth - 30, Math.max(140, maxLineW + padX * 2));
  const bubbleX = (canvasWidth - bubbleWidth) / 2;

  // Draw white comic speech bubble with pointing tail
  ctx.save();
  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 4;
  ctx.lineJoin = "round";

  const r = 16;
  ctx.beginPath();
  ctx.moveTo(bubbleX + r, bubbleY);
  ctx.arcTo(bubbleX + bubbleWidth, bubbleY, bubbleX + bubbleWidth, bubbleY + bubbleHeight, r);
  ctx.arcTo(bubbleX + bubbleWidth, bubbleY + bubbleHeight, bubbleX, bubbleY + bubbleHeight, r);

  // Bottom edge with pointing tail
  const tailX = bubbleX + bubbleWidth * 0.45;
  ctx.lineTo(tailX + 22, bubbleY + bubbleHeight);
  ctx.lineTo(tailX + 6, bubbleY + bubbleHeight + 18); // tail tip pointing down
  ctx.lineTo(tailX - 2, bubbleY + bubbleHeight);

  ctx.arcTo(bubbleX, bubbleY + bubbleHeight, bubbleX, bubbleY, r);
  ctx.arcTo(bubbleX, bubbleY, bubbleX + bubbleWidth, bubbleY, r);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  const textColor = options.color && options.color.trim() && options.color !== "#FFFFFF" ? options.color : "#111111";

  for (let i = 0; i < lines.length; i++) {
    await drawStyledLine(
      ctx,
      lines[i],
      canvasWidth / 2,
      bubbleY + padY + i * lineHeight,
      fontSize,
      0, // no black outer stroke inside speech bubble
      { ...options, style: "classic" },
      textColor,
      i,
      lines.length,
      emojiImg,
      "center"
    );
  }
}

/** Header Box Layout (Instagram / Reddit meme top white/black banner) */
async function drawHeaderBoxLayout(
  ctx: any,
  text: string,
  canvasWidth: number,
  headerHeight: number,
  options: MemeOptions
): Promise<void> {
  const isDark = options.headerBg === "black";
  const bgColor = isDark ? "#0E1117" : "#FFFFFF";
  const defaultTextColor = isDark ? "#F0F2F5" : "#111827";
  const textColor = options.color && options.color.trim() ? options.color : defaultTextColor;

  // Background header rectangle
  ctx.save();
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvasWidth, headerHeight);
  // Bottom border line
  ctx.strokeStyle = isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.08)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, headerHeight);
  ctx.lineTo(canvasWidth, headerHeight);
  ctx.stroke();
  ctx.restore();

  const formatted = applyCaseTransform(text, options.textCase || "title");
  const maxWidth = canvasWidth - 36;
  const baseFont = Math.max(22, Math.floor(canvasWidth / 16));

  const emojiImg = await prepareEmojiGraphemes(formatted, baseFont);
  const fontSize = fitFontSize(ctx, formatted, maxWidth, baseFont, 16, options, emojiImg);
  ctx.font = resolveFont(fontSize, options);

  const lines = wrapTextRuns(ctx, formatted, maxWidth, fontSize, options, emojiImg);
  const lineHeight = fontSize * 1.25;
  const totalTextHeight = lines.length * lineHeight;
  const startY = Math.max(8, (headerHeight - totalTextHeight) / 2);

  for (let i = 0; i < lines.length; i++) {
    await drawStyledLine(
      ctx,
      lines[i],
      canvasWidth / 2,
      startY + i * lineHeight,
      fontSize,
      0,
      { ...options, style: options.style === "classic" ? "classic" : options.style },
      textColor,
      i,
      lines.length,
      emojiImg,
      "center"
    );
  }
}

/** Tweet / X Card Layout */
async function drawTweetCardLayout(
  ctx: any,
  text: string,
  canvasWidth: number,
  cardHeight: number,
  options: MemeOptions
): Promise<void> {
  const isDark = options.headerBg !== "white";
  const bgColor = isDark ? "#000000" : "#FFFFFF";
  const primaryText = isDark ? "#E7E9EA" : "#0F1419";
  const subText = isDark ? "#71767B" : "#536471";

  // Card Background
  ctx.save();
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvasWidth, cardHeight);
  ctx.restore();

  const pad = 18;
  const avatarSize = 42;

  // Draw Avatar circle
  ctx.save();
  ctx.beginPath();
  ctx.arc(pad + avatarSize / 2, pad + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  if (options.authorAvatar) {
    try {
      const avImg = await loadImage(options.authorAvatar);
      ctx.drawImage(avImg, pad, pad, avatarSize, avatarSize);
    } catch {
      ctx.fillStyle = "#1D9BF0";
      ctx.fillRect(pad, pad, avatarSize, avatarSize);
    }
  } else {
    ctx.fillStyle = "#1D9BF0";
    ctx.fillRect(pad, pad, avatarSize, avatarSize);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 20px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("🐱", pad + avatarSize / 2, pad + avatarSize / 2);
  }
  ctx.restore();

  // Author Name & Handle
  const name = options.authorName || "Paw Paw";
  const handle = options.authorUsername ? `@${options.authorUsername}` : "@pawpawbot";

  ctx.save();
  ctx.font = "bold 17px sans-serif";
  ctx.fillStyle = primaryText;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(name, pad + avatarSize + 12, pad + 2);

  // Blue verified badge
  const nameW = ctx.measureText(name).width;
  const badgeX = pad + avatarSize + 16 + nameW;
  ctx.fillStyle = "#1D9BF0";
  ctx.beginPath();
  ctx.arc(badgeX + 7, pad + 11, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 10px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("✓", badgeX + 7, pad + 7);

  // Username handle
  ctx.font = "14px sans-serif";
  ctx.fillStyle = subText;
  ctx.textAlign = "left";
  ctx.fillText(handle, pad + avatarSize + 12, pad + 24);
  ctx.restore();

  // Tweet text
  const formatted = applyCaseTransform(text, options.textCase || "title");
  const maxWidth = canvasWidth - pad * 2;
  const baseFont = Math.max(20, Math.floor(canvasWidth / 18));

  const emojiImg = await prepareEmojiGraphemes(formatted, baseFont);
  const fontSize = fitFontSize(ctx, formatted, maxWidth, baseFont, 16, options, emojiImg);
  ctx.font = resolveFont(fontSize, options);

  const lines = wrapTextRuns(ctx, formatted, maxWidth, fontSize, options, emojiImg);
  const lineHeight = fontSize * 1.3;
  const textStartY = pad + avatarSize + 14;

  const textColor = options.color && options.color.trim() ? options.color : primaryText;

  for (let i = 0; i < lines.length; i++) {
    await drawStyledLine(
      ctx,
      lines[i],
      pad,
      textStartY + i * lineHeight,
      fontSize,
      0,
      { ...options, style: "classic" },
      textColor,
      i,
      lines.length,
      emojiImg,
      "left"
    );
  }
}

// ══════════════════════════════════════════════════════════════
//  MAIN RENDERING FUNCTIONS
// ══════════════════════════════════════════════════════════════

async function toPngBuffer(imageBuffer: Buffer): Promise<Buffer> {
  try {
    if (imageBuffer.length > 2 && imageBuffer[0] === 0x1f && imageBuffer[1] === 0x8b) {
      const { renderTgsFirstFrame } = await import("./tgs-renderer.js");
      return await renderTgsFirstFrame(imageBuffer);
    }
    return await sharp(imageBuffer, { animated: false })
      .resize(512, 512, { fit: "inside", withoutEnlargement: false })
      .ensureAlpha()
      .png({ compressionLevel: 6 })
      .toBuffer();
  } catch {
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

  let basePng = await toPngBuffer(imageBuffer);

  if (options.filter) {
    const filtered = await applyFxFilter(basePng, options.filter);
    basePng = await toPngBuffer(filtered);
  }

  const image = await loadImage(basePng);
  const layout = options.layout || "classic";
  const pos = options.position || "both";

  const fullText = [topText, bottomText].filter(Boolean).join(" | ") || topText || bottomText;

  // 1. Header Box Layout (creates composite canvas with top banner)
  if (layout === "header") {
    const headerHeight = Math.max(100, Math.floor(image.height * 0.28));
    const canvas = createCanvas(image.width, image.height + headerHeight);
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;

    await drawHeaderBoxLayout(ctx, fullText, canvas.width, headerHeight, options);
    ctx.drawImage(image, 0, headerHeight);
    return canvas.toBuffer("image/png");
  }

  // 2. Tweet Card Layout
  if (layout === "tweet") {
    const cardHeight = Math.max(120, Math.floor(image.height * 0.32));
    const canvas = createCanvas(image.width, image.height + cardHeight);
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;

    await drawTweetCardLayout(ctx, fullText, canvas.width, cardHeight, options);
    ctx.drawImage(image, 0, cardHeight);
    return canvas.toBuffer("image/png");
  }

  // 3. In-frame layouts (Classic, Subtitle, Speech)
  const canvas = createCanvas(image.width, image.height);
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, image.width, image.height);
  ctx.imageSmoothingEnabled = true;

  ctx.drawImage(image, 0, 0);

  if (layout === "subtitle") {
    await drawSubtitleLayout(ctx, fullText, canvas.width, canvas.height, options);
  } else if (layout === "speech") {
    await drawSpeechBubbleLayout(ctx, fullText, canvas.width, canvas.height, options);
  } else {
    // Classic layout
    if (pos === "top") {
      if (fullText) await drawClassicStyledText(ctx, fullText, canvas.width, canvas.height, "top", options);
    } else if (pos === "center") {
      if (fullText) await drawClassicStyledText(ctx, fullText, canvas.width, canvas.height, "center", options);
    } else if (pos === "bottom") {
      if (fullText) await drawClassicStyledText(ctx, fullText, canvas.width, canvas.height, "bottom", options);
    } else {
      // Both (Top & Bottom)
      if (topText) await drawClassicStyledText(ctx, topText, canvas.width, canvas.height, "top", options);
      if (bottomText) await drawClassicStyledText(ctx, bottomText, canvas.width, canvas.height, "bottom", options);
    }
  }

  return canvas.toBuffer("image/png");
}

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

  const layout = options.layout || "classic";
  const pos = options.position || "both";
  const fullText = [topText, bottomText].filter(Boolean).join(" | ") || topText || bottomText;

  if (layout === "subtitle") {
    await drawSubtitleLayout(ctx, fullText, width, height, options);
  } else if (layout === "speech") {
    await drawSpeechBubbleLayout(ctx, fullText, width, height, options);
  } else if (layout === "header") {
    await drawHeaderBoxLayout(ctx, fullText, width, Math.floor(height * 0.25), options);
  } else if (layout === "tweet") {
    await drawTweetCardLayout(ctx, fullText, width, Math.floor(height * 0.3), options);
  } else {
    if (pos === "top") {
      if (fullText) await drawClassicStyledText(ctx, fullText, width, height, "top", options);
    } else if (pos === "center") {
      if (fullText) await drawClassicStyledText(ctx, fullText, width, height, "center", options);
    } else if (pos === "bottom") {
      if (fullText) await drawClassicStyledText(ctx, fullText, width, height, "bottom", options);
    } else {
      if (topText) await drawClassicStyledText(ctx, topText, width, height, "top", options);
      if (bottomText) await drawClassicStyledText(ctx, bottomText, width, height, "bottom", options);
    }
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