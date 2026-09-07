import { callAIRace, PROVIDERS } from "./ai-client.js";
import {
  AnimSpec, MotionLayer, MotionType, DeformType, ColorType, BackgroundType, EffectType,
  ParticleType, ParticleBehavior, TextAnim, TextStyleName, Direction, LoopMode,
  MOTION_TYPES, DEFORM_TYPES, COLOR_TYPES, BACKGROUND_TYPES, EFFECT_TYPES,
  PARTICLE_TYPES, PARTICLE_BEHAVIORS, TEXT_ANIMS, TEXT_STYLE_NAMES, DIRECTIONS,
} from "./anim-ir.js";
import { STYLES, findStyle, styleByName } from "./anim-presets.js";
import { PARTICLE_DEFAULT_COLOR } from "./anim-particles.js";

/**
 * Compiles free-form user text into an AnimSpec.
 *
 * Three layers, in order of preference:
 *   1. a director style, if the text names one ("sigma", "rage", "vaporwave")
 *   2. the LLM, which authors the full spec
 *   3. a keyword matcher that understands English and Hinglish
 *
 * Every field is clamped afterwards, so a bad model reply can never produce an
 * invalid animation — and if every provider is down, /ani still works.
 */

// Re-exported so existing importers and the test suite keep working.
export type {
  MotionType, DeformType, ColorType, BackgroundType, EffectType,
  ParticleType, ParticleBehavior, TextAnim, TextStyleName, Direction, LoopMode,
  MotionLayer, AnimSpec,
};
export {
  MOTION_TYPES, DEFORM_TYPES, COLOR_TYPES, BACKGROUND_TYPES, EFFECT_TYPES,
  PARTICLE_TYPES, PARTICLE_BEHAVIORS, TEXT_ANIMS, TEXT_STYLE_NAMES, DIRECTIONS,
};

/** Fonts allowed for the text overlay (matching /txt text-sticker fonts). */
export const TEXT_FONTS = [
  "Anton", "BebasNeue", "Bangers", "TitanOne", "LuckiestGuy-Regular",
  "Righteous", "Fredoka-Bold", "Poppins-Bold", "Baloo2-Regular", "Bungee",
  "Russo", "AlfaSlabOne-Regular", "AbrilFatface", "LilitaOne", "Sigmar",
  "Shrikhand", "PatuaOne", "PassionOne", "Pacifico", "FjallaOne",
  "SuezOne", "Caprasimo", "Coiny", "Comfortaa-Bold", "Chonburi",
  "RacingSansOne", "Rowdies", "SedgwickAveDisplay", "Kalam-Bold", "Modak",
  "Gorditas-Bold", "CaveatBrush", "Acme", "Boogaloo", "ConcertOne",
  "Lemon", "Knewave", "ChakraPetch-Bold", "FugazOne", "Lobster",
  "FredokaOne-Regular", "BubblegumSans", "Jost-Regular", "BlackOpsOne",
  "Bungee-Inline", "BungeeShade", "PermanentMarker-Regular", "Noto Sans Devanagari",
];

export function getRandomAniFont(): string {
  return TEXT_FONTS[Math.floor(Math.random() * TEXT_FONTS.length)];
}

export function defaultSpec(): AnimSpec {
  return {
    duration: 2,
    fps: 16,
    loop: "loop",
    style: "",
    motion: [{ type: "pulse", speed: 1, amount: 0.7, direction: "cw" }],
    deform: { type: "none", amount: 0, speed: 1 },
    color: { type: "none", hex: "#ffffff", hex2: "#000000", speed: 1 },
    scene: { background: "none", hex: "#ffffff", speed: 1 },
    effects: [],
    particles: { type: "none", count: 0, behavior: "rise", hex: "#ffffff", trail: false, glow: false, front: false },
    text: null,
    note: "",
  };
}

/** A fun random animation for a bare `/ani` on a replied image. */
export function surpriseSpec(): AnimSpec {
  const picks = ["celebration", "anime-powerup", "jelly", "meme-zoom", "love", "sigma", "vaporwave", "rage"];
  const name = picks[Math.floor(Math.random() * picks.length)];
  const style = styleByName(name);
  if (!style) return defaultSpec();
  return validateSpec({ ...defaultSpec(), ...style.fragment(), style: name });
}

// ═══════════════════════════════════════
//  Clamp / validate
// ═══════════════════════════════════════

function num(v: any, min: number, max: number, fallback: number): number {
  const n = typeof v === "number" ? v : parseFloat(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function pick<T extends string>(v: any, allowed: readonly T[], fallback: T): T {
  if (typeof v !== "string") return fallback;
  const lower = v.trim().toLowerCase();
  const hit = allowed.find((a) => a.toLowerCase() === lower);
  return hit ?? fallback;
}

function bool(v: any, fallback: boolean): boolean {
  if (typeof v === "boolean") return v;
  if (v === "true") return true;
  if (v === "false") return false;
  return fallback;
}

function hex(v: any, fallback: string): string {
  if (typeof v !== "string") return fallback;
  const m = v.trim().match(/^#?([0-9a-f]{6}|[0-9a-f]{3})$/i);
  if (!m) return fallback;
  const h = m[1];
  return "#" + (h.length === 3 ? h.split("").map((c) => c + c).join("") : h);
}

export function validateSpec(raw: any): AnimSpec {
  const base = defaultSpec();
  if (!raw || typeof raw !== "object") return base;

  const motionIn = Array.isArray(raw.motion) ? raw.motion : [];
  const motion: MotionLayer[] = motionIn
    .slice(0, 8)
    .map((m: any) => ({
      type: pick<MotionType>(m?.type, MOTION_TYPES, "pulse"),
      speed: num(m?.speed, 0.5, 4, 1),
      amount: num(m?.amount, 0.1, 1, 0.7),
      direction: pick<Direction>(m?.direction, DIRECTIONS, "cw"),
    }))
    // drop repeats of the same motion type *before* capping, so duplicates in
    // the model's reply don't eat the three available layer slots
    .filter((m: MotionLayer, i: number, arr: MotionLayer[]) => arr.findIndex((o) => o.type === m.type) === i)
    .slice(0, 3);

  const colorType = pick<ColorType>(raw.color?.type, COLOR_TYPES, "none");
  const particleType = pick<ParticleType>(raw.particles?.type, PARTICLE_TYPES, "none");
  const deformType = pick<DeformType>(raw.deform?.type, DEFORM_TYPES, "none");

  const effectsIn = Array.isArray(raw.effects) ? raw.effects : [];
  const effects = effectsIn
    .slice(0, 8)
    .map((e: any) => ({
      type: pick<EffectType>(e?.type, EFFECT_TYPES, "flashframes"),
      amount: num(e?.amount, 0.1, 1, 0.5),
      speed: num(e?.speed, 0.5, 4, 1),
    }))
    .filter((e: { type: EffectType }, i: number, arr: Array<{ type: EffectType }>) =>
      arr.findIndex((o) => o.type === e.type) === i)
    .slice(0, 3);

  const textValue = typeof raw.text?.value === "string" ? raw.text.value.trim().slice(0, 40) : "";

  return {
    duration: num(raw.duration, 1, 3, base.duration),
    fps: Math.round(num(raw.fps, 10, 24, base.fps)),
    loop: pick<LoopMode>(raw.loop, ["loop", "pingpong"], "loop"),
    style: typeof raw.style === "string" && styleByName(raw.style) ? raw.style.trim().toLowerCase() : "",
    motion: motion.length > 0 ? motion : base.motion,
    deform: {
      type: deformType,
      amount: deformType === "none" ? 0 : num(raw.deform?.amount, 0.1, 1, 0.6),
      speed: num(raw.deform?.speed, 0.5, 4, 1),
    },
    color: {
      type: colorType,
      hex: hex(raw.color?.hex, colorType === "tint" ? "#ff3b30" : "#ffffff"),
      hex2: hex(raw.color?.hex2, "#000000"),
      speed: num(raw.color?.speed, 0.5, 4, 1),
    },
    scene: {
      background: pick<BackgroundType>(raw.scene?.background, BACKGROUND_TYPES, "none"),
      hex: hex(raw.scene?.hex, "#ffffff"),
      speed: num(raw.scene?.speed, 0.5, 4, 1),
    },
    effects,
    particles: {
      type: particleType,
      count: particleType === "none" ? 0 : Math.round(num(raw.particles?.count, 3, 16, 10)),
      behavior: pick<ParticleBehavior>(raw.particles?.behavior, PARTICLE_BEHAVIORS, "rise"),
      hex: hex(raw.particles?.hex, PARTICLE_DEFAULT_COLOR[particleType]),
      trail: bool(raw.particles?.trail, false),
      glow: bool(raw.particles?.glow, false),
      front: bool(raw.particles?.front, false),
    },
    text: textValue
      ? {
          value: textValue,
          position: pick(raw.text?.position, ["top", "bottom", "center"] as const, "bottom"),
          anim: pick<TextAnim>(raw.text?.anim, TEXT_ANIMS, "static"),
          style: pick<TextStyleName>(raw.text?.style, TEXT_STYLE_NAMES, "sticker"),
          hex: hex(raw.text?.hex, "#ffffff"),
          hex2: hex(raw.text?.hex2, "#ff9500"),
          font: raw.text?.font && TEXT_FONTS.some((f) => f.toLowerCase() === String(raw.text.font).toLowerCase())
            ? pick(raw.text.font, TEXT_FONTS, "Anton")
            : getRandomAniFont(),
        }
      : null,
    note: typeof raw.note === "string" ? raw.note.slice(0, 160) : "",
  };
}

// ═══════════════════════════════════════
//  Keyword fallback (works with zero AI)
// ═══════════════════════════════════════

const MOTION_WORDS: Array<[MotionType, RegExp]> = [
  ["rotate360", /\b(rotate ?360|360 ?deg(ree)?s?|full ?rotation|poora ghumao|poora rotate|ek chakkar)\b/i],
  ["mirror",    /\b(mirror|mirrored|mirror ?image|aaina|sheesha|sheeshe)\b/i],
  ["spin",      /\b(spin|rotate|rotating|ghuma|ghumao|ghoom|gol|twirl)\b/i],
  ["tumble",    /\b(tumble|tumbling|roll|rolling|ludhak)\b/i],
  ["zoom",      /\b(zoom|badhao|bada|grow|scale|close ?up)\b/i],
  ["punch",     /\b(punch|slam|impact|hit|smash|maar)\b/i],
  ["shake",     /\b(shake|shaking|hila|hilao|earthquake|kaanp)\b/i],
  ["vibrate",   /\b(vibrate|vibrating|buzz|jitter|tremble)\b/i],
  ["bounce",    /\b(bounce|bouncing|jump|jumping|kood|uchal|hop)\b/i],
  ["drop",      /\b(drop|dropping|fall in|gir|aana|entry)\b/i],
  ["popin",     /\b(pop ?in|appear|reveal|prakat)\b/i],
  ["slide",     /\b(slide|sliding|move|left ?right|khisak)\b/i],
  ["swing",     /\b(swing|swinging|tilt|jhool|rock)\b/i],
  ["sway",      /\b(sway|swaying|lean|jhoom)\b/i],
  ["flip",      /\b(flip|flipping|palat|turn around)\b/i],
  ["float",     /\b(float|floating|hover|udna|ud|drift|tair)\b/i],
  ["orbit",     /\b(orbit|circle around|revolve|chakkar)\b/i],
  ["heartbeat", /\b(heart ?beat|beating|dhadk|thump)\b/i],
  ["pulse",     /\b(pulse|pulsing|beat|throb|breath)\b/i],
];

const DEFORM_WORDS: Array<[DeformType, RegExp]> = [
  ["jelly",   /\b(jelly|jello|wobble|wobbly|rubber|squishy|lachak)\b/i],
  ["squash",  /\b(squash|stretch|squish|dabao)\b/i],
  ["wave",    /\b(wave|wavy|waving|lehar|ripple wave)\b/i],
  ["twist",   /\b(twist|twisting|swirl|marodh)\b/i],
  ["tilt3d",  /\b(3d|tilt|perspective|card ?flip)\b/i],
  ["liquid",  /\b(liquid|fluid|goo|pighal)\b/i],
  ["melt",    /\b(melt|dripping|drip|pighalna)\b/i],
  ["squeeze", /\b(squeeze|waist|hourglass|pinch)\b/i],
  ["bulge",   /\b(bulge|fisheye|fat|phool)\b/i],
  ["ripple",  /\b(ripple|rippling|water ?wave)\b/i],
];

const COLOR_WORDS: Array<[ColorType, RegExp]> = [
  ["rainbow", /\b(rainbow|rgb|colou?rful|rangeen|hue|chromatic)\b/i],
  ["glitch",  /\b(glitch|glitchy|broken|corrupt|error|hack)\b/i],
  ["vhs",     /\b(vhs|retro ?tape|old ?tv|analog)\b/i],
  ["flash",   /\b(flash|flashing|blink|strobe|chamak)\b/i],
  ["neon",    /\b(neon|glow|glowing|cyber|cyberpunk|synthwave)\b/i],
  ["fire",    /\b(fire|flame|burning|aag|jal|lava|blaze)\b/i],
  ["ice",     /\b(ice|frozen|frost|cold|thanda|barf|winter)\b/i],
  ["gold",    /\b(gold|golden|sona|luxury|rich|shine|shiny)\b/i],
  ["duotone", /\b(duotone|two ?tone|dual ?colou?r)\b/i],
  ["chrome",  /\b(chrome|metal|metallic|silver|steel)\b/i],
  ["shadow",  /\b(shadow|silhouette|dark|kaala saaya)\b/i],
  ["invert",  /\b(invert|inverted|negative|ulta colou?r)\b/i],
];

const BACKGROUND_WORDS: Array<[BackgroundType, RegExp]> = [
  ["speedlines",    /\b(speed ?lines|motion ?lines|fast lines|manga)\b/i],
  ["radialburst",   /\b(radial|burst bg|sunburst|rays)\b/i],
  ["halftone",      /\b(halftone|comic|dots|pop ?art)\b/i],
  ["gradientsweep", /\b(gradient|sweep|shine bg)\b/i],
  ["starfield",     /\b(stars? ?field|space|galaxy|cosmos|brahmand)\b/i],
  ["confetti",      /\b(confetti|party bg|celebration bg)\b/i],
  ["spotlight",     /\b(spotlight|stage|limelight)\b/i],
  ["grid",          /\b(grid|retro ?grid|vaporwave bg|synthwave bg)\b/i],
  ["cybergrid",     /\b(cyber ?grid|synth ?grid|neon floor)\b/i],
  ["matrix",        /\b(matrix bg|code rain|green stream)\b/i],
  ["swirlvortex",   /\b(swirl bg|vortex bg|spiral bg)\b/i],
  ["shockwave",     /\b(shockwave|shock ?ring|blast ring)\b/i],
  ["vignettepulse", /\b(vignette|dark edges)\b/i],
  ["rain",          /\b(rain|raining|barish|drizzle)\b/i],
];

const EFFECT_WORDS: Array<[EffectType, RegExp]> = [
  ["screenshake", /\b(screen ?shake|camera ?shake|shaky cam)\b/i],
  ["flashframes", /\b(flash ?frames|white flash|strobe frames)\b/i],
  ["motionblur",  /\b(motion ?blur|blur trail|trails?|ghosting)\b/i],
  ["chromatic",   /\b(chromatic|aberration|rgb split|colou?r fringe)\b/i],
  ["impactring",  /\b(impact ?ring|shock ?ring|expanding ring)\b/i],
  ["scanlines",   /\b(scan ?lines|crt|tv lines)\b/i],
  ["zoomlines",   /\b(zoom ?lines|focus lines)\b/i],
  ["freezeflash", /\b(freeze ?flash|freeze ?frame)\b/i],
];

const PARTICLE_WORDS: Array<[ParticleType, RegExp]> = [
  ["heart",     /(❤|💖|💕|😍|\bhearts?\b|\bdil\b|\blove\b|\bpyaar\b)/i],
  ["kiss",      /(💋|\bkiss(es)?\b|\bchumma\b)/i],
  ["fire",      /(🔥|\bfire\b|\bflames?\b|\baag\b|\blit\b)/i],
  ["ember",     /(\bembers?\b|\bcinders?\b|\bsparks?\b)/i],
  ["star",      /(⭐|🌟|\bstars?\b|\bsitare?\b)/i],
  ["sparkle",   /(✨|\bsparkles?\b|\bglitter\b|\bshimmer\b|\bmagic\b|\bjaadu\b)/i],
  ["snow",      /(❄|\bsnow\b|\bsnowflakes?\b|\bbarf\b)/i],
  ["money",     /(💰|💵|\bmoney\b|\bcash\b|\bpaisa\b|\brupees?\b|\bdollars?\b)/i],
  ["diamond",   /(💎|\bdiamonds?\b|\bgems?\b|\bheera\b)/i],
  ["crown",     /(👑|\bcrowns?\b|\bking\b|\bqueen\b|\btaj\b)/i],
  ["bubble",    /(\bbubbles?\b|\bfoam\b|\bwater\b|\bpaani\b)/i],
  ["petal",     /(🌸|\bpetals?\b|\bflowers?\b|\bphool\b|\bsakura\b|\bblossom\b)/i],
  ["sakura",    /(\bsakura\b|\bcherry blossom\b|\bjapanese flower\b)/i],
  ["leaf",      /(🍃|\bleaf\b|\bleaves\b|\bpatte?\b|\bautumn\b)/i],
  ["lightning", /(⚡|\blightning\b|\bthunder\b|\bbijli\b|\belectric\b|\bshock\b)/i],
  ["skull",     /(💀|\bskulls?\b|\bdeath\b|\bdead\b|\bspooky\b|\bhorror\b)/i],
  ["bone",      /(🦴|\bbones?\b|\bhaddi\b)/i],
  ["note",      /(🎵|🎶|\bmusic\b|\bnotes?\b|\bsong\b|\bgaana\b|\bbeat drop\b)/i],
  ["teardrop",  /(💧|😢|\btears?\b|\bcrying\b|\bsad\b|\baansu\b)/i],
  ["cloud",     /(☁|\bclouds?\b|\bbadal\b)/i],
  ["poop",      /(💩|\bpoop\b|\bshit\b|\bgobar\b)/i],
  ["zzz",       /(😴|\bzzz\b|\bsleep\b|\bneend\b|\bsnore\b)/i],
  ["ring",      /(\brings?\b|\bhalo\b|\bbubbles ring\b)/i],
  ["cross",     /(❌|\bcross(es)?\b|\bx marks?\b)/i],
  ["matrix",    /(\bmatrix particles?\b|\bbinary rain\b|\bcode particles?\b)/i],
  ["atom",      /(\batom\b|\bquantum\b|\bnucleus\b|\borbits?\b)/i],
  ["firework",  /(\bfireworks?\b|\bstarburst\b|\bpataka\b)/i],
  ["feather",   /(\bfeathers?\b|\bpankh\b|\bquill\b)/i],
];

// Most specific first — "stars fountain burst" should read as a fountain,
// not fall through to the more generic "burst".
const BEHAVIOR_WORDS: Array<[ParticleBehavior, RegExp]> = [
  ["fountain", /\b(fountain|shoot up|launch|spray|fauwara)\b/i],
  ["swirl",    /\b(swirl|spiral|vortex|whirl)\b/i],
  ["orbit",    /\b(orbit|around|circle|circling|revolve|chaaro ?taraf|ghere)\b/i],
  ["fall",     /\b(fall|falling|rain|raining|barish|drop|dropping|girna|gir)\b/i],
  ["burst",    /\b(burst|explode|explosion|blast|pop|dhamaka|boom)\b/i],
  ["drift",    /\b(drift|floating around|scattered|bikhre)\b/i],
  ["rise",     /\b(rise|rising|up|upar|flying|udte)\b/i],
];

const TINT_WORDS: Array<[string, RegExp]> = [
  ["#ff3b30", /\b(red|laal|lal)\b/i],
  ["#34c759", /\b(green|hara)\b/i],
  ["#0a84ff", /\b(blue|neela|nila)\b/i],
  ["#ff2d95", /\b(pink|gulabi)\b/i],
  ["#bf5af2", /\b(purple|violet|baingani)\b/i],
  ["#ffd60a", /\b(yellow|peela|pila)\b/i],
  ["#ff9500", /\b(orange|narangi)\b/i],
  ["#000000", /\b(black|kaala|kala)\b/i],
  ["#ffffff", /\b(white|safed)\b/i],
];

const TEXT_ANIM_WORDS: Array<[TextAnim, RegExp]> = [
  ["typewriter",   /\b(typewriter|typing|type out)\b/i],
  ["blink",        /\b(blink|blinking|flashing text)\b/i],
  ["slide",        /\b(slide in|sliding text)\b/i],
  ["popletters",   /\b(pop ?letters|letters pop|bounce letters)\b/i],
  ["waveletters",  /\b(wave ?letters|wavy text)\b/i],
  ["dropletters",  /\b(drop ?letters|letters drop|falling text)\b/i],
  ["shakeletters", /\b(shake ?letters|shaky text)\b/i],
];

export function extractQuotedText(input: string): string {
  if (!input) return "";
  // 1. Quoted string: "Parvesh", 'Parvesh', “Parvesh”, ‘Parvesh’
  const m = input.match(/["'“”‘’]([^"'“”‘’]{1,40})["'“”‘’]/);
  if (m) return m[1].trim();

  // 2. Explicit prefix: text: Parvesh, name: Parvesh, caption: Parvesh, likho Parvesh
  const m2 = input.match(/\b(?:text|likho|likh|caption|write|name)\s*[:=]?\s*(?:kar\s+)?(?:do\s+)?["'“”‘’]?([^\s,.!]{1,25}(?:\s+[^\s,.!]{1,25}){0,3})["'“”‘’]?/i);
  if (m2) return m2[1].trim();

  return "";
}

export function keywordSpec(input: string): AnimSpec {
  const spec = defaultSpec();
  const text = input || "";
  if (!text.trim()) return spec;

  // A named style wins outright — it is a curated combination.
  const style = findStyle(text);
  if (style) {
    Object.assign(spec, style.fragment());
    spec.style = style.name;
  }

  const fast = /\b(fast|faster|tez|tezi|quick|rapid|speed|zor)\b/i.test(text);
  const slow = /\b(slow|slowly|dheere|dhire|gentle|soft|calm)\b/i.test(text);
  const speed = fast ? 2.5 : slow ? 0.6 : 1;
  const amount = fast ? 1 : slow ? 0.45 : 0.75;
  const ccw = /\b(ccw|anticlockwise|anti-clockwise|counter ?clockwise|ulta|ulte)\b/i.test(text);

  // Motion
  const mirrorVertical = /\b(up|down|upar|neeche|niche|vertical|upar ?neeche|ulata ?pulta)\b/i.test(text);
  const motion: MotionLayer[] = [];
  for (const [type, re] of MOTION_WORDS) {
    if (re.test(text) && motion.length < 3) {
      let dir: Direction = ccw ? "ccw" : "cw";
      if (type === "mirror") dir = mirrorVertical ? "up" : "right";
      motion.push({ type, speed, amount, direction: dir });
    }
  }
  // rotate360 already covers a full turn — don't double-stack plain spin on top
  const filteredMotion = motion.some((mm) => mm.type === "rotate360")
    ? motion.filter((mm) => mm.type !== "spin")
    : motion;

  if (filteredMotion.length > 0) {
    spec.motion = filteredMotion;
  } else if (fast || slow) {
    // "melt slowly" names no motion, but the speed hint should still land
    spec.motion = spec.motion.map((m) => ({ ...m, speed, amount }));
  }

  // Deform
  for (const [type, re] of DEFORM_WORDS) {
    if (re.test(text)) { spec.deform = { type, amount: fast ? 0.85 : 0.6, speed }; break; }
  }

  // Colour
  let colorHit = false;
  for (const [type, re] of COLOR_WORDS) {
    if (re.test(text)) { spec.color.type = type; spec.color.speed = speed; colorHit = true; break; }
  }
  if (!colorHit && spec.color.type === "none") {
    for (const [h, re] of TINT_WORDS) {
      if (re.test(text)) { spec.color.type = "tint"; spec.color.hex = h; break; }
    }
  }

  // Background
  for (const [background, re] of BACKGROUND_WORDS) {
    if (re.test(text)) { spec.scene = { background, hex: spec.color.hex, speed }; break; }
  }

  // Effects
  const effects = [...spec.effects];
  for (const [type, re] of EFFECT_WORDS) {
    if (re.test(text) && effects.length < 3 && !effects.some((e) => e.type === type)) {
      effects.push({ type, amount: fast ? 0.8 : 0.55, speed });
    }
  }
  spec.effects = effects;

  // Particles
  for (const [type, re] of PARTICLE_WORDS) {
    if (re.test(text)) {
      spec.particles = {
        type, count: 11, behavior: "rise", hex: PARTICLE_DEFAULT_COLOR[type],
        trail: fast, glow: /\b(glow|neon|shiny|bright)\b/i.test(text), front: false,
      };
      break;
    }
  }
  if (spec.particles.type !== "none") {
    let behaviorHit = false;
    for (const [behavior, re] of BEHAVIOR_WORDS) {
      if (re.test(text)) { spec.particles.behavior = behavior; behaviorHit = true; break; }
    }
    if (!behaviorHit && ["snow", "petal", "money", "leaf", "teardrop"].includes(spec.particles.type)) {
      spec.particles.behavior = "fall";
    }
  }

  // Timing
  if (slow) spec.duration = 2.5;
  if (fast) spec.duration = 1.5;
  if (/\b(ping ?pong|back and forth|aage peeche|reverse loop)\b/i.test(text)) spec.loop = "pingpong";

  // Text overlay
  const quoted = extractQuotedText(text);
  if (quoted) {
    let anim: TextAnim = "static";
    for (const [a, re] of TEXT_ANIM_WORDS) if (re.test(text)) { anim = a; break; }
    const userFont = TEXT_FONTS.find((f) => new RegExp(`\\b${f.replace(/-Regular$/, "")}\\b`, "i").test(text));
    spec.text = {
      value: quoted,
      position: /\b(top|upar|uper)\b/i.test(text) ? "top" : /\b(bottom|neeche|niche)\b/i.test(text) ? "bottom" : "center",
      anim,
      style: /\b(sticker|badge)\b/i.test(text) ? "sticker" : /\bneon\b/i.test(text) ? "neon" : /\b(gradient)\b/i.test(text) ? "gradient" : /\b(3d|shadow)\b/i.test(text) ? "shadow3d" : "sticker",
      hex: "#ffffff",
      hex2: "#ff9500",
      font: userFont || getRandomAniFont(),
    };
  }

  return validateSpec(spec);
}

// ═══════════════════════════════════════
//  LLM compiler
// ═══════════════════════════════════════

const SYSTEM_PROMPT = `You compile a user's animation request into STRICT JSON for a sticker animator.
The animator MOVES, DEFORMS and RECOLOURS an existing image, and adds background layers,
particles, overlay effects and text on top. It CANNOT draw new objects or change the subject.

Reply with ONLY a JSON object. No markdown, no explanation.

Schema:
{
  "duration": 1.0-3.0,
  "fps": 10-24,
  "loop": "loop" | "pingpong",
  "style": "" or one of: ${STYLES.map((s) => s.name).join(", ")},
  "motion": [ { "type": "${MOTION_TYPES.join("|")}", "speed": 0.5-4, "amount": 0.1-1, "direction": "cw|ccw|left|right|up|down" } ],
  "deform": { "type": "${DEFORM_TYPES.join("|")}", "amount": 0.1-1, "speed": 0.5-4 },
  "color": { "type": "${COLOR_TYPES.join("|")}", "hex": "#rrggbb", "hex2": "#rrggbb", "speed": 0.5-4 },
  "scene": { "background": "${BACKGROUND_TYPES.join("|")}", "hex": "#rrggbb", "speed": 0.5-4 },
  "effects": [ { "type": "${EFFECT_TYPES.join("|")}", "amount": 0.1-1, "speed": 0.5-4 } ],
  "particles": { "type": "${PARTICLE_TYPES.join("|")}", "count": 3-16, "behavior": "${PARTICLE_BEHAVIORS.join("|")}", "hex": "#rrggbb", "trail": bool, "glow": bool, "front": bool },
  "text": null or { "value": "max 40 chars", "position": "top|bottom|center", "anim": "${TEXT_ANIMS.join("|")}", "style": "${TEXT_STYLE_NAMES.join("|")}", "hex": "#rrggbb", "hex2": "#rrggbb", "font": "Anton|BebasNeue|Bangers|TitanOne|LuckiestGuy-Regular|Righteous|Fredoka-Bold|Poppins-Bold" },
  "note": ""
}

Rules:
- Max 3 motion layers and max 3 effects. Stack them when the user describes several things.
- If the request matches a "style", set it AND still fill the other fields to match that vibe.
- "fast/tez" => speed 2-3. "slow/dheere" => speed 0.5-0.8.
- Only set "text.value" if the user explicitly asked for words on the sticker (usually quoted).
- Prefer a background + an effect for anything that should look dramatic — flat motion looks cheap.
- The user may write Hinglish: ghumao=spin, hilao=shake, aag=fire, dil=heart, tez=fast,
  dheere=slow, ulta=reverse, upar=top, lachak=jelly, pighal=melt, dhamaka=burst,
  aaina/sheesha=mirror, poora ghumao=rotate360.
- "mirror" needs a direction: left/right = horizontal flip, up/down = vertical flip.
- "rotate360" = exactly one full 360° turn per loop (direction cw = clockwise, ccw = anticlockwise).
- Always set "note" to "".

Examples:
"spin fast with fire around it" -> {"duration":2,"fps":18,"loop":"loop","style":"","motion":[{"type":"spin","speed":3,"amount":1,"direction":"cw"}],"deform":{"type":"none","amount":0,"speed":1},"color":{"type":"fire","hex":"#ff6b00","hex2":"#000000","speed":2},"scene":{"background":"radialburst","hex":"#ff6b00","speed":2},"effects":[{"type":"screenshake","amount":0.4,"speed":3}],"particles":{"type":"fire","count":13,"behavior":"rise","hex":"#ff6b00","trail":true,"glow":true,"front":false},"text":null,"note":""}
"jelly wobble slowly" -> {"duration":2.5,"fps":20,"loop":"loop","style":"jelly","motion":[{"type":"bounce","speed":1,"amount":0.6,"direction":"cw"}],"deform":{"type":"jelly","amount":0.8,"speed":1},"color":{"type":"none","hex":"#ffffff","hex2":"#000000","speed":1},"scene":{"background":"none","hex":"#ffffff","speed":1},"effects":[],"particles":{"type":"none","count":0,"behavior":"rise","hex":"#ffffff","trail":false,"glow":false,"front":false},"text":null,"note":""}
"cat opens fridge and drinks milk" -> {"duration":2,"fps":16,"loop":"loop","style":"","motion":[{"type":"float","speed":1,"amount":0.6,"direction":"up"}],"deform":{"type":"none","amount":0,"speed":1},"color":{"type":"none","hex":"#ffffff","hex2":"#000000","speed":1},"scene":{"background":"none","hex":"#ffffff","speed":1},"effects":[],"particles":{"type":"none","count":0,"behavior":"rise","hex":"#ffffff","trail":false,"glow":false,"front":false},"text":null,"note":""}`;

function extractJson(raw: string): any {
  let s = raw.trim();
  s = s.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) throw new Error("NO_JSON");
  return JSON.parse(s.slice(start, end + 1));
}

/** True when a spec is basically the untouched default — i.e. nothing was understood. */
function isEmpty(spec: AnimSpec): boolean {
  return (
    spec.motion.length === 1 &&
    spec.motion[0].type === "pulse" &&
    spec.deform.type === "none" &&
    spec.color.type === "none" &&
    spec.scene.background === "none" &&
    spec.effects.length === 0 &&
    spec.particles.type === "none" &&
    !spec.text
  );
}

export async function buildAnimSpec(input: string): Promise<{ spec: AnimSpec; source: "ai" | "keyword" | "style" }> {
  const fallback = keywordSpec(input);
  if (!input.trim()) return { spec: fallback, source: "keyword" };

  // A bare style name needs no model call at all.
  const bare = input.trim().toLowerCase();
  const direct = styleByName(bare) ?? (bare.split(/\s+/).length <= 2 ? findStyle(bare) : null);
  if (direct && bare.length <= 24) {
    return { spec: validateSpec({ ...defaultSpec(), ...direct.fragment(), style: direct.name }), source: "style" };
  }

  try {
    const reply = await callAIRace(
      [PROVIDERS.groq(), PROVIDERS.cerebras()],
      [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: input.slice(0, 300) },
      ],
      { temperature: 0.35, maxTokens: 700 },
      "AniSpec"
    );

    const spec = validateSpec(extractJson(reply));
    if (isEmpty(spec) && !isEmpty(fallback)) return { spec: fallback, source: "keyword" };
    return { spec, source: "ai" };
  } catch (err: any) {
    console.warn("[AniSpec] AI compile failed, using keyword fallback:", err?.message || err);
    return { spec: fallback, source: "keyword" };
  }
}

/** Short human-readable summary shown in the status message. */
export function describeSpec(spec: AnimSpec): string {
  const bits: string[] = [];
  if (spec.style) bits.push(`✦ ${spec.style}`);
  if (spec.motion.length) bits.push(spec.motion.map((m) => m.type).join(" + "));
  if (spec.deform.type !== "none") bits.push(spec.deform.type);
  if (spec.color.type !== "none") bits.push(spec.color.type);
  if (spec.scene.background !== "none") bits.push(spec.scene.background);
  if (spec.effects.length) bits.push(spec.effects.map((e) => e.type).join("+"));
  if (spec.particles.type !== "none") bits.push(`${spec.particles.type} ${spec.particles.behavior}`);
  if (spec.text) bits.push(`"${spec.text.value}"`);
  bits.push(`${spec.duration.toFixed(1)}s`);
  return bits.join(" • ");
}
