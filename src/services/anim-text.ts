import type { CanvasRenderingContext2D } from "canvas";
import { TextSpec, Transform } from "./anim-ir.js";

/**
 * Text overlay v4 — 22 High-contrast rich styles, 14 animations, and 190+ Google Fonts.
 *
 * Designed to make names/captions in /ani pop brilliantly with unlimited variety,
 * vibrant contrasting shaders, and smooth kinetic motion.
 */

const SIZE = 512;
const C = SIZE / 2;
const MAX_WIDTH = 460;
const TAU = Math.PI * 2;

/** Animations that transform each glyph independently. */
const PER_LETTER = new Set([
  "popletters", "waveletters", "dropletters", "shakeletters",
  "bounceletters", "spinletters", "zoomletters", "fade_cascade",
  "springbounce", "elasticpop", "trampoline", "slam", "yo_yo",
  "sineflow", "rippletex", "flagwave", "snakecrawl", "accordion",
  "circular_orbit", "flip3d", "pendulum", "seesaw", "helix_twist",
  "heartbeat", "breathing", "spiral_zoom", "hyperdrive", "popout_popin",
  "vibrate", "earthquake", "glitch_jitter", "static_noise", "shiver",
  "sparkle_shine", "rainbow_shift", "fire_dance", "slide_split",
  "conveyor", "staircase",
]);

interface LetterTransform {
  dx: number;
  dy: number;
  rot: number;
  scale: number;
  scaleX?: number;
  scaleY?: number;
  alpha: number;
}

function letterTransform(anim: TextSpec["anim"], index: number, count: number, t: number): LetterTransform {
  const base: LetterTransform = { dx: 0, dy: 0, rot: 0, scale: 1, alpha: 1 };
  // Staggered start so letters arrive one after another cleanly
  const stagger = count <= 1 ? 0 : (index / count) * 0.35;
  const local = Math.max(0, Math.min(1, (t - stagger) / 0.35));

  switch (anim) {
    case "popletters":
      base.scale = local < 1 ? 0.3 + 0.7 * (1 - Math.pow(1 - local, 3)) + Math.sin(local * Math.PI) * 0.15 : 1;
      base.alpha = Math.min(1, local * 1.5);
      break;
    case "dropletters":
      base.dy = (1 - Math.pow(local, 2)) * -60;
      base.alpha = local;
      break;
    case "waveletters":
      base.dy = Math.sin(t * TAU * 1.5 + index * 0.45) * 6;
      break;
    case "shakeletters":
      base.dx = Math.sin(t * TAU * 3 + index * 0.5) * 2;
      base.dy = Math.cos(t * TAU * 3 + index * 0.5) * 2;
      break;
    case "bounceletters": {
      const phase = t * TAU * 2.2 - index * 0.45;
      base.dy = -Math.abs(Math.sin(phase)) * 14;
      base.scale = 1 + Math.sin(phase) * 0.08;
      break;
    }
    case "spinletters": {
      if (local < 1) {
        base.rot = (1 - local) * -270;
        base.scale = 0.3 + 0.7 * local;
        base.alpha = local;
      } else {
        base.rot = Math.sin(t * TAU * 1.2 + index * 0.5) * 4;
      }
      break;
    }
    case "zoomletters": {
      if (local < 1) {
        base.scale = 2.0 - 1.0 * (1 - Math.pow(1 - local, 3));
        base.alpha = Math.min(1, local * 1.8);
      } else {
        base.scale = 1 + Math.sin(t * TAU * 2 + index * 0.4) * 0.05;
      }
      break;
    }
    case "fade_cascade":
      base.alpha = local;
      break;
    case "springbounce": {
      const sp = Math.exp(-6 * local) * Math.cos(14 * local);
      base.dy = local < 1 ? -sp * 40 : 0;
      base.scale = local < 1 ? 1 + sp * 0.3 : 1;
      base.alpha = Math.min(1, local * 2);
      break;
    }
    case "elasticpop": {
      const ep = Math.pow(2, -10 * local) * Math.sin((local * 10 - 0.75) * ((2 * Math.PI) / 3));
      base.scale = local < 1 ? 1 + ep * 0.4 : 1;
      base.alpha = Math.min(1, local * 2);
      break;
    }
    case "trampoline": {
      const trPhase = t * TAU * 3 - index * 0.4;
      base.dy = -Math.abs(Math.sin(trPhase)) * 18;
      base.scaleX = 1 + base.dy / 40;
      base.scaleY = 1 - base.dy / 40;
      break;
    }
    case "slam": {
      const sLocal = Math.max(0, Math.min(1, (t - stagger) / 0.22));
      base.dy = sLocal < 1 ? (1 - sLocal) * -120 : 0;
      base.scaleY = sLocal < 0.85 ? 1.3 : sLocal < 1 ? 0.75 : 1;
      base.alpha = Math.min(1, sLocal * 2.5);
      break;
    }
    case "yo_yo":
      base.dy = Math.sin(t * TAU * 1.8 + index * 0.5) * 14;
      break;
    case "sineflow":
      base.dy = Math.sin(t * TAU * 2.0 + index * 0.6) * 10;
      base.dx = Math.cos(t * TAU * 1.5 + index * 0.3) * 4;
      break;
    case "rippletex": {
      const rip = Math.sin(t * TAU * 2.5 - index * 0.7);
      base.dy = rip * 8;
      base.scale = 1 + rip * 0.12;
      break;
    }
    case "flagwave":
      base.dy = Math.sin(t * TAU * 2.0 + (index / Math.max(1, count)) * Math.PI * 2) * 9;
      base.rot = Math.cos(t * TAU * 2.0 + index * 0.5) * 6;
      break;
    case "snakecrawl":
      base.dx = Math.sin(t * TAU * 1.8 + index * 0.8) * 8;
      base.dy = Math.cos(t * TAU * 1.8 + index * 0.8) * 6;
      break;
    case "accordion": {
      const acc = Math.sin(t * TAU * 2);
      base.dx = (index - count / 2) * acc * 3;
      break;
    }
    case "circular_orbit":
      base.dx = Math.cos(t * TAU * 1.6 + index * 0.5) * 7;
      base.dy = Math.sin(t * TAU * 1.6 + index * 0.5) * 7;
      break;
    case "flip3d": {
      const flipL = Math.max(0, Math.min(1, (t - stagger) / 0.4));
      base.scaleY = Math.cos(flipL * Math.PI * 2);
      break;
    }
    case "pendulum":
      base.rot = Math.sin(t * TAU * 1.5) * 16 * (1 - (index / Math.max(1, count)) * 0.2);
      break;
    case "seesaw":
      base.rot = Math.sin(t * TAU * 2 + (index % 2 === 0 ? 0 : Math.PI)) * 12;
      break;
    case "helix_twist":
      base.rot = Math.sin(t * TAU * 1.8 + index * 0.6) * 18;
      base.dy = Math.cos(t * TAU * 1.8 + index * 0.6) * 6;
      break;
    case "heartbeat": {
      const hb = Math.sin(t * TAU * 2);
      const bump = hb > 0.6 ? 0.25 : hb > 0.2 ? 0.1 : 0;
      base.scale = 1 + bump;
      break;
    }
    case "breathing":
      base.scale = 1 + Math.sin(t * TAU * 1.0) * 0.12;
      break;
    case "spiral_zoom":
      if (local < 1) {
        base.scale = local * 1.2;
        base.rot = (1 - local) * 360;
        base.alpha = local;
      }
      break;
    case "hyperdrive":
      if (local < 1) {
        base.scale = Math.pow(local, 3) * 1.1;
        base.alpha = local;
      }
      break;
    case "popout_popin":
      base.scale = 1 + Math.sin(t * TAU * 2 + index * 0.3) * 0.20;
      break;
    case "vibrate":
      base.dx = (Math.sin(t * 50 + index) > 0 ? 1 : -1) * 2.5;
      base.dy = (Math.cos(t * 50 + index) > 0 ? 1 : -1) * 2.5;
      break;
    case "earthquake":
      base.dx = Math.sin(t * 30 + index * 3) * 4;
      base.dy = Math.cos(t * 37 + index * 2) * 4;
      break;
    case "glitch_jitter": {
      const gj = Math.sin(t * 43.1 + index);
      base.dx = Math.abs(gj) > 0.8 ? (gj > 0 ? 8 : -8) : 0;
      break;
    }
    case "static_noise":
      base.dx = Math.sin(t * 60 + index * 7) * 2;
      base.dy = Math.cos(t * 55 + index * 5) * 2;
      break;
    case "shiver":
      base.dx = Math.sin(t * 40 + index * 2) * 1.8;
      break;
    case "sparkle_shine": {
      const spPhase = (t * count * 1.5) % (count + 2);
      const dist = Math.abs(index - spPhase);
      base.scale = dist < 1.2 ? 1 + (1.2 - dist) * 0.25 : 1;
      break;
    }
    case "rainbow_shift":
      base.dy = Math.sin(t * TAU + index * 0.4) * 5;
      break;
    case "fire_dance":
      base.dy = -Math.abs(Math.sin(t * TAU * 2.5 + index * 0.6)) * 8;
      base.dx = Math.sin(t * TAU * 1.5 + index * 0.4) * 3;
      break;
    case "slide_split":
      if (local < 1) {
        const sign = index % 2 === 0 ? -1 : 1;
        base.dx = (1 - local) * 100 * sign;
        base.alpha = local;
      }
      break;
    case "conveyor": {
      const cPhase = (t * 2 + index * 0.2) % 2;
      base.dx = cPhase < 1 ? (1 - cPhase) * 60 : (2 - cPhase) * -60;
      break;
    }
    case "staircase": {
      const stg = (index / Math.max(1, count)) * 0.5;
      const sLoc = Math.max(0, Math.min(1, (t - stg) / 0.25));
      base.dy = (1 - sLoc) * -40;
      base.alpha = sLoc;
      break;
    }
    default:
      break;
  }

  return base;
}

/** Applies high-contrast multi-layer fill and stroke styles across 22 distinct designs. */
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
  const secondaryHex = spec.hex2 || "#ff9500";

  switch (spec.style) {
    case "sticker": {
      // 🏷️ DIE-CUT LAPTOP STICKER (Ultra-thick white border + dark inner outline + bright fill)
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.75)";
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      ctx.lineWidth = Math.max(12, size * 0.30);
      ctx.strokeStyle = "#ffffff";
      ctx.strokeText(str, x, y);
      ctx.restore();

      ctx.lineWidth = Math.max(5, size * 0.12);
      ctx.strokeStyle = "#000000";
      ctx.strokeText(str, x, y);

      ctx.fillStyle = primaryHex;
      ctx.fillText(str, x, y);
      break;
    }

    case "neon": {
      // ⚡ GLOWING NEON (Solid dark barrier + vivid outer glow + bright white core)
      ctx.save();
      ctx.lineWidth = Math.max(10, size * 0.24);
      ctx.strokeStyle = "#000000";
      ctx.strokeText(str, x, y);

      ctx.shadowColor = primaryHex;
      ctx.shadowBlur = size * 0.45;
      ctx.lineWidth = Math.max(5, size * 0.12);
      ctx.strokeStyle = primaryHex;
      ctx.strokeText(str, x, y);
      ctx.restore();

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
      g.addColorStop(1, secondaryHex);
      ctx.fillStyle = g;
      ctx.fillText(str, x, y);
      break;
    }

    case "shadow3d": {
      // 🧱 3D POP (Solid layered depth extrusion + black border + bright face)
      const depth = Math.max(4, Math.floor(size * 0.10));
      ctx.fillStyle = secondaryHex || "#000000";
      for (let d = depth; d > 0; d--) {
        ctx.fillText(str, x + d * 0.8, y + d);
      }

      ctx.lineWidth = Math.max(6, size * 0.15);
      ctx.strokeStyle = "#000000";
      ctx.strokeText(str, x, y);

      ctx.fillStyle = primaryHex;
      ctx.fillText(str, x, y);
      break;
    }

    case "hologram": {
      // 🔮 CYBER HOLOGRAM (Cyan/magenta chromatic glow + translucent cyber look)
      ctx.save();
      ctx.shadowColor = "#00f0ff";
      ctx.shadowBlur = 15;
      ctx.lineWidth = Math.max(10, size * 0.24);
      ctx.strokeStyle = "#001f2d";
      ctx.strokeText(str, x, y);

      ctx.lineWidth = Math.max(4, size * 0.10);
      ctx.strokeStyle = "#00f0ff";
      ctx.strokeText(str, x, y);
      ctx.restore();

      ctx.save();
      const g = ctx.createLinearGradient(0, y - size * 0.5, 0, y + size * 0.5);
      g.addColorStop(0, "rgba(255, 255, 255, 0.95)");
      g.addColorStop(0.5, primaryHex !== "#ffffff" ? primaryHex : "rgba(100, 240, 255, 0.95)");
      g.addColorStop(1, "rgba(0, 180, 255, 0.85)");
      ctx.fillStyle = g;
      ctx.fillText(str, x, y);
      ctx.restore();
      break;
    }

    case "gold": {
      // 👑 REGAL 24K GOLD (Bronze drop shadow + dark umber outline + multi-stop metallic sheen)
      ctx.save();
      ctx.shadowColor = "rgba(40, 20, 0, 0.85)";
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 4;
      ctx.lineWidth = Math.max(10, size * 0.24);
      ctx.strokeStyle = "#2b1800";
      ctx.strokeText(str, x, y);
      ctx.restore();

      const g = ctx.createLinearGradient(0, y - size * 0.55, 0, y + size * 0.55);
      g.addColorStop(0.0, "#fffceb");
      g.addColorStop(0.3, "#ffd700");
      g.addColorStop(0.65, "#e69500");
      g.addColorStop(1.0, "#945300");
      ctx.fillStyle = g;
      ctx.fillText(str, x, y);

      ctx.lineWidth = Math.max(1.5, size * 0.035);
      ctx.strokeStyle = "rgba(255, 255, 220, 0.7)";
      ctx.strokeText(str, x, y);
      break;
    }

    case "fire": {
      // 🔥 BLAZING INFERNO (Charcoal base + blazing orange glow + multi-tier flame gradient)
      ctx.save();
      ctx.shadowColor = "#ff3700";
      ctx.shadowBlur = 16;
      ctx.lineWidth = Math.max(11, size * 0.26);
      ctx.strokeStyle = "#100400";
      ctx.strokeText(str, x, y);
      ctx.restore();

      const g = ctx.createLinearGradient(0, y - size * 0.55, 0, y + size * 0.55);
      g.addColorStop(0.0, "#ffffaa");
      g.addColorStop(0.35, primaryHex !== "#ffffff" ? primaryHex : "#ff9900");
      g.addColorStop(0.75, "#ff2200");
      g.addColorStop(1.0, "#770000");
      ctx.fillStyle = g;
      ctx.fillText(str, x, y);
      break;
    }

    case "ice": {
      // ❄️ FROZEN GLACIAL (Deep navy shadow + ice border + cyan crystal gradient)
      ctx.save();
      ctx.shadowColor = "#00e5ff";
      ctx.shadowBlur = 14;
      ctx.lineWidth = Math.max(10, size * 0.24);
      ctx.strokeStyle = "#001830";
      ctx.strokeText(str, x, y);
      ctx.restore();

      ctx.lineWidth = Math.max(4, size * 0.09);
      ctx.strokeStyle = "#bbf2f6";
      ctx.strokeText(str, x, y);

      const g = ctx.createLinearGradient(0, y - size * 0.55, 0, y + size * 0.55);
      g.addColorStop(0.0, "#ffffff");
      g.addColorStop(0.4, primaryHex !== "#ffffff" ? primaryHex : "#a5f3fc");
      g.addColorStop(0.75, "#38bdf8");
      g.addColorStop(1.0, "#0369a1");
      ctx.fillStyle = g;
      ctx.fillText(str, x, y);
      break;
    }

    case "cyberpunk": {
      // 🏙️ CYBERPUNK HIGH-VOLTAGE (Obsidian backing + cyan glitch shadow + neon yellow face)
      ctx.save();
      ctx.shadowColor = "#00f0ff";
      ctx.shadowOffsetX = -3;
      ctx.shadowOffsetY = 2;
      ctx.lineWidth = Math.max(11, size * 0.26);
      ctx.strokeStyle = "#070712";
      ctx.strokeText(str, x, y);
      ctx.restore();

      ctx.lineWidth = Math.max(3, size * 0.08);
      ctx.strokeStyle = "#00f0ff";
      ctx.strokeText(str, x, y);

      ctx.fillStyle = primaryHex !== "#ffffff" ? primaryHex : "#fcee0a";
      ctx.fillText(str, x, y);
      break;
    }

    case "comic": {
      // 💥 COMIC POP-ART (Heavy offset ink shadow + fat black contour + punchy comic fill)
      ctx.save();
      ctx.shadowColor = "#000000";
      ctx.shadowOffsetX = 5;
      ctx.shadowOffsetY = 5;
      ctx.lineWidth = Math.max(12, size * 0.28);
      ctx.strokeStyle = "#000000";
      ctx.strokeText(str, x, y);
      ctx.restore();

      ctx.fillStyle = primaryHex !== "#ffffff" ? primaryHex : "#ffe600";
      ctx.fillText(str, x, y);

      ctx.lineWidth = Math.max(2, size * 0.05);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
      ctx.strokeText(str, x, y);
      break;
    }

    case "graffiti": {
      // 🎨 URBAN STREET GRAFFITI (Splattered dark backing + fat spray stroke + electric fill)
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 5;
      ctx.lineWidth = Math.max(12, size * 0.28);
      ctx.strokeStyle = "#000000";
      ctx.strokeText(str, x, y);
      ctx.restore();

      ctx.lineWidth = Math.max(4, size * 0.10);
      ctx.strokeStyle = secondaryHex || "#ff007f";
      ctx.strokeText(str, x, y);

      ctx.fillStyle = primaryHex !== "#ffffff" ? primaryHex : "#00ff66";
      ctx.fillText(str, x, y);
      break;
    }

    case "blood_horror": {
      // 🩸 GOTHIC BLOOD HORROR (Pitch-black outline + dripping crimson shadow + visceral blood gradient)
      ctx.save();
      ctx.shadowColor = "rgba(180, 0, 0, 0.9)";
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 7;
      ctx.lineWidth = Math.max(11, size * 0.26);
      ctx.strokeStyle = "#000000";
      ctx.strokeText(str, x, y);
      ctx.restore();

      const g = ctx.createLinearGradient(0, y - size * 0.5, 0, y + size * 0.55);
      g.addColorStop(0.0, primaryHex !== "#ffffff" ? primaryHex : "#ff3344");
      g.addColorStop(0.55, "#a00000");
      g.addColorStop(1.0, "#330000");
      ctx.fillStyle = g;
      ctx.fillText(str, x, y);
      break;
    }

    case "retro_synthwave": {
      // 🌅 80S OUTRUN SYNTHWAVE (Deep purple outline + neon pink halo + sunset gradient)
      ctx.save();
      ctx.shadowColor = "#ff007f";
      ctx.shadowBlur = 14;
      ctx.lineWidth = Math.max(10, size * 0.24);
      ctx.strokeStyle = "#160029";
      ctx.strokeText(str, x, y);
      ctx.restore();

      const g = ctx.createLinearGradient(0, y - size * 0.55, 0, y + size * 0.55);
      g.addColorStop(0.0, "#ffe600");
      g.addColorStop(0.45, primaryHex !== "#ffffff" ? primaryHex : "#ff007f");
      g.addColorStop(1.0, "#7928ca");
      ctx.fillStyle = g;
      ctx.fillText(str, x, y);
      break;
    }

    case "glitch": {
      // 👾 DIGITAL GLITCH (Pure black base + shifted cyan & magenta channel borders + bright core)
      ctx.lineWidth = Math.max(10, size * 0.24);
      ctx.strokeStyle = "#000000";
      ctx.strokeText(str, x, y);

      ctx.save();
      ctx.lineWidth = Math.max(3, size * 0.08);
      ctx.strokeStyle = "#00ffff";
      ctx.strokeText(str, x - 3, y);
      ctx.strokeStyle = "#ff00ff";
      ctx.strokeText(str, x + 3, y);
      ctx.restore();

      ctx.fillStyle = primaryHex;
      ctx.fillText(str, x, y);
      break;
    }

    case "rainbow": {
      // 🌈 PRISMATIC RAINBOW (Thick black outline + vibrant horizontal 6-stop spectrum)
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 4;
      ctx.lineWidth = Math.max(10, size * 0.24);
      ctx.strokeStyle = "#000000";
      ctx.strokeText(str, x, y);
      ctx.restore();

      const g = ctx.createLinearGradient(x - size * 1.4, 0, x + size * 1.4, 0);
      g.addColorStop(0.0, "#ff0055");
      g.addColorStop(0.2, "#ff7700");
      g.addColorStop(0.4, "#ffee00");
      g.addColorStop(0.6, "#00ff88");
      g.addColorStop(0.8, "#00bbff");
      g.addColorStop(1.0, "#b000ff");
      ctx.fillStyle = g;
      ctx.fillText(str, x, y);
      break;
    }

    case "diecut_badge": {
      // 🛡️ ENAMEL / METALLIC BADGE (Silver bezel + dark recess + rich jewel fill)
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.7)";
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 4;
      ctx.lineWidth = Math.max(12, size * 0.28);
      ctx.strokeStyle = "#cbd5e1";
      ctx.strokeText(str, x, y);
      ctx.restore();

      ctx.lineWidth = Math.max(5, size * 0.12);
      ctx.strokeStyle = "#0f172a";
      ctx.strokeText(str, x, y);

      ctx.fillStyle = primaryHex;
      ctx.fillText(str, x, y);

      ctx.lineWidth = Math.max(1.5, size * 0.035);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
      ctx.strokeText(str, x, y);
      break;
    }

    case "terminal": {
      // 💻 RETRO MATRIX TERMINAL (Dark green scanline backing + neon phosphor glow)
      ctx.save();
      ctx.shadowColor = "#00ff66";
      ctx.shadowBlur = 15;
      ctx.lineWidth = Math.max(10, size * 0.24);
      ctx.strokeStyle = "#001808";
      ctx.strokeText(str, x, y);
      ctx.restore();

      ctx.fillStyle = primaryHex !== "#ffffff" ? primaryHex : "#39ff14";
      ctx.fillText(str, x, y);
      break;
    }

    case "bollywood": {
      // 🪔 BOLLYWOOD FESTIVE (Royal crimson outline + warm marigold aura + Zari gold gradient)
      ctx.save();
      ctx.shadowColor = "#ff9900";
      ctx.shadowBlur = 14;
      ctx.lineWidth = Math.max(10, size * 0.24);
      ctx.strokeStyle = "#4a0508";
      ctx.strokeText(str, x, y);
      ctx.restore();

      const g = ctx.createLinearGradient(0, y - size * 0.55, 0, y + size * 0.55);
      g.addColorStop(0.0, "#fff7cc");
      g.addColorStop(0.35, "#ffcc00");
      g.addColorStop(0.7, primaryHex !== "#ffffff" ? primaryHex : "#ff6600");
      g.addColorStop(1.0, "#cc0033");
      ctx.fillStyle = g;
      ctx.fillText(str, x, y);
      break;
    }

    case "bubblegum": {
      // 🍬 BUBBLEGUM POP (Soft purple shadow + creamy white border + sweet candy pink gradient)
      ctx.save();
      ctx.shadowColor = "rgba(147, 51, 234, 0.4)";
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 4;
      ctx.lineWidth = Math.max(12, size * 0.28);
      ctx.strokeStyle = "#ffffff";
      ctx.strokeText(str, x, y);
      ctx.restore();

      const g = ctx.createLinearGradient(0, y - size * 0.55, 0, y + size * 0.55);
      g.addColorStop(0.0, "#ffffff");
      g.addColorStop(0.3, primaryHex !== "#ffffff" ? primaryHex : "#ff70a6");
      g.addColorStop(1.0, "#ff477e");
      ctx.fillStyle = g;
      ctx.fillText(str, x, y);
      break;
    }

    case "chrome": {
      // 🪞 LIQUID METALLIC CHROME (Dark outline + mirror sky/ground reflection gradient)
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.75)";
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 4;
      ctx.lineWidth = Math.max(10, size * 0.24);
      ctx.strokeStyle = "#0a0f1d";
      ctx.strokeText(str, x, y);
      ctx.restore();

      const g = ctx.createLinearGradient(0, y - size * 0.55, 0, y + size * 0.55);
      g.addColorStop(0.0, "#ffffff");
      g.addColorStop(0.48, "#90caf9");
      g.addColorStop(0.50, "#0d1b2a");
      g.addColorStop(0.52, "#475569");
      g.addColorStop(1.0, "#e2e8f0");
      ctx.fillStyle = g;
      ctx.fillText(str, x, y);
      break;
    }

    case "lavaglow": {
      // 🌋 MOLTEN LAVA (Obsidian backing + intense red-orange aura + fiery molten magma)
      ctx.save();
      ctx.shadowColor = "#ff3700";
      ctx.shadowBlur = 18;
      ctx.lineWidth = Math.max(11, size * 0.26);
      ctx.strokeStyle = "#140500";
      ctx.strokeText(str, x, y);
      ctx.restore();

      const g = ctx.createLinearGradient(0, y - size * 0.55, 0, y + size * 0.55);
      g.addColorStop(0.0, "#ffffdd");
      g.addColorStop(0.4, primaryHex !== "#ffffff" ? primaryHex : "#ff7700");
      g.addColorStop(0.8, "#dd1100");
      g.addColorStop(1.0, "#660000");
      ctx.fillStyle = g;
      ctx.fillText(str, x, y);
      break;
    }

    case "sakura": {
      // 🌸 SAKURA PETAL (Plum outline + gentle rose glow + delicate petal pink gradient)
      ctx.save();
      ctx.shadowColor = "#ffb7c5";
      ctx.shadowBlur = 14;
      ctx.lineWidth = Math.max(10, size * 0.24);
      ctx.strokeStyle = "#3b0717";
      ctx.strokeText(str, x, y);
      ctx.restore();

      const g = ctx.createLinearGradient(0, y - size * 0.55, 0, y + size * 0.55);
      g.addColorStop(0.0, "#ffffff");
      g.addColorStop(0.45, primaryHex !== "#ffffff" ? primaryHex : "#ffc2d1");
      g.addColorStop(1.0, "#ff85a1");
      ctx.fillStyle = g;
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
  let blockDx = 0;
  let blockDy = 0;
  let blockRot = 0;
  let blockScaleX = 1;

  if (spec.anim === "slow_typewriter") {
    // Reveal steadily across 88% of duration for "slowly likha hua aaye"
    const shown = Math.max(1, Math.ceil(value.length * Math.min(1, t / 0.88)));
    value = value.slice(0, shown);
  } else if (spec.anim === "typewriter") {
    const shown = Math.max(1, Math.ceil(value.length * Math.min(1, t / 0.65)));
    value = value.slice(0, shown);
  } else if (spec.anim === "fast_typewriter") {
    const shown = Math.max(1, Math.ceil(value.length * Math.min(1, t / 0.35)));
    value = value.slice(0, shown);
  } else if (spec.anim === "slotmachine") {
    const locked = Math.floor(value.length * Math.min(1, t / 0.7));
    const glyphs = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!#$*";
    let display = "";
    for (let i = 0; i < value.length; i++) {
      if (i < locked || value[i] === " ") {
        display += value[i];
      } else {
        const r = Math.floor(Math.abs(Math.sin(t * 30 + i * 5)) * glyphs.length);
        display += glyphs[r % glyphs.length];
      }
    }
    value = display;
  } else if (spec.anim === "unfold") {
    const p = Math.min(1, t / 0.35);
    blockScaleX = 0.05 + 0.95 * (1 - Math.pow(1 - p, 3));
    alpha = p;
  } else if (spec.anim === "blink") {
    alpha = 0.65 + 0.35 * Math.sin(t * TAU * 2.5);
  } else if (spec.anim === "flicker") {
    const f = Math.sin(t * 41.3) * Math.cos(t * 23.7);
    alpha = f > 0.4 ? 0.35 : f < -0.7 ? 0.15 : 1.0;
  } else if (spec.anim === "strobe") {
    alpha = Math.floor(t * 12) % 2 === 0 ? 1 : 0.2;
  } else if (spec.anim === "glowpulse") {
    alpha = 0.75 + 0.25 * Math.sin(t * TAU * 2);
  } else if (spec.anim === "barrel_roll") {
    blockRot = Math.sin(t * TAU) * 15;
  } else if (spec.anim === "slide") {
    const p = Math.min(1, t / 0.35);
    const ease = 1 - Math.pow(1 - p, 3);
    blockDy = (1 - ease) * 80 * (spec.position === "top" || spec.position === "top_banner" ? -1 : 1);
    alpha = ease;
  } else if (spec.anim === "slide_left") {
    const p = Math.min(1, t / 0.35);
    const ease = 1 - Math.pow(1 - p, 3);
    blockDx = (1 - ease) * -120;
    alpha = ease;
  } else if (spec.anim === "slide_right") {
    const p = Math.min(1, t / 0.35);
    const ease = 1 - Math.pow(1 - p, 3);
    blockDx = (1 - ease) * 120;
    alpha = ease;
  }

  if (!value) return;

  const isCenter = spec.position === "center";
  const isTopBanner = spec.position === "top_banner";
  const isBottomBadge = spec.position === "bottom_badge";

  // Choose clean, readable font family
  const chosenFont = spec.font || "Anton";
  const fontChain = `900 %SIZE%px "${chosenFont}", "Anton", "BebasNeue", "Bangers", "TitanOne", "LuckiestGuy-Regular", "Fredoka-Bold", "Poppins-Bold", "Noto Sans Devanagari", sans-serif`;

  // Auto-fit calculation (starts big and bold, fits comfortably within MAX_WIDTH)
  let size = isCenter ? 96 : isTopBanner || isBottomBadge ? 72 : 80;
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
    ctx.translate(C + (tr.x || 0) + blockDx, C + (tr.y || 0) + blockDy);
    if (tr.rot || blockRot) ctx.rotate(((tr.rot || 0) + blockRot) * (Math.PI / 180));
    const scaleX = (tr.scale || 1) * (tr.scaleX || 1) * blockScaleX;
    const scaleY = (tr.scale || 1) * (tr.scaleY || 1);
    if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
    ctx.globalAlpha = Math.max(0.1, Math.min(1, alpha * (tr.alpha ?? 1)));

    if (!PER_LETTER.has(spec.anim)) {
      paint(ctx, spec, value, 0, 0, size);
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
      ctx.translate(cx + lt.dx, lt.dy);
      if (lt.rot !== 0) ctx.rotate((lt.rot * Math.PI) / 180);
      const lScaleX = lt.scale * (lt.scaleX ?? 1);
      const lScaleY = lt.scale * (lt.scaleY ?? 1);
      if (lScaleX !== 1 || lScaleY !== 1) ctx.scale(lScaleX, lScaleY);
      paint(ctx, spec, chars[i], 0, 0, size);
      ctx.restore();
    }

    ctx.restore();
    return;
  }

  const baseY = typeof spec.yOffset === "number"
    ? spec.yOffset
    : spec.position === "top"
    ? 72
    : isTopBanner
    ? 56
    : isBottomBadge
    ? SIZE - 58
    : isCenter
    ? C
    : SIZE - 68;

  ctx.globalAlpha = Math.max(0.1, Math.min(1, alpha));

  // If top_banner or bottom_badge, draw sleek translucent protective backdrop ribbon
  if (isTopBanner || isBottomBadge) {
    const bannerW = Math.min(480, ctx.measureText(value).width + 36);
    const bannerH = size * 1.25;
    ctx.save();
    ctx.fillStyle = "rgba(10, 10, 20, 0.55)";
    ctx.beginPath();
    const rx = C - bannerW / 2;
    const ry = baseY + blockDy - bannerH / 2;
    if (typeof (ctx as any).roundRect === "function") {
      (ctx as any).roundRect(rx, ry, bannerW, bannerH, 14);
    } else {
      ctx.rect(rx, ry, bannerW, bannerH);
    }
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
    ctx.stroke();
    ctx.restore();
  }

  if (blockDx !== 0) ctx.translate(blockDx, 0);
  if (blockRot !== 0) {
    ctx.translate(C, baseY + blockDy);
    ctx.rotate((blockRot * Math.PI) / 180);
    ctx.translate(-C, -(baseY + blockDy));
  }
  if (blockScaleX !== 1) {
    ctx.translate(C, baseY + blockDy);
    ctx.scale(blockScaleX, 1);
    ctx.translate(-C, -(baseY + blockDy));
  }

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
    const lScaleX = lt.scale * (lt.scaleX ?? 1);
    const lScaleY = lt.scale * (lt.scaleY ?? 1);
    if (lScaleX !== 1 || lScaleY !== 1) ctx.scale(lScaleX, lScaleY);
    paint(ctx, spec, chars[i], 0, 0, size);
    ctx.restore();
  }

  ctx.restore();
}
