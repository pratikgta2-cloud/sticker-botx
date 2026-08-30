import { join, dirname } from "path";
import { fileURLToPath } from "url";
import fs from "fs";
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

const __dirname = dirname(fileURLToPath(import.meta.url));

const PAPER_DIR = join(__dirname, "..", "assets", "paper");
const FONTS_DIR = join(__dirname, "..", "assets", "fonts");

const HANDWRITING_FONT = "PermanentMarker-Regular";

// go.avif is 1061x1500
const PAPER_W = 1061;
const PAPER_H = 1500;

// Writing area boundaries (measured from go.avif)
const WRITE_LEFT = 135;
const WRITE_RIGHT = 1020;
const WRITE_WIDTH = WRITE_RIGHT - WRITE_LEFT;

// Line positions on go.avif — detected at ~44px gap starting y≈194
const FIRST_LINE_Y = 237;
const LINE_SPACING = 44;

const FONT_SIZE = 26;

const INK_COLORS = [
  "#1a1a4e",
  "#1a237e",
  "#263238",
  "#0d47a1",
  "#311b92",
  "#1b1b2f",
];

function pickInk(): string {
  return INK_COLORS[Math.floor(Math.random() * INK_COLORS.length)];
}

function jitter(): number {
  return (Math.random() - 0.5) * 2;
}

function tilt(): number {
  return (Math.random() - 0.5) * 1.5;
}

function wrapText(ctx: any, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

async function loadPaper(): Promise<any> {
  const png = join(PAPER_DIR, "notebook_page.png");
  const avif = join(PAPER_DIR, "notebook_page.avif");

  if (fs.existsSync(png)) {
    try { return await loadImage(png); } catch {}
  }
  if (fs.existsSync(avif)) {
    try {
      const buf = await sharp(avif).png().toBuffer();
      return await loadImage(buf);
    } catch {}
  }
  return null;
}

export async function generateHandwritingImage(text: string): Promise<Buffer> {
  const fontPath = join(FONTS_DIR, `${HANDWRITING_FONT}.ttf`);
  if (!fs.existsSync(fontPath)) {
    throw new Error(`Font not found: ${fontPath}`);
  }

  const paper = await loadPaper();
  const paperW = paper?.width || PAPER_W;
  const paperH = paper?.height || PAPER_H;

  // Measure text to find how many lines we need
  const tmpCanvas = createCanvas(paperW, 1);
  const tmpCtx = tmpCanvas.getContext("2d") as any;
  tmpCtx.font = `${FONT_SIZE}px "${HANDWRITING_FONT}"`;
  const allLines = wrapText(tmpCtx, text, WRITE_WIDTH);

  // How many lines fit on one page
  const maxLines = Math.floor((paperH - FIRST_LINE_Y - 100) / LINE_SPACING);
  const numPages = Math.max(1, Math.ceil(allLines.length / maxLines));
  const totalH = numPages * paperH;

  const out = createCanvas(paperW, totalH);
  const oCtx = out.getContext("2d") as any;

  for (let p = 0; p < numPages; p++) {
    const yOff = p * paperH;

    // Draw paper background
    if (paper) {
      oCtx.drawImage(paper, 0, yOff, paperW, paperH);
    } else {
      oCtx.fillStyle = "#f8f5f0";
      oCtx.fillRect(0, yOff, paperW, paperH);
    }

    const start = p * maxLines;
    const end = Math.min(start + maxLines, allLines.length);

    oCtx.font = `${FONT_SIZE}px "${HANDWRITING_FONT}"`;
    oCtx.textBaseline = "alphabetic";

    for (let i = start; i < end; i++) {
      const li = i - start;
      const lineY = yOff + FIRST_LINE_Y + li * LINE_SPACING;
      const x = WRITE_LEFT + jitter();
      const y = lineY + jitter();

      oCtx.save();
      oCtx.translate(x, y);
      oCtx.rotate((tilt() * Math.PI) / 180);
      oCtx.fillStyle = pickInk();
      oCtx.globalAlpha = 0.88 + Math.random() * 0.12;
      oCtx.fillText(allLines[i], 0, 0);
      oCtx.restore();
    }
  }

  return out.toBuffer("image/png");
}
