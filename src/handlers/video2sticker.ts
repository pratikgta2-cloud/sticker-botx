import { Context, InputFile } from "grammy";
import { BOT_TOKEN } from "../config.js";
import { convertToVideoSticker } from "../services/video-sticker.js";
import { getLangForContext } from "../utils/i18n.js";
import { replyEphemeral } from "../utils/ephemeral.js";

export async function video2stickerHandler(ctx: Context) {
  const replyTo = ctx.message?.reply_to_message;

  if (!replyTo) {
    await replyEphemeral(
      ctx,
      "🎬 *Video to Animated Sticker*\n\n" +
      "Reply to a video or GIF with `/video2sticker` to convert it to an animated sticker!\n\n" +
      "Limits: max 3 seconds, auto-resized to 512x512 WebM.",
      { parse_mode: "Markdown" }
    );
    return;
  }

  let fileId: string | undefined;
  let duration = 0;

  if (replyTo.video) {
    fileId = replyTo.video.file_id;
    duration = replyTo.video.duration || 0;
  } else if (replyTo.animation) {
    fileId = replyTo.animation.file_id;
    duration = replyTo.animation.duration || 0;
  } else if (replyTo.document?.mime_type?.startsWith("video/")) {
    fileId = replyTo.document.file_id;
  }

  if (!fileId) {
    await replyEphemeral(ctx, "❌ Please reply to a video or GIF with `/video2sticker`.", { parse_mode: "Markdown" });
    return;
  }

  if (duration > 10) {
    await replyEphemeral(ctx, "⚠️ Video is too long! Max 10 seconds supported.");
    return;
  }

  const statusMsg = await ctx.reply("🎬 Converting to animated sticker...");

  try {
    const file = await ctx.api.getFile(fileId);
    const filePath = file.file_path;
    if (!filePath) throw new Error("FILE_PATH_MISSING");

    const fileUrl = `https://api.telegram.org/file/bot${BOT_TOKEN}/${filePath}`;
    const response = await fetch(fileUrl);
    if (!response.ok) throw new Error(`FETCH_FAILED: ${response.status}`);

    const videoBuffer = Buffer.from(await response.arrayBuffer());
    const stickerBuffer = await convertToVideoSticker(videoBuffer);

    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});
    await ctx.replyWithSticker(new InputFile(stickerBuffer, "sticker.webm"));
  } catch (err: any) {
    console.error("[Video2Sticker] Error:", err.message);
    try {
      const lang = await getLangForContext(ctx);
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        lang === "en"
          ? "❌ Failed to convert sticker! Try with a shorter video."
          : "❌ Sticker convert nahi ho paya! Try with a shorter video."
      );
    } catch {}
  }
}
