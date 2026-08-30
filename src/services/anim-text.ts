import type { CanvasRenderingContext2D } from "canvas";
import { TextSpec } from "./anim-ir.js";

/**
 * Text overlay v3 — Ultra-high readability, crystal-clear contrast, and smooth animations.
 *
 * Designed to make names/captions in /ani pop brilliantly over any background,
 * sticker artwork, fast particle effect, or video animation.
 */

const SIZE = 512;
const C = SIZE / 2;
const MAX_WIDTH = 460;
const TAU = Math.PI * 2;

/** Animations that transform each glyph independently. */
const PER_LETTER = new Set(["popletters", "waveletters", "dropletters", "shakeletters"]);

interface LetterTransform {
  dx: number;
  dy: number;
  rot: number;
  scale: number;
  alpha: number;
}

function letterTransform(anim: TextSpec["anim"], index: number, count: number, t: number): LetterTransform {
  const base: LetterTransform = { dx: 0, dy: 0, rot: 0, scale: 1, alpha: 1 };
  // Staggered start so letters arrive one after another cleanly
  const stagger = count <= 1 ? 0 : (index / count) * 0.35;
  const local = Math.max(0, Math.min(1, (t - stagger) / 0.35));

  switch (anim) {
    case "popletters":
      // Smooth scale-in without excessive rotation so letters stay crisp
      base.scale = local < 1 ? 0.3 + 0.7 * (1 - Math.pow(1 - local, 3)) + Math.sin(local * Math.PI) * 0.15 : 1;
      base.alpha = Math.min(1, local * 1.5);
      break;
    case "dropletters":
      // Clean drop-in without twisting letters sideways
      base.dy = (1 - Math.pow(local, 2)) * -60;
      base.alpha = local;
      break;
    case "waveletters":
      // Gentle vertical wave that keeps text perfectly legible
      base.dy = Math.sin(t * TAU * 1.5 + index * 0.45) * 6;
      break;
    case "shakeletters":
      // Subtle synced vibration without video compression blur
      base.dx = Math.sin(t * TAU * 3 + index * 0.5) * 2;
      base.dy = Math.cos(t * TAU * 3 + index * 0.5) * 2;
      break;
    default:
      break;
  }

  return base;
}

/** Applies high-contrast multi-layer fill and stroke styles. */
function paint(
  ctx: CanvasRenderingContext2D,
  spec: TextSpec,
  str: string,
  x: number,
  y: number,
  size: number
): void {
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.miterLimit = 2;

  // Base font color validation (ensure bright, punchy colors)
  let primaryHex = spec.hex || "#ffffff";
  if (primaryHex.toLowerCase() === "#000000" || primaryHex.toLowerCase() === "#111111") {
    primaryHex = "#ffffff";
  }

  switch (spec.style) {
    case "sticker": {
      // 🏷️ DIE-CUT LAPTOP STICKER (Ultra-thick white border + dark inner outline + bright fill)
      ctx.save();
      // 1. Drop shadow
      ctx.shadowColor = "rgba(0, 0, 0, 0.7)";
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;

      // 2. Thick white outer boundary
      ctx.lineWidth = Math.max(12, size * 0.30);
      ctx.strokeStyle = "#ffffff";
      ctx.strokeText(str, x, y);
      ctx.restore();

      // 3. Crisp black inner stroke
      ctx.lineWidth = Math.max(5, size * 0.12);
      ctx.strokeStyle = "#000000";
      ctx.strokeText(str, x, y);

      // 4. Vibrant face fill
      ctx.fillStyle = primaryHex;
      ctx.fillText(str, x, y);
      break;
    }

    case "neon": {
      // ⚡ GLOWING NEON (Solid dark barrier behind + vivid outer glow + bright white core)
      ctx.save();
      // 1. Heavy black contrast barrier
      ctx.lineWidth = Math.max(10, size * 0.24);
      ctx.strokeStyle = "#000000";
      ctx.strokeText(str, x, y);

      // 2. Neon glow halo
      ctx.shadowColor = primaryHex;
      ctx.shadowBlur = size * 0.45;
      ctx.lineWidth = Math.max(5, size * 0.12);
      ctx.strokeStyle = primaryHex;
      ctx.strokeText(str, x, y);
      ctx.restore();

      // 3. Bright crisp core
      ctx.fillStyle = "#ffffff";
      ctx.fillText(str, x, y);
      break;
    }

    case "gradient": {
      // 🌈 DUAL GRADIENT (Heavy dark outline + smooth punchy gradient fill)
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.75)";
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
      ctx.lineWidth = Math.max(9, size * 0.22);
      ctx.strokeStyle = "#000000";
      ctx.strokeText(str, x, y);
      ctx.restore();

      const g = ctx.createLinearGradient(0, y - size * 0.55, 0, y + size * 0.55);
      g.addColorStop(0, primaryHex);
      g.addColorStop(1, spec.hex2 || "#ff9500");
      ctx.fillStyle = g;
      ctx.fillText(str, x, y);
      break;
    }

    case "shadow3d": {
      // 🧱 3D POP (Solid layered depth extrusion + black border + bright face)
      const depth = Math.max(4, Math.floor(size * 0.10));
      const depthColor = spec.hex2 || "#000000";

      // 3D extrusion layers
      ctx.fillStyle = depthColor;
      for (let d = depth; d > 0; d--) {
        ctx.fillText(str, x + d * 0.8, y + d);
      }

      // Black outline
      ctx.lineWidth = Math.max(6, size * 0.15);
      ctx.strokeStyle = "#000000";
      ctx.strokeText(str, x, y);

      // Face fill
      ctx.fillStyle = primaryHex;
      ctx.fillText(str, x, y);
      break;
    }

    case "outline":
    default: {
      // ✨ CRISP PUNCHY OUTLINE (Default classic high-contrast sticker text)
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 4;
      ctx.lineWidth = Math.max(10, size * 0.24);
      ctx.strokeStyle = "#000000";
      ctx.strokeText(str, x, y);
      ctx.restore();

      ctx.fillStyle = primaryHex;
      ctx.fillText(str, x, y);
      break;
    }
  }
}

import type { Transform } from "./anim-ir.js";

export function drawText(
  ctx: CanvasRenderingContext2D,
  spec: TextSpec | null,
  t: number,
  motionTransform?: Transform
): void {
  if (!spec || !spec.value) return;

  let value = spec.value.trim();
  if (!value) return;

  let alpha = 1;
  let blockDy = 0;

  if (spec.anim === "typewriter") {
    const shown = Math.max(1, Math.ceil(value.length * Math.min(1, t / 0.65)));
    value = value.slice(0, shown);
  } else if (spec.anim === "blink") {
    // Gentle pulse instead of turning invisible
    alpha = 0.65 + 0.35 * Math.sin(t * TAU * 2.5);
  } else if (spec.anim === "slide") {
    const p = Math.min(1, t / 0.35);
    const ease = 1 - Math.pow(1 - p, 3);
    blockDy = (1 - ease) * 80 * (spec.position === "top" ? -1 : 1);
    alpha = ease;
  }

  if (!value) return;

  const isCenter = spec.position === "center";

  // Choose clean, readable font family
  const chosenFont = spec.font || "Anton";
  const fontChain = `900 %SIZE%px "${chosenFont}", "Anton", "BebasNeue", "Bangers", "TitanOne", "LuckiestGuy-Regular", "Fredoka-Bold", "Poppins-Bold", "Noto Sans Devanagari", sans-serif`;

  // Auto-fit calculation (starts big and bold, fits comfortably within MAX_WIDTH)
  let size = isCenter ? 96 : 80;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = fontChain.replace("%SIZE%", String(size));

  while (size > 26 && ctx.measureText(value).width > MAX_WIDTH) {
    size -= 3;
    ctx.font = fontChain.replace("%SIZE%", String(size));
  }

  ctx.save();

  if (isCenter && motionTransform) {
    const tr = motionTransform;
    ctx.translate(C + (tr.x || 0), C + (tr.y || 0));
    if (tr.rot) ctx.rotate((tr.rot * Math.PI) / 180);
    const scaleX = (tr.scale || 1) * (tr.scaleX || 1);
    const scaleY = (tr.scale || 1) * (tr.scaleY || 1);
    if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
    ctx.globalAlpha = Math.max(0.1, Math.min(1, alpha * (tr.alpha ?? 1)));

    if (!PER_LETTER.has(spec.anim)) {
      paint(ctx, spec, value, 0, blockDy, size);
      ctx.restore();
      return;
    }

    const chars = Array.from(value);
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const total = widths.reduce((a, b) => a + b, 0);
    let cursor = -total / 2;

    for (let i = 0; i < chars.length; i++) {
      const w = widths[i];
      const cx = cursor + w / 2;
      cursor += w;
      if (chars[i] === " ") continue;

      const lt = letterTransform(spec.anim, i, chars.length, t);
      ctx.save();
      ctx.globalAlpha = Math.max(0.1, Math.min(1, alpha * lt.alpha));
      ctx.translate(cx + lt.dx, blockDy + lt.dy);
      if (lt.rot !== 0) ctx.rotate((lt.rot * Math.PI) / 180);
      if (lt.scale !== 1) ctx.scale(lt.scale, lt.scale);
      paint(ctx, spec, chars[i], 0, 0, size);
      ctx.restore();
    }

    ctx.restore();
    return;
  }

  const baseY = spec.position === "top" ? 72 : spec.position === "center" ? C : SIZE - 68;
  ctx.globalAlpha = Math.max(0.1, Math.min(1, alpha));

  if (!PER_LETTER.has(spec.anim)) {
    paint(ctx, spec, value, C, baseY + blockDy, size);
    ctx.restore();
    return;
  }

  // Per-letter: lay glyphs out left to right using individual character advance widths
  const chars = Array.from(value);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0);
  let cursor = C - total / 2;

  ctx.textAlign = "center";
  for (let i = 0; i < chars.length; i++) {
    const w = widths[i];
    const cx = cursor + w / 2;
    cursor += w;
    if (chars[i] === " ") continue;

    const lt = letterTransform(spec.anim, i, chars.length, t);
    ctx.save();
    ctx.globalAlpha = Math.max(0.1, Math.min(1, alpha * lt.alpha));
    ctx.translate(cx + lt.dx, baseY + blockDy + lt.dy);
    if (lt.rot !== 0) ctx.rotate((lt.rot * Math.PI) / 180);
    if (lt.scale !== 1) ctx.scale(lt.scale, lt.scale);
    paint(ctx, spec, chars[i], 0, 0, size);
    ctx.restore();
  }

  ctx.restore();
}
