import { Context, InputFile } from "grammy";
import { removeVideoBackground } from "../services/video-bg-remover.js";
import { getMediaBuffer } from "../utils/media-buffer.js";
import { getLangForContext } from "../utils/i18n.js";
import { replyEphemeral } from "../utils/ephemeral.js";

export async function rmvgHandler(ctx: Context) {
  const msg = ctx.message;
  if (!msg) return;

  const replyToId = msg.reply_to_message?.message_id || msg.message_id;
  const lang = await getLangForContext(ctx);

  // Ensure we include animated media like GIFs and Video Stickers
  const mediaBuffer = await getMediaBuffer(ctx, { includeAnimated: true });
  if (!mediaBuffer) {
    await replyEphemeral(
      ctx,
      `🎬 *VIDEO BACKGROUND REMOVER (/rmvg)*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      (lang === "en"
        ? `**Reply** to any GIF, Video Sticker, or MP4 with \`/rmvg\` or send the media with \`/rmvg\` in the caption.\n\n💡 *Tip:* This command removes background frame-by-frame and converts it into a transparent Video Sticker!`
        : `Kisi bhi GIF, Video Sticker, ya MP4 par **reply** karke \`/rmvg\` likho ya media ke saath caption me bhejo.\n\n` +
          `💡 *Tip:* Yeh command har frame se background nikal kar aapko ek transparent Video Sticker degi!`),
      { parse_mode: "Markdown", reply_to_message_id: replyToId }
    );
    return;
  }

  const startTime = Date.now();

  const statusMsg = await ctx.reply(`🎬 *Removing video background... Please wait...*`, {
    parse_mode: "Markdown",
    reply_to_message_id: replyToId,
  });

  try {
    const result = await removeVideoBackground(mediaBuffer, (progressText) => {
      // Do nothing to avoid Telegram API rate limit errors on Vercel Serverless
    });

    // Reply with transparent Video sticker (WebM)
    await ctx.replyWithSticker(new InputFile(result.webmBuffer, "no-bg-video.webm"), {
      reply_to_message_id: replyToId,
    });

    try {
      await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
    } catch {}
  } catch (err: any) {
    console.error("[RMVG] Video Background removal error:", err);
    try {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        `❌ *Video Background remove karne me error aayi:*\n\`${err.message || err}\``,
        { parse_mode: "Markdown" }
      );
    } catch {}
  }
}