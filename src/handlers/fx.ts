import { Context, InputFile } from "grammy";
import { applyFxFilter, FxFilterType } from "../services/image-fx.js";
import { getMediaBuffer } from "../utils/media-buffer.js";

export async function fxHandler(ctx: Context) {
  const msg = ctx.message;
  if (!msg) return;

  const replyToId = msg.reply_to_message?.message_id || msg.message_id;
  const cmdText = (msg.text || msg.caption || "").trim();

  const VALID_FILTERS = ["glitch", "neon", "gold", "cyber", "pixelate", "outline", "fire", "ice", "kawaii", "vintage", "invert"];

  // Parse filter type from command or arguments
  let filter: FxFilterType = "glitch";

  const directMatch = cmdText.match(/^\/(glitch|neon|gold|cyber|pixelate|outline|fire|ice|kawaii|vintage|invert)/i);
  if (directMatch) {
    filter = directMatch[1].toLowerCase() as FxFilterType;
  } else {
    const arg = cmdText.replace(/^\/fx(?::\w+)?\s*/i, "").replace(/^\/filter(?::\w+)?\s*/i, "").trim().toLowerCase();
    if (VALID_FILTERS.includes(arg)) {
      filter = arg as FxFilterType;
    }
  }

  const mediaBuffer = await getMediaBuffer(ctx);
  if (!mediaBuffer) {
    await ctx.reply(
      `🔮 *GOD-LEVEL STICKER & PHOTO FX FILTERS*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `Kisi bhi sticker ya photo par reply karke likho:\n` +
      `• \`/fx glitch\` (Hyper RGB Matrix Glitch)\n` +
      `• \`/fx neon\` (Electric Dual Neon Glow)\n` +
      `• \`/fx gold\` (24K Metallic Gold Foil)\n` +
      `• \`/fx cyber\` (Synthwave Cyberpunk Aura)\n` +
      `• \`/fx fire\` (Infernal Flame Blast Glow)\n` +
      `• \`/fx ice\` (Frozen Ice Crystals Blue)\n` +
      `• \`/fx kawaii\` (Sakura Pink Cute Glow)\n` +
      `• \`/fx pixelate\` (8-Bit Retro Arcade Art)\n` +
      `• \`/fx outline\` (White Diecut Laptop Sticker)\n\n` +
      `*Direct Shortcuts:* \`/glitch\`, \`/neon\`, \`/gold\`, \`/cyber\`, \`/fire\`, \`/ice\`, \`/kawaii\`, \`/pixelate\`, \`/outline\``,
      { parse_mode: "Markdown", reply_to_message_id: replyToId }
    );
    return;
  }

  const statusMsg = await ctx.reply(`✨ Applying *${filter.toUpperCase()}* FX filter...`, {
    parse_mode: "Markdown",
    reply_to_message_id: replyToId
  });

  try {
    const processedBuffer = await applyFxFilter(mediaBuffer, filter);

    // Send explicitly as Telegram Sticker (WebP 512x512)
    await ctx.replyWithSticker(new InputFile(processedBuffer, `${filter}-sticker.webp`), {
      reply_to_message_id: replyToId
    });

    try {
      await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
    } catch {}
  } catch (err: any) {
    console.error("[StickerFX] Filter Application Error:", err);
    try {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        `❌ Filter apply karne mein error aayi: ${err.message || err}`
      );
    } catch {}
  }
}
