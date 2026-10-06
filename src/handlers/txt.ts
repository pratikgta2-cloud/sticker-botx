import { Context, InputFile } from "grammy";
import {
  generateTextSticker,
  generateTextStickerPack,
  getFontCount,
  pickStyle,
  STYLE_LABELS,
  StyleType,
} from "../services/text-sticker.js";
import { getLangForContext } from "../utils/i18n.js";
import { replyEphemeral } from "../utils/ephemeral.js";

const MAX_TEXT_LENGTH = 150;

// Style Alias Map for easy commands like /txt:neon or /txt neon
export const STYLE_ALIASES: Record<string, string> = {
  // Classic & Cyber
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

  // ─── TXT 2.0 GOD-TIER STYLES ───
  hologram: "hologram",
  holo: "hologram",
  chrome2: "liquid_chrome_v2",
  liquidchrome: "liquid_chrome_v2",
  embroidery: "embroidery",
  stitch: "embroidery",
  spray: "graffiti_spray",
  graffiti2: "graffiti_spray",
  newspaper: "newspaper_clip",
  typewriter: "typewriter",
  stamp: "stamp",
  ransom: "ransom_note",
  ransomnote: "ransom_note",
  chalkboard: "chalk_board",
  board: "chalk_board",
  wood: "woodburn",
  woodburn: "woodburn",
  neonsign: "neon_sign_v2",
  terminal: "terminal",
  cmd: "terminal",
  code: "terminal",
  blueprint: "blueprint",
  manga: "manga_scream",
  anime: "manga_scream",
  bollywood: "bollywood_poster",
  desi: "bollywood_poster",
  truck: "desi_truck",
  horn: "desi_truck",
  mosaic: "mosaic",
  smoke: "smoke_text",
  diamond: "diamond_plate",
  glass3: "stained_glass",
  stainedglass: "stained_glass",
  aurora: "aurora",
  northern: "aurora",
  sand: "sand_writing",
  beach: "sand_writing",
  drip: "ice_cream_drip",
  icecream: "ice_cream_drip",
  pixel: "pixel_retro",
  "8bit": "pixel_retro",
  circuit: "circuit_board",
  pcb: "circuit_board",
  vapor2: "vaporwave_v2",
  vaporwave2: "vaporwave_v2",
  foil: "gold_foil_v2",
  goldfoil: "gold_foil_v2",
  neon3d: "neon_3d",
  sakura: "sakura_text",
  cherry: "sakura_text",
  lava2: "lava_glow",
  lavaglow: "lava_glow",
};

export async function txtHandler(ctx: Context) {
  const fullText = ctx.message?.text || "";
  const replyToId = ctx.message?.reply_to_message?.message_id;

  let text = fullText.replace(/^\/txt(?::\w+)?\s*/i, "").trim();

  // Check if command format is /txt:<style> or first word is a style alias / keyword
  let forcedStyle: string | undefined = undefined;

  const colonMatch = fullText.match(/^\/txt:(\w+)/i);
  if (colonMatch) {
    const tag = colonMatch[1].toLowerCase();
    if (tag === "random") {
      forcedStyle = pickStyle();
    } else {
      forcedStyle = STYLE_ALIASES[tag] || (STYLE_LABELS.includes(tag as StyleType) ? tag : undefined);
    }
  } else {
    // Check for "style:<name>" e.g. /txt style:hologram Hello
    const stylePrefixMatch = text.match(/^style:(\w+)\s*(.*)/is);
    if (stylePrefixMatch) {
      const tag = stylePrefixMatch[1].toLowerCase();
      forcedStyle = STYLE_ALIASES[tag] || (STYLE_LABELS.includes(tag as StyleType) ? tag : undefined);
      text = stylePrefixMatch[2].trim();
    } else {
      // Check first word for style alias e.g. /txt neon Hello World or /txt random Hello
      const firstWordMatch = text.match(/^(\w+)(?::|\s+)\s*(.+)/is);
      if (firstWordMatch) {
        const tag = firstWordMatch[1].toLowerCase();
        if (tag === "random") {
          forcedStyle = pickStyle();
          text = firstWordMatch[2].trim();
        } else if (STYLE_ALIASES[tag]) {
          forcedStyle = STYLE_ALIASES[tag];
          text = firstWordMatch[2].trim();
        } else if (STYLE_LABELS.includes(tag as StyleType)) {
          forcedStyle = tag;
          text = firstWordMatch[2].trim();
        }
      }
    }
  }

  // 1. Quoted Message Auto-Detection!
  // If user didn't type text in command, but replied to a message, extract that message's text!
  if (!text && ctx.message?.reply_to_message) {
    const rMsg = ctx.message.reply_to_message;
    text = (rMsg.text || rMsg.caption || "").trim();
  }

  // Check if user requested catalog via text command
  if (!text || text.toLowerCase() === "list" || text.toLowerCase() === "styles" || text.toLowerCase() === "help") {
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
    `🎨 *TEXT STICKER 2.0 — GOD-LEVEL STYLES & SHORTCUTS* 🌟\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `⚡ *God-Tier 2.0 Features:*\n` +
    `• *Reply Mode:* Kisi bhi message ko reply karke \`/txt\` likho — instant sticker ban jayega!\n` +
    `• *Pack Mode:* \`/txt:pack <text>\` (4 alag-alag top designs ek saath!)\n` +
    `• *Random Mode:* \`/txt:random <text>\` (Har baar ek naya surprise style!)\n` +
    `• *Style Force:* \`/txt style:<name> <text>\` ya \`/txt:<name> <text>\`\n` +
    `• *Hindi/Devanagari:* Automatic stylized Indian fonts (Modak, Kalam, Baloo2, Mogra)!\n\n` +
    `👑 *TOP 2.0 STYLES BY CATEGORY:*\n\n` +
    `🚀 *1. SCI-FI & CYBER:* \n` +
    `• \`/txt:hologram SciFi\` (Cyan Laser Grid Scanlines 🔥)\n` +
    `• \`/txt:circuit Matrix\` (Green PCB Traces & Nodes 🔥)\n` +
    `• \`/txt:neon3d Tokyo\` (3D Cyan-Magenta Isometric Neon 🔥)\n` +
    `• \`/txt:terminal Linux\` (Green Phosphor Cursor CRT)\n` +
    `• \`/txt:blueprint CAD\` (Architectural Blue Grid)\n\n` +
    `🇮🇳 *2. DESI & INDIAN CULTURE:*\n` +
    `• \`/txt:bollywood Sholay\` (Retro 70s Hand-Painted Poster 🔥)\n` +
    `• \`/txt:truck Horn Ok\` (Kitsch Desi Highway Truck Art 🔥)\n` +
    `• \`/txt:stitch Kurti\` (Gold Thread Cross-Stitch Embroidery 🔥)\n\n` +
    `🏆 *3. LUXURY, METALLIC & 3D:*\n` +
    `• \`/txt:foil 24K\` (Crinkled Gold Foil Sheen 🔥)\n` +
    `• \`/txt:chrome2 Mercury\` (Liquid Mirror Molten Chrome 🔥)\n` +
    `• \`/txt:diamond Armor\` (Tread Steel Diamond Plate 🔥)\n` +
    `• \`/txt:gold2 Royal\` (Liquid Gold Sheen)\n` +
    `• \`/txt:3d2 Extrude\` (Deep Isometric Bevel Shadow)\n\n` +
    `📜 *4. VINTAGE, DETECTIVE & CRAFT:*\n` +
    `• \`/txt:typewriter Secret\` (Old Mechanical Ink Splatter 🔥)\n` +
    `• \`/txt:stamp Top Secret\` (Red Ink Rubber Stamp 🔥)\n` +
    `• \`/txt:ransom Wanted\` (Cutout Collage Lettering 🔥)\n` +
    `• \`/txt:newspaper Press\` (Halftone Newsprint Paper)\n` +
    `• \`/txt:wood Fire\` (Charred Laser-Etched Timber)\n` +
    `• \`/txt:chalkboard Math\` (Dusty White Chalk)\n\n` +
    `🌸 *5. AESTHETIC & NATURE:*\n` +
    `• \`/txt:aurora Polar\` (Glowing Northern Lights Gradient 🔥)\n` +
    `• \`/txt:glass3 Church\` (Lead Stained Glass Mosaic 🔥)\n` +
    `• \`/txt:sakura Blossom\` (Delicate Pink Petals)\n` +
    `• \`/txt:drip Sundae\` (Melting Ice Cream Drips 🔥)\n` +
    `• \`/txt:smoke Ghost\` (Soft Wisp Ethereal Smoke)\n` +
    `• \`/txt:sand Beach\` (Carved Wet Sand Texture)\n\n` +
    `⚡ *6. MANGA & RETRO GAMING:*\n` +
    `• \`/txt:manga Nani\` (Japanese Action Screentone 🔥)\n` +
    `• \`/txt:pixel Retro\` (Crisp 8-Bit Arcade Pixels 🔥)\n` +
    `• \`/txt:vapor2 Chill\` (80s Pastel Glitch Synthwave)\n\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
    `🔥 *${getFontCount()} Custom TTF Fonts + ${STYLE_LABELS.length}+ Styles Loaded!*\n` +
    `💡 *Tip:* \`/txt:pack Mast Text\` try karo!`;

  await replyEphemeral(ctx, catalogMsg, {
    parse_mode: "Markdown",
    reply_to_message_id: replyToId,
  });
}
