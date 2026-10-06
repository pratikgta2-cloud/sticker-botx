import { Context, InputFile } from "grammy";
import type { Message } from "grammy/types";
import { InlineKeyboard } from "grammy";
import { getMediaBuffer, hasStaticMedia, isAnimatedMedia, mediaUniqueId } from "../utils/media-buffer.js";
import { AnimSpec } from "../services/anim-ir.js";
import { buildAnimSpec, describeSpec, surpriseSpec, defaultSpec, extractQuotedText, getRandomAniFont, parseTextSpec } from "../services/anim-spec.js";
import { buildTimeline, STYLES, findStyle } from "../services/anim-presets.js";
import { renderAnimation } from "../services/anim-render.js";
import { encodeStickerWebm } from "../services/anim-encode.js";
import { decodeSource, LottieUnsupportedError } from "../services/anim-source.js";
import { cacheKey, getCached, setCached, dropCached, consumeQuota, refundQuota, setSpecCached, getSpecCached } from "../services/anim-cache.js";
import { genDNA, applyDNA } from "../services/anim-dna.js";
import { buildReasonedSpec } from "../services/anim-reasoning.js";
import { parseRemixOp, applyRemix } from "../services/anim-remix.js";
import { saveFavorite, getFavorite, listFavorites, deleteFavorite, listRecents, pushRecent } from "../services/anim-favorites.js";
import { generateImage, downloadImage } from "../services/image-gen.js";
import { processStickerImage } from "../services/emoji-text-fallback.js";
import { replyEphemeral } from "../utils/ephemeral.js";
import sharp from "sharp";
import { isOwner } from "../config.js";
import { analyzeImageLayout } from "../services/anim-layout.js";

// ─── Help Menus (Interactive & User-Isolated) ─────────────────────

export function getAniMainMenu(userId: number): { text: string; keyboard: InlineKeyboard } {
  const text =
    `🎬 *ANI 2.0 — GOD-LEVEL ANIMATION ENGINE* ⚡\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n` +
    `Photo, Sticker, GIF ya Text ko cinematic animated WebM video sticker mein convert karo! English & Hinglish dono fully supported.\n\n` +
    `🚀 *Quick Start (Reply to Image/Sticker):*\n` +
    `• \`/ani spin fast with fire around it\`\n` +
    `• \`/ani bollywood-hero\` (50+ Curated Styles)\n` +
    `• \`/ani "KING" bounce with crown\` (Text Overlay)\n` +
    `• \`/ani surprise\` (Surprise random animation)\n\n` +
    `🧬 *God-Level 2.0 Superpowers:*\n` +
    `• 🌟 *Full Emoji Particles:* Phone keyboard ka koi bhi emoji (\`🔥\`, \`🏀\`, \`🍕\`, \`🚀\`, \`✨\`, \`❤️\`) animated particles banega!\n` +
    `• 🧬 *Style DNA Engine:* Har animation unique! Anti-repeat seed se colors, speed aur glow kabhi repeat nahi hote.\n` +
    `• 🧠 *Multi-AI Reasoning:* Gemini + Groq chain natural language prompts ko cinematic motion mein translate karta hai.\n` +
    `• ⚡ *Live Remix:* \`/ani faster\`, \`/ani reverse\`, \`/ani +🔥\`\n` +
    `• ⭐ *Favorites & Recents:* \`/ani fav:save <name>\`, \`/ani recent\`\n` +
    `• 👑 *Quality Tiers:* \`/ani fast\`, \`/ani hd\`, \`/ani ultra\`\n\n` +
    `👇 *Neeche buttons dabakar detail guides explore karo:*`;

  const keyboard = new InlineKeyboard()
    .text("🎨 50+ Styles", `ani_help:styles:${userId}`)
    .text("🌟 Emoji Particles", `ani_help:emoji:${userId}`)
    .row()
    .text("⚡ Remix & Speed", `ani_help:remix:${userId}`)
    .text("⭐ Favs & Recents", `ani_help:favs:${userId}`)
    .row()
    .text("👑 Quality Tiers", `ani_help:quality:${userId}`)
    .text("🧠 Multi-AI Prompts", `ani_help:reasoning:${userId}`)
    .row()
    .text("❌ Close Menu", `ani_help:close:${userId}`);

  return { text, keyboard };
}

export function getAniStylesMenu(userId: number): { text: string; keyboard: InlineKeyboard } {
  const text =
    `🎨 *ANI 2.0 — 50+ DIRECTOR STYLES* 🌟\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n` +
    `Kisi bhi photo/sticker ke reply mein likho: \`/ani <style>\`\n\n` +
    `👑 *Bollywood & Desi:*\n` +
    `• \`bollywood-hero\` — 70s action entry with wind & speedlines\n` +
    `• \`desi-swag\` — High-octane desi flex with gold glitter & bass\n` +
    `• \`indian-wedding\` — Dhol beats, marigold flower petals & festive glow\n\n` +
    `⚡ *Anime & Gaming:*\n` +
    `• \`anime-villain\` — Menacing dark red aura, lightning & screen shake\n` +
    `• \`goku-ultra\` — Godly cyan electric aura & flash frames\n` +
    `• \`neon-tokyo\` — Cyberpunk cyan/magenta neon rain & speed\n` +
    `• \`retro-gameboy\` — 8-bit green pixel grid & CRT scanlines\n` +
    `• \`street-fight\` — Heavy impact slams & KO shockwaves\n\n` +
    `🌸 *Aesthetic & Chill:*\n` +
    `• \`lo-fi-chill\` — Calm vinyl sway, soft clouds & warm rain\n` +
    `• \`sakura-dream\` — Gentle floating Japanese cherry blossom petals\n` +
    `• \`zen-meditation\` — Harmonic ripple waves & floating lotus aura\n` +
    `• \`fairy-tale\` — Golden fairy dust sparkles & floating bounce\n\n` +
    `🔥 *Intensity, Meme & Action:*\n` +
    `• \`trap-beat\` — Rapid 808 zoom punches & strobe flashing\n` +
    `• \`meme-impact\` — Dramatic sudden meme zoom with crash soundwave\n` +
    `• \`glitch-art\` — RGB chromatic split with analog VHS fuzz\n` +
    `• \`drip\` — Melting liquid deform with gold chains & ice\n` +
    `• \`apocalypse\` — Burning ember storm with dark blood vignette\n\n` +
    `💡 *Tip:* Style ke saath speed aur particles bhi jod sakte ho:\n` +
    `\`/ani bollywood-hero fast with 🔥\``;

  const keyboard = new InlineKeyboard()
    .text("◀️ Back", `ani_help:main:${userId}`)
    .text("🌟 Emoji Particles", `ani_help:emoji:${userId}`)
    .row()
    .text("❌ Close Menu", `ani_help:close:${userId}`);

  return { text, keyboard };
}

export function getAniEmojiMenu(userId: number): { text: string; keyboard: InlineKeyboard } {
  const text =
    `🌟 *FULL KEYBOARD EMOJI PARTICLES 2.0* 🎈\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n` +
    `Phone keyboard ka KOI BHI EMOJI ab animation particles ban sakta hai!\n\n` +
    `🎯 *Kaise Use Karein:*\n` +
    `Prompt mein koi bhi emoji likho:\n` +
    `• \`/ani with 🚀 particles\` (Rocket fountain)\n` +
    `• \`/ani floating 🍕 around it\` (Floating pizza)\n` +
    `• \`/ani with 🏀 burst\` (Basketball explosion)\n` +
    `• \`/ani 💀 + ⚡ fast\` (Skulls and lightning)\n` +
    `• \`/ani with 👑 and 💎\` (Crowns & diamonds)\n\n` +
    `🌀 *Particle Behaviors:*\n` +
    `• *rise* (upar udte hue): \`/ani 🔥 rising\`\n` +
    `• *fall* (barish ki tarah girte): \`/ani ❄️ falling\`\n` +
    `• *burst* (dhamake ki tarah): \`/ani 💥 burst\`\n` +
    `• *swirl* (chakkar/vortex): \`/ani 🌀 swirl\`\n` +
    `• *orbit* (chaaron taraf ghoomna): \`/ani ⭐ orbit\`\n` +
    `• *fountain* (fauwara): \`/ani 💰 fountain\`\n\n` +
    `⚡ *Remix se instant add karo:*\n` +
    `Kisi bot sticker ke reply mein likho: \`/ani +🔥\` ya \`/ani +❤️\``;

  const keyboard = new InlineKeyboard()
    .text("◀️ Back", `ani_help:main:${userId}`)
    .text("⚡ Remix Engine", `ani_help:remix:${userId}`)
    .row()
    .text("❌ Close Menu", `ani_help:close:${userId}`);

  return { text, keyboard };
}

export function getAniRemixMenu(userId: number): { text: string; keyboard: InlineKeyboard } {
  const text =
    `⚡ *REMIX ENGINE 2.0* 🔄\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n` +
    `Bot ke banaye kisi bhi animated sticker ko reply karke instant customize karo bina re-upload kiye!\n\n` +
    `⏩ *Speed & Direction:*\n` +
    `• \`/ani faster\` ya \`/ani 2x\` — Animation ko tez karo\n` +
    `• \`/ani slower\` ya \`/ani 0.5x\` — Dheere aur smooth karo\n` +
    `• \`/ani reverse\` — Ulti direction mein ghumao (Reverse motion)\n\n` +
    `✨ *Add Instant Particles:*\n` +
    `• \`/ani +🔥\` — Fire particles add karo\n` +
    `• \`/ani +hearts\` / \`/ani +❤️\` — Love particles\n` +
    `• \`/ani +stars\` / \`/ani +✨\` — Sparkles add karo\n` +
    `• \`/ani +🏀\` — Koi bhi keyboard emoji add karo!\n\n` +
    `🎲 *Instant Variations:*\n` +
    `• \`/ani remix\` — Same photo, naya random animation combo!\n` +
    `• \`/ani hd\` / \`/ani ultra\` — Quality upgrade karo`;

  const keyboard = new InlineKeyboard()
    .text("◀️ Back", `ani_help:main:${userId}`)
    .text("⭐ Favs & Recents", `ani_help:favs:${userId}`)
    .row()
    .text("❌ Close Menu", `ani_help:close:${userId}`);

  return { text, keyboard };
}

export function getAniFavsMenu(userId: number): { text: string; keyboard: InlineKeyboard } {
  const text =
    `⭐ *FAVORITES & RECENTS SYSTEM* 💾\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n` +
    `Apne best animation presets save karo aur kisi bhi nayi photo pe 1-second mein apply karo!\n\n` +
    `⭐ *Favorites Commands:*\n` +
    `• \`/ani fav:save <naam>\` — Kisi sticker ke reply mein likho (Combo save ho jayega)\n` +
    `  _Example:_ \`/ani fav:save myhero\`\n` +
    `• \`/ani fav:use <naam>\` — Nayi image ke reply mein likho (Wahi animation replay hoga!)\n` +
    `  _Example:_ \`/ani fav:use myhero\`\n` +
    `• \`/ani fav\` — Apne saare saved favorites ki list dekho\n` +
    `• \`/ani fav:del <naam>\` — Favorite delete karo\n\n` +
    `🕒 *Recents System:*\n` +
    `• \`/ani recent\` — Pichhle 5 animation presets dekho jo aapne use kiye the!`;

  const keyboard = new InlineKeyboard()
    .text("◀️ Back", `ani_help:main:${userId}`)
    .text("👑 Quality Tiers", `ani_help:quality:${userId}`)
    .row()
    .text("❌ Close Menu", `ani_help:close:${userId}`);

  return { text, keyboard };
}

export function getAniQualityMenu(userId: number): { text: string; keyboard: InlineKeyboard } {
  const text =
    `👑 *QUALITY TIERS & MULTI-AI DIRECTOR* 🧠\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n` +
    `🤖 *Multi-AI Reasoning Engine:*\n` +
    `Natural language mein complex cinematic scenes describe karo — Gemini 2.5 Flash aur Groq 70b milke director storyboard banate hain:\n` +
    `• \`/ani a warrior emerging from deep shadows with glowing electric eyes\`\n` +
    `• \`/ani cute kitten floating inside a magical bubble with rainbow trails\`\n` +
    `• \`/ani dramatic anime entry with thunder and shattered glass\`\n\n` +
    `👑 *Quality Tiers:*\n` +
    `Prompt ke saath ya remix mein add karo:\n` +
    `• \`fast\` — 14 FPS, ultra-fast render (~2 sec)\n` +
    `• \`normal\` — 16 FPS, balanced file size & smoothness (Default)\n` +
    `• \`hd\` — 18 FPS, richer motion & details\n` +
    `• \`ultra\` — 20 FPS, maximum visual fidelity (High quality)\n\n` +
    `_Example:_ \`/ani anime-villain ultra\``;

  const keyboard = new InlineKeyboard()
    .text("◀️ Back", `ani_help:main:${userId}`)
    .text("🎨 50+ Styles", `ani_help:styles:${userId}`)
    .row()
    .text("❌ Close Menu", `ani_help:close:${userId}`);

  return { text, keyboard };
}

export async function sendAniHelpMenu(ctx: Context, userId: number, replyToId?: number) {
  const isGroup = ctx.chat?.type === "group" || ctx.chat?.type === "supergroup";

  // In private chat (DM): Send the full interactive menu with all inline callback buttons
  if (!isGroup) {
    const menuData = getAniMainMenu(userId);
    await ctx.reply(menuData.text, {
      parse_mode: "Markdown",
      reply_markup: menuData.keyboard,
      reply_to_message_id: replyToId,
    });
    return;
  }

  // In group chats: Redirect user to DM with a deep-link button so group stays spam-free
  // and all interactive features (50+ styles, emoji particles, remix, quality tiers) work 100%!
  const botUsername = ctx.me?.username || "PawPawKitten_bot";
  const dmUrl = `https://t.me/${botUsername}?start=ani_help`;

  const groupText =
    `🎬 *ANI 2.0 — ANIMATED STICKER STUDIO* 🐾\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `⚡ *Quick Usage (Reply to any Image/Sticker):*\n` +
    `• \`/ani bollywood-hero\` (50+ Styles)\n` +
    `• \`/ani with 🚀 fountain\` (Full Emoji Particles)\n` +
    `• \`/ani faster\` ya \`/ani +🔥\` (Live Remix)\n\n` +
    `✨ *Sabhi 50+ Styles, Emoji Particles & Interactive Guides explore karne ke liye neeche button dabayein:*`;

  const keyboard = new InlineKeyboard()
    .url("🚀 Open Ani 2.0 Studio in DM ➔", dmUrl);

  await ctx.reply(groupText, {
    parse_mode: "Markdown",
    reply_markup: keyboard,
    reply_to_message_id: replyToId,
  });
}

export async function aniHelpCallbackHandler(ctx: Context) {
  const cb = ctx.callbackQuery;
  if (!cb || !cb.data) return;

  const parts = cb.data.split(":");
  const action = parts[1] || "main";
  const targetUserId = parts[2] ? Number(parts[2]) : 0;

  // Strict User Isolation: only the caller sees & controls this menu!
  if (targetUserId && cb.from.id !== targetUserId) {
    await ctx.answerCallbackQuery({
      text: "❌ Yeh help menu sirf command bhejne wale ke liye hai!",
      show_alert: true,
    });
    return;
  }

  if (action === "close") {
    await ctx.answerCallbackQuery();
    await ctx.deleteMessage().catch(() => {});
    return;
  }

  const userId = targetUserId || cb.from.id;
  let menuData: { text: string; keyboard: InlineKeyboard };

  switch (action) {
    case "styles":
      menuData = getAniStylesMenu(userId);
      break;
    case "emoji":
      menuData = getAniEmojiMenu(userId);
      break;
    case "remix":
      menuData = getAniRemixMenu(userId);
      break;
    case "favs":
      menuData = getAniFavsMenu(userId);
      break;
    case "quality":
    case "reasoning":
      menuData = getAniQualityMenu(userId);
      break;
    case "main":
    default:
      menuData = getAniMainMenu(userId);
      break;
  }

  try {
    await ctx.editMessageText(menuData.text, {
      parse_mode: "Markdown",
      reply_markup: menuData.keyboard,
    });
    await ctx.answerCallbackQuery();
  } catch (err: any) {
    await ctx.answerCallbackQuery();
  }
}

// ─── Core render ──────────────────────────────────────────────────

async function generateBaseImage(prompt: string): Promise<Buffer | null> {
  const styled =
    `${prompt}, cute glossy 3D sticker, vibrant colors, bold clean shapes, ` +
    `single centered subject, isolated on solid black background, 3D render`;
  try {
    const url = generateImage(styled);
    const raw = await downloadImage(url);
    try {
      return await processStickerImage(raw);
    } catch {
      return raw;
    }
  } catch (err: any) {
    console.error("[Ani] Base image generation failed:", err?.message || err);
    return null;
  }
}

async function renderAndSend(
  ctx: Context,
  chatId: number,
  replyToId: number | undefined,
  source: Buffer,
  animated: boolean,
  sourceId: string,
  spec: AnimSpec
): Promise<{ fromCache: boolean; fileId?: string }> {
  const key = cacheKey(sourceId, spec);
  const cached = await getCached(key);

  if (cached) {
    try {
      await ctx.api.sendSticker(chatId, cached, { reply_to_message_id: replyToId });
      return { fromCache: true, fileId: cached };
    } catch (err: any) {
      console.warn("[Ani] cached file_id rejected, re-rendering:", err?.message || err);
      await dropCached(key);
    }
  }

  const decoded = await decodeSource(source, { animated, crop: !animated });
  const timeline = buildTimeline(spec);
  const { frames, fps } = await renderAnimation(decoded, timeline);
  const webm = await encodeStickerWebm(frames, fps, spec.quality ?? "normal");

  const sent = await ctx.api.sendSticker(chatId, new InputFile(webm, "ani.webm"), {
    reply_to_message_id: replyToId,
  });

  const fileId = sent.sticker?.file_id;
  if (fileId) {
    await setCached(key, fileId);
    await setSpecCached(fileId, spec, sourceId);
  }
  return { fromCache: false, fileId };
}

// ─── Subcommand handlers ──────────────────────────────────────────

async function handleFav(ctx: Context, sub: string) {
  const msg = ctx.message!;
  const userId = ctx.from!.id;
  const replyToId = msg.reply_to_message?.message_id || msg.message_id;

  // /ani fav — list
  if (!sub || sub === "fav") {
    const favs = await listFavorites(userId);
    if (favs.length === 0) {
      await replyEphemeral(ctx, "⭐ Abhi koi favorite saved nahi hai.\n\nSave karne ke liye: `/ani fav:save <name>` — kisi bhi animation ke reply mein.", { parse_mode: "Markdown", reply_to_message_id: replyToId });
      return;
    }
    const lines = favs.map((f, i) => `${i + 1}. \`${f.name}\` — _${f.label}_`).join("\n");
    await replyEphemeral(ctx, `⭐ *Your Ani Favorites:*\n${lines}\n\nUse karne ke liye: \`/ani fav:use <name>\``, { parse_mode: "Markdown", reply_to_message_id: replyToId });
    return;
  }

  const saveMatch = sub.match(/^fav:save\s+(.+)$/i);
  if (saveMatch) {
    const name = saveMatch[1].trim().toLowerCase().replace(/\s+/g, "_").slice(0, 30);
    // Try to get spec from replied sticker
    const replied = msg.reply_to_message?.sticker;
    if (!replied?.file_id) {
      await replyEphemeral(ctx, "❌ Pehle kisi animated sticker ko reply karo, phir `/ani fav:save <name>` likho.", { parse_mode: "Markdown", reply_to_message_id: replyToId });
      return;
    }
    let spec = await getSpecCached(replied.file_id);
    if (!spec) {
      spec = surpriseSpec();
    }
    try {
      await saveFavorite(userId, name, spec);
      await replyEphemeral(ctx, `✅ *${name}* saved! Dobara use karne ke liye: \`/ani fav:use ${name}\``, { parse_mode: "Markdown", reply_to_message_id: replyToId });
    } catch (err: any) {
      if (err?.message?.startsWith("MAX_FAVORITES")) {
        await replyEphemeral(ctx, "❌ Max 10 favorites save ho sakte hain. Pehle kuch delete karo: `/ani fav:del <name>`", { parse_mode: "Markdown", reply_to_message_id: replyToId });
      }
    }
    return;
  }

  const useMatch = sub.match(/^fav:use\s+(.+)$/i);
  if (useMatch) {
    const name = useMatch[1].trim().toLowerCase().replace(/\s+/g, "_");
    const spec = await getFavorite(userId, name);
    if (!spec) {
      await replyEphemeral(ctx, `❌ \`${name}\` naam ka koi favorite nahi mila.`, { parse_mode: "Markdown", reply_to_message_id: replyToId });
      return;
    }
    // Now render with this spec on whatever media the user replied to
    await renderWithSpec(ctx, spec, `fav:${name}`);
    return;
  }

  const delMatch = sub.match(/^fav:del\s+(.+)$/i);
  if (delMatch) {
    const name = delMatch[1].trim().toLowerCase().replace(/\s+/g, "_");
    await deleteFavorite(userId, name);
    await replyEphemeral(ctx, `🗑️ \`${name}\` deleted.`, { parse_mode: "Markdown", reply_to_message_id: replyToId });
    return;
  }
}

async function handleRecent(ctx: Context) {
  const userId = ctx.from!.id;
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const recents = await listRecents(userId);
  if (recents.length === 0) {
    await replyEphemeral(ctx, "🕐 Abhi koi recent animation nahi hai.", { reply_to_message_id: replyToId });
    return;
  }
  const lines = recents.map((r, i) => `${i + 1}. _${r.label}_`).join("\n");
  await replyEphemeral(ctx, `🕐 *Recent Animations:*\n${lines}`, { parse_mode: "Markdown", reply_to_message_id: replyToId });
}

async function handleRemix(ctx: Context, op: ReturnType<typeof parseRemixOp>) {
  if (!op) return;
  const msg = ctx.message!;
  const userId = ctx.from!.id;
  const replyToId = msg.reply_to_message?.message_id || msg.message_id;

  // Get spec from the replied sticker
  const replied = msg.reply_to_message?.sticker;
  if (!replied?.file_id) {
    await replyEphemeral(ctx, "❌ Kisi sticker ya photo ko reply karo phir command likho.", { reply_to_message_id: replyToId });
    return;
  }
  let baseSpec = await getSpecCached(replied.file_id);
  if (!baseSpec) {
    // Universal Sticker Support: If this is any 3rd party sticker or uncached sticker,
    // synthesize a clean base spec so /ani works seamlessly on ALL stickers!
    if (op.kind === "changeStyle") {
      const namedStyle = findStyle(op.style);
      baseSpec = namedStyle ? { ...defaultSpec(), ...namedStyle.fragment(), style: namedStyle.name } : defaultSpec();
    } else if (op.kind === "remix") {
      baseSpec = surpriseSpec();
    } else if (op.kind === "faster") {
      baseSpec = { ...defaultSpec(), motion: [{ type: "pulse", speed: 2.2, amount: 0.8, direction: "cw" }] };
    } else if (op.kind === "slower") {
      baseSpec = { ...defaultSpec(), motion: [{ type: "pulse", speed: 0.6, amount: 0.6, direction: "cw" }] };
    } else if (op.kind === "reverse") {
      baseSpec = { ...defaultSpec(), motion: [{ type: "spin", speed: 1.5, amount: 0.7, direction: "ccw" }] };
    } else {
      baseSpec = defaultSpec();
    }
  }

  const newSpec = applyRemix(baseSpec, op);
  await renderWithSpec(ctx, newSpec, `remix:${op.kind}`);
}

async function renderWithSpec(ctx: Context, spec: AnimSpec, label: string) {
  const msg = ctx.message!;
  const chatId = ctx.chat!.id;
  const replyToId = msg.reply_to_message?.message_id || msg.message_id;
  const target: Message | undefined = msg.reply_to_message;
  const userId = ctx.from?.id ?? 0;
  const isOwnerUser = isOwner(userId);

  const animatedTarget = isAnimatedMedia(target) || isAnimatedMedia(msg);
  const staticTarget = hasStaticMedia(target) || hasStaticMedia(msg);
  const hasMedia = animatedTarget || staticTarget;

  if (!hasMedia) {
    await replyEphemeral(ctx, "❌ Koi media reply karo (sticker/photo/GIF).", { reply_to_message_id: replyToId });
    return;
  }

  const quota = await consumeQuota(userId, isOwnerUser);
  if (!quota.allowed) {
    await replyEphemeral(ctx, `⏳ Aaj ka /ani limit khatam (${quota.limit}/day). Kal phir try karo!`, { reply_to_message_id: replyToId });
    return;
  }

  const statusMsg = await ctx.reply("🔄 Remix ban raha hai...", { reply_to_message_id: replyToId });
  const editStatus = async (text: string) => {
    try { await ctx.api.editMessageText(chatId, statusMsg.message_id, text); } catch {}
  };

  try {
    const baseImage = await getMediaBuffer(ctx, { includeAnimated: true });
    if (!baseImage) {
      await refundQuota(userId, isOwnerUser);
      await editStatus("❌ Media download nahi ho paya.");
      return;
    }

    await editStatus(`🎨 ${describeSpec(spec)}\n⏳ Render ho raha hai...`);

    const sourceId = mediaUniqueId(target) || mediaUniqueId(msg) || `remix:${Date.now()}`;
    const outcome = await renderAndSend(ctx, chatId, replyToId, baseImage, animatedTarget, sourceId, spec);
    if (outcome.fromCache) await refundQuota(userId, isOwnerUser);
    try { await ctx.api.deleteMessage(chatId, statusMsg.message_id); } catch {}

    await pushRecent(userId, spec, label).catch(() => {});
  } catch (err: any) {
    await refundQuota(userId, isOwnerUser);
    console.error("[Ani] Remix render error:", err?.message || err);
    await editStatus("❌ Remix nahi ban paya. Dobara try karo.");
  }
}

// ─── Main handler ─────────────────────────────────────────────────

export async function aniHandler(ctx: Context) {
  const msg = ctx.message;
  if (!msg) return;

  const chatId = ctx.chat!.id;
  const replyToId = msg.reply_to_message?.message_id || msg.message_id;
  const target: Message | undefined = msg.reply_to_message;
  const userId = ctx.from?.id ?? 0;
  const rawPrompt = (msg.text || msg.caption || "")
    .replace(/^\/(ani|animate|anim)(@[\w_]+)?\s*/i, "")
    .trim();

  // ─ Show help: If no prompt provided or user asks for help/menu
  if (!rawPrompt || rawPrompt.toLowerCase() === "help" || rawPrompt.toLowerCase() === "menu") {
    await sendAniHelpMenu(ctx, userId, replyToId);
    return;
  }

  const promptLower = rawPrompt.toLowerCase();

  // ─ Favorites subcommands
  if (promptLower.startsWith("fav")) {
    await handleFav(ctx, rawPrompt);
    return;
  }

  // ─ Recents
  if (promptLower === "recent" || promptLower === "recents") {
    await handleRecent(ctx);
    return;
  }

  // ─ Remix: reply to sticker with a remix op
  const remixOp = parseRemixOp(rawPrompt);
  if (remixOp && msg.reply_to_message?.sticker) {
    const cachedSpec = await getSpecCached(msg.reply_to_message.sticker.file_id);
    if (!cachedSpec && remixOp.kind === "changeStyle") {
      // It's a style command like /ani bollywood-hero on a non-bot/new sticker.
      // Let it flow down into normal animation pipeline below with full DNA, AI compiler, & status messages!
    } else {
      await handleRemix(ctx, remixOp);
      return;
    }
  }

  // ─ Normal animation flow
  const animatedTarget = isAnimatedMedia(target) || isAnimatedMedia(msg);
  const staticTarget = hasStaticMedia(target) || hasStaticMedia(msg);
  const hasMedia = animatedTarget || staticTarget;

  if (!hasMedia && !rawPrompt) {
    await sendAniHelpMenu(ctx, userId, replyToId);
    return;
  }

  const isOwnerUser = isOwner(userId);
  const quota = await consumeQuota(userId, isOwnerUser);
  if (!quota.allowed) {
    await replyEphemeral(ctx, `⏳ Aaj ka /ani limit khatam (${quota.limit}/day). Kal phir try karo!`, { reply_to_message_id: replyToId });
    return;
  }

  const quotedText = extractQuotedText(rawPrompt);
  const isStandaloneText = !hasMedia && Boolean(
    quotedText ||
    /^["'""''].+["'""'']$/.test(rawPrompt) ||
    /^(?:text|name|likho|likh|caption)\s*[:=]?\s*/i.test(rawPrompt)
  );

  // ─ Quality tier extraction from prompt
  const qualityMatch = rawPrompt.match(/\b(hd|ultra|fast)\b/i);
  const qualityTier = qualityMatch ? qualityMatch[1].toLowerCase() as "hd" | "ultra" | "fast" : "normal";

  const statusMsg = await ctx.reply(
    hasMedia
      ? animatedTarget ? "🎞️ Animated source decode kar raha hoon..." : "🎬 Animation ban rahi hai..."
      : isStandaloneText ? "✨ Text animation ban rahi hai..." : "🎨 Pehle image banata hoon, phir animate...",
    { reply_to_message_id: replyToId }
  );
  const editStatus = async (text: string) => {
    try { await ctx.api.editMessageText(chatId, statusMsg.message_id, text); } catch {}
  };

  try {
    // Run spec build + media download in parallel
    const [specResult, baseImage] = await Promise.all([
      rawPrompt
        ? buildAnimSpec(rawPrompt)
        : Promise.resolve({ spec: surpriseSpec(), source: "keyword" as const }),
      hasMedia
        ? getMediaBuffer(ctx, { includeAnimated: true })
        : isStandaloneText
          ? sharp({ create: { width: 512, height: 512, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer()
          : generateBaseImage(rawPrompt),
    ]);

    if (!baseImage) {
      await refundQuota(userId, isOwnerUser);
      await editStatus(hasMedia ? "❌ Media download nahi ho paya." : "❌ Image generate nahi ho payi.");
      return;
    }

    let { spec } = specResult;

    // ─ Reasoning upgrade for complex prompts
    if (rawPrompt && specResult.source === "keyword") {
      const reasoned = await buildReasonedSpec(rawPrompt, spec);
      if (reasoned.source === "reasoning") {
        spec = reasoned.spec;
        console.log(`[Ani] Reasoning upgraded: ${reasoned.intent}`);
      }
    }

    // ─ Apply quality tier
    spec.quality = qualityTier;
    if (qualityTier === "hd") { spec.fps = Math.max(spec.fps, 20); }
    if (qualityTier === "ultra") { spec.fps = 24; }
    if (qualityTier === "fast") { spec.fps = Math.min(spec.fps, 12); }

    // ─ Standalone text handling
    if (isStandaloneText) {
      const targetText = quotedText || rawPrompt.replace(/^["'""'']|["'""'']$/g, "").trim();
      const randomFont = getRandomAniFont();
      if (!spec.text && targetText) {
        spec.text = parseTextSpec(rawPrompt, targetText);
        spec.text.position = "center";
      } else if (spec.text) {
        spec.text.position = "center";
        if (!spec.text.font || spec.text.font === "Anton") spec.text.font = randomFont;
      }
      if (spec.motion.length === 0 || (spec.motion.length === 1 && spec.motion[0].type === "pulse")) {
        const textMotions: Array<"bounce" | "punch" | "float" | "pulse" | "heartbeat" | "sway"> = [
          "bounce", "punch", "float", "pulse", "heartbeat", "sway"
        ];
        const chosenMotion = textMotions[Math.floor(Math.random() * textMotions.length)];
        spec.motion = [{ type: chosenMotion, speed: 1.2, amount: 0.6, direction: "cw" }];
      }
    }

    // ─ Intelligent Visual Layout for Media Stickers (Never cover character or face!)
    if (hasMedia && spec.text && baseImage) {
      try {
        const layout = await analyzeImageLayout(baseImage);
        const userExplicitPos = /\b(top|upar|uper|bottom|neeche|niche|center|beech)\b/i.test(rawPrompt);
        if (!userExplicitPos) {
          spec.text.position = layout.recommendedPosition;
          spec.text.yOffset = layout.safeY;
        } else if (typeof layout.safeY === "number") {
          if (spec.text.position === "top" && layout.topClearance > 40) {
            spec.text.yOffset = layout.safeY;
          } else if (spec.text.position === "bottom" && layout.bottomClearance > 40) {
            spec.text.yOffset = layout.safeY;
          }
        }
      } catch (err) {
        console.warn("[Ani] Layout analysis failed, using fallback:", err);
      }
    }

    // ─ Apply Style DNA (controlled variation so renders never repeat)
    const dna = genDNA(userId);
    spec = applyDNA(spec, dna);

    console.log(`[Ani] source=${specResult.source} quality=${qualityTier} dna=${JSON.stringify({ colorShift: dna.colorShift, speedMult: dna.speedMult.toFixed(2) })} spec=${describeSpec(spec)}`);
    await editStatus(`🎨 ${describeSpec(spec)}\n⏳ Render ho raha hai...`);

    const sourceId =
      mediaUniqueId(target) || mediaUniqueId(msg) ||
      (isStandaloneText ? `text:${spec.text?.value || rawPrompt}:${spec.text?.font || "f"}:${spec.style || "plain"}` : `gen:${rawPrompt.slice(0, 60)}`);

    const outcome = await renderAndSend(ctx, chatId, replyToId, baseImage, animatedTarget, sourceId, spec);

    if (outcome.fromCache) await refundQuota(userId, isOwnerUser);

    // Track in recents
    await pushRecent(userId, spec, describeSpec(spec)).catch(() => {});

    try { await ctx.api.deleteMessage(chatId, statusMsg.message_id); } catch {}
  } catch (err: any) {
    await refundQuota(userId, isOwnerUser);
    console.error("[Ani] Error:", err?.message || err);

    let reason = "❌ Animation nahi ban payi! Chhota prompt ya doosri image try karo.";
    if (err instanceof LottieUnsupportedError) reason = "❌ Is animated file ko decode nahi kar paya. Video sticker (.webm), GIF ya MP4 try karo.";
    else if (err?.message === "FFMPEG_BINARY_NOT_FOUND") reason = "❌ Video encoder available nahi hai.";
    await editStatus(reason);
  }
}

/** `/anistyles` — full catalog card (opens in DM for interactive buttons or redirects from group). */
export async function aniStylesHandler(ctx: Context) {
  const userId = ctx.from?.id ?? 0;
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const isGroup = ctx.chat?.type === "group" || ctx.chat?.type === "supergroup";

  if (!isGroup) {
    const menuData = getAniStylesMenu(userId);
    await ctx.reply(menuData.text, {
      parse_mode: "Markdown",
      reply_markup: menuData.keyboard,
      reply_to_message_id: replyToId,
    });
    return;
  }

  const botUsername = ctx.me?.username || "PawPawKitten_bot";
  const dmUrl = `https://t.me/${botUsername}?start=ani_styles`;

  const groupText =
    `🎨 *ANI 2.0 — 50+ DIRECTOR STYLES* 🌟\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `• *Bollywood:* \`/ani bollywood-hero\`, \`/ani desi-swag\`, \`/ani indian-wedding\`\n` +
    `• *Anime:* \`/ani anime-villain\`, \`/ani goku-ultra\`, \`/ani neon-tokyo\`\n` +
    `• *Aesthetic:* \`/ani lo-fi-chill\`, \`/ani sakura-dream\`, \`/ani zen-meditation\`\n` +
    `• *Action:* \`/ani trap-beat\`, \`/ani meme-impact\`, \`/ani glitch-art\`\n\n` +
    `👉 *Sabhi 50+ styles aur interactive buttons ke liye neeche button dabayein:*`;

  const keyboard = new InlineKeyboard()
    .url("🎨 Open 50+ Styles in DM ➔", dmUrl);

  await ctx.reply(groupText, {
    parse_mode: "Markdown",
    reply_markup: keyboard,
    reply_to_message_id: replyToId,
  });
}
