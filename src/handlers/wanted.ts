import { Context, InputFile } from "grammy";
import { generateWantedPoster } from "../services/wanted-poster.js";
import { imageToSticker } from "../services/sticker.js";
import { getLangForContext } from "../utils/i18n.js";
import { replyEphemeral } from "../utils/ephemeral.js";

async function getPhotoBuffer(ctx: Context): Promise<Buffer | null> {
  const msg = ctx.message;

  // 1. Check if replying to a photo
  if (msg?.reply_to_message?.photo) {
    const photo = msg.reply_to_message.photo[msg.reply_to_message.photo.length - 1];
    const file = await ctx.api.getFile(photo.file_id);
    const url = `https://api.telegram.org/file/bot${ctx.api.token}/${file.file_path}`;
    const res = await fetch(url);
    return Buffer.from(await res.arrayBuffer());
  }

  // 1b. Check if replying to a sticker (static, video, or animated .tgs)
  if (msg?.reply_to_message?.sticker) {
    const sticker = msg.reply_to_message.sticker;
    const fileId = sticker.is_animated
      ? (sticker.thumbnail?.file_id || (sticker as any).thumb?.file_id || sticker.file_id)
      : sticker.file_id;
    const file = await ctx.api.getFile(fileId);
    const url = `https://api.telegram.org/file/bot${ctx.api.token}/${file.file_path}`;
    const res = await fetch(url);
    return Buffer.from(await res.arrayBuffer());
  }

  // 2. Check if the message itself has a photo
  if (msg?.photo) {
    const photo = msg.photo[msg.photo.length - 1];
    const file = await ctx.api.getFile(photo.file_id);
    const url = `https://api.telegram.org/file/bot${ctx.api.token}/${file.file_path}`;
    const res = await fetch(url);
    return Buffer.from(await res.arrayBuffer());
  }

  // 3. Fallback: fetch replied user's DP (or sender's if no reply)
  try {
    const userId = msg?.reply_to_message?.from?.id || ctx.from?.id;
    if (userId) {
      const profile = await ctx.api.getUserProfilePhotos(userId, { limit: 1 });
      if (profile.total_count > 0 && profile.photos[0]) {
        const photo = profile.photos[0][profile.photos[0].length - 1];
        const file = await ctx.api.getFile(photo.file_id);
        const url = `https://api.telegram.org/file/bot${ctx.api.token}/${file.file_path}`;
        const res = await fetch(url);
        return Buffer.from(await res.arrayBuffer());
      }
    }
  } catch (err) {
    console.error("Failed to fetch user profile photo:", err);
  }

  return null;
}

export async function wantedHandler(ctx: Context) {
  const msg = ctx.message;
  const lang = await getLangForContext(ctx);
  let name = "";
  const replyToId = msg?.reply_to_message?.message_id || msg?.message_id;

  // Parse target name
  const text = msg?.text || msg?.caption || "";
  name = text.replace(/^\/wanted\s*/i, "").trim();

  // If no name specified, use sender's first name
  if (!name) {
    // If replying to someone, use the replied person's first name
    if (msg?.reply_to_message?.from) {
      name = msg.reply_to_message.from.first_name;
    } else {
      name = ctx.from?.first_name || "Sheriff";
    }
  }

  const statusMsg = await ctx.reply(
    lang === "en" ? "🤠 Generating Wanted poster..." : "🤠 Wanted poster ban raha hai...",
    { reply_to_message_id: replyToId }
  );

  try {
    const photoBuffer = await getPhotoBuffer(ctx);
    if (!photoBuffer) {
      await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});
      await replyEphemeral(
        ctx,
        lang === "en"
          ? "❌ Photo not found! Reply to a photo with /wanted or set a public profile picture."
          : "❌ Photo nahi mili! Kisi photo pe reply karke /wanted lagao ya profile photo set karo."
      );
      return;
    }

    const posterBuffer = await generateWantedPoster(photoBuffer, name);

    const stickerBuffer = await imageToSticker(posterBuffer);
    await ctx.replyWithSticker(new InputFile(stickerBuffer, "sticker.webp"), {
      reply_to_message_id: replyToId,
    });

    if (ctx.message) {
      try {
        await ctx.api.deleteMessage(ctx.chat!.id, ctx.message.message_id);
      } catch (e) {}
    }
    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
  } catch (err) {
    console.error("[WantedPoster] Error:", err);
    try {
      await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
    } catch (e) {}
  }
}
