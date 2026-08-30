import { Context, InputFile } from "grammy";
import { generateEmojiSticker } from "../services/emoji-sticker.js";

export async function emojiHandler(ctx: Context) {
  const text = ctx.message?.text?.replace(/^\/emoji(?:@\w+)?\s*/, "").trim();
  const replyToId = ctx.message?.reply_to_message?.message_id;

  if (!text) {
    await ctx.reply(
      `🚗 EMOJI STICKER\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `Usage: /emoji <emoji or text>\n\n` +
      `Examples:\n` +
      `• /emoji 🤡\n` +
      `• /emoji 🤡🔥💀\n` +
      `• /emoji car`,
      { reply_to_message_id: replyToId }
    );
    return;
  }

  const statusMsg = await ctx.reply("⏳ Sticker ban raha hai...");
  try {
    const stickerBuffer = await generateEmojiSticker(text);
    await ctx.replyWithSticker(new InputFile(stickerBuffer, "sticker.webp"), {
      reply_to_message_id: replyToId,
    });
    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
  } catch (err) {
    console.error("[EmojiSticker] Error:", err);
    try {
      await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
    } catch (e) {}
    await ctx.reply("❌ Sticker nahi ban paya!", { reply_to_message_id: replyToId });
  }
}
