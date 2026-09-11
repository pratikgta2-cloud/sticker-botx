import { Context, InputFile } from "grammy";
import { generateTextSticker, generateTextStickerPack, getFontCount } from "../services/text-sticker.js";
import { getLangForContext } from "../utils/i18n.js";
import { replyEphemeral } from "../utils/ephemeral.js";

const MAX_TEXT_LENGTH = 150;

// Style Alias Map for easy commands like /txt:neon or /txt neon
export const STYLE_ALIASES: Record<string, string> = {
  neon: "neon_glow",
  glitch: "cyberpunk_glitch",
  glitch2: "chromatic_glitch",
  chromatic: "chromatic_glitch",
  fire: "fire",
  flame: "fire",
  fire2: "fire_inferno_v2",
  inferno: "fire_inferno_v2",
  ice: "ice",
  frost: "ice",
  gold: "golden_glow",
  gold2: "liquid_gold",
  sheen: "liquid_gold",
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
  "3d2": "extrude3d_v2",
  badge: "diecut_badge",
  badge2: "diecut_badge",
  sticker: "diecut_badge",
  pop: "pop_art_dots",
  glass: "glassmorphism",
  glass2: "glassmorphism_v2",
  sunset: "sunset_vibes",
  gradient: "rainbow",
  magic: "cosmic_nebula",
  shadow: "extrude3d",
  bubble: "kawaii_pastel",
  pack: "pack",
  "4": "pack",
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

  // 1. Quoted Message Auto-Detection!
  // If user didn't type text in command, but replied to a message, extract that message's text!
  if (!text && ctx.message?.reply_to_message) {
    const rMsg = ctx.message.reply_to_message;
    text = (rMsg.text || rMsg.caption || "").trim();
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
    await ctx.replyWithChatAction("choose_sticker").catch(() => {});

    // Pack Mode: Send 4 distinct variation stickers
    if (forcedStyle === "pack" || forcedStyle === "4") {
      const stickerBuffers = await generateTextStickerPack(text, 4);
      for (const buf of stickerBuffers) {
        await ctx.replyWithSticker(new InputFile(buf, "sticker.webp"), {
          reply_to_message_id: replyToId,
        });
      }
      return;
    }

    // Direct pure sticker generation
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
    `🎨 *TEXT STICKER 2.0 — STYLES & SHORTCUTS* 🌟\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `⚡ *God-Tier 2.0 Features:*\n` +
    `• *Reply Mode:* Kisi bhi message ko reply karke \`/txt\` likho — instant sticker ban jayega!\n` +
    `• *Pack Mode:* \`/txt:pack <text>\` (4 alag-alag top designs ek saath!)\n` +
    `• *Hindi/Devanagari:* Automatic stylized Indian fonts (Modak, Kalam, Baloo2)!\n\n` +
    `👑 *Quick Style Shortcuts:* \`/txt:<style> <text>\`\n\n` +
    `🌟 *1. NEON & CYBERPUNK:*\n` +
    `• \`/txt:neon Hello\` (Electric Pink & Cyan Glow)\n` +
    `• \`/txt:glitch2 Matrix\` (RGB Chromatic Split Glitch 🔥)\n` +
    `• \`/txt:matrix Hacker\` (Green Code Stream)\n` +
    `• \`/txt:retro Arcade\` (80s Synthwave Wave)\n\n` +
    `🏆 *2. LUXURY & 3D:*\n` +
    `• \`/txt:gold2 Royal\` (24K Liquid Gold Metallic Sheen 🔥)\n` +
    `• \`/txt:3d2 Extrude\` (Deep Isometric Bevel Shadow 🔥)\n` +
    `• \`/txt:chrome Steel\` (High-Contrast Chrome Metal)\n` +
    `• \`/txt:glass2 Frosted\` (Glassmorphism Frosted Acrylic 🔥)\n\n` +
    `🔥 *3. ELEMENTAL & POP:*\n` +
    `• \`/txt:fire2 Inferno\` (Molten Fire with Embers 🔥)\n` +
    `• \`/txt:sticker Badge\` (Die-Cut White Sticker Border 🔥)\n` +
    `• \`/txt:ice Frost\` (Frozen Blue Ice Crystals)\n` +
    `• \`/txt:kawaii Cute\` (Pastel Pink Hearts & Clouds)\n` +
    `• \`/txt:blood Vampire\` (Dripping Blood Dark Aura)\n\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
    `🔥 *${getFontCount()} Custom TTF Fonts Loaded!* (Powered by Groq ~250ms AI)\n` +
    `💡 *Tip:* Kisi ke bhi message ko reply karke \`/txt\` ya \`/txt:fire\` likho!`;

  await replyEphemeral(ctx, catalogMsg, {
    parse_mode: "Markdown",
    reply_to_message_id: replyToId
  });
}
