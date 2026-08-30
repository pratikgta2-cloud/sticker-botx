import type { CanvasRenderingContext2D } from "canvas";
import { SceneSpec, EffectSpec, EffectType } from "./anim-ir.js";

/**
 * Background layers and effect overlays — all drawn with node-canvas, so they
 * cost nothing and need no assets.
 *
 * Backgrounds go behind the subject, overlays in front. Two effects
 * (`screenshake`, `motionblur`) are not drawn here because they act on the whole
 * frame; the renderer handles those.
 */

const SIZE = 512;
const C = SIZE / 2;
const TAU = Math.PI * 2;

function hexToRgb(h: string): { r: number; g: number; b: number } {
  const s = h.replace("#", "");
  return {
    r: parseInt(s.slice(0, 2), 16) || 0,
    g: parseInt(s.slice(2, 4), 16) || 0,
    b: parseInt(s.slice(4, 6), 16) || 0,
  };
}

function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function pseudo(i: number, salt = 0): number {
  const x = Math.sin(i * 91.7 + salt * 47.3 + 11.7) * 43758.5453;
  return x - Math.floor(x);
}

// ═══════════════════════════════════════
//  Backgrounds
// ═══════════════════════════════════════

/**
 * Fades the background out toward the rim so the corners stay fully
 * transparent. Without this a background turns the sticker into an opaque
 * square, which looks wrong in Telegram — stickers should read as die-cut.
 */
function maskBackgroundToDisc(ctx: CanvasRenderingContext2D): void {
  const g = ctx.createRadialGradient(C, C, 140, C, C, 268);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(0.75, "rgba(0,0,0,0.55)");
  g.addColorStop(1, "rgba(0,0,0,1)");
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.globalCompositeOperation = "source-over";
}

export function drawBackground(ctx: CanvasRenderingContext2D, scene: SceneSpec, t: number): void {
  if (scene.background === "none") return;

  const cycles = Math.max(1, Math.round(scene.speed));
  const phase = t * TAU * cycles;
  const hex = scene.hex;

  switch (scene.background) {
    case "speedlines": {
      // radial motion lines, thicker toward the rim
      const lines = 40;
      ctx.save();
      ctx.translate(C, C);
      for (let i = 0; i < lines; i++) {
        const ang = (i / lines) * TAU + t * 0.4;
        const seed = pseudo(i);
        const inner = 130 + seed * 70;
        const outer = 300 + seed * 60;
        ctx.strokeStyle = rgba(hex, 0.1 + 0.28 * seed);
        ctx.lineWidth = 2 + seed * 7;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * inner, Math.sin(ang) * inner);
        ctx.lineTo(Math.cos(ang) * outer, Math.sin(ang) * outer);
        ctx.stroke();
      }
      ctx.restore();
      break;
    }

    case "radialburst": {
      const wedges = 16;
      ctx.save();
      ctx.translate(C, C);
      ctx.rotate(phase * 0.15);
      for (let i = 0; i < wedges; i++) {
        const a0 = (i / wedges) * TAU;
        const a1 = a0 + TAU / wedges / 2;
        ctx.fillStyle = rgba(hex, 0.16 + 0.1 * Math.sin(phase + i));
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 380, a0, a1);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      break;
    }

    case "halftone": {
      const step = 26;
      const wobble = Math.sin(phase) * 3;
      for (let y = 0; y < SIZE + step; y += step) {
        for (let x = 0; x < SIZE + step; x += step) {
          const d = Math.hypot(x - C, y - C) / C;
          const r = Math.max(0, (1.15 - d) * 9 + wobble);
          if (r <= 0.4) continue;
          ctx.fillStyle = rgba(hex, 0.3);
          ctx.beginPath();
          ctx.arc(x, y, r, 0, TAU);
          ctx.fill();
        }
      }
      break;
    }

    case "gradientsweep": {
      const shift = (t * cycles) % 1;
      const g = ctx.createLinearGradient(0, SIZE * (shift - 1), SIZE, SIZE * shift);
      g.addColorStop(0, rgba(hex, 0));
      g.addColorStop(0.45, rgba(hex, 0.38));
      g.addColorStop(1, rgba(hex, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, SIZE, SIZE);
      break;
    }

    case "starfield": {
      for (let i = 0; i < 60; i++) {
        const seed = pseudo(i);
        const seed2 = pseudo(i, 3);
        const x = seed * SIZE;
        const y = (seed2 * SIZE + t * cycles * SIZE * (0.3 + seed * 0.5)) % SIZE;
        const r = 0.8 + seed2 * 2.4;
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(phase * (0.5 + seed) + i));
        ctx.fillStyle = rgba(hex, tw * 0.85);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
      }
      break;
    }

    case "confetti": {
      const palette = ["#ff3d71", "#ffd60a", "#3ddc84", "#0a84ff", "#bf5af2", "#ff9500"];
      for (let i = 0; i < 34; i++) {
        const seed = pseudo(i);
        const seed2 = pseudo(i, 5);
        const x = seed * SIZE + Math.sin(phase + i) * 16;
        const y = (seed2 * SIZE + t * cycles * SIZE * (0.6 + seed * 0.8)) % (SIZE + 40) - 20;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(phase * (0.5 + seed) + i);
        ctx.fillStyle = palette[i % palette.length];
        ctx.globalAlpha = 0.85;
        ctx.fillRect(-4, -8, 8, 16);
        ctx.restore();
      }
      break;
    }

    case "spotlight": {
      const r = 200 + Math.sin(phase) * 22;
      const g = ctx.createRadialGradient(C, C * 0.92, 20, C, C, r);
      g.addColorStop(0, rgba(hex, 0.42));
      g.addColorStop(0.6, rgba(hex, 0.14));
      g.addColorStop(1, rgba(hex, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, SIZE, SIZE);
      break;
    }

    case "grid": {
      // vaporwave perspective floor
      const horizon = 300;
      ctx.strokeStyle = rgba(hex, 0.5);
      ctx.lineWidth = 2;
      for (let i = -8; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(C + i * 26, horizon);
        ctx.lineTo(C + i * 130, SIZE + 40);
        ctx.stroke();
      }
      const scroll = (t * cycles) % 1;
      for (let i = 0; i < 9; i++) {
        const p = (i + scroll) / 9;
        const y = horizon + Math.pow(p, 2.1) * (SIZE - horizon + 60);
        ctx.globalAlpha = 1 - p * 0.55;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(SIZE, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      break;
    }

    case "shockwave": {
      for (let ring = 0; ring < 3; ring++) {
        const p = ((t * cycles + ring / 3) % 1);
        const r = p * 300;
        ctx.strokeStyle = rgba(hex, (1 - p) * 0.55);
        ctx.lineWidth = 4 + (1 - p) * 12;
        ctx.beginPath();
        ctx.arc(C, C, r, 0, TAU);
        ctx.stroke();
      }
      break;
    }

    case "vignettepulse": {
      const strength = 0.42 + 0.2 * Math.sin(phase);
      const g = ctx.createRadialGradient(C, C, 110, C, C, 340);
      g.addColorStop(0, rgba(hex, 0));
      g.addColorStop(1, rgba(hex, strength));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, SIZE, SIZE);
      break;
    }

    case "rain": {
      ctx.strokeStyle = rgba(hex, 0.45);
      ctx.lineWidth = 2;
      for (let i = 0; i < 42; i++) {
        const seed = pseudo(i);
        const x = seed * SIZE + 14;
        const y = (pseudo(i, 7) * SIZE + t * cycles * SIZE * 1.6) % (SIZE + 60) - 30;
        const len = 20 + seed * 26;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 6, y + len);
        ctx.stroke();
      }
      break;
    }

    case "matrix": {
      // falling green binary stream columns
      ctx.fillStyle = rgba(hex, 0.7);
      ctx.font = '12px monospace';
      const cols = 24;
      for (let i = 0; i < cols; i++) {
        const x = (i / cols) * SIZE + 8;
        const speed = 0.8 + pseudo(i, 3) * 1.2;
        const startY = ((t * cycles * speed + pseudo(i, 9)) % 1) * (SIZE + 100) - 50;
        for (let j = 0; j < 8; j++) {
          const y = startY - j * 16;
          if (y > 0 && y < SIZE) {
            ctx.globalAlpha = (1 - j / 8) * 0.85;
            ctx.fillText((i + j) % 2 === 0 ? "1" : "0", x, y);
          }
        }
      }
      ctx.globalAlpha = 1;
      break;
    }

    case "cybergrid": {
      // 3D perspective glowing grid with horizon
      const horizon = 260;
      ctx.strokeStyle = rgba(hex, 0.65);
      ctx.lineWidth = 2;
      for (let i = -10; i <= 10; i++) {
        ctx.beginPath();
        ctx.moveTo(C + i * 18, horizon);
        ctx.lineTo(C + i * 160, SIZE + 40);
        ctx.stroke();
      }
      const offset = (t * cycles) % 1;
      for (let i = 0; i < 10; i++) {
        const p = (i + offset) / 10;
        const y = horizon + Math.pow(p, 2.2) * (SIZE - horizon + 40);
        ctx.globalAlpha = 1 - p * 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(SIZE, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      break;
    }

    case "swirlvortex": {
      ctx.save();
      ctx.translate(C, C);
      const arms = 8;
      ctx.rotate(phase * 0.4);
      for (let a = 0; a < arms; a++) {
        const ang = (a / arms) * TAU;
        ctx.strokeStyle = rgba(hex, 0.25);
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let r = 20; r < 240; r += 10) {
          const theta = ang + (r / 50);
          const px = Math.cos(theta) * r;
          const py = Math.sin(theta) * r;
          if (r === 20) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
      break;
    }

    default:
      break;
  }

  maskBackgroundToDisc(ctx);
}

// ═══════════════════════════════════════
//  Overlay effects
// ═══════════════════════════════════════

/** Effects that need whole-frame handling in the renderer, not an overlay draw. */
export const FRAME_EFFECTS: EffectType[] = ["screenshake", "motionblur"];

/**
 * Effects that paint across the whole canvas. They must composite with
 * `source-atop` so they only tint pixels that are already drawn — otherwise a
 * white flash or a scanline grid would fill the transparent area and the
 * sticker would stop being die-cut.
 */
const ATOP_EFFECTS: EffectType[] = ["flashframes", "freezeflash", "scanlines", "chromatic"];

export function drawOverlay(ctx: CanvasRenderingContext2D, effects: EffectSpec[], t: number): void {
  for (const fx of effects) {
    if (FRAME_EFFECTS.includes(fx.type)) continue;
    const cycles = Math.max(1, Math.round(fx.speed));
    const phase = t * TAU * cycles;
    const atop = ATOP_EFFECTS.includes(fx.type);
    if (atop) ctx.globalCompositeOperation = "source-atop";

    switch (fx.type) {
      case "flashframes": {
        // brief white pop at the start of each cycle
        const p = (t * cycles) % 1;
        if (p < 0.1) {
          ctx.fillStyle = `rgba(255,255,255,${(0.1 - p) * 10 * fx.amount * 0.7})`;
          ctx.fillRect(0, 0, SIZE, SIZE);
        }
        break;
      }

      case "freezeflash": {
        const p = (t * cycles) % 1;
        if (p > 0.5 && p < 0.56) {
          ctx.fillStyle = `rgba(255,255,255,${0.5 * fx.amount})`;
          ctx.fillRect(0, 0, SIZE, SIZE);
        }
        break;
      }

      case "scanlines": {
        ctx.fillStyle = `rgba(0,0,0,${0.16 * fx.amount})`;
        const offset = Math.floor(t * cycles * 8) % 4;
        for (let y = offset; y < SIZE; y += 4) ctx.fillRect(0, y, SIZE, 2);
        // rolling bright band
        const bandY = ((t * cycles) % 1) * SIZE;
        const g = ctx.createLinearGradient(0, bandY - 40, 0, bandY + 40);
        g.addColorStop(0, "rgba(255,255,255,0)");
        g.addColorStop(0.5, `rgba(255,255,255,${0.07 * fx.amount})`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, bandY - 40, SIZE, 80);
        break;
      }

      case "impactring": {
        const p = (t * cycles) % 1;
        const r = 40 + p * 250;
        ctx.strokeStyle = `rgba(255,255,255,${(1 - p) * 0.75 * fx.amount})`;
        ctx.lineWidth = (1 - p) * 16 * fx.amount + 2;
        ctx.beginPath();
        ctx.arc(C, C, r, 0, TAU);
        ctx.stroke();
        break;
      }

      case "zoomlines": {
        // rim-only speed lines that sell a punch-in
        const lines = 30;
        ctx.save();
        ctx.translate(C, C);
        const intensity = 0.4 + 0.6 * Math.abs(Math.sin(phase));
        for (let i = 0; i < lines; i++) {
          const ang = (i / lines) * TAU + t * 0.8;
          const seed = pseudo(i, 11);
          ctx.strokeStyle = `rgba(255,255,255,${0.22 * intensity * fx.amount * (0.4 + seed)})`;
          ctx.lineWidth = 3 + seed * 9;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * 210, Math.sin(ang) * 210);
          ctx.lineTo(Math.cos(ang) * 370, Math.sin(ang) * 370);
          ctx.stroke();
        }
        ctx.restore();
        break;
      }

      case "chromatic": {
        // cheap fringe: coloured edge bars that shift with the phase
        const shift = Math.sin(phase) * 8 * fx.amount;
        ctx.fillStyle = `rgba(255,0,90,${0.13 * fx.amount})`;
        ctx.fillRect(shift, 0, SIZE, SIZE);
        ctx.fillStyle = `rgba(0,220,255,${0.13 * fx.amount})`;
        ctx.fillRect(-shift, 0, SIZE, SIZE);
        break;
      }

      default:
        break;
    }

    if (atop) ctx.globalCompositeOperation = "source-over";
  }
}

/** Whole-frame offset from a screenshake effect, if present. */
export function screenShakeOffset(effects: EffectSpec[], t: number): { x: number; y: number } {
  const fx = effects.find((e) => e.type === "screenshake");
  if (!fx) return { x: 0, y: 0 };
  const cycles = Math.max(2, Math.round(fx.speed) * 4);
  return {
    x: Math.sin(t * TAU * cycles) * fx.amount * 9,
    y: Math.cos(t * TAU * (cycles + 1)) * fx.amount * 7,
  };
}

/** Ghost-trail strength for motionblur, 0 when absent. */
export function motionBlurAmount(effects: EffectSpec[]): number {
  const fx = effects.find((e) => e.type === "motionblur");
  return fx ? Math.max(0, Math.min(1, fx.amount)) : 0;
}
