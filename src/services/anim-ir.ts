/**
 * Animation intermediate representation.
 *
 * The old model was "motion = periodic function of t", which makes every
 * animation the same wobble. This is keyframes + easing, so a motion can
 * anticipate, snap, overshoot and hold — the things that make something read as
 * animated rather than merely interpolated.
 *
 * Every enum the animation pipeline uses lives here, so there is one source of
 * truth for the compiler, the renderer and the validator.
 */

// ═══════════════════════════════════════
//  Vocabulary
// ═══════════════════════════════════════

export type MotionType =
  | "spin" | "zoom" | "shake" | "bounce" | "slide" | "swing" | "flip" | "float" | "pulse"
  | "punch" | "drop" | "popin" | "sway" | "orbit" | "heartbeat" | "vibrate" | "tumble"
  | "mirror" | "rotate360";

export type DeformType =
  | "none" | "squash" | "jelly" | "wave" | "twist" | "tilt3d" | "liquid" | "bulge" | "ripple"
  | "melt" | "squeeze";

export type ColorType =
  | "none" | "rainbow" | "flash" | "tint" | "glitch" | "neon" | "fire" | "ice" | "gold"
  | "invert" | "duotone" | "chrome" | "shadow" | "vhs";

export type BackgroundType =
  | "none" | "speedlines" | "radialburst" | "halftone" | "gradientsweep" | "starfield"
  | "confetti" | "spotlight" | "grid" | "shockwave" | "vignettepulse" | "rain"
  | "matrix" | "cybergrid" | "swirlvortex";

export type EffectType =
  | "screenshake" | "flashframes" | "motionblur" | "chromatic" | "impactring"
  | "scanlines" | "zoomlines" | "freezeflash";

export type ParticleType =
  | "none" | "heart" | "star" | "fire" | "sparkle" | "snow" | "money" | "bubble" | "petal"
  | "lightning" | "skull" | "note" | "leaf" | "ember" | "diamond" | "poop" | "bone"
  | "cross" | "ring" | "teardrop" | "cloud" | "crown" | "kiss" | "zzz"
  | "matrix" | "sakura" | "atom" | "firework" | "feather";

export type ParticleBehavior =
  | "rise" | "fall" | "burst" | "orbit" | "swirl" | "fountain" | "drift";

export type TextAnim =
  // Reveals & Flow (8)
  | "static" | "typewriter" | "slow_typewriter" | "fast_typewriter"
  | "unfold" | "slotmachine" | "curtain_reveal" | "fade_cascade"
  // Bounces & Elastic (8)
  | "bounceletters" | "popletters" | "dropletters" | "springbounce"
  | "elasticpop" | "trampoline" | "slam" | "yo_yo"
  // Waves & Harmonic (7)
  | "waveletters" | "sineflow" | "rippletex" | "flagwave"
  | "snakecrawl" | "accordion" | "circular_orbit"
  // Spins & Rotations (6)
  | "spinletters" | "flip3d" | "barrel_roll" | "pendulum"
  | "seesaw" | "helix_twist"
  // Zooms & Dimensional Scales (6)
  | "zoomletters" | "heartbeat" | "breathing" | "spiral_zoom"
  | "hyperdrive" | "popout_popin"
  // Shakes & Glitches (6)
  | "shakeletters" | "vibrate" | "earthquake" | "glitch_jitter"
  | "static_noise" | "shiver"
  // Luminous & Color Dynamics (6)
  | "glowpulse" | "flicker" | "strobe" | "sparkle_shine"
  | "rainbow_shift" | "fire_dance"
  // Slides & Entrances (7)
  | "slide" | "blink" | "slide_left" | "slide_right"
  | "slide_split" | "conveyor" | "staircase";

export type TextStyleName =
  | "outline" | "neon" | "gradient" | "shadow3d" | "sticker"
  | "hologram" | "gold" | "fire" | "ice" | "cyberpunk"
  | "comic" | "graffiti" | "blood_horror" | "retro_synthwave" | "glitch"
  | "rainbow" | "diecut_badge" | "terminal" | "bollywood" | "bubblegum"
  | "chrome" | "lavaglow" | "sakura";

export type Direction = "cw" | "ccw" | "left" | "right" | "up" | "down";

export type LoopMode = "loop" | "pingpong";

export type QualityTier = "normal" | "fast" | "hd" | "ultra";

export const MOTION_TYPES: MotionType[] = ["spin", "zoom", "shake", "bounce", "slide", "swing", "flip", "float", "pulse", "punch", "drop", "popin", "sway", "orbit", "heartbeat", "vibrate", "tumble", "mirror", "rotate360"];
export const DEFORM_TYPES: DeformType[] = ["none", "squash", "jelly", "wave", "twist", "tilt3d", "liquid", "bulge", "ripple", "melt", "squeeze"];
export const COLOR_TYPES: ColorType[] = ["none", "rainbow", "flash", "tint", "glitch", "neon", "fire", "ice", "gold", "invert", "duotone", "chrome", "shadow", "vhs"];
export const BACKGROUND_TYPES: BackgroundType[] = ["none", "speedlines", "radialburst", "halftone", "gradientsweep", "starfield", "confetti", "spotlight", "grid", "shockwave", "vignettepulse", "rain", "matrix", "cybergrid", "swirlvortex"];
export const EFFECT_TYPES: EffectType[] = ["screenshake", "flashframes", "motionblur", "chromatic", "impactring", "scanlines", "zoomlines", "freezeflash"];
export const PARTICLE_TYPES: ParticleType[] = ["none", "heart", "star", "fire", "sparkle", "snow", "money", "bubble", "petal", "lightning", "skull", "note", "leaf", "ember", "diamond", "poop", "bone", "cross", "ring", "teardrop", "cloud", "crown", "kiss", "zzz", "matrix", "sakura", "atom", "firework", "feather"];
export const PARTICLE_BEHAVIORS: ParticleBehavior[] = ["rise", "fall", "burst", "orbit", "swirl", "fountain", "drift"];
export const TEXT_ANIMS: TextAnim[] = [
  "static", "typewriter", "slow_typewriter", "fast_typewriter",
  "unfold", "slotmachine", "curtain_reveal", "fade_cascade",
  "bounceletters", "popletters", "dropletters", "springbounce",
  "elasticpop", "trampoline", "slam", "yo_yo",
  "waveletters", "sineflow", "rippletex", "flagwave",
  "snakecrawl", "accordion", "circular_orbit",
  "spinletters", "flip3d", "barrel_roll", "pendulum",
  "seesaw", "helix_twist",
  "zoomletters", "heartbeat", "breathing", "spiral_zoom",
  "hyperdrive", "popout_popin",
  "shakeletters", "vibrate", "earthquake", "glitch_jitter",
  "static_noise", "shiver",
  "glowpulse", "flicker", "strobe", "sparkle_shine",
  "rainbow_shift", "fire_dance",
  "slide", "blink", "slide_left", "slide_right",
  "slide_split", "conveyor", "staircase",
];
export const TEXT_STYLE_NAMES: TextStyleName[] = [
  "outline", "neon", "gradient", "shadow3d", "sticker",
  "hologram", "gold", "fire", "ice", "cyberpunk",
  "comic", "graffiti", "blood_horror", "retro_synthwave", "glitch",
  "rainbow", "diecut_badge", "terminal", "bollywood", "bubblegum",
  "chrome", "lavaglow", "sakura"
];
export const DIRECTIONS: Direction[] = ["cw", "ccw", "left", "right", "up", "down"];

// ═══════════════════════════════════════
//  Easing
// ═══════════════════════════════════════

export type Easing =
  | "linear" | "easeIn" | "easeOut" | "easeInOut"
  | "easeInCubic" | "easeOutCubic"
  | "back" | "backIn" | "elastic" | "bounce" | "spring" | "step";

export const EASINGS: Easing[] = [
  "linear", "easeIn", "easeOut", "easeInOut", "easeInCubic", "easeOutCubic",
  "back", "backIn", "elastic", "bounce", "spring", "step",
];

const BACK_C1 = 1.70158;
const BACK_C3 = BACK_C1 + 1;
const ELASTIC_C4 = (2 * Math.PI) / 3;

/** Maps linear progress 0..1 to an eased 0..1. Overshooting curves may exceed the range. */
export function ease(name: Easing, p: number): number {
  const x = p <= 0 ? 0 : p >= 1 ? 1 : p;

  switch (name) {
    case "linear": return x;
    case "easeIn": return x * x;
    case "easeOut": return 1 - (1 - x) * (1 - x);
    case "easeInCubic": return x * x * x;
    case "easeOutCubic": return 1 - Math.pow(1 - x, 3);
    case "back":
      // overshoots past 1, then settles — the classic "snap into place"
      return 1 + BACK_C3 * Math.pow(x - 1, 3) + BACK_C1 * Math.pow(x - 1, 2);
    case "backIn":
      return BACK_C3 * x * x * x - BACK_C1 * x * x;
    case "elastic":
      if (x === 0 || x === 1) return x;
      return Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * ELASTIC_C4) + 1;
    case "bounce": {
      const n1 = 7.5625;
      const d1 = 2.75;
      let t = x;
      if (t < 1 / d1) return n1 * t * t;
      if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
      if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
      return n1 * (t -= 2.625 / d1) * t + 0.984375;
    }
    case "spring": {
      if (x === 0 || x === 1) return x;
      return 1 - Math.exp(-6 * x) * Math.cos(9 * x);
    }
    case "step":
      return x >= 0.999 ? 1 : 0;
    case "easeInOut":
    default:
      return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  }
}

// ═══════════════════════════════════════
//  Keyframes
// ═══════════════════════════════════════

export interface Keyframe {
  /** Position in the loop, 0..1. */
  at: number;
  x?: number;
  y?: number;
  rot?: number;
  scale?: number;
  scaleX?: number;
  scaleY?: number;
  skewX?: number;
  skewY?: number;
  alpha?: number;
  /** Easing used on the way *into* this keyframe. */
  ease?: Easing;
}

export interface Transform {
  x: number;
  y: number;
  rot: number;
  scale: number;
  scaleX: number;
  scaleY: number;
  skewX: number;
  skewY: number;
  alpha: number;
}

export const IDENTITY: Transform = {
  x: 0, y: 0, rot: 0, scale: 1, scaleX: 1, scaleY: 1, skewX: 0, skewY: 0, alpha: 1,
};

type NumericProp = "x" | "y" | "rot" | "scale" | "scaleX" | "scaleY" | "skewX" | "skewY" | "alpha";

const PROPS: NumericProp[] = ["x", "y", "rot", "scale", "scaleX", "scaleY", "skewX", "skewY", "alpha"];
const DEFAULTS: Record<NumericProp, number> = {
  x: 0, y: 0, rot: 0, scale: 1, scaleX: 1, scaleY: 1, skewX: 0, skewY: 0, alpha: 1,
};

/**
 * Interpolates one property independently of the others, so keyframes can be
 * sparse: a key that only sets `rot` leaves `scale` to whatever the surrounding
 * scale keys say.
 */
function sampleProp(keys: Keyframe[], prop: NumericProp, t: number): number {
  const fallback = DEFAULTS[prop];
  let prev: Keyframe | null = null;
  let next: Keyframe | null = null;

  for (const k of keys) {
    if (typeof k[prop] !== "number") continue;
    if (k.at <= t) {
      if (!prev || k.at >= prev.at) prev = k;
    } else if (!next || k.at < next.at) {
      next = k;
    }
  }

  if (!prev && !next) return fallback;
  if (!prev) return next![prop] as number;
  if (!next) return prev[prop] as number;

  const span = next.at - prev.at;
  const p = span <= 1e-9 ? 1 : (t - prev.at) / span;
  const e = ease(next.ease ?? "easeInOut", p);
  const a = prev[prop] as number;
  const b = next[prop] as number;
  return a + (b - a) * e;
}

/** Samples every transform property of a keyframe list at position t (0..1). */
export function sampleKeys(keys: Keyframe[], t: number): Transform {
  if (keys.length === 0) return { ...IDENTITY };
  const sorted = keys.length > 1 ? [...keys].sort((a, b) => a.at - b.at) : keys;
  const out = { ...IDENTITY };
  for (const prop of PROPS) out[prop] = sampleProp(sorted, prop, t);
  return out;
}

/**
 * Guarantees a seamless loop by mirroring the t=0 values onto t=1.
 * Without this an LLM-authored timeline can jump on every repeat.
 */
export function closeLoop(keys: Keyframe[]): Keyframe[] {
  if (keys.length === 0) return keys;
  const sorted = [...keys].sort((a, b) => a.at - b.at);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];

  // Already closed, or the author deliberately ended where they started.
  if (last.at < 0.999) {
    const closing: Keyframe = { at: 1, ease: "easeInOut" };
    for (const prop of PROPS) {
      const v = sampleProp(sorted, prop, 0);
      if (v !== DEFAULTS[prop] || typeof first[prop] === "number") closing[prop] = v;
    }
    sorted.push(closing);
    return sorted;
  }

  // Force the final key to match the first for every property the first defines.
  for (const prop of PROPS) {
    if (typeof first[prop] !== "number") continue;
    // A rotation ending an exact multiple of 360° away is already seamless —
    // keep it so continuous spins (spin / rotate360) don't collapse to zero.
    if (prop === "rot" && typeof last.rot === "number" && typeof first.rot === "number" && (last.rot - first.rot) % 360 === 0) continue;
    last[prop] = first[prop];
  }
  return sorted;
}

/** Merges two transforms (b applied on top of a). */
export function combine(a: Transform, b: Transform): Transform {
  return {
    x: a.x + b.x,
    y: a.y + b.y,
    rot: a.rot + b.rot,
    scale: a.scale * b.scale,
    scaleX: a.scaleX * b.scaleX,
    scaleY: a.scaleY * b.scaleY,
    skewX: a.skewX + b.skewX,
    skewY: a.skewY + b.skewY,
    alpha: a.alpha * b.alpha,
  };
}

/** Maps output position to source position for the given loop mode. */
export function loopPosition(t: number, mode: LoopMode): number {
  if (mode === "pingpong") return t < 0.5 ? t * 2 : 2 - t * 2;
  return t;
}

// ═══════════════════════════════════════
//  Composite specs shared across modules
// ═══════════════════════════════════════

export interface MotionLayer {
  type: MotionType;
  speed: number;      // 0.5 – 4
  amount: number;     // 0.1 – 1
  direction: Direction;
}

export interface DeformSpec {
  type: DeformType;
  amount: number;     // 0 – 1
  speed: number;      // 0.5 – 4
}

export interface ColorSpec {
  type: ColorType;
  hex: string;
  hex2: string;       // second colour for duotone
  speed: number;
}

export interface SceneSpec {
  background: BackgroundType;
  hex: string;
  speed: number;
}

export interface EffectSpec {
  type: EffectType;
  amount: number;
  speed: number;
}

export interface ParticleSpec {
  /** Named type ("heart", "star" etc.) or any emoji string ("🔥", "🏀") for atlas sprites. */
  type: ParticleType | string;
  count: number;
  behavior: ParticleBehavior;
  hex: string;
  trail: boolean;
  glow: boolean;
  front: boolean;     // draw in front of the subject
}

export interface TextSpec {
  value: string;
  position: "top" | "bottom" | "center" | "top_banner" | "bottom_badge";
  anim: TextAnim;
  style: TextStyleName;
  hex: string;
  hex2: string;
  font: string;
  yOffset?: number; // Smart pixel placement to keep text safely outside subject bounds
}

/**
 * The compiler's output surface — a flat, LLM-friendly description.
 * `buildTimeline()` expands it into keyframe tracks for the renderer.
 */
export interface AnimSpec {
  duration: number;          // 1.0 – 3.0 s
  fps: number;               // 10 – 24
  loop: LoopMode;
  style: string;             // director style name, or "" for none
  motion: MotionLayer[];     // max 3
  deform: DeformSpec;
  color: ColorSpec;
  scene: SceneSpec;
  effects: EffectSpec[];     // max 3
  particles: ParticleSpec;
  text: TextSpec | null;
  /** Render quality tier — affects fps, resolution, and encoding. */
  quality: QualityTier;
  /** Set when the request needed content the renderer cannot draw. */
  note: string;
}

/** What the renderer actually consumes. */
export interface Timeline {
  duration: number;
  fps: number;
  frameCount: number;
  loop: LoopMode;
  /** Subject transform keyframes, loop-closed. */
  subject: Keyframe[];
  deform: DeformSpec;
  color: ColorSpec;
  scene: SceneSpec;
  effects: EffectSpec[];
  particles: ParticleSpec;
  text: TextSpec | null;
}
