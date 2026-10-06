import type { CanvasRenderingContext2D } from "canvas";
import { ParticleSpec, ParticleType, PARTICLE_TYPES } from "./anim-ir.js";
import { getEmojiPng, isEmoji } from "./emoji-atlas.js";

/**
 * Particle system v2 — 23 vector shapes, 7 behaviours, optional trails and
 * additive glow. Vector shapes rather than emoji fonts because node-canvas has
 * no reliable colour-emoji support on Linux, and these render identically
 * everywhere for free.
 *
 * Positions are deterministic functions of (index, t) — no Math.random — so the
 * motion is coherent from frame to frame and the loop closes.
 */

const SIZE = 512;
const C = SIZE / 2;
const TAU = Math.PI * 2;

export const PARTICLE_DEFAULT_COLOR: Record<ParticleType, string> = {
  none: "#ffffff",
  heart: "#ff3d71",
  star: "#ffd60a",
  fire: "#ff6b00",
  sparkle: "#fff3a0",
  snow: "#e8f7ff",
  money: "#3ddc84",
  bubble: "#9ad8ff",
  petal: "#ffb3d1",
  lightning: "#ffe14d",
  skull: "#e6e6e6",
  note: "#c7a3ff",
  leaf: "#5fd35f",
  ember: "#ff8a3d",
  diamond: "#7dd3fc",
  poop: "#8b5a2b",
  bone: "#f2ead3",
  cross: "#ff6b6b",
  ring: "#ffd60a",
  teardrop: "#9ad8ff",
  cloud: "#dbe4ee",
  crown: "#ffd60a",
  kiss: "#ff4d6d",
  zzz: "#c7d2fe",
  matrix: "#00ff66",
  sakura: "#ffb7c5",
  atom: "#00f0ff",
  firework: "#ff9900",
  feather: "#e0f2fe",
};

function pseudo(i: number, salt = 0): number {
  const x = Math.sin(i * 127.1 + salt * 311.7 + 17.13) * 43758.5453;
  return x - Math.floor(x);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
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
}

// ═══════════════════════════════════════
//  Shapes
// ═══════════════════════════════════════

function shape(ctx: CanvasRenderingContext2D, type: ParticleType, r: number, hex: string): void {
  ctx.fillStyle = hex;

  switch (type) {
    case "heart": {
      const s = r / 14;
      ctx.beginPath();
      ctx.moveTo(0, 7 * s);
      ctx.bezierCurveTo(-14 * s, -5 * s, -8 * s, -15 * s, 0, -7 * s);
      ctx.bezierCurveTo(8 * s, -15 * s, 14 * s, -5 * s, 0, 7 * s);
      ctx.fill();
      break;
    }
    case "star": {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r : r * 0.44;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "sparkle": {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(r * 0.14, -r * 0.14, r, 0);
      ctx.quadraticCurveTo(r * 0.14, r * 0.14, 0, r);
      ctx.quadraticCurveTo(-r * 0.14, r * 0.14, -r, 0);
      ctx.quadraticCurveTo(-r * 0.14, -r * 0.14, 0, -r);
      ctx.fill();
      break;
    }
    case "fire":
    case "ember": {
      const k = type === "ember" ? 0.7 : 1;
      ctx.beginPath();
      ctx.moveTo(0, -r * k);
      ctx.bezierCurveTo(r * 0.85, -r * 0.2, r * 0.6, r * 0.9, 0, r * k);
      ctx.bezierCurveTo(-r * 0.6, r * 0.9, -r * 0.85, -r * 0.2, 0, -r * k);
      ctx.fill();
      ctx.fillStyle = "#ffe066";
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.35);
      ctx.bezierCurveTo(r * 0.42, r * 0.05, r * 0.3, r * 0.72, 0, r * 0.8);
      ctx.bezierCurveTo(-r * 0.3, r * 0.72, -r * 0.42, r * 0.05, 0, -r * 0.35);
      ctx.fill();
      break;
    }
    case "snow": {
      ctx.strokeStyle = hex;
      ctx.lineWidth = Math.max(1.5, r * 0.16);
      ctx.lineCap = "round";
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(-Math.cos(a) * r, -Math.sin(a) * r);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.stroke();
      }
      break;
    }
    case "money": {
      roundRect(ctx, -r, -r * 0.62, r * 2, r * 1.24, r * 0.22);
      ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.font = `${Math.round(r * 1.1)}px "Anton", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("$", 0, 0);
      break;
    }
    case "bubble": {
      ctx.strokeStyle = hex;
      ctx.lineWidth = Math.max(1.5, r * 0.13);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.9, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      ctx.beginPath();
      ctx.arc(-r * 0.33, -r * 0.33, r * 0.2, 0, TAU);
      ctx.fill();
      break;
    }
    case "petal": {
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.48, r, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.25, r * 0.2, r * 0.42, 0, 0, TAU);
      ctx.fill();
      break;
    }
    case "leaf": {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(r * 0.8, 0, 0, r);
      ctx.quadraticCurveTo(-r * 0.8, 0, 0, -r);
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.25)";
      ctx.lineWidth = Math.max(1, r * 0.1);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.85);
      ctx.lineTo(0, r * 0.85);
      ctx.stroke();
      break;
    }
    case "lightning": {
      ctx.beginPath();
      ctx.moveTo(r * 0.12, -r);
      ctx.lineTo(-r * 0.6, r * 0.15);
      ctx.lineTo(-r * 0.05, r * 0.15);
      ctx.lineTo(-r * 0.28, r);
      ctx.lineTo(r * 0.6, -r * 0.2);
      ctx.lineTo(r * 0.05, -r * 0.2);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "skull": {
      ctx.beginPath();
      ctx.arc(0, -r * 0.15, r * 0.72, 0, TAU);
      ctx.fill();
      roundRect(ctx, -r * 0.4, r * 0.3, r * 0.8, r * 0.45, r * 0.14);
      ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,0.78)";
      ctx.beginPath();
      ctx.arc(-r * 0.29, -r * 0.2, r * 0.21, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(r * 0.29, -r * 0.2, r * 0.21, 0, TAU);
      ctx.fill();
      break;
    }
    case "note": {
      ctx.beginPath();
      ctx.ellipse(-r * 0.25, r * 0.5, r * 0.42, r * 0.32, -0.4, 0, TAU);
      ctx.fill();
      ctx.fillRect(r * 0.08, -r, r * 0.18, r * 1.55);
      ctx.beginPath();
      ctx.moveTo(r * 0.26, -r);
      ctx.quadraticCurveTo(r * 0.85, -r * 0.8, r * 0.26, -r * 0.4);
      ctx.fill();
      break;
    }
    case "diamond": {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.7, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.7, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.7, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "poop": {
      ctx.beginPath();
      ctx.arc(0, r * 0.5, r * 0.85, Math.PI, 0);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -r * 0.1, r * 0.55, Math.PI, 0);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -r * 0.55, r * 0.3, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(-r * 0.28, r * 0.2, r * 0.15, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(r * 0.28, r * 0.2, r * 0.15, 0, TAU);
      ctx.fill();
      break;
    }
    case "bone": {
      ctx.lineWidth = r * 0.42;
      ctx.strokeStyle = hex;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, 0);
      ctx.lineTo(r * 0.55, 0);
      ctx.stroke();
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(sx * r * 0.62, sy * r * 0.26, r * 0.26, 0, TAU);
          ctx.fill();
        }
      }
      break;
    }
    case "cross": {
      const w = r * 0.34;
      ctx.save();
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-r, -w / 2, r * 2, w);
      ctx.fillRect(-w / 2, -r, w, r * 2);
      ctx.restore();
      break;
    }
    case "ring": {
      ctx.strokeStyle = hex;
      ctx.lineWidth = Math.max(2, r * 0.24);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.8, 0, TAU);
      ctx.stroke();
      break;
    }
    case "teardrop": {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.bezierCurveTo(r * 0.7, -r * 0.1, r * 0.62, r * 0.85, 0, r);
      ctx.bezierCurveTo(-r * 0.62, r * 0.85, -r * 0.7, -r * 0.1, 0, -r);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.beginPath();
      ctx.ellipse(-r * 0.22, r * 0.2, r * 0.16, r * 0.26, 0, 0, TAU);
      ctx.fill();
      break;
    }
    case "cloud": {
      ctx.beginPath();
      ctx.arc(-r * 0.45, r * 0.15, r * 0.42, 0, TAU);
      ctx.arc(0, -r * 0.1, r * 0.56, 0, TAU);
      ctx.arc(r * 0.5, r * 0.15, r * 0.4, 0, TAU);
      ctx.fill();
      ctx.fillRect(-r * 0.85, r * 0.1, r * 1.7, r * 0.5);
      break;
    }
    case "crown": {
      ctx.beginPath();
      ctx.moveTo(-r, r * 0.55);
      ctx.lineTo(-r, -r * 0.4);
      ctx.lineTo(-r * 0.45, r * 0.05);
      ctx.lineTo(0, -r * 0.7);
      ctx.lineTo(r * 0.45, r * 0.05);
      ctx.lineTo(r, -r * 0.4);
      ctx.lineTo(r, r * 0.55);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "kiss": {
      const s = r / 14;
      ctx.beginPath();
      ctx.moveTo(0, 2 * s);
      ctx.bezierCurveTo(-15 * s, -9 * s, -7 * s, -14 * s, 0, -5 * s);
      ctx.bezierCurveTo(7 * s, -14 * s, 15 * s, -9 * s, 0, 2 * s);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-r * 0.7, 0);
      ctx.quadraticCurveTo(0, r * 0.9, r * 0.7, 0);
      ctx.quadraticCurveTo(0, r * 0.35, -r * 0.7, 0);
      ctx.fill();
      break;
    }
    case "zzz": {
      ctx.font = `bold ${Math.round(r * 2)}px "Anton", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Z", 0, 0);
      break;
    }
    case "matrix": {
      ctx.font = `bold ${Math.round(r * 1.8)}px monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(r > 8 ? "1" : "0", 0, 0);
      break;
    }
    case "sakura": {
      // 5-petal Japanese cherry blossom
      ctx.save();
      for (let p = 0; p < 5; p++) {
        ctx.rotate((TAU / 5));
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(-r * 0.4, -r * 0.7, 0, -r * 1.1, 0, -r);
        ctx.bezierCurveTo(0, -r * 1.1, r * 0.4, -r * 0.7, 0, 0);
        ctx.fill();
      }
      ctx.restore();
      break;
    }
    case "atom": {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.28, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = hex;
      ctx.lineWidth = Math.max(1.5, r * 0.15);
      ctx.save();
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.38, 0, 0, TAU);
      ctx.stroke();
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.38, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
      break;
    }
    case "firework": {
      // multi-point burst starburst
      const points = 8;
      ctx.beginPath();
      for (let i = 0; i < points * 2; i++) {
        const rad = i % 2 === 0 ? r : r * 0.25;
        const a = (i * Math.PI) / points;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "feather": {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(r * 0.6, -r * 0.2, r * 0.2, r);
      ctx.quadraticCurveTo(-r * 0.2, 0, 0, -r);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.lineWidth = Math.max(1, r * 0.1);
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.1, r);
      ctx.stroke();
      break;
    }
    default:
      break;
  }
}

// ═══════════════════════════════════════
//  Behaviours
// ═══════════════════════════════════════

interface ParticleState {
  x: number;
  y: number;
  scale: number;
  alpha: number;
  rot: number;
}

function stateFor(behavior: ParticleSpec["behavior"], i: number, t: number): ParticleState {
  const seed = pseudo(i);
  const seed2 = pseudo(i, 2);
  const seed3 = pseudo(i, 4);
  const phase = (t + seed) % 1;
  const spin = seed * TAU + t * TAU * (seed2 > 0.5 ? 1 : -1);

  switch (behavior) {
    case "rise":
      return {
        x: 30 + seed * 452 + Math.sin(phase * Math.PI * 4 + seed * 6) * 22,
        y: 548 - phase * 610,
        scale: 1,
        alpha: 1 - Math.abs(phase - 0.5) * 0.8,
        rot: spin * 0.4,
      };

    case "fall":
      return {
        x: 30 + seed * 452 + Math.sin(phase * Math.PI * 4 + seed * 6) * 18,
        y: -48 + phase * 610,
        scale: 1,
        alpha: 1 - Math.abs(phase - 0.5) * 0.55,
        rot: spin * 0.5,
      };

    case "burst": {
      const a = seed * TAU;
      const rad = phase * 268;
      return {
        x: C + Math.cos(a) * rad,
        y: C + Math.sin(a) * rad,
        scale: 1 - phase * 0.45,
        alpha: 1 - phase,
        rot: spin,
      };
    }

    case "orbit": {
      const a = phase * TAU + seed * TAU;
      return {
        x: C + Math.cos(a) * 198,
        y: C + Math.sin(a) * 174,
        scale: 0.72 + 0.38 * (0.5 + 0.5 * Math.sin(a)),
        alpha: 0.95,
        rot: spin,
      };
    }

    case "swirl": {
      // spiral inward while rotating
      const a = phase * TAU * 1.6 + seed * TAU;
      const rad = 40 + (1 - phase) * 200;
      return {
        x: C + Math.cos(a) * rad,
        y: C + Math.sin(a) * rad * 0.85,
        scale: 0.55 + (1 - phase) * 0.6,
        alpha: Math.min(1, phase * 4) * (1 - phase * 0.7),
        rot: spin * 1.5,
      };
    }

    case "fountain": {
      // launched up from the bottom, gravity pulls it back down
      const vx = (seed - 0.5) * 320;
      const vy = -(320 + seed2 * 190);
      const g = 760;
      const y = 500 + vy * phase + 0.5 * g * phase * phase;
      return {
        x: C + vx * phase,
        y,
        scale: 1,
        alpha: 1 - Math.max(0, phase - 0.65) * 2.6,
        rot: spin * 1.2,
      };
    }

    case "drift":
    default:
      return {
        x: 30 + seed * 452 + Math.sin(t * TAU + seed * 9) * 30,
        y: 30 + seed3 * 452 + Math.cos(t * TAU + seed2 * 7) * 26,
        scale: 0.8 + seed2 * 0.5,
        alpha: 0.55 + 0.45 * Math.abs(Math.sin(t * TAU + i)),
        rot: spin * 0.3,
      };
  }
}

// ═══════════════════════════════
//  Emoji sprite drawing
// ═══════════════════════════════

/** Per-animation emoji PNG cache: emoji → node-canvas Image object */
const EMOJI_IMG_CACHE = new Map<string, any>();

async function getEmojiImage(_ctx?: CanvasRenderingContext2D | null, emoji?: string): Promise<any | null> {
  const targetEmoji = emoji ?? (_ctx as any);
  if (!targetEmoji || typeof targetEmoji !== "string") return null;
  const cached = EMOJI_IMG_CACHE.get(targetEmoji);
  if (cached) return cached;

  const pngBuf = await getEmojiPng(targetEmoji, 64).catch(() => null);
  if (!pngBuf) return null;

  try {
    const { createCanvas } = await import("canvas") as any;
    const tempCanvas = createCanvas(64, 64);
    const tempCtx = tempCanvas.getContext("2d");
    const img = new (await import("canvas") as any).Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = pngBuf;
    });
    if (EMOJI_IMG_CACHE.size > 80) {
      const first = EMOJI_IMG_CACHE.keys().next().value;
      if (first) EMOJI_IMG_CACHE.delete(first);
    }
    EMOJI_IMG_CACHE.set(targetEmoji, img);
    return img;
  } catch {
    return null;
  }
}

/** Checks if the particle type is an emoji (not a named type) */
export function isEmojiParticle(type: string): boolean {
  return !PARTICLE_TYPES.includes(type as ParticleType) && isEmoji(type);
}

/** Pre-warms and loads an emoji image into memory so frame 0 renders immediately. */
export async function ensureEmojiParticleLoaded(type: string): Promise<void> {
  if (!isEmojiParticle(type)) return;
  await getEmojiImage(null, type).catch(() => {});
}

/** Behaviours where a motion trail reads well. */
const TRAIL_STEPS = 3;

export function drawParticles(ctx: CanvasRenderingContext2D, spec: ParticleSpec, t: number, front: boolean): void {
  if (spec.type === "none" || spec.count <= 0) return;
  if (spec.front !== front) return;

  // Emoji particles are drawn asynchronously — fire-and-forget
  if (isEmojiParticle(spec.type)) {
    drawEmojiParticles(ctx, spec, t);
    return;
  }

  if (spec.glow) ctx.globalCompositeOperation = "lighter";

  for (let i = 0; i < spec.count; i++) {
    const baseR = 13 + pseudo(i, 2) * 15;
    const steps = spec.trail ? TRAIL_STEPS : 1;

    for (let s = steps - 1; s >= 0; s--) {
      const tt = ((t - s * 0.035) % 1 + 1) % 1;
      const st = stateFor(spec.behavior, i, tt);
      const fade = s === 0 ? 1 : 0.32 / s;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, st.alpha * fade));
      ctx.translate(st.x, st.y);
      ctx.rotate(st.rot);
      shape(ctx, spec.type as ParticleType, baseR * st.scale * (s === 0 ? 1 : 0.78), spec.hex);
      ctx.restore();
    }
  }

  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
}

/**
 * Emoji particle draw — synchronous stub that draws from in-memory cached Images.
 * The first call for a new emoji may be blank (cache miss); subsequent frames show it.
 */
function drawEmojiParticles(ctx: CanvasRenderingContext2D, spec: ParticleSpec, t: number): void {
  const img = EMOJI_IMG_CACHE.get(spec.type);
  // Trigger async load for next frame
  getEmojiImage(ctx, spec.type).catch(() => {});

  if (!img) return; // first frame, cache miss — skip (show next frame)

  if (spec.glow) ctx.globalCompositeOperation = "lighter";

  for (let i = 0; i < spec.count; i++) {
    const baseR = 16 + pseudo(i, 2) * 18;
    const st = stateFor(spec.behavior, i, t);
    const size = baseR * 2 * st.scale;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, st.alpha));
    ctx.translate(st.x, st.y);
    ctx.rotate(st.rot);
    try {
      ctx.drawImage(img, -size / 2, -size / 2, size, size);
    } catch {}
    ctx.restore();
  }

  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
}
