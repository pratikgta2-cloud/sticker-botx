import sharp from "sharp";
import { loadAllFonts } from "../utils/font-loader.js";
import { analyzeTextForSticker, StickerDesign } from "./sticker-ai.js";

let createCanvas: any;
try {
  const canvas = await import("canvas");
  createCanvas = canvas.createCanvas;
} catch {
  createCanvas = () => { throw new Error("canvas module not available"); };
}

loadAllFonts().catch(() => {});

// ─── 190+ Font Families (auto-loaded from assets/fonts/) ───
export const FONT_FAMILIES = [
  "Anton", "BebasNeue", "Bangers", "BlackOpsOne", "Creepster", "Lobster",
  "PermanentMarker-Regular", "PressStart2P", "Righteous", "Russo",
  "RubikMonoOne", "Sigmar", "Staatliches-Regular", "Shrikhand",
  "LuckiestGuy-Regular", "Modak", "PatuaOne", "PassionOne",
  "Pacifico", "AlfaSlabOne-Regular", "AbrilFatface", "Bungee",
  "FjallaOne", "Oswald-Regular", "Poppins-Bold", "FredokaOne-Regular",
  "LilitaOne", "BubblegumSans", "ConcertOne", "Lemon",
  "Jost-Regular", "SuezOne", "Baumans", "Acme", "Boogaloo",
  "RacingSansOne", "Audiowide", "Monoton",
  "Fascinate", "Knewave", "Comfortaa-Regular", "Coda", "Baloo2-Regular",
  "PlayfairDisplay-Regular", "Courgette", "BungeeShade",
  "Caveat", "Orbitron", "RubikGlitch", "Silkscreen",
  "Bungee-Inline", "Rowdies", "Rubik-Puddles", "Rubik-Wet-Paint",
  "Nabla", "Tourney", "SedgwickAveDisplay", "RubikBurned",
  "AmaticSC-Bold", "BlackAndWhitePicture", "ChakraPetch-Bold", "FasterOne",
  "FascinateInline", "GreatVibes", "Sacramento", "BungeeHairline",
  "Caprasimo", "CaveatBrush", "Frijole", "Flavors", "Kalam-Bold",
  "Metamorphous", "Michroma", "MysteryQuest", "Nosifer", "PirataOne",
  "Plaster", "RubikDoodleShadow", "RubikIso", "RubikLines",
  "RubikMarkerHatch", "RubikMaze", "RubikMicrobe", "RubikPixels",
  "RubikGlitchPop", "RubikScribble", "RubikStorm", "RubikVinyl",
  "RugeBoogie", "Sail", "Sancreek", "Shojumaru", "Slackey",
  "Smokum", "SpicyRice", "SquadaOne", "UnifrakturMaguntia",
  "VampiroOne", "VastShadow", "Wallpoet", "Yesteryear", "BungeeSpice",
  "TitanOne", "RampartOne", "Cinzel-Bold", "Rubik-Bold", "Fredoka-Bold",
  "Syne-Bold", "Comfortaa-Bold", "AlfaSlabOne",
  // 100+ Newly Added God-Level Fonts
  "Aladin", "AlexBrush", "Allura", "AlmendraDisplay", "ArchitectsDaughter",
  "Asset", "Astloch-Bold", "Barrio", "BigelowRules", "Boldonse", "Bonbon",
  "BungeeOutline", "Butcherman", "CabinSketch-Bold", "CaesarDressing", "CevicheOne",
  "Chango", "Chicle", "Chonburi", "CinzelDecorative-Bold", "ClickerScript",
  "Codystar", "Coiny", "Combo", "ContrailOne", "Cookie", "CoveredByYourGrace",
  "DeliusUnicase-Bold", "Diplomata", "DiplomataSC", "Eater", "EmblemaOne",
  "EricaOne", "Ewert", "FreckleFace", "FugazOne", "Gaegu-Bold", "Geostar",
  "GeostarFill", "GermaniaOne", "GlassAntiqua", "Glegoo-Bold", "GochiHand",
  "Gorditas-Bold", "Graduate", "GrandHotel", "Griffy", "Gruppo", "Gugi",
  "Handlee", "HennyPenny", "HerrVonMuellerhoff", "HiMelody", "Iceberg",
  "JacquesFrancoisShadow", "JotiOne", "Jua", "Julee", "Junge", "Kavoon",
  "KeaniaOne", "KellySlab", "Kenia", "KirangHaerang", "Kranky", "KumarOne",
  "KumarOneOutline", "Lalezar", "Lancelot", "LavishlyYours", "LeckerliOne",
  "LifeSavers-Bold", "Limelight", "LondrinaOutline", "LondrinaShadow",
  "LondrinaSketch", "LoveYaLikeASister", "LoversQuarrel", "MaShanZheng",
  "Macondo", "MacondoSwashCaps", "Milonga", "Mogra", "NewRocker", "TradeWinds"
];

// ─── Color Palettes ───
const VIBRANT_COLORS = [
  "#FF6B6B", "#FF8E53", "#FFCD56", "#4BC0C0", "#36A2EB",
  "#9966FF", "#FF6384", "#FF9F40", "#4DC9F6",
  "#F67019", "#F53794", "#ACC236", "#166A8F", "#00A950",
  "#8549BA", "#FF4444", "#00C851", "#33B5E5",
  "#AA66CC", "#FFBB33", "#FF3D00", "#00E5FF", "#76FF03",
  "#FF1744", "#D500F9", "#651FFF", "#00E676", "#FFD600",
  "#FF9100", "#00B0FF", "#69F0AE", "#FF80AB", "#B388FF",
  "#E91E63", "#9C27B0", "#673AB7", "#3F51B5", "#2196F3",
  "#00BCD4", "#009688", "#4CAF50", "#8BC34A", "#CDDC39",
  "#FFC107", "#FF9800", "#FF5722",
];

const GRADIENT_PAIRS: [string, string][] = [
  ["#FF6B6B", "#FF8E53"], ["#667EEA", "#764BA2"], ["#F093FB", "#F5576C"],
  ["#4FACFE", "#00F2FE"], ["#43E97B", "#38F9D7"], ["#FA709A", "#FEE140"],
  ["#A18CD1", "#FBC2EB"], ["#FF0844", "#FFB199"], ["#96FBC4", "#F9F586"],
  ["#FCCB90", "#D57EEB"], ["#E0C3FC", "#8EC5FC"], ["#F5AF19", "#F12711"],
  ["#c471f5", "#fa71cd"], ["#48c6ef", "#6f86d6"], ["#ff0080", "#ff8c00"],
  ["#00d2ff", "#3a7bd5"], ["#f857a6", "#ff5858"], ["#a8ff78", "#78ffd6"],
  ["#ee0979", "#ff6a00"], ["#FC5C7D", "#6A82FB"], ["#11998e", "#38ef7d"],
  ["#fc4a1a", "#f7b733"], ["#834d9b", "#d04ed6"], ["#8E2DE2", "#4A00E0"],
  ["#f953c6", "#b91d73"], ["#00c6ff", "#0072ff"], ["#C6FFDD", "#FBD786"],
  ["#E55D87", "#5FC3E4"], ["#200122", "#6f0000"], ["#A770EF", "#CF8BF3"],
];

const GRADIENT_TRIPLES: [string, string, string][] = [
  ["#FF6B6B", "#FFCD56", "#4BC0C0"],
  ["#667EEA", "#F093FB", "#FF6384"],
  ["#43E97B", "#4FACFE", "#764BA2"],
  ["#FF0844", "#FA709A", "#FEE140"],
  ["#fc4a1a", "#f7b733", "#38ef7d"],
  ["#E55D87", "#5FC3E4", "#C6FFDD"],
  ["#8E2DE2", "#4A00E0", "#00d2ff"],
  ["#f953c6", "#b91d73", "#FF6B6B"],
  ["#FF9100", "#FF3D00", "#FF1744"],
  ["#00E5FF", "#00B0FF", "#651FFF"],
];

const RAINBOW_STOPS = [
  { pos: 0, color: "#FF0000" }, { pos: 0.16, color: "#FF8800" },
  { pos: 0.33, color: "#FFFF00" }, { pos: 0.5, color: "#00CC00" },
  { pos: 0.66, color: "#0088FF" }, { pos: 0.83, color: "#4400FF" },
  { pos: 1, color: "#AA00FF" },
];

const PASTEL_COLORS = [
  "#FFB3BA", "#FFDFBA", "#FFFFBA", "#BAFFC9", "#BAE1FF",
  "#E8BAFF", "#FFB3E6", "#B3FFE0", "#B3D9FF", "#FFE0B3",
];

// ─── Helpers ───
function random<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}
function randomBetween(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? { r: parseInt(result[1], 16), g: parseInt(result[2], 16), b: parseInt(result[3], 16) }
    : { r: 255, g: 255, b: 255 };
}
function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}
function lerpColor(color1: string, color2: string, t: number): string {
  const c1 = hexToRgb(color1); const c2 = hexToRgb(color2);
  return rgbToHex(c1.r + (c2.r - c1.r) * t, c1.g + (c2.g - c1.g) * t, c1.b + (c2.b - c1.b) * t);
}
function darkenColor(hex: string, amount: number): string {
  const c = hexToRgb(hex);
  return rgbToHex(c.r * (1 - amount), c.g * (1 - amount), c.b * (1 - amount));
}
function lightenColor(hex: string, amount: number): string {
  const c = hexToRgb(hex);
  return rgbToHex(c.r + (255 - c.r) * amount, c.g + (255 - c.g) * amount, c.b + (255 - c.b) * amount);
}
function complementaryColor(hex: string): string {
  const c = hexToRgb(hex);
  return rgbToHex(255 - c.r, 255 - c.g, 255 - c.b);
}

// ─── Auto-fit font size (maximize size, allow wrapping, never split words) ───
function autoFitFontSize(ctx: any, text: string, fontFamily: string, maxWidth: number, maxHeight: number): number {
  let low = 20, high = 300, bestSize = low;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    ctx.font = `bold ${mid}px "${fontFamily}", "NotoDevanagari", sans-serif`;
    const lines = wrapText(ctx, text, maxWidth);
    const lineHeight = mid * 1.15;
    const totalHeight = lines.length * lineHeight;
    // Check: every word-wrapped line fits width AND total height fits
    const fitsWidth = lines.every((line) => ctx.measureText(line).width <= maxWidth);
    if (fitsWidth && totalHeight <= maxHeight) { bestSize = mid; low = mid + 1; }
    else { high = mid - 1; }
  }
  return bestSize;
}

// Word-level wrapping ONLY — never splits letters within a word
function wrapText(ctx: any, text: string, maxWidth: number): string[] {
  if (ctx.measureText(text).width <= maxWidth) return [text];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let currentLine = "";
  for (const word of words) {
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

// ═══════════════════════════════════════════════════════════════
// DECORATIONS — All transparent bg friendly
// ═══════════════════════════════════════════════════════════════

function drawStars(ctx: any, size: number, color: string, count?: number) {
  const n = count ?? randomBetween(6, 18);
  const rgb = hexToRgb(color);
  for (let i = 0; i < n; i++) {
    const x = randomBetween(30, size - 30);
    const y = randomBetween(30, size - 30);
    const r = randomBetween(3, 10);
    const alpha = randomBetween(30, 80) / 100;
    const spikes = randomBetween(4, 6);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((randomBetween(0, 360) * Math.PI) / 180);
    ctx.beginPath();
    for (let s = 0; s < spikes * 2; s++) {
      const angle = (s * Math.PI) / spikes;
      const rad = s % 2 === 0 ? r : r * 0.4;
      if (s === 0) ctx.moveTo(Math.cos(angle) * rad, Math.sin(angle) * rad);
      else ctx.lineTo(Math.cos(angle) * rad, Math.sin(angle) * rad);
    }
    ctx.closePath();
    ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
    ctx.fill();
    ctx.restore();
  }
}

function drawSprinkles(ctx: any, size: number, colors: string[]) {
  const count = randomBetween(15, 35);
  for (let i = 0; i < count; i++) {
    const x = randomBetween(20, size - 20);
    const y = randomBetween(20, size - 20);
    const len = randomBetween(8, 20);
    const angle = (randomBetween(0, 360) * Math.PI) / 180;
    const color = random(colors);
    const rgb = hexToRgb(color);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(-len / 2, 0);
    ctx.lineTo(len / 2, 0);
    ctx.lineWidth = randomBetween(2, 5);
    ctx.lineCap = "round";
    ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${randomBetween(40, 85) / 100})`;
    ctx.stroke();
    ctx.restore();
  }
}

function drawSparkles(ctx: any, size: number, color: string) {
  const count = randomBetween(5, 15);
  const rgb = hexToRgb(color);
  for (let i = 0; i < count; i++) {
    const x = randomBetween(20, size - 20);
    const y = randomBetween(20, size - 20);
    const s = randomBetween(2, 6);
    const alpha = randomBetween(40, 90) / 100;
    ctx.save();
    ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
    ctx.translate(x, y);
    ctx.rotate((randomBetween(0, 360) * Math.PI) / 180);
    ctx.beginPath();
    for (let j = 0; j < 4; j++) {
      const angle = (j * Math.PI) / 2;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(angle) * s * 3, Math.sin(angle) * s * 3);
    }
    ctx.lineWidth = s * 0.8;
    ctx.strokeStyle = ctx.fillStyle;
    ctx.stroke();
    ctx.restore();
  }
}

function drawHearts(ctx: any, size: number, color: string) {
  const count = randomBetween(4, 12);
  const rgb = hexToRgb(color);
  for (let i = 0; i < count; i++) {
    const x = randomBetween(30, size - 30);
    const y = randomBetween(30, size - 30);
    const s = randomBetween(4, 12);
    const alpha = randomBetween(25, 70) / 100;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((randomBetween(-20, 20) * Math.PI) / 180);
    ctx.beginPath();
    ctx.moveTo(0, s * 0.3);
    ctx.bezierCurveTo(-s, -s * 0.5, -s * 0.5, -s * 1.2, 0, -s * 0.5);
    ctx.bezierCurveTo(s * 0.5, -s * 1.2, s, -s * 0.5, 0, s * 0.3);
    ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
    ctx.fill();
    ctx.restore();
  }
}

function drawLeaves(ctx: any, size: number, color?: string) {
  const count = randomBetween(4, 10);
  const leafColors = ["#2ECC71", "#27AE60", "#1ABC9C", "#16A085", "#82E0AA", "#A9DFBF"];
  for (let i = 0; i < count; i++) {
    const x = randomBetween(25, size - 25);
    const y = randomBetween(25, size - 25);
    const s = randomBetween(6, 16);
    const alpha = randomBetween(30, 70) / 100;
    const lc = color || random(leafColors);
    const rgb = hexToRgb(lc);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((randomBetween(0, 360) * Math.PI) / 180);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(s * 0.5, -s, s * 1.5, -s, s * 2, 0);
    ctx.bezierCurveTo(s * 1.5, s, s * 0.5, s, 0, 0);
    ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
    ctx.fill();
    // Leaf vein
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(s * 2, 0);
    ctx.strokeStyle = `rgba(${Math.max(0, rgb.r - 40)}, ${Math.max(0, rgb.g - 40)}, ${Math.max(0, rgb.b - 40)}, ${alpha * 0.5})`;
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }
}

function drawDots(ctx: any, size: number, color: string) {
  const count = randomBetween(10, 30);
  const rgb = hexToRgb(color);
  for (let i = 0; i < count; i++) {
    const x = randomBetween(15, size - 15);
    const y = randomBetween(15, size - 15);
    const r = randomBetween(2, 6);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${randomBetween(20, 60) / 100})`;
    ctx.fill();
  }
}

function drawDiamonds(ctx: any, size: number, color: string) {
  const count = randomBetween(5, 12);
  const rgb = hexToRgb(color);
  for (let i = 0; i < count; i++) {
    const x = randomBetween(20, size - 20);
    const y = randomBetween(20, size - 20);
    const s = randomBetween(4, 10);
    const alpha = randomBetween(25, 60) / 100;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((randomBetween(0, 45) * Math.PI) / 180);
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 0.6, 0);
    ctx.lineTo(0, s);
    ctx.lineTo(-s * 0.6, 0);
    ctx.closePath();
    ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
    ctx.fill();
    ctx.restore();
  }
}

function drawCrosses(ctx: any, size: number, color: string) {
  const count = randomBetween(6, 14);
  const rgb = hexToRgb(color);
  for (let i = 0; i < count; i++) {
    const x = randomBetween(20, size - 20);
    const y = randomBetween(20, size - 20);
    const s = randomBetween(4, 10);
    const alpha = randomBetween(25, 55) / 100;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((randomBetween(0, 45) * Math.PI) / 180);
    ctx.beginPath();
    ctx.moveTo(-s, 0); ctx.lineTo(s, 0);
    ctx.moveTo(0, -s); ctx.lineTo(0, s);
    ctx.lineWidth = randomBetween(2, 4);
    ctx.lineCap = "round";
    ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
    ctx.stroke();
    ctx.restore();
  }
}

function drawCircleRings(ctx: any, size: number, color: string) {
  const count = randomBetween(4, 10);
  const rgb = hexToRgb(color);
  for (let i = 0; i < count; i++) {
    const x = randomBetween(25, size - 25);
    const y = randomBetween(25, size - 25);
    const r = randomBetween(5, 14);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${randomBetween(20, 50) / 100})`;
    ctx.lineWidth = randomBetween(1, 3);
    ctx.stroke();
  }
}

function drawGridPattern(ctx: any, size: number, color: string) {
  const rgb = hexToRgb(color);
  ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.25)`;
  ctx.lineWidth = 1.5;
  const step = 40;
  for (let x = 0; x <= size; x += step) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, size); ctx.stroke();
  }
  for (let y = 0; y <= size; y += step) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(size, y); ctx.stroke();
  }
}

function drawBurstLines(ctx: any, size: number, color: string) {
  const count = 24;
  const cx = size / 2, cy = size / 2;
  const rgb = hexToRgb(color);
  ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.2)`;
  ctx.lineWidth = 2.5;
  for (let i = 0; i < count; i++) {
    const angle = (i * (360 / count) * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * 120, cy + Math.sin(angle) * 120);
    ctx.lineTo(cx + Math.cos(angle) * (size / 2 - 20), cy + Math.sin(angle) * (size / 2 - 20));
    ctx.stroke();
  }
}

function drawClouds(ctx: any, size: number, color: string) {
  const count = randomBetween(3, 7);
  const rgb = hexToRgb(color);
  for (let i = 0; i < count; i++) {
    const cx = randomBetween(40, size - 40);
    const cy = randomBetween(40, size - 40);
    const r = randomBetween(15, 30);
    ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.25)`;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.arc(cx + r * 0.7, cy - r * 0.3, r * 0.8, 0, Math.PI * 2);
    ctx.arc(cx - r * 0.7, cy - r * 0.3, r * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSpeedLines(ctx: any, size: number, color: string) {
  const count = randomBetween(12, 24);
  const rgb = hexToRgb(color);
  for (let i = 0; i < count; i++) {
    const y = randomBetween(20, size - 20);
    const len = randomBetween(60, 180);
    const x = randomBetween(0, size - len);
    ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${randomBetween(15, 45) / 100})`;
    ctx.lineWidth = randomBetween(1.5, 4);
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x + len, y);
    ctx.stroke();
  }
}

function drawBubbles(ctx: any, size: number, color: string) {
  const count = randomBetween(6, 16);
  const rgb = hexToRgb(color);
  for (let i = 0; i < count; i++) {
    const x = randomBetween(30, size - 30);
    const y = randomBetween(30, size - 30);
    const r = randomBetween(8, 22);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.5)`;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.fill();
    ctx.restore();
  }
}

function drawStitches(ctx: any, size: number, color: string) {
  const rgb = hexToRgb(color);
  ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.6)`;
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  ctx.strokeRect(25, 25, size - 50, size - 50);
  ctx.setLineDash([]);
}

function drawLightning(ctx: any, size: number, color: string) {
  const count = randomBetween(3, 8);
  const rgb = hexToRgb(color);
  for (let i = 0; i < count; i++) {
    const x = randomBetween(40, size - 40);
    const y = randomBetween(40, size - 40);
    ctx.save();
    ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.7)`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 10, y + 15);
    ctx.lineTo(x + 2, y + 15);
    ctx.lineTo(x + 12, y + 32);
    ctx.stroke();
    ctx.restore();
  }
}

function drawConfetti(ctx: any, size: number, color: string) {
  const count = randomBetween(15, 35);
  const colors = [color, "#FF007F", "#00FFFF", "#FFE600", "#7F00FF"];
  for (let i = 0; i < count; i++) {
    const x = randomBetween(20, size - 20);
    const y = randomBetween(20, size - 20);
    const s = randomBetween(4, 10);
    const c = random(colors);
    const rgb = hexToRgb(c);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((randomBetween(0, 360) * Math.PI) / 180);
    ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.8)`;
    if (i % 2 === 0) {
      ctx.fillRect(-s / 2, -s / 2, s, s);
    } else {
      ctx.beginPath(); ctx.arc(0, 0, s / 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function drawPixelHearts(ctx: any, size: number, color: string) {
  const count = randomBetween(4, 10);
  const rgb = hexToRgb(color);
  for (let i = 0; i < count; i++) {
    const x = randomBetween(40, size - 40);
    const y = randomBetween(40, size - 40);
    const p = 3;
    ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.7)`;
    ctx.fillRect(x - p, y - p * 2, p * 2, p);
    ctx.fillRect(x + p, y - p * 2, p * 2, p);
    ctx.fillRect(x - p * 2, y - p, p * 6, p);
    ctx.fillRect(x - p * 2, y, p * 6, p);
    ctx.fillRect(x - p, y + p, p * 4, p);
    ctx.fillRect(x, y + p * 2, p * 2, p);
  }
}

// Decoration name → function map
const DECO_MAP: Record<string, (ctx: any, size: number, color: string) => void> = {
  stars: drawStars,
  sprinkles: (ctx, size, color) => drawSprinkles(ctx, size, [color, lightenColor(color, 0.3), darkenColor(color, 0.2), complementaryColor(color)]),
  sparkles: drawSparkles,
  hearts: drawHearts,
  leaves: (ctx, size, _color) => drawLeaves(ctx, size),
  dots: drawDots,
  diamonds: drawDiamonds,
  crosses: drawCrosses,
  circle_rings: drawCircleRings,
  grid_pattern: drawGridPattern,
  burst_lines: drawBurstLines,
  clouds: drawClouds,
  speed_lines: drawSpeedLines,
  bubbles: drawBubbles,
  stitches: drawStitches,
  lightning: drawLightning,
  confetti: drawConfetti,
  pixel_hearts: drawPixelHearts,
};

// Draw specific decorations by name, or pick random ones
function drawDecorations(ctx: any, size: number, color: string, specific?: string[]) {
  if (specific && specific.length > 0) {
    for (const name of specific) {
      const fn = DECO_MAP[name];
      if (fn) fn(ctx, size, color);
    }
    return;
  }
  // Random fallback
  const allNames = Object.keys(DECO_MAP);
  const count = randomBetween(1, 3);
  const picked = new Set<string>();
  while (picked.size < count) picked.add(random(allNames));
  for (const name of picked) {
    DECO_MAP[name](ctx, size, color);
  }
}

// ═══════════════════════════════════════════════════════════════
// 75+ STYLE TYPES — ALL TRANSPARENT BACKGROUND
// ═══════════════════════════════════════════════════════════════

export type StyleType =
  | "classic" | "extrude3d" | "extrude3d_v2" | "rainbow" | "neon_glow" | "chrome"
  | "liquid_gold" | "shadow3d" | "diecut" | "diecut_badge" | "retro_shadow" | "fire" | "fire_inferno_v2" | "ice"
  | "gold_foil" | "double_outline" | "comic_pop" | "gradient_stroke"
  | "candy" | "sunset" | "ocean_wave" | "lava" | "galaxy"
  | "pastel_soft" | "graffiti" | "pixel_edge" | "emboss" | "holographic"
  | "toxic" | "blood" | "electric" | "vapor_wave" | "cotton_candy"
  | "forest" | "sunrise" | "steel" | "copper" | "ruby"
  | "sapphire" | "emerald" | "amethyst" | "bronze" | "platinum"
  | "bubblegum" | "watercolor" | "chalk" | "vintage" | "glitch" | "chromatic_glitch"
  | "outline_only" | "double_stroke" | "inner_shadow" | "long_shadow"
  | "neon_outline" | "tri_gradient" | "striped" | "dotted_fill"
  | "cyberpunk_glitch" | "matrix_hacker" | "superhero_action" | "sticker_badge"
  | "arcade_8bit" | "gummy_candy" | "glassmorphism" | "glassmorphism_v2" | "neon_sign"
  | "fireworks_spark" | "retro_synthwave" | "lava_lamp" | "metallic_silver"
  | "kawaii_pastel" | "cosmic_nebula" | "graffiti_tag" | "pop_art_dots"
  | "golden_glow" | "frozen_frost" | "midnight_cyber" | "cutout_newspaper"
  | "origami_folded" | "chunky_3d" | "soft_cloud" | "retro_tv" | "candy_cane"
  // ─── NEW TXT 2.0 STYLES ───
  | "hologram" | "liquid_chrome_v2" | "embroidery" | "graffiti_spray" | "newspaper_clip"
  | "typewriter" | "stamp" | "ransom_note" | "chalk_board" | "woodburn"
  | "neon_sign_v2" | "terminal" | "blueprint" | "manga_scream" | "bollywood_poster"
  | "desi_truck" | "mosaic" | "smoke_text" | "diamond_plate" | "stained_glass"
  | "aurora" | "sand_writing" | "ice_cream_drip" | "pixel_retro" | "circuit_board"
  | "vaporwave_v2" | "gold_foil_v2" | "neon_3d" | "sakura_text" | "lava_glow";

export const STYLE_LABELS: StyleType[] = [
  "classic", "extrude3d", "extrude3d_v2", "rainbow", "neon_glow", "chrome",
  "liquid_gold", "shadow3d", "diecut", "diecut_badge", "retro_shadow", "fire", "fire_inferno_v2", "ice",
  "gold_foil", "double_outline", "comic_pop", "gradient_stroke",
  "candy", "sunset", "ocean_wave", "lava", "galaxy",
  "pastel_soft", "graffiti", "pixel_edge", "emboss", "holographic",
  "toxic", "blood", "electric", "vapor_wave", "cotton_candy",
  "forest", "sunrise", "steel", "copper", "ruby",
  "sapphire", "emerald", "amethyst", "bronze", "platinum",
  "bubblegum", "watercolor", "chalk", "vintage", "glitch", "chromatic_glitch",
  "outline_only", "double_stroke", "inner_shadow", "long_shadow",
  "neon_outline", "tri_gradient", "striped", "dotted_fill",
  "cyberpunk_glitch", "matrix_hacker", "superhero_action", "sticker_badge",
  "arcade_8bit", "gummy_candy", "glassmorphism", "glassmorphism_v2", "neon_sign",
  "fireworks_spark", "retro_synthwave", "lava_lamp", "metallic_silver",
  "kawaii_pastel", "cosmic_nebula", "graffiti_tag", "pop_art_dots",
  "golden_glow", "frozen_frost", "midnight_cyber", "cutout_newspaper",
  "origami_folded", "chunky_3d", "soft_cloud", "retro_tv", "candy_cane",
  // ─── NEW TXT 2.0 STYLES ───
  "hologram", "liquid_chrome_v2", "embroidery", "graffiti_spray", "newspaper_clip",
  "typewriter", "stamp", "ransom_note", "chalk_board", "woodburn",
  "neon_sign_v2", "terminal", "blueprint", "manga_scream", "bollywood_poster",
  "desi_truck", "mosaic", "smoke_text", "diamond_plate", "stained_glass",
  "aurora", "sand_writing", "ice_cream_drip", "pixel_retro", "circuit_board",
  "vaporwave_v2", "gold_foil_v2", "neon_3d", "sakura_text", "lava_glow",
];

export function pickStyle(): StyleType {
  return random(STYLE_LABELS);
}

// ─── Style rendering for each line ───
function renderLine(
  ctx: any, line: string, y: number, style: StyleType,
  fillColor: string, gradientPair: [string, string] | null,
  gradientTriple: [string, string, string] | null,
  fontSize: number, maxTextWidth: number,
  startY: number, totalTextHeight: number
) {
  const lw = Math.max(4, fontSize / 18);
  const lwThick = Math.max(6, fontSize / 12);

  switch (style) {
    case "classic": {
      const effect = randomBetween(0, 2);
      if (effect === 1) { ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fillText(line, 6, y + 6); }
      if (effect === 2) { ctx.shadowColor = fillColor; ctx.shadowBlur = 25; }
      ctx.strokeStyle = "#000"; ctx.lineWidth = lw; ctx.lineJoin = "round";
      ctx.strokeText(line, 0, y);
      if (gradientPair) {
        const g = ctx.createLinearGradient(-maxTextWidth / 2, startY, maxTextWidth / 2, startY + totalTextHeight);
        g.addColorStop(0, gradientPair[0]); g.addColorStop(1, gradientPair[1]);
        ctx.fillStyle = g;
      } else { ctx.fillStyle = fillColor; }
      ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "extrude3d": {
      const depth = Math.max(8, Math.floor(fontSize / 12));
      for (let d = depth; d >= 1; d--) {
        ctx.fillStyle = lerpColor(darkenColor(fillColor, 0.7), darkenColor(fillColor, 0.1), 1 - d / depth);
        ctx.fillText(line, d * 1.2, y + d * 1.2);
      }
      ctx.strokeStyle = "rgba(0,0,0,0.3)"; ctx.lineWidth = Math.max(2, fontSize / 30); ctx.lineJoin = "round";
      ctx.strokeText(line, 0, y);
      ctx.fillStyle = fillColor; ctx.fillText(line, 0, y);
      break;
    }
    case "rainbow": {
      ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.lineWidth = lw; ctx.lineJoin = "round";
      ctx.strokeText(line, 0, y);
      const g = ctx.createLinearGradient(-maxTextWidth / 2, y, maxTextWidth / 2, y);
      for (const s of RAINBOW_STOPS) g.addColorStop(s.pos, s.color);
      ctx.fillStyle = g; ctx.fillText(line, 0, y);
      break;
    }
    case "neon_glow": {
      const neonColors = ["#ff00ff", "#00ffff", "#ff3300", "#00ff66", "#ffcc00", "#ff0066", "#39ff14", "#ff073a"];
      const nc = random(neonColors);
      ctx.shadowColor = nc; ctx.shadowBlur = 50; ctx.fillStyle = nc; ctx.fillText(line, 0, y);
      ctx.shadowBlur = 25; ctx.fillText(line, 0, y);
      ctx.shadowBlur = 12; ctx.fillStyle = "#fff"; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      ctx.strokeStyle = nc; ctx.lineWidth = 1; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      break;
    }
    case "chrome": {
      const cg = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      cg.addColorStop(0, "#444"); cg.addColorStop(0.2, "#888"); cg.addColorStop(0.35, "#ccc");
      cg.addColorStop(0.5, "#fff"); cg.addColorStop(0.55, "#e0e0e0"); cg.addColorStop(0.7, "#888");
      cg.addColorStop(0.85, "#aaa"); cg.addColorStop(1, "#555");
      ctx.strokeStyle = "#222"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = cg; ctx.fillText(line, 0, y);
      break;
    }
    case "shadow3d": {
      ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 15; ctx.shadowOffsetX = 10; ctx.shadowOffsetY = 10;
      ctx.strokeStyle = "#000"; ctx.lineWidth = lw; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = fillColor; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
      break;
    }
    case "diecut": {
      ctx.strokeStyle = "rgba(0,0,0,0.15)"; ctx.lineWidth = Math.max(12, fontSize * 0.38); ctx.lineJoin = "round";
      ctx.strokeText(line, 4, y + 6);
      ctx.strokeStyle = "#fff"; ctx.lineWidth = Math.max(10, fontSize * 0.35); ctx.strokeText(line, 0, y);
      ctx.strokeStyle = "#000"; ctx.lineWidth = lw; ctx.strokeText(line, 0, y);
      if (gradientPair) {
        const g = ctx.createLinearGradient(-maxTextWidth / 2, y - fontSize * 0.5, maxTextWidth / 2, y + fontSize * 0.5);
        g.addColorStop(0, gradientPair[0]); g.addColorStop(1, gradientPair[1]); ctx.fillStyle = g;
      } else { ctx.fillStyle = fillColor; }
      ctx.fillText(line, 0, y);
      break;
    }
    case "retro_shadow": {
      const shadowColor = darkenColor(fillColor, 0.6);
      for (let d = 6; d >= 1; d--) { ctx.fillStyle = shadowColor; ctx.fillText(line, d * 2, y + d * 2); }
      ctx.strokeStyle = "#000"; ctx.lineWidth = lw; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = fillColor; ctx.fillText(line, 0, y);
      // White highlight
      ctx.fillStyle = "rgba(255,255,255,0.2)"; ctx.fillText(line, -1, y - 1);
      break;
    }
    case "fire": {
      const fg = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      fg.addColorStop(0, "#FF0000"); fg.addColorStop(0.3, "#FF6600"); fg.addColorStop(0.6, "#FFCC00"); fg.addColorStop(1, "#FFFF66");
      ctx.shadowColor = "#FF4400"; ctx.shadowBlur = 30;
      ctx.strokeStyle = "#8B0000"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = fg; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "ice": {
      const ig = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      ig.addColorStop(0, "#E0F7FA"); ig.addColorStop(0.3, "#80DEEA"); ig.addColorStop(0.6, "#26C6DA"); ig.addColorStop(1, "#00838F");
      ctx.shadowColor = "#00BCD4"; ctx.shadowBlur = 20;
      ctx.strokeStyle = "#004D40"; ctx.lineWidth = lw; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = ig; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "gold_foil": {
      const gg = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      gg.addColorStop(0, "#BF953F"); gg.addColorStop(0.25, "#FCF6BA"); gg.addColorStop(0.5, "#B38728");
      gg.addColorStop(0.75, "#FBF5B7"); gg.addColorStop(1, "#AA771C");
      ctx.strokeStyle = "#5C4033"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = gg; ctx.fillText(line, 0, y);
      // Shimmer
      ctx.strokeStyle = "rgba(255,255,255,0.15)"; ctx.lineWidth = 1; ctx.strokeText(line, -1, y - 1);
      break;
    }
    case "double_outline": {
      ctx.strokeStyle = darkenColor(fillColor, 0.5); ctx.lineWidth = lwThick * 1.8; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.strokeStyle = "#fff"; ctx.lineWidth = lwThick * 1.2; ctx.strokeText(line, 0, y);
      ctx.strokeStyle = "#000"; ctx.lineWidth = lw; ctx.strokeText(line, 0, y);
      ctx.fillStyle = fillColor; ctx.fillText(line, 0, y);
      break;
    }
    case "comic_pop": {
      // Halftone dots shadow
      ctx.fillStyle = "rgba(0,0,0,0.3)"; ctx.fillText(line, 5, y + 5);
      ctx.strokeStyle = "#000"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = "#FFEB3B"; ctx.fillText(line, 0, y);
      // Red inner accent
      ctx.strokeStyle = "#FF1744"; ctx.lineWidth = 1.5; ctx.strokeText(line, 0, y);
      break;
    }
    case "gradient_stroke": {
      const gp = gradientPair || random(GRADIENT_PAIRS);
      const gs = ctx.createLinearGradient(-maxTextWidth / 2, y, maxTextWidth / 2, y);
      gs.addColorStop(0, gp[0]); gs.addColorStop(1, gp[1]);
      ctx.strokeStyle = gs; ctx.lineWidth = lwThick * 1.5; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = "#fff"; ctx.fillText(line, 0, y);
      break;
    }
    case "candy": {
      const candyG = ctx.createLinearGradient(-maxTextWidth / 2, y, maxTextWidth / 2, y);
      candyG.addColorStop(0, "#FF69B4"); candyG.addColorStop(0.33, "#FF1493"); candyG.addColorStop(0.66, "#FF69B4"); candyG.addColorStop(1, "#FFB6C1");
      ctx.strokeStyle = "#fff"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = candyG; ctx.fillText(line, 0, y);
      break;
    }
    case "sunset": {
      const sg = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      sg.addColorStop(0, "#FF512F"); sg.addColorStop(0.5, "#F09819"); sg.addColorStop(1, "#DD2476");
      ctx.strokeStyle = "#2C003E"; ctx.lineWidth = lw; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = sg; ctx.fillText(line, 0, y);
      break;
    }
    case "ocean_wave": {
      const og = ctx.createLinearGradient(-maxTextWidth / 2, y, maxTextWidth / 2, y);
      og.addColorStop(0, "#0077B6"); og.addColorStop(0.5, "#00B4D8"); og.addColorStop(1, "#90E0EF");
      ctx.strokeStyle = "#023E8A"; ctx.lineWidth = lw; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = og; ctx.fillText(line, 0, y);
      break;
    }
    case "lava": {
      const lg = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      lg.addColorStop(0, "#ff0000"); lg.addColorStop(0.4, "#ff6600"); lg.addColorStop(0.7, "#ff3300"); lg.addColorStop(1, "#990000");
      ctx.shadowColor = "#FF4400"; ctx.shadowBlur = 25;
      ctx.strokeStyle = "#330000"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = lg; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "galaxy": {
      const galG = ctx.createLinearGradient(-maxTextWidth / 2, y, maxTextWidth / 2, y);
      galG.addColorStop(0, "#0F0C29"); galG.addColorStop(0.5, "#302B63"); galG.addColorStop(1, "#24243e");
      ctx.strokeStyle = "#E040FB"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = galG; ctx.fillText(line, 0, y);
      // Star specks
      ctx.strokeStyle = "rgba(255,255,255,0.4)"; ctx.lineWidth = 1; ctx.strokeText(line, -1, y - 1);
      break;
    }
    case "pastel_soft": {
      const pc = random(PASTEL_COLORS);
      ctx.shadowColor = pc; ctx.shadowBlur = 20;
      ctx.strokeStyle = darkenColor(pc, 0.3); ctx.lineWidth = lw * 0.8; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = pc; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "graffiti": {
      // Thick outline, drip effect
      ctx.strokeStyle = "#000"; ctx.lineWidth = lwThick * 2; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      const gfG = ctx.createLinearGradient(-maxTextWidth / 2, y, maxTextWidth / 2, y);
      gfG.addColorStop(0, "#FF1744"); gfG.addColorStop(0.5, "#FFEB3B"); gfG.addColorStop(1, "#00E676");
      ctx.fillStyle = gfG; ctx.fillText(line, 0, y);
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.strokeText(line, 0, y);
      break;
    }
    case "pixel_edge": {
      // Pixelated shadow
      for (let dx = 3; dx >= 1; dx--) {
        ctx.fillStyle = `rgba(0,0,0,${0.15 * dx})`;
        ctx.fillText(line, dx * 3, y + dx * 3);
      }
      ctx.fillStyle = fillColor; ctx.fillText(line, 0, y);
      break;
    }
    case "emboss": {
      ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.fillText(line, -2, y - 2);
      ctx.fillStyle = "rgba(0,0,0,0.3)"; ctx.fillText(line, 2, y + 2);
      ctx.fillStyle = fillColor; ctx.fillText(line, 0, y);
      break;
    }
    case "holographic": {
      const hg = ctx.createLinearGradient(-maxTextWidth / 2, y, maxTextWidth / 2, y);
      hg.addColorStop(0, "#FF6B6B"); hg.addColorStop(0.2, "#FFCD56"); hg.addColorStop(0.4, "#4BC0C0");
      hg.addColorStop(0.6, "#36A2EB"); hg.addColorStop(0.8, "#9966FF"); hg.addColorStop(1, "#FF6384");
      ctx.strokeStyle = "rgba(0,0,0,0.4)"; ctx.lineWidth = lw; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = hg; ctx.fillText(line, 0, y);
      ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = 1; ctx.strokeText(line, -1, y - 1);
      break;
    }
    case "toxic": {
      const tg = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      tg.addColorStop(0, "#39ff14"); tg.addColorStop(0.5, "#00ff00"); tg.addColorStop(1, "#00cc00");
      ctx.shadowColor = "#39ff14"; ctx.shadowBlur = 30;
      ctx.strokeStyle = "#003300"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = tg; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "blood": {
      const bg = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      bg.addColorStop(0, "#8B0000"); bg.addColorStop(0.5, "#DC143C"); bg.addColorStop(1, "#FF0000");
      ctx.strokeStyle = "#1a0000"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = bg; ctx.fillText(line, 0, y);
      ctx.strokeStyle = "rgba(255,200,200,0.15)"; ctx.lineWidth = 1; ctx.strokeText(line, -1, y - 2);
      break;
    }
    case "electric": {
      ctx.shadowColor = "#00E5FF"; ctx.shadowBlur = 40;
      ctx.strokeStyle = "#0D47A1"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      const eg = ctx.createLinearGradient(-maxTextWidth / 2, y, maxTextWidth / 2, y);
      eg.addColorStop(0, "#00E5FF"); eg.addColorStop(0.5, "#2979FF"); eg.addColorStop(1, "#00E5FF");
      ctx.fillStyle = eg; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "vapor_wave": {
      const vg = ctx.createLinearGradient(-maxTextWidth / 2, y, maxTextWidth / 2, y);
      vg.addColorStop(0, "#FF6AD5"); vg.addColorStop(0.5, "#C774E8"); vg.addColorStop(1, "#AD8CFF");
      ctx.strokeStyle = "#1a0030"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = vg; ctx.fillText(line, 0, y);
      // Scanline effect
      ctx.strokeStyle = "rgba(255,255,255,0.1)"; ctx.lineWidth = 1;
      ctx.strokeText(line, 0, y - 2);
      break;
    }
    case "cotton_candy": {
      const ccG = ctx.createLinearGradient(-maxTextWidth / 2, y, maxTextWidth / 2, y);
      ccG.addColorStop(0, "#FFB3BA"); ccG.addColorStop(0.5, "#BAE1FF"); ccG.addColorStop(1, "#E8BAFF");
      ctx.strokeStyle = "rgba(0,0,0,0.2)"; ctx.lineWidth = lw; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = ccG; ctx.fillText(line, 0, y);
      break;
    }
    case "forest": {
      const fG = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      fG.addColorStop(0, "#1B5E20"); fG.addColorStop(0.5, "#388E3C"); fG.addColorStop(1, "#66BB6A");
      ctx.strokeStyle = "#0a2e0a"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = fG; ctx.fillText(line, 0, y);
      break;
    }
    case "sunrise": {
      const srG = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      srG.addColorStop(0, "#FF8A65"); srG.addColorStop(0.5, "#FFD54F"); srG.addColorStop(1, "#FFF176");
      ctx.strokeStyle = "#BF360C"; ctx.lineWidth = lw; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = srG; ctx.fillText(line, 0, y);
      break;
    }
    case "steel": {
      const stG = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      stG.addColorStop(0, "#607D8B"); stG.addColorStop(0.3, "#90A4AE"); stG.addColorStop(0.5, "#CFD8DC");
      stG.addColorStop(0.7, "#90A4AE"); stG.addColorStop(1, "#546E7A");
      ctx.strokeStyle = "#263238"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = stG; ctx.fillText(line, 0, y);
      break;
    }
    case "copper": {
      const cpG = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      cpG.addColorStop(0, "#B87333"); cpG.addColorStop(0.3, "#DA8A67"); cpG.addColorStop(0.5, "#E8A87C");
      cpG.addColorStop(0.7, "#DA8A67"); cpG.addColorStop(1, "#B87333");
      ctx.strokeStyle = "#5C3317"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = cpG; ctx.fillText(line, 0, y);
      break;
    }
    case "ruby": {
      const rbG = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      rbG.addColorStop(0, "#9B111E"); rbG.addColorStop(0.3, "#E0115F"); rbG.addColorStop(0.5, "#FF4081");
      rbG.addColorStop(0.7, "#E0115F"); rbG.addColorStop(1, "#9B111E");
      ctx.strokeStyle = "#3B0000"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = rbG; ctx.fillText(line, 0, y);
      ctx.strokeStyle = "rgba(255,255,255,0.1)"; ctx.lineWidth = 1; ctx.strokeText(line, -1, y - 1);
      break;
    }
    case "sapphire": {
      const spG = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      spG.addColorStop(0, "#0F52BA"); spG.addColorStop(0.3, "#2979FF"); spG.addColorStop(0.5, "#64B5F6");
      spG.addColorStop(0.7, "#2979FF"); spG.addColorStop(1, "#0F52BA");
      ctx.strokeStyle = "#0A1F44"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = spG; ctx.fillText(line, 0, y);
      break;
    }
    case "emerald": {
      const emG = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      emG.addColorStop(0, "#046307"); emG.addColorStop(0.3, "#50C878"); emG.addColorStop(0.5, "#A8E6CF");
      emG.addColorStop(0.7, "#50C878"); emG.addColorStop(1, "#046307");
      ctx.strokeStyle = "#002200"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = emG; ctx.fillText(line, 0, y);
      break;
    }
    case "amethyst": {
      const amG = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      amG.addColorStop(0, "#6A0DAD"); amG.addColorStop(0.3, "#9B59B6"); amG.addColorStop(0.5, "#D7BDE2");
      amG.addColorStop(0.7, "#9B59B6"); amG.addColorStop(1, "#6A0DAD");
      ctx.strokeStyle = "#2C003E"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = amG; ctx.fillText(line, 0, y);
      break;
    }
    case "bronze": {
      const brG = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      brG.addColorStop(0, "#804A00"); brG.addColorStop(0.3, "#CD7F32"); brG.addColorStop(0.5, "#DAA520");
      brG.addColorStop(0.7, "#CD7F32"); brG.addColorStop(1, "#804A00");
      ctx.strokeStyle = "#3E2200"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = brG; ctx.fillText(line, 0, y);
      break;
    }
    case "platinum": {
      const ptG = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      ptG.addColorStop(0, "#C0C0C0"); ptG.addColorStop(0.25, "#E8E8E8"); ptG.addColorStop(0.5, "#FFFFFF");
      ptG.addColorStop(0.75, "#E8E8E8"); ptG.addColorStop(1, "#C0C0C0");
      ctx.strokeStyle = "#333"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = ptG; ctx.fillText(line, 0, y);
      break;
    }
    case "bubblegum": {
      ctx.shadowColor = "#FF69B4"; ctx.shadowBlur = 20;
      ctx.strokeStyle = "#C2185B"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = "#FF69B4"; ctx.fillText(line, 0, y);
      ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 2; ctx.strokeText(line, -2, y - 3);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "watercolor": {
      const wc = random(PASTEL_COLORS);
      const wcRgb = hexToRgb(wc);
      for (let d = 4; d >= 0; d--) {
        ctx.fillStyle = `rgba(${wcRgb.r}, ${wcRgb.g}, ${wcRgb.b}, ${0.1 + d * 0.05})`;
        ctx.fillText(line, randomBetween(-2, 2), y + randomBetween(-2, 2));
      }
      ctx.fillStyle = wc; ctx.fillText(line, 0, y);
      break;
    }
    case "chalk": {
      ctx.fillStyle = "rgba(0,0,0,0.15)"; ctx.fillText(line, 2, y + 2);
      ctx.fillStyle = "#ffffff"; ctx.fillText(line, 0, y);
      ctx.strokeStyle = "rgba(255,255,255,0.3)"; ctx.lineWidth = 1; ctx.strokeText(line, 0, y);
      break;
    }
    case "vintage": {
      ctx.fillStyle = "rgba(80,50,20,0.3)"; ctx.fillText(line, 3, y + 3);
      const vg = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      vg.addColorStop(0, "#8B4513"); vg.addColorStop(0.5, "#D2691E"); vg.addColorStop(1, "#A0522D");
      ctx.strokeStyle = "#3E1C00"; ctx.lineWidth = lw; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = vg; ctx.fillText(line, 0, y);
      break;
    }
    case "glitch": {
      // RGB offset effect
      ctx.fillStyle = "rgba(255,0,0,0.6)"; ctx.fillText(line, -4, y - 2);
      ctx.fillStyle = "rgba(0,255,0,0.6)"; ctx.fillText(line, 4, y);
      ctx.fillStyle = "rgba(0,0,255,0.6)"; ctx.fillText(line, 0, y + 2);
      ctx.fillStyle = "#fff"; ctx.fillText(line, 0, y);
      break;
    }
    case "outline_only": {
      const oc = gradientPair ? gradientPair[0] : fillColor;
      ctx.strokeStyle = oc; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      // Inner transparent — just the outline
      break;
    }
    case "double_stroke": {
      ctx.strokeStyle = fillColor; ctx.lineWidth = lwThick * 2; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.strokeStyle = "#000"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      ctx.strokeStyle = fillColor; ctx.lineWidth = lw * 0.7; ctx.strokeText(line, 0, y);
      break;
    }
    case "inner_shadow": {
      ctx.strokeStyle = "#000"; ctx.lineWidth = lw; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = fillColor; ctx.fillText(line, 0, y);
      // Dark top-left inner edge
      ctx.fillStyle = "rgba(0,0,0,0.2)"; ctx.fillText(line, 1, y + 1);
      ctx.fillStyle = fillColor; ctx.fillText(line, 0, y);
      break;
    }
    case "long_shadow": {
      const lsDir = randomBetween(0, 1) === 0 ? 1 : -1;
      const lsLen = Math.max(15, Math.floor(fontSize / 5));
      for (let d = lsLen; d >= 1; d--) {
        const a = 0.02 + (d / lsLen) * 0.15;
        ctx.fillStyle = `rgba(0,0,0,${a})`;
        ctx.fillText(line, d * lsDir, y + d);
      }
      ctx.strokeStyle = "#000"; ctx.lineWidth = lw * 0.5; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = fillColor; ctx.fillText(line, 0, y);
      break;
    }
    case "neon_outline": {
      const noColor = random(["#FF00FF", "#00FFFF", "#39FF14", "#FF073A", "#FFFF00"]);
      ctx.shadowColor = noColor; ctx.shadowBlur = 20;
      ctx.strokeStyle = noColor; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.shadowBlur = 10; ctx.strokeText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "tri_gradient": {
      const tri = gradientTriple || random(GRADIENT_TRIPLES);
      const tg = ctx.createLinearGradient(-maxTextWidth / 2, y, maxTextWidth / 2, y);
      tg.addColorStop(0, tri[0]); tg.addColorStop(0.5, tri[1]); tg.addColorStop(1, tri[2]);
      ctx.strokeStyle = "#000"; ctx.lineWidth = lw; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = tg; ctx.fillText(line, 0, y);
      break;
    }
    case "striped": {
      // Draw fill then overlay horizontal stripes via clipping
      ctx.strokeStyle = "#000"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = fillColor; ctx.fillText(line, 0, y);
      // Light stripe overlay
      ctx.fillStyle = "rgba(255,255,255,0.2)";
      const stripeH = Math.max(3, fontSize / 10);
      for (let sy = y - fontSize * 0.6; sy < y + fontSize * 0.6; sy += stripeH * 2) {
        ctx.fillRect(-maxTextWidth, sy, maxTextWidth * 2, stripeH);
      }
      // Re-draw to clip stripes outside text
      ctx.globalCompositeOperation = "destination-in";
      ctx.fillStyle = "#000"; ctx.fillText(line, 0, y);
      ctx.globalCompositeOperation = "source-over";
      // Re-draw outline
      ctx.strokeStyle = "#000"; ctx.lineWidth = lw; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      break;
    }
    case "dotted_fill": {
      ctx.strokeStyle = "#000"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = fillColor; ctx.fillText(line, 0, y);
      // Dot pattern overlay
      ctx.fillStyle = "rgba(255,255,255,0.25)";
      const dotR = Math.max(2, fontSize / 20);
      for (let dx = -maxTextWidth / 2; dx < maxTextWidth / 2; dx += dotR * 4) {
        for (let dy = y - fontSize * 0.6; dy < y + fontSize * 0.6; dy += dotR * 4) {
          ctx.beginPath(); ctx.arc(dx, dy, dotR, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalCompositeOperation = "destination-in";
      ctx.fillStyle = "#000"; ctx.fillText(line, 0, y);
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = "#000"; ctx.lineWidth = lw * 0.6; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      break;
    }
    case "cyberpunk_glitch": {
      ctx.fillStyle = "#FF0055"; ctx.fillText(line, -6, y - 2);
      ctx.fillStyle = "#00F0FF"; ctx.fillText(line, 6, y + 2);
      ctx.strokeStyle = "#000"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      ctx.fillStyle = "#FFE600"; ctx.fillText(line, 0, y);
      break;
    }
    case "matrix_hacker": {
      ctx.shadowColor = "#00FF66"; ctx.shadowBlur = 25;
      ctx.strokeStyle = "#003311"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      ctx.fillStyle = "#00FF66"; ctx.fillText(line, 0, y);
      ctx.fillStyle = "#CCFFDD"; ctx.fillText(line, -1, y - 1);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "superhero_action": {
      ctx.fillStyle = "rgba(0,0,0,0.4)"; ctx.fillText(line, 8, y + 8);
      ctx.strokeStyle = "#000"; ctx.lineWidth = lwThick * 2; ctx.lineJoin = "miter"; ctx.strokeText(line, 0, y);
      ctx.strokeStyle = "#FFEA00"; ctx.lineWidth = lwThick * 1.3; ctx.strokeText(line, 0, y);
      ctx.strokeStyle = "#000"; ctx.lineWidth = lw; ctx.strokeText(line, 0, y);
      const heroG = ctx.createLinearGradient(0, y - fontSize * 0.5, 0, y + fontSize * 0.5);
      heroG.addColorStop(0, "#FF0033"); heroG.addColorStop(1, "#FF6600");
      ctx.fillStyle = heroG; ctx.fillText(line, 0, y);
      break;
    }
    case "sticker_badge": {
      ctx.strokeStyle = "rgba(0,0,0,0.15)"; ctx.lineWidth = Math.max(16, fontSize * 0.45); ctx.strokeText(line, 4, y + 7);
      ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = Math.max(14, fontSize * 0.4); ctx.strokeText(line, 0, y);
      ctx.strokeStyle = "#333333"; ctx.lineWidth = lw; ctx.strokeText(line, 0, y);
      const stG = ctx.createLinearGradient(-maxTextWidth / 2, y, maxTextWidth / 2, y);
      stG.addColorStop(0, "#7F00FF"); stG.addColorStop(1, "#E100FF");
      ctx.fillStyle = stG; ctx.fillText(line, 0, y);
      break;
    }
    case "arcade_8bit": {
      for (let d = 8; d >= 1; d--) {
        ctx.fillStyle = d % 2 === 0 ? "#110022" : "#FF007F";
        ctx.fillText(line, d * 2, y + d * 2);
      }
      ctx.strokeStyle = "#000"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      ctx.fillStyle = "#00FFFF"; ctx.fillText(line, 0, y);
      break;
    }
    case "gummy_candy": {
      ctx.shadowColor = "rgba(255,20,147,0.5)"; ctx.shadowBlur = 20;
      ctx.strokeStyle = "#800040"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      const gumG = ctx.createLinearGradient(0, y - fontSize * 0.5, 0, y + fontSize * 0.5);
      gumG.addColorStop(0, "#FF66B2"); gumG.addColorStop(0.5, "#FF007F"); gumG.addColorStop(1, "#99004C");
      ctx.fillStyle = gumG; ctx.fillText(line, 0, y);
      ctx.fillStyle = "rgba(255,255,255,0.6)"; ctx.fillText(line, -2, y - fontSize * 0.15);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "glassmorphism": {
      ctx.shadowColor = "rgba(0,0,0,0.3)"; ctx.shadowBlur = 15; ctx.shadowOffsetY = 6;
      ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      ctx.fillStyle = "rgba(255,255,255,0.25)"; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "neon_sign": {
      ctx.shadowColor = "#FF0055"; ctx.shadowBlur = 40;
      ctx.strokeStyle = "#FF0055"; ctx.lineWidth = lwThick * 1.5; ctx.strokeText(line, 0, y);
      ctx.shadowBlur = 15; ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = lw; ctx.strokeText(line, 0, y);
      ctx.fillStyle = "#FFFFFF"; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "fireworks_spark": {
      ctx.shadowColor = "#FFD700"; ctx.shadowBlur = 25;
      ctx.strokeStyle = "#FF4500"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      const sparkG = ctx.createLinearGradient(-maxTextWidth / 2, y, maxTextWidth / 2, y);
      sparkG.addColorStop(0, "#FFD700"); sparkG.addColorStop(0.5, "#FF8C00"); sparkG.addColorStop(1, "#FF1493");
      ctx.fillStyle = sparkG; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "retro_synthwave": {
      const synG = ctx.createLinearGradient(0, y - fontSize * 0.5, 0, y + fontSize * 0.5);
      synG.addColorStop(0, "#FFE600"); synG.addColorStop(0.5, "#FF007F"); synG.addColorStop(1, "#7F00FF");
      ctx.strokeStyle = "#1A0033"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      ctx.fillStyle = synG; ctx.fillText(line, 0, y);
      ctx.strokeStyle = "rgba(0, 255, 255, 0.6)"; ctx.lineWidth = 1.5; ctx.strokeText(line, 0, y);
      break;
    }
    case "lava_lamp": {
      const lavG = ctx.createLinearGradient(0, y - fontSize * 0.5, 0, y + fontSize * 0.5);
      lavG.addColorStop(0, "#FF3300"); lavG.addColorStop(0.33, "#FFCC00"); lavG.addColorStop(0.66, "#FF0066"); lavG.addColorStop(1, "#660099");
      ctx.shadowColor = "#FF3300"; ctx.shadowBlur = 20;
      ctx.strokeStyle = "#220000"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      ctx.fillStyle = lavG; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "metallic_silver": {
      const silG = ctx.createLinearGradient(0, y - fontSize * 0.5, 0, y + fontSize * 0.5);
      silG.addColorStop(0, "#FFFFFF"); silG.addColorStop(0.25, "#D0D0D0"); silG.addColorStop(0.5, "#707070");
      silG.addColorStop(0.75, "#ECECEC"); silG.addColorStop(1, "#505050");
      ctx.strokeStyle = "#111111"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      ctx.fillStyle = silG; ctx.fillText(line, 0, y);
      break;
    }
    case "kawaii_pastel": {
      ctx.strokeStyle = "#FFB6C1"; ctx.lineWidth = lwThick * 1.5; ctx.strokeText(line, 0, y);
      ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      const kawG = ctx.createLinearGradient(-maxTextWidth / 2, y, maxTextWidth / 2, y);
      kawG.addColorStop(0, "#FFC0CB"); kawG.addColorStop(0.5, "#B0E0E6"); kawG.addColorStop(1, "#E6E6FA");
      ctx.fillStyle = kawG; ctx.fillText(line, 0, y);
      break;
    }
    case "cosmic_nebula": {
      ctx.shadowColor = "#9932CC"; ctx.shadowBlur = 30;
      const nebG = ctx.createLinearGradient(-maxTextWidth / 2, y, maxTextWidth / 2, y);
      nebG.addColorStop(0, "#4B0082"); nebG.addColorStop(0.5, "#8A2BE2"); nebG.addColorStop(1, "#FF1493");
      ctx.strokeStyle = "#000000"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      ctx.fillStyle = nebG; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "graffiti_tag": {
      ctx.strokeStyle = "#000000"; ctx.lineWidth = lwThick * 2; ctx.strokeText(line, 0, y);
      const tagG = ctx.createLinearGradient(0, y - fontSize * 0.5, 0, y + fontSize * 0.5);
      tagG.addColorStop(0, "#00FFCC"); tagG.addColorStop(0.5, "#3399FF"); tagG.addColorStop(1, "#9900FF");
      ctx.fillStyle = tagG; ctx.fillText(line, 0, y);
      ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = 1.5; ctx.strokeText(line, 0, y);
      break;
    }
    case "pop_art_dots": {
      ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fillText(line, 6, y + 6);
      ctx.strokeStyle = "#000000"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      ctx.fillStyle = "#FF0033"; ctx.fillText(line, 0, y);
      ctx.strokeStyle = "#FFCC00"; ctx.lineWidth = 2; ctx.strokeText(line, -1, y - 1);
      break;
    }
    case "golden_glow": {
      ctx.shadowColor = "#FFD700"; ctx.shadowBlur = 35;
      const goldG = ctx.createLinearGradient(0, y - fontSize * 0.5, 0, y + fontSize * 0.5);
      goldG.addColorStop(0, "#FFE57F"); goldG.addColorStop(0.5, "#FFC107"); goldG.addColorStop(1, "#FF8F00");
      ctx.strokeStyle = "#4A2800"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      ctx.fillStyle = goldG; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "frozen_frost": {
      ctx.shadowColor = "#E0F7FA"; ctx.shadowBlur = 25;
      const frostG = ctx.createLinearGradient(0, y - fontSize * 0.5, 0, y + fontSize * 0.5);
      frostG.addColorStop(0, "#FFFFFF"); frostG.addColorStop(0.5, "#B2EBF2"); frostG.addColorStop(1, "#4DD0E1");
      ctx.strokeStyle = "#006064"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      ctx.fillStyle = frostG; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "midnight_cyber": {
      ctx.shadowColor = "#7C4DFF"; ctx.shadowBlur = 30;
      const midG = ctx.createLinearGradient(-maxTextWidth / 2, y, maxTextWidth / 2, y);
      midG.addColorStop(0, "#180033"); midG.addColorStop(0.5, "#651FFF"); midG.addColorStop(1, "#00E5FF");
      ctx.strokeStyle = "#0A001A"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      ctx.fillStyle = midG; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "cutout_newspaper": {
      ctx.fillStyle = "#111111"; ctx.fillText(line, 4, y + 4);
      ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = lwThick * 1.5; ctx.strokeText(line, 0, y);
      ctx.strokeStyle = "#000000"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      ctx.fillStyle = "#F5F5DC"; ctx.fillText(line, 0, y);
      ctx.fillStyle = "#000000"; ctx.fillText(line, 0, y);
      break;
    }
    case "origami_folded": {
      ctx.strokeStyle = "#000000"; ctx.lineWidth = lw; ctx.strokeText(line, 0, y);
      const oriG = ctx.createLinearGradient(0, y - fontSize * 0.5, 0, y + fontSize * 0.5);
      oriG.addColorStop(0, "#FF6B6B"); oriG.addColorStop(0.5, "#EE5253"); oriG.addColorStop(1, "#FF9FF3");
      ctx.fillStyle = oriG; ctx.fillText(line, 0, y);
      ctx.fillStyle = "rgba(0,0,0,0.15)"; ctx.fillText(line, 2, y + 3);
      break;
    }
    case "chunky_3d": {
      const chDepth = Math.max(10, Math.floor(fontSize / 8));
      for (let d = chDepth; d >= 1; d--) {
        ctx.fillStyle = d % 2 === 0 ? "#FF0055" : "#000000";
        ctx.fillText(line, d * 1.5, y + d * 1.5);
      }
      ctx.strokeStyle = "#000000"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      ctx.fillStyle = "#FFE600"; ctx.fillText(line, 0, y);
      break;
    }
    case "soft_cloud": {
      ctx.shadowColor = "rgba(0,191,255,0.4)"; ctx.shadowBlur = 25;
      ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = lwThick * 2; ctx.strokeText(line, 0, y);
      ctx.strokeStyle = "#87CEEB"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      const cldG = ctx.createLinearGradient(0, y - fontSize * 0.5, 0, y + fontSize * 0.5);
      cldG.addColorStop(0, "#FFFFFF"); cldG.addColorStop(1, "#E0F7FA");
      ctx.fillStyle = cldG; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "retro_tv": {
      ctx.fillStyle = "rgba(255,0,0,0.7)"; ctx.fillText(line, -3, y);
      ctx.fillStyle = "rgba(0,0,255,0.7)"; ctx.fillText(line, 3, y);
      ctx.strokeStyle = "#000000"; ctx.lineWidth = lw; ctx.strokeText(line, 0, y);
      ctx.fillStyle = "#FFFFFF"; ctx.fillText(line, 0, y);
      break;
    }
    case "candy_cane": {
      ctx.strokeStyle = "#000000"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      ctx.fillStyle = "#FF0033"; ctx.fillText(line, 0, y);
      ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = lw * 0.8; ctx.strokeText(line, -1, y - 1);
      break;
    }
    case "extrude3d_v2": {
      const depth = Math.max(12, Math.floor(fontSize / 9));
      for (let d = depth; d >= 1; d--) {
        const shade = lerpColor("#110022", "#440066", d / depth);
        ctx.fillStyle = shade;
        ctx.fillText(line, d * 1.8, y + d * 1.8);
      }
      ctx.strokeStyle = "#0B0014";
      ctx.lineWidth = lwThick;
      ctx.lineJoin = "round";
      ctx.strokeText(line, 0, y);
      const extG = ctx.createLinearGradient(0, y - fontSize * 0.5, 0, y + fontSize * 0.5);
      extG.addColorStop(0, "#FF007F");
      extG.addColorStop(0.5, "#7928CA");
      extG.addColorStop(1, "#00DFD8");
      ctx.fillStyle = extG;
      ctx.fillText(line, 0, y);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.6)";
      ctx.lineWidth = lw * 0.5;
      ctx.strokeText(line, -1, y - 1);
      break;
    }
    case "chromatic_glitch": {
      ctx.fillStyle = "rgba(255, 0, 55, 0.85)";
      ctx.fillText(line, -4, y - 1);
      ctx.fillStyle = "rgba(0, 240, 255, 0.85)";
      ctx.fillText(line, 4, y + 1);
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = lwThick;
      ctx.strokeText(line, 0, y);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText(line, 0, y);
      ctx.strokeStyle = "rgba(0, 0, 0, 0.35)";
      ctx.lineWidth = 1;
      for (let s = y - fontSize * 0.5; s < y + fontSize * 0.5; s += 4) {
        ctx.beginPath();
        ctx.moveTo(-maxTextWidth / 2, s);
        ctx.lineTo(maxTextWidth / 2, s);
        ctx.stroke();
      }
      break;
    }
    case "liquid_gold": {
      ctx.fillStyle = "rgba(100, 70, 0, 0.5)";
      ctx.fillText(line, 5, y + 6);
      ctx.strokeStyle = "#3A2800";
      ctx.lineWidth = lwThick * 1.4;
      ctx.lineJoin = "round";
      ctx.strokeText(line, 0, y);
      const goldG = ctx.createLinearGradient(-maxTextWidth / 3, y - fontSize * 0.5, maxTextWidth / 3, y + fontSize * 0.5);
      goldG.addColorStop(0, "#BF953F");
      goldG.addColorStop(0.25, "#FCF6BA");
      goldG.addColorStop(0.5, "#B38728");
      goldG.addColorStop(0.75, "#FBF5B7");
      goldG.addColorStop(1, "#AA771C");
      ctx.fillStyle = goldG;
      ctx.fillText(line, 0, y);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
      ctx.lineWidth = lw * 0.6;
      ctx.strokeText(line, -1, y - 1);
      break;
    }
    case "fire_inferno_v2": {
      ctx.shadowColor = "#FF3300";
      ctx.shadowBlur = 35;
      ctx.strokeStyle = "#330000";
      ctx.lineWidth = lwThick * 1.5;
      ctx.strokeText(line, 0, y);
      const fireG = ctx.createLinearGradient(0, y + fontSize * 0.4, 0, y - fontSize * 0.6);
      fireG.addColorStop(0, "#CC0000");
      fireG.addColorStop(0.4, "#FF4500");
      fireG.addColorStop(0.7, "#FFA500");
      fireG.addColorStop(1, "#FFFF66");
      ctx.fillStyle = fireG;
      ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      break;
    }
    case "glassmorphism_v2": {
      ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
      ctx.fillText(line, 4, y + 4);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
      ctx.lineWidth = lwThick;
      ctx.strokeText(line, 0, y);
      const glassG = ctx.createLinearGradient(0, y - fontSize * 0.5, 0, y + fontSize * 0.5);
      glassG.addColorStop(0, "rgba(255, 255, 255, 0.95)");
      glassG.addColorStop(1, "rgba(200, 230, 255, 0.8)");
      ctx.fillStyle = glassG;
      ctx.fillText(line, 0, y);
      break;
    }
    case "diecut_badge": {
      ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
      ctx.shadowBlur = 15;
      ctx.shadowOffsetY = 6;
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = lwThick * 2.2;
      ctx.lineJoin = "round";
      ctx.strokeText(line, 0, y);
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.strokeStyle = "#1A1A1A";
      ctx.lineWidth = lw * 0.8;
      ctx.strokeText(line, 0, y);
      ctx.fillStyle = fillColor || "#FF1493";
      ctx.fillText(line, 0, y);
      break;
    }
    // ─── NEW TXT 2.0 STYLES ───────────────────────────────────────────────

    case "hologram": {
      // Blue-cyan scanline hologram with RGB shift
      const hg = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      hg.addColorStop(0, "#00ffe0"); hg.addColorStop(0.4, "#0088ff"); hg.addColorStop(1, "#cc00ff");
      ctx.strokeStyle = "rgba(0,200,255,0.5)"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = hg; ctx.fillText(line, 0, y);
      // Scanline overlay
      ctx.fillStyle = "rgba(0,255,200,0.12)";
      for (let sl = Math.floor(y - fontSize * 0.6); sl < y + fontSize * 0.6; sl += 4) {
        ctx.fillRect(-maxTextWidth / 2, sl, maxTextWidth, 2);
      }
      ctx.shadowColor = "#00ffe0"; ctx.shadowBlur = 20; ctx.fillStyle = hg; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "liquid_chrome_v2": {
      // Mercury-like flowing chrome with full-spectrum rainbow reflection
      const cg = ctx.createLinearGradient(0, y - fontSize * 0.7, 0, y + fontSize * 0.7);
      cg.addColorStop(0, "#1a1a1a"); cg.addColorStop(0.12, "#888");
      cg.addColorStop(0.22, "#eee"); cg.addColorStop(0.3, "#fff");
      cg.addColorStop(0.35, "rgba(255,100,100,0.8)"); cg.addColorStop(0.45, "rgba(255,255,0,0.8)");
      cg.addColorStop(0.55, "rgba(0,255,180,0.8)"); cg.addColorStop(0.65, "rgba(0,100,255,0.8)");
      cg.addColorStop(0.75, "#ddd"); cg.addColorStop(0.88, "#999"); cg.addColorStop(1, "#333");
      ctx.strokeStyle = "#222"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = cg; ctx.fillText(line, 0, y);
      break;
    }
    case "embroidery": {
      // Stitched look: thick multi-pass strokes in alternating colors
      const eColors = [fillColor, darkenColor(fillColor, 0.3), lightenColor(fillColor, 0.4)];
      for (let ep = 0; ep < 3; ep++) {
        ctx.strokeStyle = eColors[ep % eColors.length];
        ctx.lineWidth = Math.max(3, fontSize / 18) * (3 - ep) * 0.7;
        ctx.lineJoin = "round"; ctx.lineCap = "round";
        ctx.setLineDash([fontSize * 0.1, fontSize * 0.04]);
        ctx.strokeText(line, ep * 0.8, y + ep * 0.6);
      }
      ctx.setLineDash([]);
      ctx.fillStyle = fillColor; ctx.fillText(line, 0, y);
      break;
    }
    case "graffiti_spray": {
      // Street art spray paint: fuzzy edges + colour bleed
      const gc = gradientPair ? gradientPair[0] : fillColor;
      for (let gs = 0; gs < 6; gs++) {
        const ox = (Math.random() - 0.5) * fontSize * 0.12;
        const oy = (Math.random() - 0.5) * fontSize * 0.12;
        ctx.globalAlpha = 0.12;
        ctx.fillStyle = darkenColor(gc, 0.5); ctx.fillText(line, ox, y + oy);
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "#000"; ctx.lineWidth = lw; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      if (gradientPair) {
        const g = ctx.createLinearGradient(-maxTextWidth / 2, y - fontSize, maxTextWidth / 2, y + fontSize);
        g.addColorStop(0, gradientPair[0]); g.addColorStop(1, gradientPair[1]);
        ctx.fillStyle = g;
      } else { ctx.fillStyle = gc; }
      ctx.fillText(line, 0, y);
      break;
    }
    case "newspaper_clip": {
      // Old newspaper clipping: black, thin, serif feel
      ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 4; ctx.shadowOffsetX = 1; ctx.shadowOffsetY = 1;
      ctx.strokeStyle = "#1a1a1a"; ctx.lineWidth = Math.max(1.5, fontSize / 40); ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = "#0d0d0d"; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "typewriter": {
      // Monospace inked typewriter
      const tRgb = hexToRgb("#1a0a00");
      ctx.strokeStyle = `rgba(${tRgb.r},${tRgb.g},${tRgb.b},0.4)`; ctx.lineWidth = Math.max(2, fontSize / 22); ctx.strokeText(line, 0, y);
      ctx.fillStyle = "#1a0a00"; ctx.fillText(line, 0, y);
      // Inky smudge on a few chars
      ctx.fillStyle = "rgba(10,0,0,0.08)"; ctx.fillText(line, 1, y + 1);
      break;
    }
    case "stamp": {
      // Bold ink stamp: slightly rotated, double outline
      ctx.strokeStyle = "#CC0000"; ctx.lineWidth = Math.max(6, fontSize / 8); ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.strokeStyle = "#FF3333"; ctx.lineWidth = Math.max(3, fontSize / 16); ctx.strokeText(line, 0, y);
      const stRgb = hexToRgb("#CC0000");
      ctx.fillStyle = `rgba(${stRgb.r},${stRgb.g},${stRgb.b},0.9)`; ctx.fillText(line, 0, y);
      break;
    }
    case "ransom_note": {
      // Cut-from-magazine look: each char could be different but we approximate
      ctx.strokeStyle = "#000"; ctx.lineWidth = Math.max(5, fontSize / 10); ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      const rnColors = ["#ff2020","#0080ff","#00cc44","#ffcc00","#ff6600","#ff00ff"];
      const rnG = ctx.createLinearGradient(-maxTextWidth / 2, y, maxTextWidth / 2, y);
      rnG.addColorStop(0, rnColors[0]); rnG.addColorStop(0.33, rnColors[2]);
      rnG.addColorStop(0.66, rnColors[3]); rnG.addColorStop(1, rnColors[1]);
      ctx.fillStyle = rnG; ctx.fillText(line, 0, y);
      break;
    }
    case "chalk_board": {
      // Chalk on slate: rough white strokes
      ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = lwThick * 1.5; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.strokeStyle = "rgba(255,255,255,0.6)"; ctx.lineWidth = lw; ctx.strokeText(line, 0, y);
      ctx.fillStyle = "rgba(255,255,255,0.92)"; ctx.fillText(line, 0, y);
      break;
    }
    case "woodburn": {
      // Pyrography / wood carving: dark brown multi-depth
      const depth = Math.max(6, fontSize / 14);
      for (let d = depth; d >= 1; d--) {
        const t = d / depth;
        ctx.fillStyle = `rgba(${Math.round(60 + 40 * t)},${Math.round(25 + 15 * t)},5,${0.8 - t * 0.3})`;
        ctx.fillText(line, d * 0.7, y + d * 0.7);
      }
      ctx.fillStyle = "#3e1a00"; ctx.fillText(line, 0, y);
      break;
    }
    case "neon_sign_v2": {
      // Tube neon with flicker & warm glow halo
      const nc = gradientPair ? gradientPair[0] : "#ff3aff";
      const nRgb = hexToRgb(nc);
      ctx.shadowColor = nc; ctx.shadowBlur = 60; ctx.globalAlpha = 0.7;
      ctx.fillStyle = `rgba(${nRgb.r},${nRgb.g},${nRgb.b},0.3)`; ctx.fillText(line, 0, y);
      ctx.shadowBlur = 30; ctx.globalAlpha = 0.9; ctx.fillText(line, 0, y);
      ctx.shadowBlur = 12; ctx.globalAlpha = 1;
      ctx.strokeStyle = darkenColor(nc, 0.2); ctx.lineWidth = Math.max(2, fontSize / 30); ctx.strokeText(line, 0, y);
      ctx.fillStyle = "#fff"; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "terminal": {
      // Green-on-black terminal / console text
      ctx.fillStyle = "rgba(0,255,80,0.12)"; ctx.fillText(line, 2, y + 2);
      ctx.strokeStyle = "#003300"; ctx.lineWidth = lw; ctx.strokeText(line, 0, y);
      ctx.shadowColor = "#00ff50"; ctx.shadowBlur = 10;
      ctx.fillStyle = "#00ff50"; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "blueprint": {
      // Technical drawing on blueprint: white on blue
      ctx.strokeStyle = "#1a3a7a"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      ctx.strokeStyle = "rgba(255,255,255,0.6)"; ctx.lineWidth = Math.max(1, fontSize / 40);
      ctx.setLineDash([fontSize * 0.08, fontSize * 0.04]);
      ctx.strokeText(line, 0, y); ctx.setLineDash([]);
      ctx.fillStyle = "#ffffff"; ctx.fillText(line, 0, y);
      break;
    }
    case "manga_scream": {
      // Manga bold impact with dramatic thickness
      for (let ms = 5; ms >= 1; ms--) {
        ctx.strokeStyle = ms > 3 ? "#000" : "#fff";
        ctx.lineWidth = Math.max(ms * 4, fontSize / 6 * ms);
        ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      }
      ctx.fillStyle = fillColor || "#ff2020"; ctx.fillText(line, 0, y);
      break;
    }
    case "bollywood_poster": {
      // Film poster: gold + deep red with bold depth
      const bDepth = Math.max(8, fontSize / 10);
      for (let d = bDepth; d >= 1; d--) {
        ctx.fillStyle = lerpColor("#cc0000", "#7a0000", d / bDepth);
        ctx.fillText(line, d, y + d);
      }
      const bg = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      bg.addColorStop(0, "#ffd700"); bg.addColorStop(0.4, "#fff176"); bg.addColorStop(1, "#ff8f00");
      ctx.strokeStyle = "#7a0000"; ctx.lineWidth = lw; ctx.strokeText(line, 0, y);
      ctx.fillStyle = bg; ctx.fillText(line, 0, y);
      break;
    }
    case "desi_truck": {
      // Pakistani truck art: multi-colour border + vivid fill
      const tcols = ["#ff0000","#00cc00","#0000ff","#ff9900","#ff00ff"];
      for (let ti = 4; ti >= 0; ti--) {
        ctx.strokeStyle = tcols[ti % tcols.length];
        ctx.lineWidth = Math.max(2, (5 - ti) * fontSize / 30);
        ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      }
      ctx.fillStyle = "#ffffff"; ctx.fillText(line, 0, y);
      break;
    }
    case "mosaic": {
      // Tiled mosaic: hard-edge gradient fill
      const mg = ctx.createLinearGradient(-maxTextWidth / 2, y - fontSize * 0.6, maxTextWidth / 2, y + fontSize * 0.6);
      mg.addColorStop(0, "#e040fb"); mg.addColorStop(0.25, "#2979ff"); mg.addColorStop(0.5, "#00e676");
      mg.addColorStop(0.75, "#ffea00"); mg.addColorStop(1, "#ff3d00");
      ctx.strokeStyle = "#111"; ctx.lineWidth = Math.max(3, fontSize / 20); ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = mg; ctx.fillText(line, 0, y);
      break;
    }
    case "smoke_text": {
      // Soft dissolving smoke
      for (let sm = 5; sm >= 1; sm--) {
        ctx.globalAlpha = 0.08 * sm;
        ctx.fillStyle = "#aaaaaa";
        ctx.fillText(line, (Math.random() - 0.5) * sm * 4, y - sm * 3);
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "rgba(180,180,180,0.4)"; ctx.lineWidth = lw; ctx.strokeText(line, 0, y);
      ctx.fillStyle = "rgba(220,220,220,0.9)"; ctx.fillText(line, 0, y);
      break;
    }
    case "diamond_plate": {
      // Industrial silver embossed look
      const dpG = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      dpG.addColorStop(0, "#aaa"); dpG.addColorStop(0.15, "#fff");
      dpG.addColorStop(0.35, "#ccc"); dpG.addColorStop(0.55, "#888");
      dpG.addColorStop(0.75, "#bbb"); dpG.addColorStop(1, "#555");
      ctx.strokeStyle = "#222"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      ctx.fillStyle = dpG; ctx.fillText(line, 0, y);
      ctx.strokeStyle = "rgba(255,255,255,0.3)"; ctx.lineWidth = 1.5; ctx.strokeText(line, -1, y - 1);
      break;
    }
    case "stained_glass": {
      // Stained glass: segmented rainbow, dark outline
      const sgStops = ["#ff0000","#ff8800","#ffff00","#00cc00","#0066ff","#8800ff"];
      const sgG = ctx.createLinearGradient(-maxTextWidth / 2, y, maxTextWidth / 2, y);
      sgStops.forEach((c, i) => sgG.addColorStop(i / (sgStops.length - 1), c));
      ctx.strokeStyle = "#000"; ctx.lineWidth = Math.max(4, fontSize / 14); ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = sgG; ctx.fillText(line, 0, y);
      ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = 1; ctx.strokeText(line, 0, y);
      break;
    }
    case "aurora": {
      // Northern lights flowing gradient
      const aG = ctx.createLinearGradient(-maxTextWidth / 2, y - fontSize, maxTextWidth / 2, y + fontSize);
      aG.addColorStop(0, "#00ff87"); aG.addColorStop(0.3, "#60efff");
      aG.addColorStop(0.6, "#9b59ff"); aG.addColorStop(1, "#00ff87");
      ctx.shadowColor = "#00ff87"; ctx.shadowBlur = 30;
      ctx.strokeStyle = "rgba(0,80,60,0.5)"; ctx.lineWidth = lw; ctx.strokeText(line, 0, y);
      ctx.fillStyle = aG; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "sand_writing": {
      // Beach sand warm texture
      const swG = ctx.createLinearGradient(0, y - fontSize * 0.5, 0, y + fontSize * 0.5);
      swG.addColorStop(0, "#e8d5a3"); swG.addColorStop(0.5, "#c8a870"); swG.addColorStop(1, "#a07840");
      ctx.strokeStyle = "#6b4c1e"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = swG; ctx.fillText(line, 0, y);
      // Sandy noise dots
      ctx.fillStyle = "rgba(100,70,20,0.12)";
      for (let sd = 0; sd < 8; sd++) {
        ctx.beginPath();
        ctx.arc(Math.random() * maxTextWidth - maxTextWidth / 2, y + (Math.random() - 0.5) * fontSize * 0.8, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "ice_cream_drip": {
      // Pastel dripping ice cream
      const icColors: [string, string][] = [["#ff9de2","#b3e8ff"],["#ffe0b2","#fff9c4"],["#c8e6c9","#e1bee7"]];
      const [icC1, icC2] = icColors[Math.floor(Math.random() * icColors.length)];
      const icG = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      icG.addColorStop(0, icC1); icG.addColorStop(1, icC2);
      ctx.strokeStyle = darkenColor(icC1, 0.3); ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = icG; ctx.fillText(line, 0, y);
      ctx.shadowColor = icC1; ctx.shadowBlur = 15; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "pixel_retro": {
      // 8-bit pixel: hard edges, high contrast
      ctx.imageSmoothingEnabled = false;
      ctx.strokeStyle = "#000"; ctx.lineWidth = Math.max(5, fontSize / 12); ctx.lineJoin = "miter"; ctx.strokeText(line, 0, y);
      const prG = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.4);
      prG.addColorStop(0, "#00ff00"); prG.addColorStop(1, "#006600");
      ctx.fillStyle = prG; ctx.fillText(line, 0, y);
      break;
    }
    case "circuit_board": {
      // PCB trace: green glowing on dark
      ctx.strokeStyle = "#004400"; ctx.lineWidth = lwThick; ctx.strokeText(line, 0, y);
      ctx.shadowColor = "#00ff44"; ctx.shadowBlur = 18;
      ctx.strokeStyle = "#00cc33"; ctx.lineWidth = lw; ctx.strokeText(line, 0, y);
      ctx.fillStyle = "#00ff44"; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "vaporwave_v2": {
      // Retrowave pink-blue grid aesthetic
      const vG = ctx.createLinearGradient(-maxTextWidth / 2, y - fontSize * 0.6, maxTextWidth / 2, y + fontSize * 0.6);
      vG.addColorStop(0, "#ff71ce"); vG.addColorStop(0.4, "#b967ff"); vG.addColorStop(1, "#01cdfe");
      ctx.strokeStyle = "#5a0066"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = vG; ctx.fillText(line, 0, y);
      ctx.shadowColor = "#ff71ce"; ctx.shadowBlur = 20; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "gold_foil_v2": {
      // Embossed raised gold foil
      const gfDepth = Math.max(5, fontSize / 16);
      for (let gd = gfDepth; gd >= 1; gd--) {
        ctx.fillStyle = lerpColor("#7a5200", "#3d2800", gd / gfDepth);
        ctx.fillText(line, gd * 0.5, y + gd * 0.5);
      }
      const gfG = ctx.createLinearGradient(0, y - fontSize * 0.6, 0, y + fontSize * 0.6);
      gfG.addColorStop(0, "#ffe566"); gfG.addColorStop(0.2, "#fffacd");
      gfG.addColorStop(0.4, "#ffd700"); gfG.addColorStop(0.6, "#fffacd");
      gfG.addColorStop(0.8, "#ffc200"); gfG.addColorStop(1, "#b8860b");
      ctx.fillStyle = gfG; ctx.fillText(line, 0, y);
      ctx.strokeStyle = "rgba(255,255,255,0.4)"; ctx.lineWidth = 1.5; ctx.strokeText(line, -0.5, y - 0.5);
      break;
    }
    case "neon_3d": {
      // Coloured 3D extrude + neon glow
      const n3dColor = gradientPair ? gradientPair[0] : fillColor;
      const n3dDepth = Math.max(8, fontSize / 12);
      for (let d = n3dDepth; d >= 1; d--) {
        ctx.fillStyle = darkenColor(n3dColor, 0.5 + (d / n3dDepth) * 0.3);
        ctx.fillText(line, d, y + d);
      }
      ctx.shadowColor = n3dColor; ctx.shadowBlur = 25;
      ctx.strokeStyle = darkenColor(n3dColor, 0.3); ctx.lineWidth = lw; ctx.strokeText(line, 0, y);
      ctx.fillStyle = n3dColor; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "sakura_text": {
      // Cherry blossom pink flowing gradient
      const skG = ctx.createLinearGradient(-maxTextWidth / 2, y - fontSize, maxTextWidth / 2, y + fontSize);
      skG.addColorStop(0, "#ffb7c5"); skG.addColorStop(0.3, "#ff85a1");
      skG.addColorStop(0.7, "#fce4ec"); skG.addColorStop(1, "#f48fb1");
      ctx.strokeStyle = "#c2185b"; ctx.lineWidth = lw; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.shadowColor = "#ff85a1"; ctx.shadowBlur = 15;
      ctx.fillStyle = skG; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
    case "lava_glow": {
      // Molten lava rising glow from bottom
      const lvG = ctx.createLinearGradient(0, y + fontSize * 0.6, 0, y - fontSize * 0.6);
      lvG.addColorStop(0, "#ff1a00"); lvG.addColorStop(0.3, "#ff6a00");
      lvG.addColorStop(0.6, "#ff9d00"); lvG.addColorStop(1, "#ffee00");
      ctx.strokeStyle = "#5a0000"; ctx.lineWidth = lwThick; ctx.lineJoin = "round"; ctx.strokeText(line, 0, y);
      ctx.shadowColor = "#ff6a00"; ctx.shadowBlur = 30;
      ctx.fillStyle = lvG; ctx.fillText(line, 0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      break;
    }
  }
}

// Global history to ensure no-repetition across sequential requests
const recentStyles: string[] = [];
const recentFonts: string[] = [];
const MAX_HISTORY_LEN = 15;

export async function generateTextSticker(text: string, forceStyle?: string, forceFont?: string): Promise<Buffer> {
  const SIZE = 1024;
  const PADDING = 80;
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext("2d");

  ctx.imageSmoothingEnabled = true;
  // TRANSPARENT background - no fill
  ctx.clearRect(0, 0, SIZE, SIZE);

  // ── AI Analysis — Blazing fast Groq design analysis ──
  const aiDesign = await analyzeTextForSticker(text);

  const isDevanagari = /[\u0900-\u097F]/.test(text);
  const devanagariFonts = ["Modak", "Kalam-Bold", "Baloo2-Regular", "Chonburi", "Mogra", "KumarOne", "Lalezar"];

  // Determine Font Family (Avoid repeats or use forced)
  let fontFamily: string;
  if (forceFont && FONT_FAMILIES.includes(forceFont)) {
    fontFamily = forceFont;
  } else if (isDevanagari) {
    fontFamily = aiDesign && devanagariFonts.includes(aiDesign.font)
      ? aiDesign.font
      : random(devanagariFonts);
  } else {
    fontFamily = aiDesign ? aiDesign.font : random(FONT_FAMILIES);
    if (recentFonts.includes(fontFamily)) {
      const availableFonts = FONT_FAMILIES.filter(f => !recentFonts.includes(f));
      if (availableFonts.length > 0) {
        fontFamily = random(availableFonts);
      }
    }
  }
  // Update Font History
  recentFonts.push(fontFamily);
  if (recentFonts.length > MAX_HISTORY_LEN) {
    recentFonts.shift();
  }

  const maxTextWidth = SIZE - PADDING * 2;
  const maxTextHeight = SIZE - PADDING * 2;
  const fontSize = autoFitFontSize(ctx, text, fontFamily, maxTextWidth, maxTextHeight);

  ctx.font = `bold ${fontSize}px "${fontFamily}", "NotoDevanagari", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const lines = wrapText(ctx, text, maxTextWidth);
  const lineHeight = fontSize * 1.15;
  const totalTextHeight = lines.length * lineHeight;

  const rotation = (randomBetween(-8, 8) * Math.PI) / 180;

  // Determine Style (Avoid repeats or use forced)
  let style: StyleType;
  if (forceStyle && STYLE_LABELS.includes(forceStyle as StyleType)) {
    style = forceStyle as StyleType;
  } else {
    let aiPickedStyle = aiDesign && STYLE_LABELS.includes(aiDesign.style as StyleType) ? aiDesign.style as StyleType : null;
    if (aiPickedStyle && !recentStyles.includes(aiPickedStyle)) {
      style = aiPickedStyle;
    } else {
      const availableStyles = STYLE_LABELS.filter(s => !recentStyles.includes(s));
      style = availableStyles.length > 0 ? random(availableStyles) : pickStyle();
    }
  }

  // Update Style History
  recentStyles.push(style);
  if (recentStyles.length > MAX_HISTORY_LEN) {
    recentStyles.shift();
  }

  // Colors from AI or random
  let fillColor = aiDesign ? aiDesign.primaryColor : random(VIBRANT_COLORS);
  let gradientPair: [string, string] | null = aiDesign?.gradientColors || null;
  let gradientTriple: [string, string, string] | null = null;

  // If no AI, randomly pick gradient
  if (!aiDesign && Math.random() > 0.35) {
    gradientPair = random(GRADIENT_PAIRS);
    fillColor = gradientPair[0];
  }
  if (style === "tri_gradient") {
    gradientTriple = random(GRADIENT_TRIPLES);
  }

  // ── Draw decorations BEHIND the text (AI-picked or random) ──
  const decoColor = gradientPair ? gradientPair[0] : fillColor;
  const decoNames = aiDesign ? aiDesign.decorations : undefined;
  drawDecorations(ctx, SIZE, decoColor, decoNames);

  // ── Render text ──
  ctx.save();
  ctx.translate(SIZE / 2, SIZE / 2);
  ctx.rotate(rotation);

  const startY = -totalTextHeight / 2 + lineHeight / 2;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const y = startY + i * lineHeight;
    ctx.save();
    renderLine(ctx, line, y, style, fillColor, gradientPair, gradientTriple, fontSize, maxTextWidth, startY, totalTextHeight);
    ctx.restore();
  }

  ctx.restore();

  // ── Draw decorations ON TOP of text (lighter, less opacity) ──
  if (Math.random() > 0.6) {
    const topDecoColor = lightenColor(decoColor, 0.3);
    const topDecos = [drawStars, drawSparkles];
    const fn = random(topDecos);
    fn(ctx, SIZE, topDecoColor);
  }

  // ── Export ──
  const pngBuffer = canvas.toBuffer("image/png");
  const webpBuffer = await sharp(pngBuffer)
    .resize(512, 512, { kernel: "lanczos3" })
    .webp({ quality: 95, effort: 0 })
    .toBuffer();

  return webpBuffer;
}

export function getFontCount(): number {
  return FONT_FAMILIES.length;
}

/**
 * Generates a pack of 4 radically distinct sticker styles for the same text in parallel.
 */
export async function generateTextStickerPack(text: string, count = 4): Promise<Buffer[]> {
  const packStyles: StyleType[] = [
    "extrude3d_v2", "liquid_gold", "fire_inferno_v2", "chromatic_glitch",
    "neon_glow", "comic_pop", "diecut_badge", "kawaii_pastel", "rainbow",
    "hologram", "bollywood_poster", "desi_truck", "circuit_board",
    "ice_cream_drip", "smoke_text", "embroidery", "manga_scream",
    "neon_3d", "stamp", "gold_foil_v2", "liquid_chrome_v2", "stained_glass",
    "aurora", "sand_writing", "lava_glow", "typewriter", "ransom_note"
  ];
  const selected = [...packStyles].sort(() => Math.random() - 0.5).slice(0, count);
  const results = await Promise.all(
    selected.map(st => generateTextSticker(text, st).catch(err => {
      console.error("[TextStickerPack] Error rendering style:", st, err);
      return null;
    }))
  );
  return results.filter((b): b is Buffer => b !== null);
}
