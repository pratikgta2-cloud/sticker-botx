import sharp from "sharp";
import { loadAllFonts } from "../utils/font-loader.js";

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

export interface FakeMessage {
  name: string;
  text: string;
  avatarBuf?: Buffer;
  color: string;
}

const AVATAR_SIZE = 40;
const BUBBLE_RADIUS = 14;
const BUBBLE_PAD_X = 14;
const BUBBLE_PAD_Y = 10;
const NAME_HEIGHT = 22;
const AVATAR_GAP = 10;
const MESSAGE_GAP = 8;
const CANVAS_PAD = 24;
const MAX_BUBBLE_W = 340;
const FONT_SIZE = 16;
const LINE_HEIGHT = FONT_SIZE * 1.4;

const COLORS = [
  "#34B7F1", "#25D366", "#FF6B6B", "#FFC107",
  "#9C27B0", "#FF5722", "#00BCD4", "#E91E63"
];

function wrapText(ctx: any, text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (ctx.measureText(word).width > maxW) {
      if (current) lines.push(current);
      let charLine = "";
      for (const char of word) {
        const test = charLine + char;
        if (ctx.measureText(test).width > maxW) {
          lines.push(charLine);
          charLine = char;
        } else {
          charLine = test;
        }
      }
      current = charLine;
      continue;
    }
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxW && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawRoundedRect(ctx: any, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fill();
}

function drawFallbackAvatar(ctx: any, x: number, y: number, size: number, name: string, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `bold ${Math.floor(size * 0.42)}px "Poppins", "Noto Sans Devanagari", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(name.charAt(0).toUpperCase(), x + size / 2, y + size / 2);
}

export async function generateFakeChat(messages: FakeMessage[]): Promise<Buffer> {
  const canvas = createCanvas(512, 1024);
  const ctx = canvas.getContext("2d");

  let y = CANVAS_PAD;
  let maxW = 0;
  let prevName = "";

  for (const msg of messages) {
    const showName = msg.name !== prevName;
    prevName = msg.name;

    ctx.font = `${FONT_SIZE}px "Poppins", "Noto Sans Devanagari", "Symbola", sans-serif`;
    const lines = wrapText(ctx, msg.text, MAX_BUBBLE_W - BUBBLE_PAD_X * 2);
    const textH = lines.length * LINE_HEIGHT;
    const bubbleH = BUBBLE_PAD_Y + (showName ? NAME_HEIGHT + 4 : 0) + textH + BUBBLE_PAD_Y;
    const rowH = Math.max(AVATAR_SIZE, bubbleH);

    if (y + rowH > 1000) break;

    const ax = CANVAS_PAD;
    const ay = y + (rowH - AVATAR_SIZE) / 2;

    // Draw avatar circle
    ctx.save();
    ctx.beginPath();
    ctx.arc(ax + AVATAR_SIZE / 2, ay + AVATAR_SIZE / 2, AVATAR_SIZE / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    if (msg.avatarBuf) {
      try {
        const img = await loadImage(msg.avatarBuf);
        ctx.drawImage(img, ax, ay, AVATAR_SIZE, AVATAR_SIZE);
      } catch {
        drawFallbackAvatar(ctx, ax, ay, AVATAR_SIZE, msg.name, msg.color);
      }
    } else {
      drawFallbackAvatar(ctx, ax, ay, AVATAR_SIZE, msg.name, msg.color);
    }
    ctx.restore();

    // Avatar ring
    ctx.beginPath();
    ctx.arc(ax + AVATAR_SIZE / 2, ay + AVATAR_SIZE / 2, AVATAR_SIZE / 2 + 1, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,255,255,0.2)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Bubble
    const bx = ax + AVATAR_SIZE + AVATAR_GAP;
    const by = y;
    const maxLineW = lines.length > 0 ? Math.max(...lines.map((l: string) => ctx.measureText(l).width)) : 0;
    const bubbleW = Math.max(160, Math.min(MAX_BUBBLE_W, maxLineW + BUBBLE_PAD_X * 2));

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.08)";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 2;
    drawRoundedRect(ctx, bx, by, bubbleW, bubbleH, BUBBLE_RADIUS, msg.color);
    ctx.restore();

    // Sender name
    if (showName) {
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = "#FFFFFF";
      ctx.globalAlpha = 0.9;
      ctx.font = `bold ${FONT_SIZE - 1}px "Poppins", "Noto Sans Devanagari", sans-serif`;
      ctx.fillText(msg.name, bx + BUBBLE_PAD_X, by + BUBBLE_PAD_Y);
      ctx.globalAlpha = 1;
    }

    // Message text
    const textY = by + BUBBLE_PAD_Y + (showName ? NAME_HEIGHT + 4 : 0);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `${FONT_SIZE}px "Poppins", "Noto Sans Devanagari", "Symbola", sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.shadowColor = "rgba(0,0,0,0.15)";
    ctx.shadowBlur = 2;
    ctx.shadowOffsetX = 1;
    ctx.shadowOffsetY = 1;

    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], bx + BUBBLE_PAD_X, textY + i * LINE_HEIGHT);
    }
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;

    y += rowH + MESSAGE_GAP;
    maxW = Math.max(maxW, bx + bubbleW + CANVAS_PAD);
  }

  const totalW = Math.max(380, maxW);
  const totalH = y;

  // Crop to content, resize to 512x512
  const cropped = createCanvas(totalW, totalH);
  const croppedCtx = cropped.getContext("2d");
  croppedCtx.drawImage(canvas, 0, 0);

  const pngBuf = cropped.toBuffer("image/png");
  return sharp(pngBuf)
    .resize({ width: 512, height: 512, fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 90, effort: 0 })
    .toBuffer();
}

export function getColorForUser(index: number): string {
  return COLORS[index % COLORS.length];
}
