import { AnimSpec, MotionLayer } from "./anim-ir.js";
import { validateSpec } from "./anim-spec.js";

/**
 * Style DNA — introduces controlled randomness into every AnimSpec so
 * identical requests never produce identical animations.
 *
 * Each render gets a unique DNA seed (time-based + user-based) that
 * nudges colours, speeds, particle counts and timing within the
 * theme's safe range. 25 styles × ~1000 DNA variants = never repeats.
 */

export interface StyleDNA {
  colorShift: number;      // hue rotation -30..+30
  speedMult: number;       // 0.85..1.15
  amountMult: number;      // 0.85..1.10
  particleCount: number;   // ±3 from base
  durationMult: number;    // 0.90..1.10
  timingOffset: number;    // phase offset 0..0.15
  glowToggle: boolean;     // sometimes flip glow on/off
  trailToggle: boolean;    // sometimes flip trail on/off
}

/** Generate a deterministic-but-unique DNA for a user+time combination. */
export function genDNA(userId: number): StyleDNA {
  // Combine user id with current minute bucket → same user gets new DNA per minute
  const seed = userId * 2654435761 + Math.floor(Date.now() / 60000) * 1013904223;
  const rng = mulberry32(seed >>> 0);

  return {
    colorShift:    Math.round((rng() * 2 - 1) * 30),          // -30..+30
    speedMult:     0.85 + rng() * 0.30,                        // 0.85..1.15
    amountMult:    0.85 + rng() * 0.25,                        // 0.85..1.10
    particleCount: Math.round((rng() * 2 - 1) * 3),           // ±3
    durationMult:  0.90 + rng() * 0.20,                        // 0.90..1.10
    timingOffset:  rng() * 0.15,                               // 0..0.15
    glowToggle:    rng() > 0.35,
    trailToggle:   rng() > 0.45,
  };
}

/** Apply DNA mutation to an AnimSpec — returns a mutated copy. */
export function applyDNA(spec: AnimSpec, dna: StyleDNA): AnimSpec {
  const s: AnimSpec = JSON.parse(JSON.stringify(spec));

  // Speed — applied to motion, deform, color, scene uniformly
  s.motion = s.motion.map((m: MotionLayer) => ({
    ...m,
    speed:  clamp(m.speed  * dna.speedMult,  0.5, 4),
    amount: clamp(m.amount * dna.amountMult, 0.1, 1),
  }));

  if (s.deform.type !== "none") {
    s.deform.speed  = clamp(s.deform.speed  * dna.speedMult,  0.5, 4);
    s.deform.amount = clamp(s.deform.amount * dna.amountMult, 0.1, 1);
  }

  s.color.speed = clamp(s.color.speed * dna.speedMult, 0.5, 4);
  s.scene.speed = clamp(s.scene.speed * dna.speedMult, 0.5, 4);

  // Duration
  s.duration = clamp(s.duration * dna.durationMult, 1, 3);

  // Particle count variation
  if (s.particles.type !== "none") {
    s.particles.count = clamp(s.particles.count + dna.particleCount, 3, 20);
    s.particles.glow  = dna.glowToggle ? s.particles.glow  : !s.particles.glow;
    s.particles.trail = dna.trailToggle ? s.particles.trail : !s.particles.trail;
    // Shift particle colour slightly
    s.particles.hex = shiftHue(s.particles.hex, dna.colorShift * 0.4);
  }

  // Shift the main accent colour slightly — keeps the theme but avoids exact repetition
  if (s.color.type === "tint") {
    s.color.hex = shiftHue(s.color.hex, dna.colorShift * 0.5);
  }

  s.scene.hex = shiftHue(s.scene.hex, dna.colorShift * 0.3);

  return validateSpec(s);
}

// ═══════════════════════════
//  Tiny helpers
// ═══════════════════════════

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** 32-bit Mulberry RNG — deterministic, fast, zero dependencies. */
function mulberry32(seed: number): () => number {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/** Shift a hex colour's hue by `degrees` without touching saturation/lightness. */
function shiftHue(hex: string, degrees: number): string {
  if (!degrees || Math.abs(degrees) < 1) return hex;
  const { r, g, b } = hexToRgb(hex);
  const [h, s, l] = rgbToHsl(r, g, b);
  const [nr, ng, nb] = hslToRgb((h + degrees / 360 + 1) % 1, s, l);
  return rgbToHex(Math.round(nr), Math.round(ng), Math.round(nb));
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace("#", "");
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

function rgbToHex(r: number, g: number, b: number): string {
  return "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("");
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1; if (t > 1) t -= 1;
    if (t < 1/6) return p + (q - p) * 6 * t;
    if (t < 1/2) return q;
    if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
    return p;
  };
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue2rgb(p, q, h + 1/3) * 255, hue2rgb(p, q, h) * 255, hue2rgb(p, q, h - 1/3) * 255];
}
