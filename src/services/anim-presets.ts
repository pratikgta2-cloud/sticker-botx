import {
  AnimSpec, Keyframe, MotionLayer, MotionType, Timeline, closeLoop, sampleKeys, combine, IDENTITY,
} from "./anim-ir.js";

/**
 * Motion generators and director styles.
 *
 * Each generator emits keyframes for ONE cycle over 0..1; `repeatCycles` then
 * packs N cycles into the loop, so `speed` stays a single knob and the loop
 * always closes on a whole cycle.
 */

function cyclesFor(speed: number, max = 6): number {
  return Math.max(1, Math.min(max, Math.round(speed)));
}

function repeatCycles(keys: Keyframe[], n: number): Keyframe[] {
  if (n <= 1) return keys;
  const out: Keyframe[] = [];
  for (let c = 0; c < n; c++) {
    for (const k of keys) {
      // skip the duplicated boundary key between cycles
      if (c > 0 && k.at <= 1e-9) continue;
      out.push({ ...k, at: (c + k.at) / n });
    }
  }
  return out;
}

/** Alternating jitter, used by shake and vibrate. */
function jitter(steps: number, ampX: number, ampY: number): Keyframe[] {
  const keys: Keyframe[] = [];
  for (let i = 0; i <= steps; i++) {
    const at = i / steps;
    // last key mirrors the first so the cycle closes
    const s = i === steps ? 0 : i % 2 === 0 ? 1 : -1;
    const wobble = i === steps ? 0 : Math.sin(i * 2.399);
    keys.push({ at, x: s * ampX, y: wobble * ampY, ease: "linear" });
  }
  return keys;
}

// ═══════════════════════════════════════
//  Motion → keyframes
// ═══════════════════════════════════════

function generateMotion(m: MotionLayer): Keyframe[] {
  const a = m.amount;
  const reverse = m.direction === "ccw" || m.direction === "left" || m.direction === "up";
  const sign = reverse ? -1 : 1;
  const vertical = m.direction === "up" || m.direction === "down";
  const n = cyclesFor(m.speed);

  switch (m.type) {
    case "spin":
      // one continuous rotation per cycle — already loop-closed at multiples of 360
      return [{ at: 0, rot: 0 }, { at: 1, rot: 360 * n * sign, ease: "linear" }];

    case "tumble":
      return [
        { at: 0, rot: 0, y: 0 },
        { at: 0.5, rot: 180 * sign, y: -a * 40, ease: "easeInOut" },
        { at: 1, rot: 360 * sign, y: 0, ease: "easeInOut" },
      ];

    case "zoom":
      return repeatCycles([
        { at: 0, scale: 1 },
        { at: 0.5, scale: 1 + a * 0.3, ease: "easeInOut" },
        { at: 1, scale: 1, ease: "easeInOut" },
      ], n);

    case "pulse":
      return repeatCycles([
        { at: 0, scale: 1 },
        { at: 0.5, scale: 1 + a * 0.16, ease: "easeInOut" },
        { at: 1, scale: 1, ease: "easeInOut" },
      ], Math.max(2, n * 2));

    case "heartbeat":
      // double-thump, like a real beat: strong, weak, rest
      return repeatCycles([
        { at: 0, scale: 1 },
        { at: 0.09, scale: 1 + a * 0.2, ease: "easeOut" },
        { at: 0.19, scale: 1, ease: "easeIn" },
        { at: 0.28, scale: 1 + a * 0.12, ease: "easeOut" },
        { at: 0.4, scale: 1, ease: "easeIn" },
        { at: 1, scale: 1, ease: "linear" },
      ], n);

    case "punch":
      // hard snap in, elastic settle back
      return repeatCycles([
        { at: 0, scale: 1 },
        { at: 0.16, scale: 1 + a * 0.42, ease: "backIn" },
        { at: 0.5, scale: 1, ease: "back" },
        { at: 1, scale: 1, ease: "linear" },
      ], n);

    case "bounce":
      // fall, squash on contact, spring back up
      return repeatCycles([
        { at: 0, y: -a * 72, scaleX: 1, scaleY: 1 },
        { at: 0.44, y: 0, ease: "bounce" },
        { at: 0.5, y: 0, scaleX: 1 + a * 0.2, scaleY: 1 - a * 0.2, ease: "easeOut" },
        { at: 0.62, scaleX: 1, scaleY: 1, ease: "back" },
        { at: 1, y: -a * 72, scaleX: 1, scaleY: 1, ease: "easeOut" },
      ], n);

    case "drop":
      return [
        { at: 0, y: -320, alpha: 0 },
        { at: 0.38, y: 0, alpha: 1, ease: "bounce" },
        { at: 0.86, y: 0, alpha: 1, ease: "linear" },
        { at: 1, y: -320, alpha: 0, ease: "easeIn" },
      ];

    case "popin":
      return [
        { at: 0, scale: 0.08, alpha: 0 },
        { at: 0.3, scale: 1, alpha: 1, ease: "back" },
        { at: 0.86, scale: 1, alpha: 1, ease: "linear" },
        { at: 1, scale: 0.08, alpha: 0, ease: "easeIn" },
      ];

    case "shake":
      return repeatCycles(jitter(10, a * 17, a * 11), n);

    case "vibrate":
      return repeatCycles(jitter(16, a * 8, a * 6), Math.max(2, n * 2));

    case "slide": {
      const d = a * 95 * sign;
      const key = (at: number, v: number): Keyframe =>
        vertical ? { at, y: v, ease: "easeInOut" } : { at, x: v, ease: "easeInOut" };
      return repeatCycles([key(0, 0), key(0.25, d), key(0.5, 0), key(0.75, -d), key(1, 0)], n);
    }

    case "swing":
      return repeatCycles([
        { at: 0, rot: 0 },
        { at: 0.25, rot: a * 26 * sign, ease: "easeInOut" },
        { at: 0.5, rot: 0, ease: "easeInOut" },
        { at: 0.75, rot: -a * 26 * sign, ease: "easeInOut" },
        { at: 1, rot: 0, ease: "easeInOut" },
      ], n);

    case "sway":
      return repeatCycles([
        { at: 0, rot: 0, x: 0 },
        { at: 0.25, rot: a * 9 * sign, x: a * 22 * sign, ease: "easeInOut" },
        { at: 0.5, rot: 0, x: 0, ease: "easeInOut" },
        { at: 0.75, rot: -a * 9 * sign, x: -a * 22 * sign, ease: "easeInOut" },
        { at: 1, rot: 0, x: 0, ease: "easeInOut" },
      ], n);

    case "float":
      return repeatCycles([
        { at: 0, y: 0, rot: 0 },
        { at: 0.5, y: -a * 27, rot: a * 5 * sign, ease: "easeInOut" },
        { at: 1, y: 0, rot: 0, ease: "easeInOut" },
      ], n);

    case "flip":
      return repeatCycles([
        { at: 0, scaleX: 1 },
        { at: 0.5, scaleX: -1, ease: "easeInOut" },
        { at: 1, scaleX: 1, ease: "easeInOut" },
      ], n);

    case "mirror": {
      // Mirror animation — left/right flips horizontally, up/down flips vertically
      const mirrorVertical = m.direction === "up" || m.direction === "down";
      const key = (at: number, v: number): Keyframe =>
        mirrorVertical ? { at, scaleY: v, ease: "easeInOut" } : { at, scaleX: v, ease: "easeInOut" };
      return repeatCycles([key(0, 1), key(0.5, -1), key(1, 1)], n);
    }

    case "rotate360":
      // exactly one smooth full 360° turn per cycle
      return repeatCycles([
        { at: 0, rot: 0 },
        { at: 1, rot: 360 * sign, ease: "linear" },
      ], n);

    case "orbit": {
      const r = a * 62;
      const keys: Keyframe[] = [];
      const steps = 12;
      for (let i = 0; i <= steps; i++) {
        const ang = (i / steps) * Math.PI * 2 * sign;
        keys.push({ at: i / steps, x: Math.cos(ang) * r, y: Math.sin(ang) * r * 0.75, ease: "linear" });
      }
      return repeatCycles(keys, n);
    }

    default:
      return [{ at: 0, scale: 1 }, { at: 1, scale: 1 }];
  }
}

/** Which motions rotate — the renderer needs this to size the subject box. */
export const ROTATING: MotionType[] = ["spin", "tumble", "swing", "sway", "float", "orbit", "rotate360"];

/** Builds the loop-closed subject track from all motion layers. */
export function buildSubjectTrack(motion: MotionLayer[], loopClose: boolean): Keyframe[] {
  if (motion.length === 0) return [{ at: 0, scale: 1 }, { at: 1, scale: 1 }];

  const tracks = motion.map(generateMotion);

  // Sample the stacked layers onto a shared grid — simpler and more predictable
  // than trying to merge keyframe lists with different densities.
  const grid = new Set<number>([0, 1]);
  for (const track of tracks) for (const k of track) grid.add(Math.round(k.at * 1000) / 1000);
  const positions = Array.from(grid).sort((a, b) => a - b);

  const merged: Keyframe[] = positions.map((at) => {
    let tr = { ...IDENTITY };
    for (const track of tracks) tr = combine(tr, sampleKeys(track, at));
    return {
      at,
      x: tr.x, y: tr.y, rot: tr.rot,
      scale: tr.scale, scaleX: tr.scaleX, scaleY: tr.scaleY,
      skewX: tr.skewX, skewY: tr.skewY, alpha: tr.alpha,
      ease: "linear" as const,
    };
  });

  return loopClose ? closeLoop(merged) : merged;
}

export function buildTimeline(spec: AnimSpec): Timeline {
  const frameCount = Math.max(8, Math.min(72, Math.round(spec.duration * spec.fps)));
  return {
    duration: spec.duration,
    fps: spec.fps,
    frameCount,
    loop: spec.loop,
    subject: buildSubjectTrack(spec.motion, spec.loop === "loop"),
    deform: spec.deform,
    color: spec.color,
    scene: spec.scene,
    effects: spec.effects,
    particles: spec.particles,
    text: spec.text,
  };
}

// ═══════════════════════════════════════
//  Director styles
// ═══════════════════════════════════════

export interface StylePreset {
  name: string;
  label: string;
  keywords: RegExp;
  fragment: () => Partial<AnimSpec>;
}

const m = (type: MotionType, speed: number, amount: number, direction: MotionLayer["direction"] = "cw"): MotionLayer =>
  ({ type, speed, amount, direction });

export const STYLES: StylePreset[] = [
  {
    name: "meme-zoom",
    label: "Meme Zoom 🔍",
    keywords: /\b(meme ?zoom|zoom ?punch|dramatic zoom|vine|edit)\b/i,
    fragment: () => ({
      duration: 2, fps: 20,
      motion: [m("punch", 2, 1), m("vibrate", 2, 0.35)],
      deform: { type: "none", amount: 0, speed: 1 },
      color: { type: "flash", hex: "#ffffff", hex2: "#000000", speed: 3 },
      scene: { background: "speedlines", hex: "#ffffff", speed: 2 },
      effects: [
        { type: "screenshake", amount: 0.7, speed: 3 },
        { type: "flashframes", amount: 0.6, speed: 2 },
        { type: "zoomlines", amount: 0.8, speed: 2 },
      ],
    }),
  },
  {
    name: "anime-powerup",
    label: "Anime Power-Up ⚡",
    keywords: /\b(anime|power ?up|powerup|super ?saiyan|ssj|aura|charge)\b/i,
    fragment: () => ({
      duration: 2.5, fps: 20,
      motion: [m("vibrate", 3, 0.5), m("zoom", 1, 0.4)],
      deform: { type: "none", amount: 0, speed: 1 },
      color: { type: "gold", hex: "#ffd60a", hex2: "#ff9500", speed: 3 },
      scene: { background: "radialburst", hex: "#ffd60a", speed: 3 },
      effects: [{ type: "screenshake", amount: 0.5, speed: 4 }, { type: "impactring", amount: 0.8, speed: 1 }],
      particles: { type: "lightning", count: 12, behavior: "rise", hex: "#ffe14d", trail: true, glow: true, front: false },
    }),
  },
  {
    name: "boss-entry",
    label: "Boss Entry 👑",
    keywords: /\b(boss|entry|entrance|swag|badass|mafia|don)\b/i,
    fragment: () => ({
      duration: 3, fps: 18,
      motion: [m("drop", 1, 1), m("sway", 1, 0.4)],
      deform: { type: "none", amount: 0, speed: 1 },
      color: { type: "shadow", hex: "#1c1c1e", hex2: "#ffd60a", speed: 1 },
      scene: { background: "spotlight", hex: "#ffd60a", speed: 1 },
      effects: [{ type: "screenshake", amount: 0.6, speed: 1 }, { type: "impactring", amount: 1, speed: 1 }],
      particles: { type: "ember", count: 10, behavior: "rise", hex: "#ff9500", trail: true, glow: true, front: false },
    }),
  },
  {
    name: "sigma",
    label: "Sigma Edit 😎",
    keywords: /\b(sigma|alpha|gigachad|chad|mewing|grindset)\b/i,
    fragment: () => ({
      duration: 2.5, fps: 18,
      motion: [m("zoom", 1, 0.55), m("sway", 1, 0.3)],
      deform: { type: "none", amount: 0, speed: 1 },
      color: { type: "duotone", hex: "#0a84ff", hex2: "#1c1c1e", speed: 1 },
      scene: { background: "grid", hex: "#0a84ff", speed: 1 },
      effects: [{ type: "scanlines", amount: 0.4, speed: 1 }, { type: "chromatic", amount: 0.3, speed: 1 }],
      particles: { type: "diamond", count: 8, behavior: "drift", hex: "#7dd3fc", trail: false, glow: true, front: false },
    }),
  },
  {
    name: "vaporwave",
    label: "Vaporwave 🌴",
    keywords: /\b(vapor ?wave|vaporwave|retro ?wave|synth ?wave|aesthetic|80s)\b/i,
    fragment: () => ({
      duration: 3, fps: 16,
      motion: [m("float", 1, 0.6)],
      deform: { type: "wave", amount: 0.35, speed: 1 },
      color: { type: "duotone", hex: "#ff2d95", hex2: "#00f0ff", speed: 1 },
      scene: { background: "grid", hex: "#ff2d95", speed: 1 },
      effects: [{ type: "scanlines", amount: 0.5, speed: 1 }, { type: "chromatic", amount: 0.45, speed: 1 }],
      particles: { type: "star", count: 9, behavior: "drift", hex: "#00f0ff", trail: false, glow: true, front: false },
    }),
  },
  {
    name: "cursed",
    label: "Cursed 💀",
    keywords: /\b(cursed|creepy|horror|scary|haunted|nightmare|dark)\b/i,
    fragment: () => ({
      duration: 2, fps: 14,
      motion: [m("vibrate", 4, 0.75), m("swing", 3, 0.4)],
      deform: { type: "liquid", amount: 0.55, speed: 3 },
      color: { type: "vhs", hex: "#8b0000", hex2: "#000000", speed: 4 },
      scene: { background: "vignettepulse", hex: "#8b0000", speed: 2 },
      effects: [{ type: "chromatic", amount: 0.8, speed: 4 }, { type: "scanlines", amount: 0.6, speed: 3 }],
      particles: { type: "skull", count: 7, behavior: "swirl", hex: "#d9d9d9", trail: false, glow: false, front: true },
    }),
  },
  {
    name: "glitch-corrupt",
    label: "Corrupted 📺",
    keywords: /\b(corrupt|corrupted|broken|error|hacked|datamosh|malfunction)\b/i,
    fragment: () => ({
      duration: 1.8, fps: 20,
      motion: [m("vibrate", 4, 0.6)],
      deform: { type: "ripple", amount: 0.6, speed: 4 },
      color: { type: "glitch", hex: "#ffffff", hex2: "#000000", speed: 4 },
      scene: { background: "none", hex: "#ffffff", speed: 1 },
      effects: [{ type: "chromatic", amount: 0.9, speed: 4 }, { type: "scanlines", amount: 0.7, speed: 4 }],
    }),
  },
  {
    name: "celebration",
    label: "Celebration 🎉",
    // no trailing \b — "celebrat" must still match "celebration"/"celebrating"
    keywords: /\b(celebrat|congrat|party|birthday|winner|victory|jeet)/i,
    fragment: () => ({
      duration: 2.5, fps: 20,
      motion: [m("bounce", 2, 0.85), m("swing", 2, 0.3)],
      deform: { type: "squash", amount: 0.5, speed: 2 },
      color: { type: "rainbow", hex: "#ffffff", hex2: "#ffffff", speed: 1 },
      scene: { background: "confetti", hex: "#ff2d95", speed: 2 },
      effects: [{ type: "flashframes", amount: 0.3, speed: 2 }],
      particles: { type: "star", count: 14, behavior: "fountain", hex: "#ffd60a", trail: true, glow: true, front: true },
    }),
  },
  {
    name: "sad-rain",
    label: "Sad Rain 🌧️",
    keywords: /\b(sad|cry|crying|depress|lonely|rain|udaas|dukh)\b/i,
    fragment: () => ({
      duration: 3, fps: 16,
      motion: [m("float", 1, 0.35)],
      deform: { type: "none", amount: 0, speed: 1 },
      color: { type: "duotone", hex: "#3a5a8c", hex2: "#0b1220", speed: 1 },
      scene: { background: "rain", hex: "#7aa7d9", speed: 2 },
      effects: [{ type: "motionblur", amount: 0.3, speed: 1 }],
      particles: { type: "teardrop", count: 10, behavior: "fall", hex: "#9ad8ff", trail: true, glow: false, front: true },
    }),
  },
  {
    name: "rage",
    label: "Rage 🔥",
    keywords: /\b(rage|angry|anger|furious|mad|gussa|tilt)\b/i,
    fragment: () => ({
      duration: 1.8, fps: 20,
      motion: [m("vibrate", 4, 0.9), m("zoom", 2, 0.3)],
      deform: { type: "squash", amount: 0.4, speed: 4 },
      color: { type: "fire", hex: "#ff3b30", hex2: "#ff9500", speed: 4 },
      scene: { background: "radialburst", hex: "#ff3b30", speed: 4 },
      effects: [{ type: "screenshake", amount: 0.9, speed: 4 }, { type: "chromatic", amount: 0.4, speed: 3 }],
      particles: { type: "fire", count: 14, behavior: "rise", hex: "#ff6b00", trail: true, glow: true, front: false },
    }),
  },
  {
    name: "cinematic-reveal",
    label: "Cinematic Reveal 🎥",
    keywords: /\b(cinematic|reveal|epic|trailer|dramatic|slow ?mo)\b/i,
    fragment: () => ({
      duration: 3, fps: 18,
      motion: [m("zoom", 1, 0.35)],
      deform: { type: "none", amount: 0, speed: 1 },
      color: { type: "chrome", hex: "#e6e6e6", hex2: "#1c1c1e", speed: 1 },
      scene: { background: "spotlight", hex: "#ffffff", speed: 1 },
      effects: [{ type: "motionblur", amount: 0.5, speed: 1 }],
      particles: { type: "sparkle", count: 7, behavior: "drift", hex: "#fff3a0", trail: false, glow: true, front: false },
    }),
  },
  {
    name: "jelly",
    label: "Jelly 🍮",
    keywords: /\b(jelly|jello|wobble|wobbly|rubber|bouncy|squishy)\b/i,
    fragment: () => ({
      duration: 2, fps: 20,
      motion: [m("bounce", 2, 0.7)],
      deform: { type: "jelly", amount: 0.8, speed: 2 },
      color: { type: "none", hex: "#ffffff", hex2: "#ffffff", speed: 1 },
      scene: { background: "none", hex: "#ffffff", speed: 1 },
      effects: [],
    }),
  },
  {
    name: "love",
    label: "Love 💖",
    keywords: /\b(love|romantic|pyaar|crush|valentine|sweetheart)\b/i,
    fragment: () => ({
      duration: 2.5, fps: 18,
      motion: [m("heartbeat", 1, 0.8), m("float", 1, 0.35)],
      deform: { type: "squash", amount: 0.3, speed: 2 },
      color: { type: "tint", hex: "#ff8ac4", hex2: "#ffffff", speed: 1 },
      scene: { background: "gradientsweep", hex: "#ff8ac4", speed: 1 },
      effects: [],
      particles: { type: "heart", count: 12, behavior: "rise", hex: "#ff3d71", trail: false, glow: true, front: true },
    }),
  },
  {
    name: "money",
    label: "Money Rain 💰",
    keywords: /\b(money|rich|cash|paisa|flex|luxury|billionaire)\b/i,
    fragment: () => ({
      duration: 2.5, fps: 18,
      motion: [m("sway", 1, 0.4), m("zoom", 1, 0.25)],
      deform: { type: "none", amount: 0, speed: 1 },
      color: { type: "gold", hex: "#ffd60a", hex2: "#ff9500", speed: 1 },
      scene: { background: "gradientsweep", hex: "#ffd60a", speed: 1 },
      effects: [],
      particles: { type: "money", count: 14, behavior: "fall", hex: "#3ddc84", trail: false, glow: false, front: true },
    }),
  },
  {
    name: "sleepy",
    label: "Sleepy 😴",
    keywords: /\b(sleep|sleepy|tired|so ?ja|neend|bored|zzz)\b/i,
    fragment: () => ({
      duration: 3, fps: 14,
      motion: [m("float", 1, 0.4), m("sway", 1, 0.25)],
      deform: { type: "jelly", amount: 0.3, speed: 1 },
      color: { type: "none", hex: "#ffffff", hex2: "#ffffff", speed: 1 },
      scene: { background: "vignettepulse", hex: "#8b93ff", speed: 1 },
      effects: [],
      particles: { type: "zzz", count: 6, behavior: "rise", hex: "#c7d2fe", trail: false, glow: false, front: true },
    }),
  },
  {
    name: "matrix-glitch",
    label: "Matrix Glitch 🟢",
    keywords: /\b(matrix|binary code|matrix glitch|green neon)\b/i,
    fragment: () => ({
      duration: 2.2, fps: 20,
      motion: [m("drop", 1, 0.8), m("vibrate", 3, 0.4)],
      deform: { type: "melt", amount: 0.4, speed: 2 },
      color: { type: "neon", hex: "#00ff66", hex2: "#003311", speed: 3 },
      scene: { background: "matrix", hex: "#00ff66", speed: 2 },
      effects: [{ type: "scanlines", amount: 0.6, speed: 3 }, { type: "chromatic", amount: 0.5, speed: 2 }],
      particles: { type: "matrix", count: 16, behavior: "fall", hex: "#00ff66", trail: true, glow: true, front: true },
    }),
  },
  {
    name: "phonk-drift",
    label: "Phonk Drift 🏎️",
    keywords: /\b(phonk|drift|bass|tokyo|brazilian phonk)\b/i,
    fragment: () => ({
      duration: 2.4, fps: 20,
      motion: [m("sway", 2, 0.6), m("punch", 2, 0.7)],
      deform: { type: "squeeze", amount: 0.35, speed: 2 },
      color: { type: "vhs", hex: "#ff0055", hex2: "#00ffff", speed: 3 },
      scene: { background: "cybergrid", hex: "#ff0055", speed: 3 },
      effects: [{ type: "screenshake", amount: 0.75, speed: 3 }, { type: "chromatic", amount: 0.8, speed: 3 }],
      particles: { type: "ember", count: 12, behavior: "rise", hex: "#ff3300", trail: true, glow: true, front: false },
    }),
  },
  {
    name: "goku-ultra",
    label: "Ultra Instinct ⚡",
    keywords: /\b(goku|ultra ?instinct|silver|god aura|mastered)\b/i,
    fragment: () => ({
      duration: 2.8, fps: 20,
      motion: [m("float", 1, 0.6), m("vibrate", 2, 0.3)],
      deform: { type: "wave", amount: 0.3, speed: 2 },
      color: { type: "chrome", hex: "#e0f2fe", hex2: "#38bdf8", speed: 2 },
      scene: { background: "radialburst", hex: "#e0f2fe", speed: 3 },
      effects: [{ type: "impactring", amount: 0.9, speed: 1 }, { type: "zoomlines", amount: 0.7, speed: 2 }],
      particles: { type: "sparkle", count: 18, behavior: "rise", hex: "#ffffff", trail: true, glow: true, front: false },
    }),
  },
  {
    name: "kawaii-sparkle",
    label: "Kawaii Sparkle ✨",
    keywords: /\b(kawaii|pastel|pink|sparkle|cherry blossom|cute anime)\b/i,
    fragment: () => ({
      duration: 2.6, fps: 18,
      motion: [m("bounce", 1, 0.6), m("swing", 1, 0.3)],
      deform: { type: "jelly", amount: 0.5, speed: 2 },
      color: { type: "tint", hex: "#ffb7c5", hex2: "#ffffff", speed: 1 },
      scene: { background: "gradientsweep", hex: "#ffb7c5", speed: 1 },
      effects: [],
      particles: { type: "sakura", count: 14, behavior: "drift", hex: "#ffc0cb", trail: false, glow: true, front: true },
    }),
  },
  {
    name: "giga-brain",
    label: "Giga Brain 🧠",
    keywords: /\b(giga ?brain|galaxy ?brain|mind ?blown|big ?brain)\b/i,
    fragment: () => ({
      duration: 2.8, fps: 18,
      motion: [m("pulse", 2, 0.5), m("float", 1, 0.4)],
      deform: { type: "bulge", amount: 0.5, speed: 2 },
      color: { type: "neon", hex: "#a855f7", hex2: "#06b6d4", speed: 2 },
      scene: { background: "swirlvortex", hex: "#a855f7", speed: 2 },
      effects: [{ type: "impactring", amount: 0.8, speed: 1 }],
      particles: { type: "atom", count: 10, behavior: "orbit", hex: "#06b6d4", trail: false, glow: true, front: true },
    }),
  },
  {
    name: "firework-gala",
    label: "Firework Gala 🎆",
    keywords: /\b(firework|gala|festival|fireworks|pataka)\b/i,
    fragment: () => ({
      duration: 2.5, fps: 20,
      motion: [m("punch", 2, 0.8), m("bounce", 1, 0.5)],
      deform: { type: "squash", amount: 0.4, speed: 2 },
      color: { type: "rainbow", hex: "#ffffff", hex2: "#ffffff", speed: 2 },
      scene: { background: "starfield", hex: "#ffd60a", speed: 2 },
      effects: [{ type: "flashframes", amount: 0.5, speed: 2 }],
      particles: { type: "firework", count: 20, behavior: "burst", hex: "#ff9900", trail: true, glow: true, front: true },
    }),
  },
  {
    name: "cosmic-blackhole",
    label: "Cosmic Void 🌌",
    keywords: /\b(cosmic|blackhole|black ?hole|void|singularity)\b/i,
    fragment: () => ({
      duration: 3.0, fps: 18,
      motion: [m("orbit", 1, 0.5), m("spin", 1, 0.5)],
      deform: { type: "twist", amount: 0.6, speed: 1 },
      color: { type: "shadow", hex: "#3b0764", hex2: "#000000", speed: 1 },
      scene: { background: "swirlvortex", hex: "#6b21a8", speed: 1 },
      effects: [{ type: "chromatic", amount: 0.6, speed: 1 }],
      particles: { type: "star", count: 12, behavior: "swirl", hex: "#c084fc", trail: true, glow: true, front: false },
    }),
  },
  {
    name: "disco-fever",
    label: "Disco Fever 🪩",
    keywords: /\b(disco|fever|70s|groove|dance party)\b/i,
    fragment: () => ({
      duration: 2.4, fps: 20,
      motion: [m("swing", 2, 0.6), m("bounce", 2, 0.5)],
      deform: { type: "ripple", amount: 0.4, speed: 2 },
      color: { type: "rainbow", hex: "#ffffff", hex2: "#ffffff", speed: 3 },
      scene: { background: "spotlight", hex: "#ff00aa", speed: 3 },
      effects: [{ type: "flashframes", amount: 0.4, speed: 2 }],
      particles: { type: "ring", count: 14, behavior: "fountain", hex: "#00e5ff", trail: true, glow: true, front: true },
    }),
  },
  {
    name: "cyberpunk-hacker",
    label: "Cyberpunk Hacker 💻",
    keywords: /\b(cyberpunk|synthwave|neon hack|techhud)\b/i,
    fragment: () => ({
      duration: 2.2, fps: 20,
      motion: [m("vibrate", 3, 0.5), m("zoom", 1, 0.3)],
      deform: { type: "tilt3d", amount: 0.5, speed: 2 },
      color: { type: "duotone", hex: "#00f0ff", hex2: "#ff0055", speed: 2 },
      scene: { background: "cybergrid", hex: "#00f0ff", speed: 2 },
      effects: [{ type: "scanlines", amount: 0.7, speed: 3 }, { type: "chromatic", amount: 0.7, speed: 2 }],
      particles: { type: "lightning", count: 10, behavior: "burst", hex: "#00f0ff", trail: true, glow: true, front: true },
    }),
  },
  {
    name: "thunder-storm",
    label: "Thunder Storm ⛈️",
    keywords: /\b(thunder|storm|lightning strike|bijli|tufan)\b/i,
    fragment: () => ({
      duration: 2.0, fps: 20,
      motion: [m("shake", 3, 0.8), m("punch", 2, 0.6)],
      deform: { type: "jelly", amount: 0.4, speed: 3 },
      color: { type: "flash", hex: "#ffffff", hex2: "#1e293b", speed: 4 },
      scene: { background: "rain", hex: "#38bdf8", speed: 3 },
      effects: [{ type: "screenshake", amount: 0.9, speed: 4 }, { type: "flashframes", amount: 0.8, speed: 3 }],
      particles: { type: "lightning", count: 14, behavior: "fall", hex: "#bae6fd", trail: true, glow: true, front: true },
    }),
  },
];

export function findStyle(text: string): StylePreset | null {
  for (const s of STYLES) if (s.keywords.test(text)) return s;
  return null;
}

export function styleByName(name: string): StylePreset | null {
  const lower = (name || "").trim().toLowerCase();
  return STYLES.find((s) => s.name === lower) ?? null;
}
