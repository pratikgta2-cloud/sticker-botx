import {
  AnimSpec, MotionLayer, ParticleType, ParticleBehavior,
  PARTICLE_TYPES, PARTICLE_BEHAVIORS,
} from "./anim-ir.js";
import { validateSpec, defaultSpec, surpriseSpec, keywordSpec } from "./anim-spec.js";
import { PARTICLE_DEFAULT_COLOR } from "./anim-particles.js";
import { findStyle } from "./anim-presets.js";
import { isEmoji } from "./emoji-atlas.js";

/**
 * Remix engine — mutates an existing AnimSpec to create variations.
 *
 * Used when a user replies to a bot-animated sticker with commands like
 * `/ani faster`, `/ani +hearts`, `/ani remix`, `/ani reverse`.
 */

export type RemixOp =
  | { kind: "faster" }
  | { kind: "slower" }
  | { kind: "reverse" }
  | { kind: "remix" }
  | { kind: "addParticle"; particle: ParticleType }
  | { kind: "addEmojiParticle"; emoji: string }  // any emoji as particle
  | { kind: "addMotion"; prompt: string }
  | { kind: "changeStyle"; style: string }
  | { kind: "hd" }
  | { kind: "fast" }
  | { kind: "ultra" };

/** Detects remix intent from a prompt. Returns null if it's not a remix. */
export function parseRemixOp(prompt: string): RemixOp | null {
  const t = prompt.trim().toLowerCase();

  if (/^(faster|tez|speed\s*up|2x)$/i.test(t)) return { kind: "faster" };
  if (/^(slower|dheere|slow\s*down|0\.5x)$/i.test(t)) return { kind: "slower" };
  if (/^(reverse|ulta|backwards?)$/i.test(t)) return { kind: "reverse" };
  if (/^(remix|variation|random|surprise|naya)$/i.test(t)) return { kind: "remix" };
  if (/^(hd|high\s*quality|best)$/i.test(t)) return { kind: "hd" };
  if (/^(fast|quick|jaldi)$/i.test(t)) return { kind: "fast" };
  if (/^(ultra|max|premium)$/i.test(t)) return { kind: "ultra" };

  // Check for +emoji e.g. "+🔥" "+🏀" "+🎃"
  const emojiAddMatch = prompt.trim().match(/^\+\s*(.{1,4})$/);
  if (emojiAddMatch) {
    const candidate = emojiAddMatch[1].trim();
    // First check named particle
    const t = candidate.toLowerCase();
    const particle = PARTICLE_TYPES.find((p) => p === t || new RegExp(`\\b${t}`, "i").test(p));
    if (particle && particle !== "none") return { kind: "addParticle", particle };
    // Then check emoji
    if (isEmoji(candidate)) return { kind: "addEmojiParticle", emoji: candidate };
  }

  const styleName = findStyle(prompt.trim().toLowerCase());
  if (styleName && prompt.trim().split(/\s+/).length <= 2) return { kind: "changeStyle", style: styleName.name };

  return null;
}

/** Applies a remix operation to an existing spec, returning a new spec. */
export function applyRemix(base: AnimSpec, op: RemixOp): AnimSpec {
  const spec = JSON.parse(JSON.stringify(base)) as AnimSpec;

  switch (op.kind) {
    case "faster":
      spec.duration = Math.max(1, spec.duration * 0.65);
      spec.motion = spec.motion.map((m) => ({ ...m, speed: Math.min(4, m.speed * 1.8) }));
      if (spec.deform.type !== "none") spec.deform.speed = Math.min(4, spec.deform.speed * 1.5);
      if (spec.color.type !== "none") spec.color.speed = Math.min(4, spec.color.speed * 1.5);
      spec.scene.speed = Math.min(4, spec.scene.speed * 1.5);
      break;

    case "slower":
      spec.duration = Math.min(3, spec.duration * 1.5);
      spec.motion = spec.motion.map((m) => ({ ...m, speed: Math.max(0.5, m.speed * 0.5) }));
      if (spec.deform.type !== "none") spec.deform.speed = Math.max(0.5, spec.deform.speed * 0.6);
      if (spec.color.type !== "none") spec.color.speed = Math.max(0.5, spec.color.speed * 0.6);
      spec.scene.speed = Math.max(0.5, spec.scene.speed * 0.6);
      break;

    case "reverse":
      spec.motion = spec.motion.map((m) => ({
        ...m,
        direction: m.direction === "cw" ? "ccw"
          : m.direction === "ccw" ? "cw"
            : m.direction === "left" ? "right"
              : m.direction === "right" ? "left"
                : m.direction === "up" ? "down"
                  : m.direction === "down" ? "up"
                    : m.direction,
      }));
      break;

    case "remix": {
      const fresh = surpriseSpec();
      spec.motion = fresh.motion;
      spec.deform = fresh.deform;
      spec.color = fresh.color;
      spec.scene = fresh.scene;
      spec.effects = fresh.effects;
      spec.particles = fresh.particles;
      spec.style = fresh.style;
      break;
    }

    case "addParticle":
      spec.particles = {
        type: op.particle,
        count: 11,
        behavior: defaultBehavior(op.particle),
        hex: PARTICLE_DEFAULT_COLOR[op.particle] ?? "#ffffff",
        trail: false,
        glow: true,
        front: true,
      };
      break;

    case "addEmojiParticle":
      spec.particles = {
        type: op.emoji,
        count: 12,
        behavior: "drift",
        hex: "#ffffff",
        trail: false,
        glow: false,
        front: true,
      };
      break;

    case "changeStyle": {
      const style = findStyle(op.style);
      if (style) {
        const frag = style.fragment();
        Object.assign(spec, frag);
        spec.style = style.name;
      }
      break;
    }

    case "hd":
      spec.fps = Math.min(24, Math.max(spec.fps, 20));
      spec.quality = "hd";
      break;

    case "fast":
      spec.fps = Math.max(10, Math.min(spec.fps, 12));
      spec.quality = "fast";
      break;

    case "ultra":
      spec.fps = 24;
      spec.quality = "ultra";
      break;
  }

  return validateSpec(spec);
}

function defaultBehavior(type: ParticleType): ParticleBehavior {
  if (["snow", "petal", "money", "leaf", "teardrop"].includes(type)) return "fall";
  if (["lightning", "firework"].includes(type)) return "burst";
  return "rise";
}
