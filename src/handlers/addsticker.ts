import { Context } from "grammy";
import { addStickerToCache } from "../services/dudu-bubu-sticker.js";
import { isOwner } from "../config.js";
import { replyEphemeral } from "../utils/ephemeral.js";

export async function addStickerHandler(ctx: Context) {
  const userId = ctx.from?.id;
  if (!isOwner(userId)) {
    return replyEphemeral(ctx, "❌ You are not authorized to use this command.");
  }

  const replyMessage = ctx.message?.reply_to_message;
  if (!replyMessage || !("sticker" in replyMessage) || !replyMessage.sticker) {
    return replyEphemeral(ctx, "❌ Please reply to a sticker with this command.");
  }

  const text = ctx.message?.text || "";
  const match = text.match(/^\/addsticker\s+(dudu|bubu)\s+(.+)$/i);

  if (!match) {
    return replyEphemeral(
      ctx,
      "❌ Invalid format.\n\n" +
      "Usage: Reply to a sticker with `/addsticker dudu 😡` or `/addsticker bubu 😍`",
      { parse_mode: "Markdown" }
    );
  }

  const type = match[1].toLowerCase() as "dudu" | "bubu";
  const emoji = match[2].trim();
  const fileId = replyMessage.sticker.file_id;

  try {
    addStickerToCache(type, fileId, emoji);
    await ctx.reply(`✅ Successfully added sticker to **${type}** category with emoji **${emoji}**.`, {
      parse_mode: "Markdown",
      reply_to_message_id: replyMessage.message_id
    });
  } catch (err: any) {
    console.error("[AddSticker] Error:", err.message);
    await ctx.reply("❌ Failed to add sticker.");
  }
}
