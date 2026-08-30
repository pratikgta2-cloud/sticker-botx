import sharp from "sharp";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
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

const __dirname = dirname(fileURLToPath(import.meta.url));

import fs from "fs";

// ═══════════════════════════════════════
//  Vibrant Color Palettes
// ═══════════════════════════════════════

const GRADIENT_PAIRS: [string, string, string?][] = [
  ["#f857a6", "#ff5858"],
  ["#4FACFE", "#00F2FE"],
  ["#FF0844", "#FFB199"],
  ["#667EEA", "#764BA2"],
  ["#F093FB", "#F5576C"],
  ["#43E97B", "#38F9D7"],
  ["#FA709A", "#FEE140"],
  ["#FCCB90", "#D57EEB"],
  ["#c471f5", "#fa71cd"],
  ["#ff0080", "#ff8c00"],
  ["#0F2027", "#2C5364", "#203A43"],
  ["#8E2DE2", "#4A00E0"],
  ["#FC466B", "#3F5EFB"],
  ["#11998e", "#38ef7d"],
  ["#ee0979", "#ff6a00"],
  ["#2E3192", "#1BFFFF"],
  ["#D4145A", "#FBB03B"],
  ["#009FFF", "#ec2F4B"],
  ["#642B73", "#C6426E"],
  ["#00c6ff", "#0072ff"],
];

function drawRandomShapes(ctx: any, W: number, H: number) {
  const shapeCount = 6 + Math.floor(Math.random() * 8);
  for (let i = 0; i < shapeCount; i++) {
    const x = Math.random() * W;
    const y = Math.random() * H;
    const size = 20 + Math.random() * 60;
    ctx.fillStyle = `rgba(255, 255, 255, ${0.04 + Math.random() * 0.08})`;

    const shape = Math.floor(Math.random() * 4);
    ctx.beginPath();
    if (shape === 0) {
      ctx.arc(x, y, size / 2, 0, Math.PI * 2);
    } else if (shape === 1) {
      ctx.moveTo(x, y - size / 2);
      ctx.lineTo(x + size / 2, y);
      ctx.lineTo(x, y + size / 2);
      ctx.lineTo(x - size / 2, y);
    } else if (shape === 2) {
      ctx.moveTo(x, y - size / 2);
      ctx.lineTo(x + size / 2, y + size / 2);
      ctx.lineTo(x - size / 2, y + size / 2);
    } else {
      for (let j = 0; j < 5; j++) {
        const angle = (j * 72 - 90) * (Math.PI / 180);
        const ox = x + Math.cos(angle) * size / 2;
        const oy = y + Math.sin(angle) * size / 2;
        j === 0 ? ctx.moveTo(ox, oy) : ctx.lineTo(ox, oy);
        const innerAngle = ((j * 72) + 36 - 90) * (Math.PI / 180);
        ctx.lineTo(x + Math.cos(innerAngle) * size / 4, y + Math.sin(innerAngle) * size / 4);
      }
    }
    ctx.closePath();
    ctx.fill();
  }
}

function wrapText(ctx: any, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let currentLine = "";
  for (const word of words) {
    if (ctx.measureText(word).width > maxWidth) {
      if (currentLine) lines.push(currentLine);
      let charLine = "";
      for (const char of word) {
        const testLine = charLine + char;
        if (ctx.measureText(testLine).width > maxWidth) {
          lines.push(charLine);
          charLine = char;
        } else {
          charLine = testLine;
        }
      }
      currentLine = charLine;
      continue;
    }
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(testLine).width > maxWidth && currentLine) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine) lines.push(currentLine);
  return lines;
}

function autoFitFontSize(ctx: any, text: string, fontFamily: string, maxW: number, maxH: number): number {
  let low = 20, high = 80, best = low;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    ctx.font = `italic ${mid}px "${fontFamily}", serif`;
    const lines = wrapText(ctx, text, maxW);
    const totalH = lines.length * mid * 1.4;
    if (lines.every((l) => ctx.measureText(l).width <= maxW) && totalH <= maxH) {
      best = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return best;
}

// ═══════════════════════════════════════
//  /quote: Generate Quote Sticker (WebP)
// ═══════════════════════════════════════

export async function generateQuoteCard(quote: string, author = "Anonymous"): Promise<Buffer> {
  const SIZE = 512;
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext("2d");

  const pair = GRADIENT_PAIRS[Math.floor(Math.random() * GRADIENT_PAIRS.length)];
  const angle = Math.random() * Math.PI * 2;
  const bgGrad = ctx.createLinearGradient(
    SIZE / 2 + Math.cos(angle) * SIZE / 2,
    SIZE / 2 + Math.sin(angle) * SIZE / 2,
    SIZE / 2 - Math.cos(angle) * SIZE / 2,
    SIZE / 2 - Math.sin(angle) * SIZE / 2
  );
  bgGrad.addColorStop(0, pair[0]);
  bgGrad.addColorStop(1, pair[1]);
  if (pair[2]) bgGrad.addColorStop(0.5, pair[2]);
  ctx.fillStyle = bgGrad;

  const r = 30;
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(SIZE - r, 0);
  ctx.quadraticCurveTo(SIZE, 0, SIZE, r);
  ctx.lineTo(SIZE, SIZE - r);
  ctx.quadraticCurveTo(SIZE, SIZE, SIZE - r, SIZE);
  ctx.lineTo(r, SIZE);
  ctx.quadraticCurveTo(0, SIZE, 0, SIZE - r);
  ctx.lineTo(0, r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.closePath();
  ctx.fill();
  ctx.clip();

  drawRandomShapes(ctx, SIZE, SIZE);

  const cardX = 40, cardY = 40, cardW = SIZE - 80, cardH = SIZE - 80;
  const cr = 20;
  ctx.beginPath();
  ctx.moveTo(cardX + cr, cardY);
  ctx.lineTo(cardX + cardW - cr, cardY);
  ctx.quadraticCurveTo(cardX + cardW, cardY, cardX + cardW, cardY + cr);
  ctx.lineTo(cardX + cardW, cardY + cardH - cr);
  ctx.quadraticCurveTo(cardX + cardW, cardY + cardH, cardX + cardW - cr, cardY + cardH);
  ctx.lineTo(cardX + cr, cardY + cardH);
  ctx.quadraticCurveTo(cardX, cardY + cardH, cardX, cardY + cardH - cr);
  ctx.lineTo(cardX, cardY + cr);
  ctx.quadraticCurveTo(cardX, cardY, cardX + cr, cardY);
  ctx.closePath();

  ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
  ctx.font = '160px "AbrilFatface", serif';
  ctx.fillText("\u201C", cardX + 20, cardY + 130);

  const fontOptions = ["Courgette", "AbrilFatface"];
  const fontFamily = fontOptions[Math.floor(Math.random() * fontOptions.length)];
  const maxTextW = cardW - 80;
  const maxTextH = cardH - 160;
  const fontSize = autoFitFontSize(ctx, quote, fontFamily, maxTextW, maxTextH);

  ctx.font = `italic ${fontSize}px "${fontFamily}", serif`;
  ctx.fillStyle = "#FFFFFF";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0, 0, 0, 0.2)";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetX = 1;
  ctx.shadowOffsetY = 2;

  const lines = wrapText(ctx, quote, maxTextW);
  const lineHeight = fontSize * 1.4;
  const totalH = lines.length * lineHeight;
  const startY = cardY + (cardH - 50) / 2 - totalH / 2 + lineHeight / 2;

  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], SIZE / 2, startY + i * lineHeight);
  }

  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.font = 'bold 18px "Righteous", sans-serif';
  ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
  ctx.fillText(`— ${author.toUpperCase()}`, SIZE / 2, cardY + cardH - 40);

  const pngBuf = canvas.toBuffer("image/png");
  return sharp(pngBuf).webp({ quality: 95, effort: 0 }).toBuffer();
}
