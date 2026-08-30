import type { CanvasRenderingContext2D, Image } from "canvas";
import { DeformSpec } from "./anim-ir.js";

/**
 * Strip-based mesh warp.
 *
 * Canvas `drawImage` is affine-only, so anything that needs a non-linear warp
 * (wave, jelly, fake perspective) is done by slicing the subject into narrow
 * bands and drawing each with its own offset / scale / rotation. 28 bands at
 * 512px is visually seamless; each band overlaps the next by 1px so no seam
 * lines show through.
 *
 * All displacement functions are periodic in t so the loop still closes.
 */

const STRIPS = 28;
const TAU = Math.PI * 2;

/** Deforms that actually need the strip path — everything else is one drawImage. */
export function needsStrips(type: DeformSpec["type"]): boolean {
  return type !== "none" && type !== "squash";
}

/**
 * How far outside its box a deform can push pixels.
 *
 * Split into a fixed pixel part and a box-proportional part, because the
 * renderer solves for the box size and a margin that itself depends on the box
 * would otherwise be circular.
 */
export function deformMargin(spec: DeformSpec): { fixed: number; k: number } {
  const a = spec.amount;
  switch (spec.type) {
    case "wave": return { fixed: a * 42, k: 0 };
    case "jelly": return { fixed: a * 52, k: 0 };
    case "liquid": return { fixed: a * 34, k: 0 };
    case "ripple": return { fixed: a * 38, k: 0 };
    case "tilt3d": return { fixed: 0, k: a * 0.23 };
    case "twist": return { fixed: 0, k: (Math.SQRT2 - 1) * 0.5 * a };
    case "bulge": return { fixed: 0, k: a * 0.12 };
    case "melt": return { fixed: a * 20, k: 0 };
    case "squeeze": return { fixed: 0, k: a * 0.15 };
    default: return { fixed: 0, k: 0 };
  }
}

interface StripTransform {
  dx: number;
  dy: number;
  scaleX: number;
  rot: number;
}

/** Per-strip transform, where u is 0..1 down (or across) the subject. */
function stripAt(spec: DeformSpec, u: number, t: number): StripTransform {
  const a = spec.amount;
  const phase = t * TAU * Math.max(1, Math.round(spec.speed));
  const out: StripTransform = { dx: 0, dy: 0, scaleX: 1, rot: 0 };

  switch (spec.type) {
    case "wave":
      out.dx = Math.sin(u * Math.PI * 2.2 + phase) * a * 40;
      break;

    case "jelly":
      // anchored at the bottom, amplitude decays upward — wobble after a stop
      out.dx = Math.sin((1 - u) * Math.PI * 2.4 - phase) * (1 - u) * a * 50;
      break;

    case "liquid":
      out.dx =
        (Math.sin(u * 7.3 + phase) * 0.6 + Math.sin(u * 13.1 - phase * 1.7) * 0.4) * a * 30;
      out.dy = Math.sin(u * 9.7 + phase * 1.3) * a * 8;
      break;

    case "ripple": {
      const d = (u - 0.5) * 2;              // -1..1 from centre
      out.dx = Math.sin(Math.abs(d) * Math.PI * 3 - phase) * Math.abs(d) * a * 36;
      break;
    }

    case "twist":
      // opposite rotation at the two ends
      out.rot = Math.sin(phase) * a * 34 * ((u - 0.5) * 2);
      break;

    case "tilt3d":
      // trapezoid: one end narrows while the other widens — reads as a 3D tilt
      out.scaleX = 1 + Math.sin(phase) * a * 0.45 * ((u - 0.5) * 2);
      break;

    case "bulge":
      // barrel distortion, strongest at the middle
      out.scaleX = 1 + Math.cos((u - 0.5) * Math.PI) * a * 0.24 * (0.6 + 0.4 * Math.sin(phase));
      break;

    case "melt":
      // dripping downward melt distortion
      out.dy = Math.pow(u, 1.8) * a * 36 * (0.6 + 0.4 * Math.sin(phase + u * 4));
      out.dx = Math.sin(u * 8 + phase) * a * 12 * u;
      break;

    case "squeeze":
      // hourglass waist pinch, narrowest at middle
      out.scaleX = 1 - Math.sin(u * Math.PI) * a * 0.35 * (0.7 + 0.3 * Math.sin(phase));
      break;

    default:
      break;
  }

  return out;
}

/**
 * Draws `img` centred on the origin of an already-transformed context,
 * applying the deform for position t.
 */
export function drawDeformed(
  ctx: CanvasRenderingContext2D,
  img: Image,
  box: number,
  spec: DeformSpec,
  t: number
): void {
  if (!needsStrips(spec.type) || spec.amount <= 0.001) {
    ctx.drawImage(img, -box / 2, -box / 2, box, box);
    return;
  }

  const srcW = img.width;
  const srcH = img.height;
  const stripSrcH = srcH / STRIPS;
  const stripDstH = box / STRIPS;

  for (let i = 0; i < STRIPS; i++) {
    const u = i / (STRIPS - 1);
    const tr = stripAt(spec, u, t);

    const sy = i * stripSrcH;
    // pull one extra source row so neighbouring bands overlap
    const sh = Math.min(stripSrcH + srcH / box, srcH - sy);
    if (sh <= 0) continue;

    const dy = -box / 2 + i * stripDstH + tr.dy;
    const dw = box * tr.scaleX;

    if (tr.rot !== 0) {
      const cy = dy + stripDstH / 2;
      ctx.save();
      ctx.translate(tr.dx, cy);
      ctx.rotate((tr.rot * Math.PI) / 180);
      ctx.drawImage(img, 0, sy, srcW, sh, -dw / 2, -stripDstH / 2, dw, stripDstH + 1);
      ctx.restore();
    } else {
      ctx.drawImage(img, 0, sy, srcW, sh, -dw / 2 + tr.dx, dy, dw, stripDstH + 1);
    }
  }
}
