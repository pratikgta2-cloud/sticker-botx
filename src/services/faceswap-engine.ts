import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { loadAllFonts } from "../utils/font-loader.js";

let createCanvas: any;
let loadImage: any;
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

const SIZE = 512;

export type FaceShape = "circle" | "oval" | "rounded_rect" | "square" | "diamond" | "hexagon" | "pixel" | "triangle";

export interface FaceSwapTemplate {
  id: string;
  name: string;
  category: "funny" | "cool" | "retro" | "artistic" | "status";
  description: string;
  render: (ctx: any, faceImg: any, userName: string) => Promise<void>;
}

type Ctx = any;

function drawGradientBg(ctx: Ctx, colors: string[], angle = 45) {
  const rad = (angle * Math.PI) / 180;
  const x = SIZE / 2 - Math.cos(rad) * SIZE;
  const y = SIZE / 2 - Math.sin(rad) * SIZE;
  const x2 = SIZE / 2 + Math.cos(rad) * SIZE;
  const y2 = SIZE / 2 + Math.sin(rad) * SIZE;
  const g = ctx.createLinearGradient(x, y, x2, y2);
  colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SIZE, SIZE);
}

function drawRadialBg(ctx: Ctx, colors: string[], cx = SIZE / 2, cy = SIZE / 2, r = SIZE / 2) {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SIZE, SIZE);
}

function drawBorder(ctx: Ctx, color: string, width = 8, inset = 14) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.strokeRect(inset, inset, SIZE - inset * 2, SIZE - inset * 2);
}

function roundedRectPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawFaceShape(ctx: Ctx, img: any, shape: FaceShape, cx: number, cy: number, w: number, h: number) {
  ctx.save();
  ctx.beginPath();
  switch (shape) {
    case "circle":
      ctx.arc(cx, cy, w / 2, 0, Math.PI * 2);
      break;
    case "oval":
      ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2);
      break;
    case "rounded_rect":
      roundedRectPath(ctx, cx - w / 2, cy - h / 2, w, h, Math.min(30, w / 5));
      break;
    case "square":
      ctx.rect(cx - w / 2, cy - h / 2, w, h);
      break;
    case "diamond":
      ctx.moveTo(cx, cy - h / 2);
      ctx.lineTo(cx + w / 2, cy);
      ctx.lineTo(cx, cy + h / 2);
      ctx.lineTo(cx - w / 2, cy);
      ctx.closePath();
      break;
    case "hexagon": {
      const rad = w / 2;
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        const px = cx + Math.cos(a) * rad;
        const py = cy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case "pixel": {
      const step = Math.max(10, Math.round(w / 14));
      ctx.rect(cx - w / 2, cy - h / 2, w, h);
      break;
    }
    case "triangle":
      ctx.moveTo(cx, cy - h / 2);
      ctx.lineTo(cx - w / 2, cy + h / 2);
      ctx.lineTo(cx + w / 2, cy + h / 2);
      ctx.closePath();
      break;
  }
  ctx.clip();
  ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
  ctx.restore();
}

function drawFaceBorder(ctx: Ctx, shape: FaceShape, cx: number, cy: number, w: number, h: number, color: string, lw = 5) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.beginPath();
  switch (shape) {
    case "circle":
      ctx.arc(cx, cy, w / 2, 0, Math.PI * 2);
      break;
    case "oval":
      ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2);
      break;
    case "rounded_rect":
      roundedRectPath(ctx, cx - w / 2, cy - h / 2, w, h, Math.min(30, w / 5));
      break;
    case "square":
      ctx.rect(cx - w / 2, cy - h / 2, w, h);
      break;
    case "diamond":
      ctx.moveTo(cx, cy - h / 2);
      ctx.lineTo(cx + w / 2, cy);
      ctx.lineTo(cx, cy + h / 2);
      ctx.lineTo(cx - w / 2, cy);
      ctx.closePath();
      break;
    case "hexagon": {
      const rad = w / 2;
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        const px = cx + Math.cos(a) * rad;
        const py = cy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case "pixel":
      ctx.rect(cx - w / 2, cy - h / 2, w, h);
      break;
    case "triangle":
      ctx.moveTo(cx, cy - h / 2);
      ctx.lineTo(cx - w / 2, cy + h / 2);
      ctx.lineTo(cx + w / 2, cy + h / 2);
      ctx.closePath();
      break;
  }
  ctx.stroke();
  ctx.restore();
}

function drawText(ctx: Ctx, text: string, x: number, y: number, font: string, color: string, opts: any = {}) {
  const { stroke, strokeWidth = 4, shadow, shadowColor, shadowBlur = 12, align = "center", baseline = "middle" } = opts;
  ctx.save();
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  if (shadow) {
    ctx.shadowColor = shadowColor || color;
    ctx.shadowBlur = shadowBlur;
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = strokeWidth;
    ctx.lineJoin = "round";
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawBanner(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, title: string, titleFont: string, titleColor = "#ffffff") {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  if (title) {
    drawText(ctx, title, x + w / 2, y + h / 2, titleFont, titleColor, { baseline: "middle" });
  }
}

function drawStars(ctx: Ctx, count: number, color: string, minR = 1, maxR = 3, seed = 0) {
  let s = seed || 12345;
  const rand = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const x = rand() * SIZE;
    const y = rand() * SIZE;
    const r = minR + rand() * (maxR - minR);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawNoise(ctx: Ctx, intensity = 30) {
  const img = ctx.getImageData(0, 0, SIZE, SIZE);
  const d = img.data;
  let s = 9876;
  const rand = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  for (let i = 0; i < d.length; i += 4) {
    const v = (rand() - 0.5) * intensity;
    d[i] += v;
    d[i + 1] += v;
    d[i + 2] += v;
  }
  ctx.putImageData(img, 0, 0);
}

function drawActionLines(ctx: Ctx, cx: number, cy: number, color: string, count = 12, inner = 90, outer = 170) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + 0.15;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGrid(ctx: Ctx, color: string, spacing = 40) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = spacing; i < SIZE; i += spacing) {
    ctx.moveTo(i, 0);
    ctx.lineTo(i, SIZE);
    ctx.moveTo(0, i);
    ctx.lineTo(SIZE, i);
  }
  ctx.stroke();
  ctx.restore();
}

function fitName(name: string, max = 14) {
  const n = name || "LEGEND";
  return n.length > max ? n.substring(0, max - 2) + ".." : n;
}

function upper(name: string) {
  return fitName(name).toUpperCase();
}

const TPL_TITLE_FONT = 'bold 26px "Anton", sans-serif';
const TPL_SUB_FONT = '16px "Baloo2-Regular", sans-serif';

function capFirst(s: string) {
  const n = fitName(s).toLowerCase();
  return n.charAt(0).toUpperCase() + n.slice(1);
}

const randomFrom = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

async function renderGigachad(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#0f2027", "#203a43", "#2c5364"], 135);
  drawStars(ctx, 25, "rgba(0,242,254,0.35)", 1, 2.2);
  drawActionLines(ctx, 256, 235, "rgba(0,242,254,0.4)", 10, 165, 240);
  drawFaceShape(ctx, face, "circle", 256, 225, 250, 250);
  drawFaceBorder(ctx, "circle", 256, 225, 250, 250, "#00f2fe", 6);
  drawBorder(ctx, "#00f2fe", 5, 14);
  drawText(ctx, "🗿", 256, 95, "40px sans-serif", "#00f2fe", { shadow: true, shadowColor: "#00f2fe", shadowBlur: 20 });
  drawText(ctx, "SIGMA CHAD", 256, 158, 'bold 42px "Anton", sans-serif', "#ffffff", { stroke: "#0b1a22", strokeWidth: 6 });
  drawBanner(ctx, 40, 402, 432, 64, "rgba(0,0,0,0.82)", "", "", "");
  drawText(ctx, upper(name), 256, 426, TPL_TITLE_FONT, "#00f2fe", { shadow: true, shadowColor: "#00f2fe" });
  drawText(ctx, "CAN YOU FEEL MY HEART", 256, 460, TPL_SUB_FONT, "#e0e0e0");
}

async function renderWanted(ctx: Ctx, face: any, name: string) {
  ctx.fillStyle = "#edd9b4";
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.strokeStyle = "#402b17";
  ctx.lineWidth = 6;
  ctx.strokeRect(16, 16, SIZE - 32, SIZE - 32);
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, SIZE - 56, SIZE - 56);
  drawText(ctx, "WANTED", 256, 78, 'bold 62px "SuezOne", sans-serif', "#402b17", { baseline: "middle" });
  drawText(ctx, "DEAD OR ALIVE", 256, 120, 'bold 22px "SuezOne", sans-serif', "#7a1f1f");
  drawFaceShape(ctx, face, "square", 256, 262, 210, 210);
  ctx.strokeStyle = "#402b17";
  ctx.lineWidth = 5;
  ctx.strokeRect(151, 157, 210, 210);
  drawText(ctx, upper(name), 256, 415, 'bold 34px "SuezOne", sans-serif', "#402b17");
  const reward = Math.floor(Math.random() * 45 + 5) * 1000;
  drawText(ctx, `REWARD $${reward.toLocaleString()}`, 256, 456, 'bold 24px "SuezOne", sans-serif', "#7a1f1f");
  drawStars(ctx, 10, "#402b17", 1, 2, 777);
}

async function renderSuperhero(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#141e30", "#243b55"], 45);
  drawActionLines(ctx, 256, 230, "rgba(248,7,89,0.55)", 10, 160, 245);
  drawFaceShape(ctx, face, "circle", 256, 225, 240, 240);
  drawFaceBorder(ctx, "circle", 256, 225, 240, 240, "#f80759", 6);
  drawText(ctx, "⚡", 256, 100, "46px sans-serif", "#ffd700", { shadow: true, shadowColor: "#ffd700", shadowBlur: 22 });
  drawText(ctx, "THE LEGEND", 256, 150, 'bold 40px "Anton", sans-serif', "#ffffff", { stroke: "#0b1220", strokeWidth: 6 });
  drawBanner(ctx, 36, 398, 440, 76, "rgba(10,14,28,0.85)", "", "", "");
  drawText(ctx, upper(name), 256, 426, TPL_TITLE_FONT, "#f80759", { shadow: true, shadowColor: "#f80759" });
  drawText(ctx, "SAVIOR OF THE GROUP", 256, 458, TPL_SUB_FONT, "#d0d4e0");
  drawBorder(ctx, "#f80759", 5, 12);
}

async function renderGta(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#ff7e5f", "#feb47b", "#ffd200"], 90);
  drawFaceShape(ctx, face, "rounded_rect", 256, 235, 240, 250);
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.restore();
  drawFaceBorder(ctx, "rounded_rect", 256, 235, 240, 250, "#1a1a1a", 6);
  drawText(ctx, "GRAND THEFT", 256, 85, 'bold 44px "Audiowide", sans-serif', "#1a1a1a", { stroke: "#ffffff", strokeWidth: 5 });
  drawText(ctx, upper(name), 256, 135, 'bold 30px "Audiowide", sans-serif', "#1a1a1a");
  drawBanner(ctx, 36, 396, 440, 80, "rgba(0,0,0,0.8)", "", "", "");
  drawText(ctx, "🐾 PAW PAW EDITION", 256, 430, 'bold 24px "Audiowide", sans-serif', "#ffd200", { shadow: true, shadowColor: "#ffd200" });
  drawText(ctx, "PRESS START TO CONTINUE", 256, 460, "15px sans-serif", "#e8e8e8");
  drawBorder(ctx, "#1a1a1a", 6, 12);
}

async function renderMovie(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#0a0a0f", "#1c1c28"], 135);
  const v = ctx.createRadialGradient(256, 256, 120, 256, 256, 360);
  v.addColorStop(0, "rgba(255,255,255,0)");
  v.addColorStop(1, "rgba(0,0,0,0.75)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, SIZE, SIZE);
  drawFaceShape(ctx, face, "circle", 256, 200, 260, 260);
  drawFaceBorder(ctx, "circle", 256, 200, 260, 260, "#ffd700", 4);
  drawText(ctx, "🎬", 256, 68, "44px sans-serif", "#ffd700", { shadow: true, shadowColor: "#ffd700" });
  drawText(ctx, "A PAW PAW PRODUCTION", 256, 116, "15px sans-serif", "#b8b8cc");
  drawText(ctx, "STARRING", 256, 360, "16px sans-serif", "#b8b8cc");
  drawText(ctx, upper(name), 256, 398, 'bold 46px "Anton", sans-serif', "#ffd700", { shadow: true, shadowColor: "#8a6d00" });
  drawText(ctx, "IN A STICKER NEAR YOU", 256, 438, "15px sans-serif", "#b8b8cc");
  drawBorder(ctx, "#ffd700", 3, 14);
}

async function renderNetflix(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#111111", "#2b2b2b"], 0);
  drawText(ctx, "N", 256, 70, 'bold 90px "BebasNeue-Regular", sans-serif', "#e50914", { shadow: true, shadowColor: "#e50914", shadowBlur: 24 });
  drawText(ctx, "NETFLIX ORIGINAL", 256, 118, "16px sans-serif", "#e50914");
  drawFaceShape(ctx, face, "rounded_rect", 256, 245, 250, 250);
  drawFaceBorder(ctx, "rounded_rect", 256, 245, 250, 250, "#e50914", 6);
  drawText(ctx, upper(name), 256, 415, 'bold 34px "BebasNeue-Regular", sans-serif', "#ffffff");
  drawText(ctx, "NOW STREAMING EVERYWHERE", 256, 450, "14px sans-serif", "#999999");
  drawBorder(ctx, "#e50914", 4, 12);
}

async function renderGaming(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#0f0c29", "#302b63", "#24243e"], 120);
  drawGrid(ctx, "rgba(255,255,255,0.06)", 40);
  drawFaceShape(ctx, face, "circle", 256, 220, 240, 240);
  drawFaceBorder(ctx, "circle", 256, 220, 240, 240, "#00ff88", 6);
  ctx.fillStyle = "#ff004d";
  roundedRectPath(ctx, 60, 50, 120, 40, 8);
  ctx.fill();
  drawText(ctx, "● LIVE", 120, 70, 'bold 20px "Baloo2-Regular", sans-serif', "#ffffff");
  drawText(ctx, upper(name), 256, 380, 'bold 36px "Audiowide", sans-serif', "#00ff88", { shadow: true, shadowColor: "#00ff88" });
  drawText(ctx, `👾 ${Math.floor(Math.random() * 9000 + 1000)} VIEWERS`, 256, 415, "16px sans-serif", "#a0a0c0");
  drawText(ctx, "GG WP 🏆", 256, 445, "16px sans-serif", "#00ff88");
  drawBorder(ctx, "#00ff88", 4, 12);
}

async function renderBreakingBad(ctx: Ctx, face: any, name: string) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, SIZE, SIZE);
  const el = upper(name).replace(/[^A-Z0-9]/g, "").substring(0, 4);
  const elName = el.length >= 2 ? el : "WALT";
  ctx.strokeStyle = "#1a472a";
  ctx.lineWidth = 6;
  ctx.strokeRect(28, 28, SIZE - 56, SIZE - 56);
  ctx.strokeStyle = "#1a472a";
  ctx.lineWidth = 2;
  ctx.strokeRect(40, 40, SIZE - 80, SIZE - 80);
  drawText(ctx, elName, 256, 80, 'bold 70px "Anton", sans-serif', "#1a472a");
  drawText(ctx, "C   H   E   M", 256, 118, 'bold 18px "Anton", sans-serif', "#1a472a");
  drawFaceShape(ctx, face, "square", 256, 250, 200, 200);
  drawFaceBorder(ctx, "square", 256, 250, 200, 200, "#1a472a", 5);
  drawText(ctx, "SAY MY NAME", 256, 380, 'bold 30px "Anton", sans-serif', "#1a472a");
  drawText(ctx, upper(name), 256, 420, 'bold 26px "Anton", sans-serif', "#b8860b");
  drawBorder(ctx, "#1a472a", 4, 18);
}

async function renderVintage(ctx: Ctx, face: any, name: string) {
  ctx.fillStyle = "#e8d9b0";
  ctx.fillRect(0, 0, SIZE, SIZE);
  drawFaceShape(ctx, face, "oval", 256, 240, 250, 300);
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = "rgba(139,101,45,0.35)";
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.restore();
  drawFaceBorder(ctx, "oval", 256, 240, 250, 300, "#8b652d", 6);
  ctx.strokeStyle = "#8b652d";
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, SIZE - 48, SIZE - 48);
  drawText(ctx, capFirst(name), 256, 430, 'italic 40px "GreatVibes", cursive', "#5a3d1a", { shadow: true, shadowColor: "rgba(90,61,26,0.5)" });
  drawText(ctx, "EST. 1999", 256, 462, "16px serif", "#5a3d1a");
  drawNoise(ctx, 18);
}

async function renderVaporwave(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#ff71ce", "#01cdfe", "#05ffa1"], 0);
  drawGrid(ctx, "rgba(255,255,255,0.35)", 40);
  ctx.fillStyle = "#00c8ff";
  ctx.fillRect(0, 380, SIZE, 132);
  ctx.save();
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.arc(256, 380, 40 + i * 28, Math.PI, 0);
    ctx.strokeStyle = i % 2 ? "#ff71ce" : "#01cdfe";
    ctx.lineWidth = 6;
    ctx.stroke();
  }
  ctx.restore();
  drawFaceShape(ctx, face, "circle", 256, 190, 180, 180);
  drawFaceBorder(ctx, "circle", 256, 190, 180, 180, "#ffffff", 5);
  drawText(ctx, upper(name), 256, 70, 'bold 40px "Bungee", sans-serif', "#ffffff", { stroke: "#ff71ce", strokeWidth: 4 });
  drawText(ctx, "A E S T H E T I C", 256, 118, 'bold 20px "Bungee", sans-serif', "#01cdfe", { stroke: "#ffffff", strokeWidth: 2 });
  drawText(ctx, "ミッドナイト", 256, 300, "20px sans-serif", "#ffffff", { shadow: true, shadowColor: "#ff71ce" });
}

async function renderRetroTv(ctx: Ctx, face: any, name: string) {
  ctx.fillStyle = "#3a3a3a";
  ctx.fillRect(0, 0, SIZE, SIZE);
  roundedRectPath(ctx, 36, 36, SIZE - 72, SIZE - 72, 40);
  ctx.fillStyle = "#222222";
  ctx.fill();
  roundedRectPath(ctx, 56, 56, SIZE - 112, SIZE - 112, 20);
  ctx.fillStyle = "#0b1020";
  ctx.fill();
  ctx.save();
  roundedRectPath(ctx, 56, 56, SIZE - 112, SIZE - 112, 20);
  ctx.clip();
  drawFaceShape(ctx, face, "circle", 256, 230, 260, 260);
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    ctx.moveTo(0, i * 60 + 20);
    ctx.lineTo(SIZE, i * 60 - 20);
    ctx.stroke();
  }
  ctx.restore();
  roundedRectPath(ctx, 56, 56, SIZE - 112, SIZE - 112, 20);
  ctx.strokeStyle = "#777777";
  ctx.lineWidth = 4;
  ctx.stroke();
  drawText(ctx, upper(name), 256, 60, 'bold 20px "Baloo2-Regular", sans-serif', "#ffffff");
  drawText(ctx, "CH 07", 256, 468, "14px monospace", "#999999");
  ctx.fillStyle = "#00ff88";
  ctx.beginPath();
  ctx.arc(430, 60, 10, 0, Math.PI * 2);
  ctx.fill();
}

async function renderPixel(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#2d0b3e", "#4a0e63"], 135);
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  const cs = 32;
  for (let y = 0; y < SIZE; y += cs * 2) {
    for (let x = 0; x < SIZE; x += cs * 2) {
      ctx.fillRect(x, y, cs, cs);
    }
  }
  for (let y = cs; y < SIZE; y += cs * 2) {
    for (let x = cs; x < SIZE; x += cs * 2) {
      ctx.fillRect(x, y, cs, cs);
    }
  }
  ctx.imageSmoothingEnabled = false;
  drawFaceShape(ctx, face, "pixel", 256, 235, 220, 220);
  ctx.imageSmoothingEnabled = true;
  drawFaceBorder(ctx, "pixel", 256, 235, 220, 220, "#ff2d95", 5);
  drawText(ctx, upper(name), 256, 80, 'bold 36px "PressStart2P", monospace', "#ff2d95", { shadow: true, shadowColor: "#ff2d95" });
  drawText(ctx, "1UP  ★  HI-SCORE", 256, 120, "14px monospace", "#ffffff");
  drawText(ctx, "COIN INSERT", 256, 440, "16px monospace", "#ffd700");
  drawBorder(ctx, "#ff2d95", 4, 14);
}

async function renderMatrix(ctx: Ctx, face: any, name: string) {
  ctx.fillStyle = "#050505";
  ctx.fillRect(0, 0, SIZE, SIZE);
  const cols = 20;
  const fw = SIZE / cols;
  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.font = "16px monospace";
  for (let c = 0; c < cols; c++) {
    for (let i = 0; i < 8; i++) {
      const y = Math.floor(Math.random() * SIZE);
      ctx.fillStyle = Math.random() > 0.5 ? "#00ff41" : "#0a7d2a";
      ctx.fillText(randomFrom(["0", "1", "ア", "カ", "ン"]), c * fw + 4, y);
    }
  }
  ctx.restore();
  drawFaceShape(ctx, face, "circle", 256, 220, 210, 210);
  drawFaceBorder(ctx, "circle", 256, 220, 210, 210, "#00ff41", 4);
  drawText(ctx, upper(name), 256, 370, 'bold 30px "Audiowide", sans-serif', "#00ff41", { shadow: true, shadowColor: "#00ff41" });
  drawText(ctx, "WAKE UP, NEO...", 256, 410, "16px monospace", "#00ff41");
  drawText(ctx, "FOLLOW THE WHITE RABBIT", 256, 445, "13px monospace", "#0a7d2a");
  drawBorder(ctx, "#00ff41", 3, 12);
}

async function renderComic(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#ffd23f", "#ffb300"], 45);
  drawActionLines(ctx, 256, 230, "rgba(0,0,0,0.35)", 12, 155, 245);
  drawFaceShape(ctx, face, "circle", 256, 225, 240, 240);
  drawFaceBorder(ctx, "circle", 256, 225, 240, 240, "#1a1a1a", 7);
  drawText(ctx, "POW!", 256, 100, 'bold 58px "Bangers", cursive', "#e63946", { stroke: "#ffffff", strokeWidth: 5, shadow: true, shadowColor: "#e63946" });
  drawText(ctx, "BAM!", 420, 90, 'bold 34px "Bangers", cursive', "#1a1a1a", { stroke: "#ffffff", strokeWidth: 3, shadow: true, shadowColor: "#1a1a1a" });
  drawText(ctx, upper(name), 256, 400, 'bold 36px "Bangers", cursive', "#1a1a1a", { stroke: "#ffffff", strokeWidth: 4 });
  drawText(ctx, "KABOOM EDITION", 256, 438, "18px sans-serif", "#1a1a1a");
  ctx.save();
  ctx.globalAlpha = 0.15;
  for (let y = 0; y < SIZE; y += 8) {
    for (let x = ((y / 8) % 2) * 8; x < SIZE; x += 16) {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
    }
  }
  ctx.restore();
  drawBorder(ctx, "#1a1a1a", 6, 10);
}

async function renderNeon(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#1a1a2e", "#16213e"], 0);
  drawFaceShape(ctx, face, "circle", 256, 220, 230, 230);
  drawFaceBorder(ctx, "circle", 256, 220, 230, 230, "#ff2d95", 5);
  drawText(ctx, "OPEN", 256, 90, 'bold 36px "Baloo2-Regular", sans-serif', "#ff2d95", { shadow: true, shadowColor: "#ff2d95", shadowBlur: 30 });
  drawText(ctx, "24/7", 256, 120, "18px sans-serif", "#ff2d95", { shadow: true, shadowColor: "#ff2d95", shadowBlur: 18 });
  drawText(ctx, upper(name), 256, 385, 'bold 40px "Baloo2-Regular", sans-serif', "#01cdfe", { shadow: true, shadowColor: "#01cdfe", shadowBlur: 28 });
  drawText(ctx, "NEON CITY STREET", 256, 420, "15px sans-serif", "#01cdfe", { shadow: true, shadowColor: "#01cdfe" });
  ctx.strokeStyle = "#ff2d95";
  ctx.lineWidth = 4;
  ctx.shadowColor = "#ff2d95";
  ctx.shadowBlur = 16;
  ctx.strokeRect(40, 440, SIZE - 80, 36);
  ctx.shadowBlur = 0;
  drawText(ctx, "WELCOME", 256, 458, 'bold 18px "Baloo2-Regular", sans-serif', "#ffffff");
  drawBorder(ctx, "#01cdfe", 3, 14);
}

async function renderGalaxy(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#0b032d", "#3b185f", "#7b2d8b"], 135);
  drawStars(ctx, 90, "#ffffff", 1, 2.5, 42);
  drawStars(ctx, 40, "#ffd700", 1, 2, 99);
  drawFaceShape(ctx, face, "circle", 256, 220, 210, 210);
  drawFaceBorder(ctx, "circle", 256, 220, 210, 210, "#9d4edd", 5);
  ctx.strokeStyle = "rgba(157,78,221,0.5)";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(256, 220, 130, 0, Math.PI * 2);
  ctx.stroke();
  drawText(ctx, "✨", 256, 78, "40px sans-serif", "#ffd700", { shadow: true, shadowColor: "#ffd700" });
  drawText(ctx, upper(name), 256, 118, 'bold 38px "Anton", sans-serif', "#ffffff", { shadow: true, shadowColor: "#9d4edd" });
  drawText(ctx, "CREW MEMBER OF MILKY WAY", 256, 405, "15px sans-serif", "#c9b6e4");
  drawText(ctx, "⭐ RANK: LEGEND", 256, 438, "16px sans-serif", "#ffd700");
  drawBorder(ctx, "#9d4edd", 4, 14);
}

async function renderMagazine(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#ffffff", "#f0e6ff"], 0);
  drawText(ctx, "P A W   P A W", 256, 62, 'bold 40px "BebasNeue-Regular", sans-serif', "#1a1a1a");
  ctx.strokeStyle = "#1a1a1a";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(60, 90);
  ctx.lineTo(SIZE - 60, 90);
  ctx.stroke();
  drawFaceShape(ctx, face, "circle", 256, 230, 230, 230);
  drawFaceBorder(ctx, "circle", 256, 230, 230, 230, "#1a1a1a", 4);
  drawText(ctx, upper(name), 256, 385, 'italic 42px "GreatVibes", cursive', "#6a1b9a");
  drawText(ctx, "STAR OF THE GROUP", 256, 420, 'bold 22px "BebasNeue-Regular", sans-serif', "#e91e63");
  drawText(ctx, "EXCLUSIVE INTERVIEW ON PAGE 7", 256, 452, "13px sans-serif", "#555555");
  drawBorder(ctx, "#6a1b9a", 4, 12);
}

async function renderGold(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#b8860b", "#ffd700", "#8b6508"], 135);
  drawStars(ctx, 30, "rgba(255,255,255,0.5)", 1, 2, 5);
  drawFaceShape(ctx, face, "diamond", 256, 225, 230, 230);
  drawFaceBorder(ctx, "diamond", 256, 225, 230, 230, "#fff7d0", 6);
  drawText(ctx, "💎", 256, 90, "42px sans-serif", "#ffffff", { shadow: true, shadowColor: "#ffffff" });
  drawText(ctx, "PREMIUM", 256, 135, 'bold 40px "CinzelDecorative-Bold", serif', "#ffffff", { stroke: "#8b6508", strokeWidth: 4 });
  drawBanner(ctx, 36, 400, 440, 74, "rgba(40,24,0,0.7)", "", "", "");
  drawText(ctx, upper(name), 256, 430, 'bold 30px "CinzelDecorative-Bold", serif', "#ffd700", { shadow: true, shadowColor: "#ffd700" });
  drawText(ctx, "GOLD MEMBER SINCE 2026", 256, 462, "14px sans-serif", "#ffe9a8");
  drawBorder(ctx, "#fff7d0", 5, 14);
}

async function renderRoyal(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#2b0a3d", "#5b1a8a"], 45);
  drawText(ctx, "👑", 256, 72, "44px sans-serif", "#ffd700", { shadow: true, shadowColor: "#ffd700", shadowBlur: 20 });
  drawFaceShape(ctx, face, "oval", 256, 235, 230, 270);
  ctx.strokeStyle = "#ffd700";
  ctx.lineWidth = 6;
  ctx.shadowColor = "#ffd700";
  ctx.shadowBlur = 20;
  ctx.strokeRect(113, 95, 286, 286);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#ffd700";
  ctx.lineWidth = 2;
  ctx.strokeRect(121, 103, 270, 270);
  drawFaceBorder(ctx, "oval", 256, 235, 230, 270, "#ffd700", 4);
  drawText(ctx, "HIS/HER MAJESTY", 256, 410, 'bold 24px "CinzelDecorative-Bold", serif', "#ffd700", { shadow: true, shadowColor: "#ffd700" });
  drawText(ctx, capFirst(name), 256, 448, 'italic 34px "GreatVibes", cursive', "#ffffff");
  drawBorder(ctx, "#ffd700", 5, 12);
}

async function renderClown(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#e63946", "#ff6b35", "#ffd700"], 90);
  ctx.save();
  ctx.globalAlpha = 0.25;
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    ctx.arc(Math.random() * SIZE, Math.random() * SIZE, 20 + Math.random() * 30, 0, Math.PI * 2);
    ctx.strokeStyle = Math.random() > 0.5 ? "#ffffff" : "#ffd700";
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.restore();
  drawFaceShape(ctx, face, "circle", 256, 225, 240, 240);
  drawFaceBorder(ctx, "circle", 256, 225, 240, 240, "#ffffff", 8);
  ctx.fillStyle = "#e63946";
  ctx.beginPath();
  ctx.arc(256, 330, 34, 0, Math.PI);
  ctx.fill();
  drawText(ctx, "🤡", 256, 82, "44px sans-serif", "#ffffff", { shadow: true, shadowColor: "#e63946" });
  drawText(ctx, "FULL CLOWN MODE", 256, 135, 'bold 38px "Bangers", cursive', "#ffffff", { stroke: "#8a0f1f", strokeWidth: 5 });
  drawBanner(ctx, 36, 400, 440, 72, "rgba(0,0,0,0.75)", "", "", "");
  drawText(ctx, upper(name), 256, 430, TPL_TITLE_FONT, "#ffd700", { shadow: true, shadowColor: "#ffd700" });
  drawText(ctx, "HONK HONK 🤡", 256, 462, "15px sans-serif", "#ffffff");
  drawBorder(ctx, "#ffffff", 5, 12);
}

async function renderThisIsFine(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#1a0f0a", "#4a2a10", "#8a4a10"], 0);
  ctx.save();
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < 30; i++) {
    const x = Math.random() * SIZE;
    const y = 380 + Math.random() * 120;
    const h = 20 + Math.random() * 40;
    ctx.fillStyle = randomFrom(["#ff6b35", "#ffd700", "#ff4500"]);
    ctx.fillRect(x, y - h, 4, h);
  }
  ctx.restore();
  drawFaceShape(ctx, face, "rounded_rect", 256, 225, 240, 240);
  drawFaceBorder(ctx, "rounded_rect", 256, 225, 240, 240, "#ff6b35", 6);
  drawText(ctx, "THIS IS FINE", 256, 100, 'bold 40px "Baloo2-Regular", sans-serif', "#ffd700", { shadow: true, shadowColor: "#ff4500", shadowBlur: 24 });
  drawText(ctx, "🔥🔥🔥", 256, 140, "30px sans-serif", "#ff6b35");
  drawBanner(ctx, 36, 400, 440, 72, "rgba(10,6,2,0.85)", "", "", "");
  drawText(ctx, upper(name), 256, 430, TPL_TITLE_FONT, "#ff6b35", { shadow: true, shadowColor: "#ff4500" });
  drawText(ctx, "EVERYTHING IS UNDER CONTROL", 256, 462, "15px sans-serif", "#e0a070");
  drawBorder(ctx, "#ff6b35", 4, 14);
}

async function renderDistracted(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#141e30", "#243b55"], 90);
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fillRect(0, 0, 256, SIZE);
  drawFaceShape(ctx, face, "circle", 128, 220, 170, 170);
  drawFaceBorder(ctx, "circle", 128, 220, 170, 170, "#ffd700", 5);
  drawFaceShape(ctx, face, "circle", 384, 220, 170, 170);
  drawFaceBorder(ctx, "circle", 384, 220, 170, 170, "#00f2fe", 5);
  drawText(ctx, "OLD ME", 128, 360, 'bold 22px "Baloo2-Regular", sans-serif', "#ffd700");
  drawText(ctx, upper(name), 384, 360, 'bold 22px "Baloo2-Regular", sans-serif', "#00f2fe");
  ctx.fillStyle = "#e63946";
  ctx.beginPath();
  ctx.moveTo(256, 240);
  ctx.lineTo(296, 228);
  ctx.lineTo(296, 252);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#e63946";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(296, 240);
  ctx.lineTo(330, 240);
  ctx.stroke();
  drawText(ctx, "TRANSFORMATION", 256, 70, 'bold 34px "Anton", sans-serif', "#ffffff", { stroke: "#0b1220", strokeWidth: 5 });
  drawText(ctx, "same person, different era", 256, 110, "15px sans-serif", "#a0a8c0");
  drawBorder(ctx, "#e63946", 4, 14);
}

async function renderPanik(ctx: Ctx, face: any, name: string) {
  const third = SIZE / 3;
  drawGradientBg(ctx, ["#1a1a2e", "#16213e"], 0);
  drawFaceShape(ctx, face, "circle", third / 2, 210, 150, 150);
  drawFaceBorder(ctx, "circle", third / 2, 210, 150, 150, "#e63946", 4);
  drawFaceShape(ctx, face, "circle", SIZE / 2, 210, 150, 150);
  drawFaceBorder(ctx, "circle", SIZE / 2, 210, 150, 150, "#00ff88", 4);
  drawFaceShape(ctx, face, "circle", SIZE - third / 2, 210, 150, 150);
  drawFaceBorder(ctx, "circle", SIZE - third / 2, 210, 150, 150, "#e63946", 4);
  drawText(ctx, "KALM", third / 2, 330, 'bold 22px "Baloo2-Regular", sans-serif', "#00ff88");
  drawText(ctx, "KALM", SIZE / 2, 330, 'bold 22px "Baloo2-Regular", sans-serif', "#00ff88");
  drawText(ctx, "PANIK", SIZE - third / 2, 330, 'bold 22px "Baloo2-Regular", sans-serif', "#e63946");
  drawText(ctx, upper(name), 256, 60, 'bold 34px "Anton", sans-serif', "#ffffff", { stroke: "#0b1220", strokeWidth: 5 });
  drawText(ctx, "the group chat in 3 messages", 256, 100, "15px sans-serif", "#a0a8c0");
  drawText(ctx, "PANIK", SIZE - third / 2, 420, 'bold 20px "Bangers", cursive', "#e63946");
  drawText(ctx, "KALM", SIZE / 2, 420, 'bold 20px "Bangers", cursive', "#00ff88");
  drawBorder(ctx, "#e63946", 4, 14);
}

async function renderBrain(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#0f0c29", "#302b63", "#24243e"], 135);
  const tiers = [
    { label: "BASIC", y: 300, s: 70 },
    { label: "THINKING", y: 220, s: 90 },
    { label: "BIG BRAIN", y: 140, s: 110 },
    { label: "COSMIC", y: 62, s: 60 },
  ];
  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    drawFaceShape(ctx, face, "circle", 256, t.y, t.s * 2, t.s * 2);
    drawFaceBorder(ctx, "circle", 256, t.y, t.s * 2, t.s * 2, i === 0 ? "#00ff88" : i === 1 ? "#01cdfe" : i === 2 ? "#ffd700" : "#ff2d95", 4);
    if (i < 3) {
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(0, t.y + t.s + 8, SIZE, 44);
      drawText(ctx, t.label, 256, t.y + t.s + 30, 'bold 20px "Baloo2-Regular", sans-serif', i === 0 ? "#00ff88" : i === 1 ? "#01cdfe" : "#ffd700");
    } else {
      drawText(ctx, t.label, 256, t.y, 'bold 18px "Baloo2-Regular", sans-serif', "#ff2d95");
    }
  }
  drawText(ctx, upper(name), 256, 455, 'bold 26px "Audiowide", sans-serif', "#ffffff", { shadow: true, shadowColor: "#00ff88" });
  drawText(ctx, "🧠 200 IQ", 256, 40, "16px sans-serif", "#00ff88");
  drawBorder(ctx, "#00ff88", 4, 14);
}

async function renderSus(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#0a0a1a", "#1a1a3a"], 0);
  drawStars(ctx, 30, "#ffffff", 1, 2, 31337);
  ctx.fillStyle = "#ff2d4a";
  ctx.beginPath();
  ctx.arc(256, 200, 110, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(256, 200, 100, 0, Math.PI * 2);
  ctx.clip();
  drawFaceShape(ctx, face, "circle", 256, 200, 200, 200);
  ctx.restore();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(215, 175, 16, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(297, 175, 16, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1a1a1a";
  ctx.beginPath();
  ctx.ellipse(215, 175, 8, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(297, 175, 8, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  drawFaceBorder(ctx, "circle", 256, 200, 220, 220, "#ff2d4a", 5);
  drawText(ctx, "AMONG US", 256, 70, 'bold 36px "Baloo2-Regular", sans-serif', "#ffffff", { stroke: "#ff2d4a", strokeWidth: 4 });
  drawText(ctx, "SUS", 256, 350, 'bold 40px "Bangers", cursive', "#ff2d4a", { shadow: true, shadowColor: "#ff2d4a" });
  drawText(ctx, upper(name) + " VENTED", 256, 395, 'bold 24px "Baloo2-Regular", sans-serif', "#ffffff");
  drawText(ctx, "was not the impostor", 256, 425, "14px sans-serif", "#8888aa");
  drawBorder(ctx, "#ff2d4a", 4, 14);
}

async function renderAlbum(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#1c0a2e", "#3a115e", "#7b2d8b"], 45);
  ctx.strokeStyle = "rgba(255,255,255,0.15)";
  ctx.lineWidth = 8;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(256, 256, 60 + i * 34, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawFaceShape(ctx, face, "circle", 256, 200, 190, 190);
  drawFaceBorder(ctx, "circle", 256, 200, 190, 190, "#ffffff", 4);
  drawText(ctx, "▶  NOW PLAYING", 256, 78, "16px sans-serif", "#c9a8e8");
  drawText(ctx, capFirst(name), 256, 128, 'italic 44px "GreatVibes", cursive', "#ffffff", { shadow: true, shadowColor: "#9d4edd" });
  drawText(ctx, `"DROP THE BASS"`, 256, 400, "18px sans-serif", "#ff2d95");
  drawText(ctx, "TRACK 01 — GROUP ANTHEM", 256, 432, "14px sans-serif", "#c9a8e8");
  ctx.fillStyle = "#ff2d95";
  roundedRectPath(ctx, 226, 360, 60, 10, 5);
  ctx.fill();
  drawBorder(ctx, "#ff2d95", 4, 14);
}

async function renderCyberpunk(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#0d0221", "#3100a3"], 135);
  drawGrid(ctx, "rgba(0,255,255,0.12)", 32);
  ctx.fillStyle = "#01cdfe";
  ctx.beginPath();
  ctx.moveTo(0, 430);
  ctx.lineTo(SIZE, 470);
  ctx.lineTo(SIZE, 512);
  ctx.lineTo(0, 512);
  ctx.fill();
  drawFaceShape(ctx, face, "circle", 256, 215, 220, 220);
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.globalCompositeOperation = "overlay";
  drawGradientBg(ctx, ["#ff2d95", "#01cdfe"], 0);
  ctx.restore();
  drawFaceBorder(ctx, "circle", 256, 215, 220, 220, "#ff2d95", 6);
  drawText(ctx, upper(name), 256, 68, 'bold 38px "Audiowide", sans-serif', "#01cdfe", { stroke: "#0d0221", strokeWidth: 4, shadow: true, shadowColor: "#01cdfe" });
  drawText(ctx, "CYBERPUNK 2077", 256, 108, 'bold 22px "Audiowide", sans-serif', "#ff2d95", { shadow: true, shadowColor: "#ff2d95" });
  drawText(ctx, "⭐ NETRUNNER", 256, 380, "16px sans-serif", "#ffffff");
  drawText(ctx, "CITY OF DREAMS — LEVEL 50", 256, 410, "14px sans-serif", "#01cdfe");
  drawBorder(ctx, "#ff2d95", 4, 12);
}

async function renderFire(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#2b0000", "#660000", "#b30000"], 0);
  ctx.save();
  for (let i = 0; i < 40; i++) {
    const x = Math.random() * SIZE;
    const base = SIZE - 20;
    const h = 30 + Math.random() * 120;
    const w = 8 + Math.random() * 16;
    ctx.fillStyle = randomFrom(["#ff4500", "#ff8c00", "#ffd700", "#ff0000"]);
    ctx.beginPath();
    ctx.moveTo(x - w / 2, base);
    ctx.quadraticCurveTo(x - w / 4, base - h / 2, x, base - h);
    ctx.quadraticCurveTo(x + w / 4, base - h / 2, x + w / 2, base);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  drawFaceShape(ctx, face, "circle", 256, 200, 200, 200);
  drawFaceBorder(ctx, "circle", 256, 200, 200, 200, "#ffd700", 6);
  drawText(ctx, "🔥", 256, 74, "44px sans-serif", "#ffd700", { shadow: true, shadowColor: "#ff4500", shadowBlur: 25 });
  drawText(ctx, "ON FIRE", 256, 122, 'bold 44px "Anton", sans-serif', "#ffd700", { stroke: "#660000", strokeWidth: 6, shadow: true, shadowColor: "#ff4500" });
  drawText(ctx, upper(name), 256, 400, 'bold 32px "Baloo2-Regular", sans-serif', "#ffffff", { shadow: true, shadowColor: "#ff8c00" });
  drawText(ctx, "TOO HOT TO HANDLE", 256, 432, "16px sans-serif", "#ffd700");
  drawBorder(ctx, "#ff4500", 5, 12);
}

async function renderIce(ctx: Ctx, face: any, name: string) {
  drawGradientBg(ctx, ["#0b2a4a", "#1c5a8a", "#2e8bc0"], 0);
  ctx.save();
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < 25; i++) {
    const x = Math.random() * SIZE;
    const y = Math.random() * 200;
    const s = 6 + Math.random() * 14;
    ctx.fillStyle = randomFrom(["#ffffff", "#bfe9ff", "#e0f7ff"]);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + s / 2, y + s);
    ctx.lineTo(x, y + s * 1.5);
    ctx.lineTo(x - s / 2, y + s);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  drawFaceShape(ctx, face, "circle", 256, 215, 220, 220);
  drawFaceBorder(ctx, "circle", 256, 215, 220, 220, "#bfe9ff", 6);
  drawText(ctx, "❄️", 256, 76, "44px sans-serif", "#bfe9ff", { shadow: true, shadowColor: "#bfe9ff" });
  drawText(ctx, "FROZEN", 256, 124, 'bold 44px "Anton", sans-serif', "#ffffff", { stroke: "#0b2a4a", strokeWidth: 6, shadow: true, shadowColor: "#2e8bc0" });
  drawText(ctx, upper(name), 256, 395, 'bold 32px "Baloo2-Regular", sans-serif', "#bfe9ff", { shadow: true, shadowColor: "#2e8bc0" });
  drawText(ctx, "COLD AS ICE", 256, 430, "16px sans-serif", "#e0f7ff");
  drawBorder(ctx, "#bfe9ff", 5, 12);
}

const TEMPLATES: FaceSwapTemplate[] = [
  { id: "gigachad", name: "Gigachad", category: "funny", description: "Sigma male energy 🗿", render: renderGigachad },
  { id: "clown", name: "Clown", category: "funny", description: "Full clown mode 🤡", render: renderClown },
  { id: "this_is_fine", name: "This Is Fine", category: "funny", description: "Burning but calm 🔥", render: renderThisIsFine },
  { id: "distracted", name: "Distracted", category: "funny", description: "Split personality", render: renderDistracted },
  { id: "panik", name: "Panik Kalm", category: "funny", description: "3 panels of chaos", render: renderPanik },
  { id: "brain", name: "Expanding Brain", category: "funny", description: "Big brain energy 🧠", render: renderBrain },
  { id: "sus", name: "Among Us", category: "funny", description: "SUS impostor 🔴", render: renderSus },
  { id: "wanted", name: "Wanted", category: "cool", description: "Wanted dead or alive", render: renderWanted },
  { id: "superhero", name: "Superhero", category: "cool", description: "Savior of the group ⚡", render: renderSuperhero },
  { id: "gta", name: "GTA", category: "cool", description: "Grand Theft Auto style", render: renderGta },
  { id: "movie", name: "Movie Poster", category: "cool", description: "Blockbuster starring you", render: renderMovie },
  { id: "netflix", name: "Netflix", category: "cool", description: "Netflix original 🎬", render: renderNetflix },
  { id: "gaming", name: "Gaming Live", category: "cool", description: "Streamer live overlay 🎮", render: renderGaming },
  { id: "breaking_bad", name: "Breaking Bad", category: "cool", description: "Say my name 🧪", render: renderBreakingBad },
  { id: "vintage", name: "Vintage", category: "retro", description: "Old photo, sepia mood", render: renderVintage },
  { id: "vaporwave", name: "Vaporwave", category: "retro", description: "Aesthetic retro 🌴", render: renderVaporwave },
  { id: "retro_tv", name: "Retro TV", category: "retro", description: "Old CRT television", render: renderRetroTv },
  { id: "pixel", name: "Pixel Art", category: "retro", description: "8-bit game style 🕹️", render: renderPixel },
  { id: "matrix", name: "Matrix", category: "retro", description: "Wake up Neo 💊", render: renderMatrix },
  { id: "comic", name: "Comic Book", category: "artistic", description: "POW! BAM! edition", render: renderComic },
  { id: "neon", name: "Neon Sign", category: "artistic", description: "Neon city glow", render: renderNeon },
  { id: "galaxy", name: "Galaxy", category: "artistic", description: "Cosmic legend ✨", render: renderGalaxy },
  { id: "album", name: "Album Cover", category: "artistic", description: "Now playing 🎵", render: renderAlbum },
  { id: "cyberpunk", name: "Cyberpunk", category: "artistic", description: "Night city netrunner", render: renderCyberpunk },
  { id: "magazine", name: "Magazine", category: "status", description: "Cover star edition", render: renderMagazine },
  { id: "gold", name: "Gold", category: "status", description: "Premium luxury 💎", render: renderGold },
  { id: "royal", name: "Royal", category: "status", description: "His/her majesty 👑", render: renderRoyal },
  { id: "fire", name: "Fire", category: "artistic", description: "Burning hot 🔥", render: renderFire },
  { id: "ice", name: "Ice", category: "artistic", description: "Cold as ice ❄️", render: renderIce },
];

const TEMPLATE_MAP = new Map(TEMPLATES.map((t) => [t.id, t]));

export function getTemplateIds(): string[] {
  return TEMPLATES.map((t) => t.id);
}

export function getRandomTemplateId(): string {
  return randomFrom(TEMPLATES).id;
}

export function getTemplateInfo(id: string): FaceSwapTemplate | undefined {
  return TEMPLATE_MAP.get(id);
}

export function getTemplateListText(): string {
  const cats: Record<string, string> = {};
  for (const t of TEMPLATES) {
    if (!cats[t.category]) cats[t.category] = "";
    cats[t.category] += `• ${t.id} — ${t.name} (${t.description})\n`;
  }
  return (
    `🎭 FACESWAP TEMPLATES (${TEMPLATES.length})\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `🎲 Random: /faceswap\n` +
    `🎯 Pick: /faceswap <name>\n\n` +
    `😹 FUNNY\n${cats["funny"]}\n` +
    `😎 COOL\n${cats["cool"]}\n` +
    `📼 RETRO\n${cats["retro"]}\n` +
    `🎨 ARTISTIC\n${cats["artistic"]}\n` +
    `👑 STATUS\n${cats["status"]}`
  );
}

export async function renderFaceSwap(templateId: string, faceImageBuffer: Buffer, userName: string): Promise<Buffer> {
  const template = TEMPLATE_MAP.get(templateId) || TEMPLATES[0];
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.textBaseline = "middle";
  const faceImg = await loadImage(faceImageBuffer);
  await template.render(ctx, faceImg, userName);
  return canvas.toBuffer("image/png");
}
