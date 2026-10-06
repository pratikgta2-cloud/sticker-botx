import { callAIRace, PROVIDERS } from "./ai-client.js";
import { AnimSpec } from "./anim-ir.js";
import { keywordSpec, validateSpec, defaultSpec } from "./anim-spec.js";
import { findStyle, styleByName, STYLES } from "./anim-presets.js";
import {
  MOTION_TYPES, DEFORM_TYPES, COLOR_TYPES, BACKGROUND_TYPES,
  EFFECT_TYPES, PARTICLE_TYPES, PARTICLE_BEHAVIORS,
  TEXT_ANIMS, TEXT_STYLE_NAMES,
} from "./anim-ir.js";

/**
 * Multi-AI Reasoning Director for complex animation prompts.
 *
 * Architecture:
 *   1. Routing: Is this a complex or simple prompt?
 *      - Simple (≤2 words, matches style/keyword) → skip reasoning, use keyword engine
 *      - Complex (action described, emotional scene, multi-element) → reasoning chain
 *   2. Reasoning AI (Gemini 2.5 Flash / Claude via OmniRoute)
 *      → Decomposes the scene into animation intent
 *   3. Compiler AI (Groq llama-3.3-70b, ultra fast)
 *      → Converts intent JSON into AnimSpec JSON
 *   4. Fallback chain: if any step fails, fall back to keyword engine
 */

// ─── Providers ────────────────────────────────────────────────────

const REASONING_PROVIDERS = [
  PROVIDERS.groq("openai/gpt-oss-120b"),
  PROVIDERS.groq("qwen/qwen3.8-27b"),
  PROVIDERS.openrouter("nvidia/nemotron-3-super-120b-a12b:free"),
  PROVIDERS.cloudflare("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
];

const COMPILER_PROVIDERS = [
  PROVIDERS.groq("qwen/qwen3.8-27b"),
  PROVIDERS.groq("openai/gpt-oss-120b"),
  PROVIDERS.cloudflare("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
  PROVIDERS.openrouter("nvidia/nemotron-3-super-120b-a12b:free"),
];

// ─── Complexity gate ─────────────────────────────────────────────

const SIMPLE_THRESHOLD = 5; // words

function isComplexPrompt(prompt: string): boolean {
  const words = prompt.trim().split(/\s+/).length;
  // Direct animation commands (≤5 words) like "spin fast", "bounce with fire", "hilao thoda", "rotate 360"
  // are handled cleanly and faithfully by the direct keyword/spec compiler without over-decorating.
  if (words <= SIMPLE_THRESHOLD) return false;
  // Complex prompts describe narrative scenes or cinematic actions with 6+ words and narrative keywords
  const narrativeHints = /\b(make|look like|as if|feels like|imagine|scene|emerging|fighting|story|cinematic|dramatic story|slowly transforming)\b/i;
  return narrativeHints.test(prompt) || words > 8;
}

// ─── Reasoning prompt ─────────────────────────────────────────────

function reasoningSystemPrompt(): string {
  return `You are a professional animation director for Telegram stickers.
Your job: Decompose the user's request into a clean, faithful animation intent JSON.

CRITICAL DIRECTIVE: STICK STRICTLY TO WHAT THE USER WROTE.
- Do NOT add unnecessary backgrounds, camera shakes, color shifts, warping, or particles unless the user explicitly requested them or chose a rich named style (like "bollywood-hero" or "anime-villain").
- Telegram stickers look best when clean, crisp, and transparent. Avoid cluttering with random animations.

The animation engine can do:
- MOTION: ${MOTION_TYPES.join(", ")}  
- DEFORM (shape warp): ${DEFORM_TYPES.filter(t => t !== "none").join(", ")}
- COLOR: ${COLOR_TYPES.filter(t => t !== "none").join(", ")}
- BACKGROUND: ${BACKGROUND_TYPES.filter(t => t !== "none").join(", ")}
- EFFECTS: ${EFFECT_TYPES.join(", ")}
- PARTICLES: ${PARTICLE_TYPES.filter(t => t !== "none").join(", ")}
- TEXT STYLES: ${TEXT_STYLE_NAMES.join(", ")}
- TEXT ANIMATIONS: ${TEXT_ANIMS.join(", ")}
- SPEED: any float 0.5-4 (higher = faster)
- LOOP MODE: "loop" or "pingpong"

Reply ONLY with JSON, no markdown:
{
  "scene": "brief sentence of intent",
  "energy": "calm|medium|hype|explosive",
  "motions": ["only motions user requested, 1 or max 2"],
  "warp": "deform type ONLY if user asked for warp/wobble/melt, else null",
  "colorMood": "color type ONLY if user asked to change/glitch colors, else 'none'",
  "background": "background type ONLY if user asked for background/lines, else 'none'",
  "effects": ["ONLY if user asked for camera shake/scanlines/blur, else []"],
  "particles": "particle type ONLY if user asked for particles/emojis, else 'none'",
  "particleBehavior": "behavior or 'rise'",
  "text": null or { "value": "text to show", "style": "style name or null", "anim": "anim name or null", "color": "color name/hex or null" },
  "speed": 0.5-4,
  "duration": 1.5-2.5,
  "loop": "loop or pingpong",
  "style": "named style if explicitly matching, else ''",
  "reasoning": "brief why"
}`;
}

// ─── Compiler prompt ──────────────────────────────────────────────

function compilerSystemPrompt(): string {
  return `You convert an animation intent into a strict JSON AnimSpec.
Reply ONLY with raw JSON, no markdown.

CRITICAL RULES:
- FAITHFULNESS OVER EXCESS: Stick strictly to what is requested in the intent.
- Clean transparency: Keep "scene.background": "none" unless explicitly requested.
- No accidental warping: Keep "deform.type": "none" unless warp was requested.
- Natural colors: Keep "color.type": "none" unless recoloring was requested.
- No noisy clutter: Keep "effects": [] unless camera shake, blur, or scanlines were requested.
- Only include motion layers that were requested (usually 1, max 2).
- Only include particles if requested, otherwise "particles.type": "none".
- Text overlay: If intent has "text", compile "text" object with value, position ("center"|"top"|"bottom"), anim (${TEXT_ANIMS.join("|")}, e.g. "slow_typewriter" for slowly written text), style (${TEXT_STYLE_NAMES.join("|")}), and hex.

Schema:
{
  "duration": 1.5-2.5,
  "fps": 12-20,
  "loop": "loop"|"pingpong",
  "style": "" or named style,
  "motion": [{"type":"${MOTION_TYPES.join("|")}","speed":0.5-4,"amount":0.1-1,"direction":"cw|ccw|left|right|up|down"}],
  "deform": {"type":"${DEFORM_TYPES.join("|")}","amount":0.1-1,"speed":0.5-4},
  "color": {"type":"${COLOR_TYPES.join("|")}","hex":"#rrggbb","hex2":"#rrggbb","speed":0.5-4},
  "scene": {"background":"${BACKGROUND_TYPES.join("|")}","hex":"#rrggbb","speed":0.5-4},
  "effects": [{"type":"${EFFECT_TYPES.join("|")}","amount":0.1-1,"speed":0.5-4}],
  "particles": {"type":"${PARTICLE_TYPES.join("|")}","count":3-16,"behavior":"${PARTICLE_BEHAVIORS.join("|")}","hex":"#rrggbb","trail":bool,"glow":bool,"front":bool},
  "text": null or {"value":"string","position":"center|top|bottom","anim":"${TEXT_ANIMS.join("|")}","style":"${TEXT_STYLE_NAMES.join("|")}","hex":"#rrggbb","hex2":"#rrggbb","font":"string"},
  "note": ""
}`;
}

function extractJson(raw: string): any {
  let s = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) throw new Error("NO_JSON");
  return JSON.parse(s.slice(start, end + 1));
}

// ─── Main export ──────────────────────────────────────────────────

export interface ReasonedResult {
  spec: AnimSpec;
  source: "reasoning" | "keyword" | "style" | "ai";
  intent?: string; // human-readable reasoning
}

/**
 * Build an AnimSpec using multi-step AI reasoning for complex prompts,
 * falling back gracefully through the AI chain → keyword engine.
 */
export async function buildReasonedSpec(
  prompt: string,
  baseSpec: AnimSpec
): Promise<ReasonedResult> {
  // Step 1: Not complex → return the already-built spec from the normal pipeline
  if (!isComplexPrompt(prompt)) {
    return { spec: baseSpec, source: "keyword" };
  }

  try {
    // Step 2: Reasoning AI decomposes the scene
    const reasoningReply = await callAIRace(
      REASONING_PROVIDERS,
      [
        { role: "system", content: reasoningSystemPrompt() },
        { role: "user", content: prompt.slice(0, 400) },
      ],
      { temperature: 0.45, maxTokens: 600 },
      "AniReasoning"
    );

    const intent = extractJson(reasoningReply);

    // Step 3: Compiler AI turns intent into AnimSpec
    const compilerReply = await callAIRace(
      COMPILER_PROVIDERS,
      [
        { role: "system", content: compilerSystemPrompt() },
        {
          role: "user",
          content: `Animation intent:\n${JSON.stringify(intent, null, 2)}\n\nOriginal request: "${prompt}"`,
        },
      ],
      { temperature: 0.2, maxTokens: 700 },
      "AniCompiler"
    );

    const raw = extractJson(compilerReply);

    // If a named style was recognized, merge its fragment first
    let merged = raw;
    if (typeof raw.style === "string" && raw.style) {
      const namedStyle = styleByName(raw.style) ?? findStyle(raw.style);
      if (namedStyle) {
        merged = { ...defaultSpec(), ...namedStyle.fragment(), ...raw, style: namedStyle.name };
      }
    }

    const spec = validateSpec(merged);

    return {
      spec,
      source: "reasoning",
      intent: intent.reasoning ?? intent.scene ?? "",
    };
  } catch (err: any) {
    console.warn("[AniReasoning] chain failed, using base spec:", err?.message || err);
    return { spec: baseSpec, source: "keyword" };
  }
}

/** Decide if a prompt is complex enough to need reasoning (exported for handler). */
export { isComplexPrompt };
