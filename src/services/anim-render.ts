import sharp from "sharp";
import type { CanvasRenderingContext2D, Image } from "canvas";
import {
  Timeline, Transform, ColorSpec, MotionLayer, Keyframe,
  sampleKeys, loopPosition,
} from "./anim-ir.js";
import { drawDeformed, deformMargin } from "./anim-deform.js";
import { drawBackground, drawOverlay, screenShakeOffset, motionBlurAmount } from "./anim-scene.js";
import { drawParticles, ensureEmojiParticleLoaded } from "./anim-particles.js";
import { drawText } from "./anim-text.js";
import { DecodedSource, sourceIndexFor } from "./anim-source.js";
import { buildSubjectTrack } from "./anim-presets.js";
import { loadAllFonts } from "../utils/font-loader.js";

/**
 * Frame renderer.
 *
 * sharp does the colour work (hue cycling, glows, glitch splits, duotone)
 * because it is fast and alpha-safe. node-canvas does geometry, deformation,
 * particles, scene layers and text, because one canvas pass per frame beats a
 * stack of sharp composites.
 *
 * Colour variants are keyed and cached, so a 40-frame rainbow costs 12 sharp
 * pipelines rather than 40 — and with an animated source the key includes the
 * source frame, which is what makes animated input affordable.
 */

const SIZE = 512;
const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };
/** Dense enough that a sharp keyframe peak (heartbeat, punch) is never missed. */
const SAMPLES = 144;
/** Usable half-canvas, leaving a couple of pixels of slack at the edge. */
const HALF_BUDGET = 252;
/** Smallest subject we are willing to shrink to before damping motion instead. */
const MIN_BOX = 240;

let fontsReady: Promise<void> | null = null;
function ensureFonts(): Promise<void> {
  if (!fontsReady) fontsReady = loadAllFonts().catch(() => {});
  return fontsReady;
}

let canvasLib: typeof import("canvas") | null = null;
async function getCanvasLib(): Promise<typeof import("canvas")> {
  if (!canvasLib) canvasLib = await import("canvas");
  return canvasLib;
}

// ═══════════════════════════════════════
//  Box sizing
// ═══════════════════════════════════════

/**
 * Picks the subject box so nothing clips against the 512 canvas.
 *
 * Rather than guessing from motion *types*, this samples the actual keyframe
 * track — so it stays correct for LLM-authored motion the presets never emit.
 */
interface FitMetrics {
  sizingOffset: number;
  maxScale: number;
  rotFactor: number;
  margin: { fixed: number; k: number };
}

function measureTrack(subject: Keyframe[], deform: Timeline["deform"]): FitMetrics {
  let maxOffset = 0;
  let visibleOffset = 0;
  let sawVisible = false;
  let maxScale = 1;
  let maxRot = 0;

  for (let i = 0; i <= SAMPLES; i++) {
    const tr = sampleKeys(subject, i / SAMPLES);
    const offset = Math.max(Math.abs(tr.x), Math.abs(tr.y));
    maxOffset = Math.max(maxOffset, offset);
    if (tr.alpha >= 0.85) {
      visibleOffset = Math.max(visibleOffset, offset);
      sawVisible = true;
    }
    maxScale = Math.max(maxScale, Math.abs(tr.scale * tr.scaleX), Math.abs(tr.scale * tr.scaleY));
    maxRot = Math.max(maxRot, Math.abs(tr.rot));
  }

  // Cap offset budget at 80px for box sizing so base subject stays large
  const sizingOffset = Math.min(sawVisible ? visibleOffset : maxOffset, 80);

  // Bounding factor of a square rotated by θ is |cosθ| + |sinθ|, peaking at √2.
  const theta = (Math.min(maxRot, 45) * Math.PI) / 180;
  const rotFactor = maxRot >= 45 ? Math.SQRT2 : Math.abs(Math.cos(theta)) + Math.abs(Math.sin(theta));

  return { sizingOffset, maxScale, rotFactor, margin: deformMargin(deform) };
}

function boxFor(metrics: FitMetrics, offset: number): number {
  const usable = Math.max(40, HALF_BUDGET - offset - metrics.margin.fixed);
  const denom = metrics.maxScale * metrics.rotFactor + 2 * metrics.margin.k;
  const box = Math.floor((2 * usable) / Math.max(0.2, denom));
  return Math.min(496, box - (box % 2));
}

export function computeBoxForTrack(subject: Keyframe[], deform: Timeline["deform"]): number {
  return fitSubjectTrack(subject, deform).box;
}

/**
 * Sizes the subject to maximize canvas coverage and, when motion scale or
 * travel is greedy, dynamically damps keyframe offsets & peak scale so
 * the subject never clips or shrinks into a postage stamp.
 */
export function fitSubjectTrack(
  subject: Keyframe[],
  deform: Timeline["deform"]
): { box: number; track: Keyframe[] } {
  const metrics = measureTrack(subject, deform);
  let box = boxFor(metrics, metrics.sizingOffset);

  if (box < MIN_BOX) {
    const noTravel = boxFor(metrics, 0);
    box = Math.min(MIN_BOX, noTravel);
  }

  const margin = deformMargin(deform);

  // Clamp keyframe translation & scale on a per-frame basis so extent <= 252px
  const track = subject.map((k) => {
    const tr = { ...k };
    const curScale = Math.max(
      Math.abs((tr.scale ?? 1) * (tr.scaleX ?? 1)),
      Math.abs((tr.scale ?? 1) * (tr.scaleY ?? 1))
    );
    const rot = Math.abs(((tr.rot ?? 0) * Math.PI) / 180);
    const rotMult = (tr.rot && Math.abs(tr.rot) > 1e-3) || metrics.rotFactor > 1.05
      ? Math.SQRT2
      : Math.abs(Math.cos(rot)) + Math.abs(Math.sin(rot));

    let half = (box / 2) * curScale * rotMult + margin.fixed + (box / 2) * margin.k;
    if (half > 252) {
      const allowedHalf = Math.max(20, 252 - margin.fixed - (box / 2) * margin.k);
      const targetScale = allowedHalf / Math.max(1, (box / 2) * rotMult);
      const f = Math.min(1, targetScale / Math.max(0.01, curScale));
      tr.scale = (tr.scale ?? 1) * f;
      half = (box / 2) * (curScale * f) * rotMult + margin.fixed + (box / 2) * margin.k;
    }

    const maxAllowedOffset = Math.max(0, 252 - half);
    const currentOffset = Math.max(Math.abs(tr.x ?? 0), Math.abs(tr.y ?? 0));

    if (currentOffset > maxAllowedOffset && currentOffset > 0) {
      const f = maxAllowedOffset / currentOffset;
      if (typeof tr.x === "number") tr.x *= f;
      if (typeof tr.y === "number") tr.y *= f;
    }

    return tr;
  });

  return { box, track };
}

/** Convenience wrapper used by the offline geometry test. */
export function computeBox(motion: MotionLayer[], deform?: Timeline["deform"]): number {
  return computeBoxForTrack(
    buildSubjectTrack(motion, true),
    deform ?? { type: "none", amount: 0, speed: 1 }
  );
}

export function evalMotion(subject: Keyframe[], t: number): Transform {
  return sampleKeys(subject, t);
}

// ═══════════════════════════════════════
//  Colour layer (sharp)
// ═══════════════════════════════════════

function hexToRgb(h: string): { r: number; g: number; b: number } {
  const s = h.replace("#", "");
  return {
    r: parseInt(s.slice(0, 2), 16) || 0,
    g: parseInt(s.slice(2, 4), 16) || 0,
    b: parseInt(s.slice(4, 6), 16) || 0,
  };
}

const GLOW_COLORS: Record<string, { r: number; g: number; b: number }> = {
  neon: { r: 0, g: 240, b: 255 },
  fire: { r: 255, g: 70, b: 0 },
  ice: { r: 140, g: 225, b: 255 },
  gold: { r: 255, g: 200, b: 40 },
};

function cycles(speed: number, base = 1): number {
  return Math.max(1, Math.round(speed * base));
}

async function withGlow(subject: Buffer, box: number, rgb: { r: number; g: number; b: number }, blur: number): Promise<Buffer> {
  const glow = await sharp(subject).blur(blur).tint(rgb).toBuffer();
  return sharp({ create: { width: box, height: box, channels: 4, background: TRANSPARENT } })
    .composite([{ input: glow }, { input: glow }, { input: subject }])
    .png()
    .toBuffer();
}

async function withGlitch(subject: Buffer, box: number, offset: number): Promise<Buffer> {
  const [red, cyan] = await Promise.all([
    sharp(subject).tint({ r: 255, g: 0, b: 120 }).toBuffer(),
    sharp(subject).tint({ r: 0, g: 240, b: 255 }).toBuffer(),
  ]);
  return sharp({ create: { width: box, height: box, channels: 4, background: TRANSPARENT } })
    .composite([
      { input: red, left: -offset, top: 0 },
      { input: cyan, left: offset, top: 0 },
      { input: subject, left: 0, top: 0 },
    ])
    .png()
    .toBuffer();
}

/** Two-tone remap: greyscale, then blend between two colours by luminance. */
async function withDuotone(subject: Buffer, box: number, aHex: string, bHex: string): Promise<Buffer> {
  const a = hexToRgb(aHex);
  const b = hexToRgb(bHex);
  const grey = await sharp(subject).greyscale().toBuffer();
  const shadow = await sharp(grey).tint(b).toBuffer();
  const light = await sharp(grey).tint(a).modulate({ brightness: 1.35 }).toBuffer();
  return sharp({ create: { width: box, height: box, channels: 4, background: TRANSPARENT } })
    .composite([{ input: shadow }, { input: light, blend: "screen" }, { input: subject, blend: "dest-in" }])
    .png()
    .toBuffer();
}

interface ColorPlan {
  key: string;
  build: (subject: Buffer, box: number) => Promise<Buffer>;
}

function colorPlan(color: ColorSpec, t: number): ColorPlan {
  const TAU = Math.PI * 2;

  switch (color.type) {
    case "rainbow": {
      const hue = Math.round((((t * 360 * cycles(color.speed)) % 360) + 360) % 360 / 30) * 30 % 360;
      return { key: `rainbow:${hue}`, build: async (s) => sharp(s).modulate({ hue }).png().toBuffer() };
    }
    case "flash": {
      const on = Math.sin(TAU * t * cycles(color.speed, 4)) > 0 ? 1 : 0;
      return {
        key: `flash:${on}`,
        build: async (s) =>
          on ? sharp(s).modulate({ brightness: 1.55, saturation: 1.3 }).png().toBuffer() : sharp(s).png().toBuffer(),
      };
    }
    case "glitch": {
      const offset = Math.round((6 + 9 * Math.abs(Math.sin(TAU * t * cycles(color.speed, 3)))) / 3) * 3;
      return { key: `glitch:${offset}`, build: (s, box) => withGlitch(s, box, offset) };
    }
    case "vhs": {
      const offset = Math.round((3 + 7 * Math.abs(Math.sin(TAU * t * cycles(color.speed, 5)))) / 2) * 2;
      return {
        key: `vhs:${offset}`,
        build: async (s, box) => {
          const base = await sharp(s).modulate({ saturation: 1.5, brightness: 0.95 }).toBuffer();
          return withGlitch(base, box, offset);
        },
      };
    }
    case "tint": {
      const rgb = hexToRgb(color.hex);
      return { key: `tint:${color.hex}`, build: async (s) => sharp(s).tint(rgb).png().toBuffer() };
    }
    case "duotone":
      return { key: `duotone:${color.hex}:${color.hex2}`, build: (s, box) => withDuotone(s, box, color.hex, color.hex2) };
    case "chrome":
      return {
        key: "chrome",
        build: async (s) => sharp(s).greyscale().modulate({ brightness: 1.2 }).linear(1.35, -30).png().toBuffer(),
      };
    case "shadow": {
      const rgb = hexToRgb(color.hex);
      return {
        key: `shadow:${color.hex}`,
        build: async (s) => sharp(s).modulate({ brightness: 0.55 }).tint(rgb).png().toBuffer(),
      };
    }
    case "invert":
      return { key: "invert", build: async (s) => sharp(s).negate({ alpha: false }).png().toBuffer() };
    case "neon":
    case "fire":
    case "ice":
    case "gold": {
      const step = Math.round(2 + 3 * (0.5 + 0.5 * Math.sin(TAU * t * cycles(color.speed, 2))));
      const blur = 3 + step * 2.4;
      return { key: `${color.type}:${step}`, build: (s, box) => withGlow(s, box, GLOW_COLORS[color.type], blur) };
    }
    case "none":
    default:
      return { key: "none", build: async (s) => sharp(s).png().toBuffer() };
  }
}

// ═══════════════════════════════════════
//  Subject normalisation
// ═══════════════════════════════════════

async function normalizeSubject(input: Buffer, box: number): Promise<Buffer> {
  // Leave a ring of empty pixels so glows and blurs have somewhere to go.
  const inner = Math.max(32, Math.round(box * 0.86));
  const padLeft = Math.floor((box - inner) / 2);

  return sharp(input)
    .ensureAlpha()
    .resize(inner, inner, { fit: "contain", background: TRANSPARENT })
    .extend({
      top: padLeft,
      bottom: box - inner - padLeft,
      left: padLeft,
      right: box - inner - padLeft,
      background: TRANSPARENT,
    })
    .png()
    .toBuffer();
}

// ═══════════════════════════════════════
//  Main
// ═══════════════════════════════════════

export interface RenderResult {
  frames: Buffer[];
  fps: number;
}

/** Applies a transform and draws the (possibly deformed) subject at the origin. */
function drawSubject(
  ctx: CanvasRenderingContext2D,
  img: Image,
  box: number,
  tr: Transform,
  deform: Timeline["deform"],
  t: number,
  alphaScale = 1
): void {
  const guard = (v: number) => (Math.abs(v) < 0.02 ? (v < 0 ? -0.02 : 0.02) : v);

  ctx.save();
  ctx.translate(SIZE / 2 + tr.x, SIZE / 2 + tr.y);
  ctx.rotate((tr.rot * Math.PI) / 180);
  ctx.transform(1, Math.tan((tr.skewY * Math.PI) / 180), Math.tan((tr.skewX * Math.PI) / 180), 1, 0, 0);
  ctx.scale(guard(tr.scale * tr.scaleX), guard(tr.scale * tr.scaleY));
  ctx.globalAlpha = Math.max(0, Math.min(1, tr.alpha * alphaScale));
  drawDeformed(ctx, img, box, deform, t);
  ctx.restore();
}

export async function renderAnimation(source: DecodedSource, timeline: Timeline): Promise<RenderResult> {
  const { createCanvas, loadImage } = await getCanvasLib();
  await ensureFonts();

  const frameCount = timeline.frameCount;
  const { box, track } = fitSubjectTrack(timeline.subject, timeline.deform);

  // Normalise every source frame once.
  const normalized = await Promise.all(source.frames.map((f) => normalizeSubject(f, box)));

  // Work out the distinct (source frame, colour state) pairs this animation needs.
  const plans: Array<{ key: string; srcIdx: number; plan: ColorPlan; t: number }> = [];
  for (let i = 0; i < frameCount; i++) {
    const t = i / frameCount;
    const srcT = loopPosition(t, timeline.loop);
    const srcIdx = sourceIndexFor(Math.round(srcT * frameCount), frameCount, normalized.length);
    const plan = colorPlan(timeline.color, t);
    plans.push({ key: `${srcIdx}|${plan.key}`, srcIdx, plan, t });
  }

  const unique = new Map<string, { srcIdx: number; plan: ColorPlan }>();
  for (const p of plans) if (!unique.has(p.key)) unique.set(p.key, { srcIdx: p.srcIdx, plan: p.plan });

  const built = await Promise.all(
    Array.from(unique.entries()).map(async ([key, { srcIdx, plan }]) => {
      const buf = await plan.build(normalized[srcIdx], box);
      return [key, await loadImage(buf)] as [string, Image];
    })
  );
  const imgByKey = new Map<string, Image>(built);

  const blur = motionBlurAmount(timeline.effects);
  const frames: Buffer[] = [];

  await ensureEmojiParticleLoaded(timeline.particles.type);

  for (let i = 0; i < frameCount; i++) {
    const t = i / frameCount;
    const tr = sampleKeys(track, t);
    const img = imgByKey.get(plans[i].key)!;

    const canvas = createCanvas(SIZE, SIZE);
    const ctx = canvas.getContext("2d");

    const shake = screenShakeOffset(timeline.effects, t);
    if (shake.x !== 0 || shake.y !== 0) {
      ctx.save();
      ctx.translate(shake.x, shake.y);
    }

    drawBackground(ctx, timeline.scene, t);
    drawParticles(ctx, timeline.particles, t, false);

    // Ghost trails first, so the live subject lands on top.
    if (blur > 0) {
      for (let g = 3; g >= 1; g--) {
        const gt = ((t - g * 0.028) % 1 + 1) % 1;
        const gtr = sampleKeys(track, gt);
        const ghostKey = plans[Math.min(frameCount - 1, Math.max(0, Math.round(gt * frameCount)))].key;
        const ghostImg = imgByKey.get(ghostKey) ?? img;
        drawSubject(ctx, ghostImg, box, gtr, timeline.deform, gt, (blur * 0.45) / g);
      }
    }

    drawSubject(ctx, img, box, tr, timeline.deform, t);

    drawParticles(ctx, timeline.particles, t, true);
    drawOverlay(ctx, timeline.effects, t);
    drawText(ctx, timeline.text, t, tr);

    if (shake.x !== 0 || shake.y !== 0) ctx.restore();

    frames.push(canvas.toBuffer("image/png"));
  }

  return { frames, fps: timeline.fps };
}
