import { Context, InputFile } from "grammy";
import { generateTextSticker, getFontCount } from "../services/text-sticker.js";
import { getLangForContext } from "../utils/i18n.js";
import { replyEphemeral } from "../utils/ephemeral.js";

const MAX_TEXT_LENGTH = 100;

// Style Alias Map for easy commands like /txt:neon or /txt neon
export const STYLE_ALIASES: Record<string, string> = {
  neon: "neon_glow",
  glitch: "cyberpunk_glitch",
  fire: "fire",
  flame: "fire",
  ice: "ice",
  frost: "ice",
  gold: "golden_glow",
  royal: "golden_glow",
  matrix: "matrix_hacker",
  hacker: "matrix_hacker",
  cyber: "cyberpunk_glitch",
  cyberpunk: "cyberpunk_glitch",
  comic: "superhero_action",
  hero: "superhero_action",
  kawaii: "kawaii_pastel",
  cute: "kawaii_pastel",
  rainbow: "rainbow",
  chrome: "chrome",
  metal: "chrome",
  retro: "retro_synthwave",
  arcade: "retro_synthwave",
  synth: "retro_synthwave",
  blood: "blood",
  vampire: "blood",
  horror: "blood",
  toxic: "toxic",
  poison: "toxic",
  galaxy: "cosmic_nebula",
  space: "cosmic_nebula",
  candy: "candy",
  sweet: "candy",
  "3d": "extrude3d",
  badge: "sticker_badge",
  pop: "pop_art_dots",
  glass: "glassmorphism",
  sunset: "sunset_vibes",
  gradient: "rainbow",
  magic: "cosmic_nebula",
  shadow: "extrude3d",
  bubble: "kawaii_pastel",
};

export async function txtHandler(ctx: Context) {
  const fullText = ctx.message?.text || "";
  const replyToId = ctx.message?.reply_to_message?.message_id;

  let text = fullText.replace(/^\/txt(?::\w+)?\s*/i, "").trim();

  // Check if command format is /txt:<style> or first word is a style alias
  let forcedStyle: string | undefined = undefined;

  const colonMatch = fullText.match(/^\/txt:(\w+)/i);
  if (colonMatch) {
    const tag = colonMatch[1].toLowerCase();
    forcedStyle = STYLE_ALIASES[tag] || tag;
  } else {
    // Check first word for style alias e.g. /txt neon Hello World
    const firstWordMatch = text.match(/^(\w+):\s*(.+)/i);
    if (firstWordMatch) {
      const tag = firstWordMatch[1].toLowerCase();
      if (STYLE_ALIASES[tag]) {
        forcedStyle = STYLE_ALIASES[tag];
        text = firstWordMatch[2].trim();
      }
    }
  }

  if (!text) {
    await txtsHandler(ctx);
    return;
  }

  if (text.length > MAX_TEXT_LENGTH) {
    const lang = await getLangForContext(ctx);
    await replyEphemeral(
      ctx,
      lang === "en"
        ? `❌ Text is too long! (${text.length}/${MAX_TEXT_LENGTH} chars)\n\nPlease provide shorter text so it fits the sticker canvas.`
        : `❌ Text bahut lamba hai! (${text.length}/${MAX_TEXT_LENGTH} chars)\n\nChota text do, sticker mein fit hona chahiye.`,
      { reply_to_message_id: replyToId }
    );
    return;
  }

  try {
    const stickerBuffer = await generateTextSticker(text, forcedStyle);

    await ctx.replyWithSticker(new InputFile(stickerBuffer, "sticker.webp"), {
      reply_to_message_id: replyToId,
    });
  } catch (err) {
    console.error("[TxtSticker] Error:", err);
  }
}

/**
 * Handler for /txts and /styles commands to list all popular visual design shortcuts
 */
export async function txtsHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id;

  const catalogMsg = 
    `🎨 *GOD-LEVEL TEXT STICKER STYLES CATALOG* 🌟\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `👑 *Quick Usage:* \`/txt:<style> <text>\` or \`/txt <style>: <text>\`\n\n` +
    `🌟 *1. NEON & CYBERPUNK:*\n` +
    `• \`/txt:neon Hello\` (Electric Pink & Cyan Dual Glow)\n` +
    `• \`/txt:glitch Matrix\` (Hyper RGB Split Glitch)\n` +
    `• \`/txt:cyber Synth\` (Synthwave Cyan Violet Aura)\n` +
    `• \`/txt:matrix Hacker\` (Green Code Stream)\n` +
    `• \`/txt:retro Arcade\` (80s Arcade Glow Wave)\n\n` +
    `🏆 *2. LUXURY & METALLIC:*\n` +
    `• \`/txt:gold Royal\` (24K Gold Metallic Foil)\n` +
    `• \`/txt:chrome Steel\` (High-Contrast Chrome Metal)\n` +
    `• \`/txt:royal Crown\` (Royal Golden Gradient)\n` +
    `• \`/txt:3d Extrude\` (3D Deep Layer Shadow)\n` +
    `• \`/txt:glass Frosted\` (Glassmorphism Translucent)\n\n` +
    `🔥 *3. ELEMENTAL & NATURE:*\n` +
    `• \`/txt:fire Inferno\` (Blazing Flame Blast Text)\n` +
    `• \`/txt:ice Frost\` (Frozen Blue Ice Crystals)\n` +
    `• \`/txt:toxic Acid\` (Neon Green Toxic Poison)\n` +
    `• \`/txt:galaxy Star\` (Cosmic Space Galaxy Nebulae)\n` +
    `• \`/txt:sunset Glow\` (Tropical Sunset Gradient)\n\n` +
    `🌸 *4. CUTE & POP ART:*\n` +
    `• \`/txt:kawaii Cute\` (Pastel Pink Hearts & Clouds)\n` +
    `• \`/txt:candy Sweet\` (Cotton Candy Swirl)\n` +
    `• \`/txt:comic Hero\` (Superhero Pop Action Burst)\n` +
    `• \`/txt:pop Dots\` (Comic Book Pop Art)\n` +
    `• \`/txt:badge Pack\` (Sticker Diecut Badge)\n\n` +
    `🔮 *5. HORROR & DARK:*\n` +
    `• \`/txt:blood Vampire\` (Dripping Blood Dark Aura)\n` +
    `• \`/txt:horror Shadow\` (Gothic Horror Shadows)\n` +
    `• \`/txt:toxic Poison\` (Green Slime Poison)\n\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
    `🔥 *${getFontCount()} Custom TTF Fonts Loaded!* (Auto-selected & Anti-Repeat)\n` +
    `💡 *Tip:* Type \`/txt Hello World\` for auto AI design selection!`;

  await replyEphemeral(ctx, catalogMsg, {
    parse_mode: "Markdown",
    reply_to_message_id: replyToId
  });
}
