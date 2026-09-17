import { Context, InputFile } from "grammy";
import { downloadImage } from "../services/image-gen.js";
import { imageToSticker } from "../services/sticker.js";
import { getUser } from "../db/index.js";
import {
  renderFaceSwap,
  getTemplateInfo,
  getTemplateListText,
  getRandomTemplateId,
  getTemplateIds,
} from "../services/faceswap-engine.js";
import { replyEphemeral } from "../utils/ephemeral.js";

export async function resolvePhotoUrl(ctx: Context): Promise<string | null> {
  if (ctx.message?.reply_to_message?.photo) {
    const photoArray = ctx.message.reply_to_message.photo;
    const fileId = photoArray[photoArray.length - 1].file_id;
    const file = await ctx.api.getFile(fileId);
    return `https://api.telegram.org/file/bot${ctx.api.token}/${file.file_path}`;
  }

  if (ctx.message?.reply_to_message?.sticker) {
    const sticker = ctx.message.reply_to_message.sticker;
    const fileId = sticker.is_animated
      ? (sticker.thumbnail?.file_id || (sticker as any).thumb?.file_id || sticker.file_id)
      : sticker.file_id;
    const file = await ctx.api.getFile(fileId);
    return `https://api.telegram.org/file/bot${ctx.api.token}/${file.file_path}`;
  }

  const targetUserId = ctx.message?.reply_to_message?.from?.id || ctx.from?.id;
  if (targetUserId) {
    const userPhotos = await ctx.api.getUserProfilePhotos(targetUserId, { limit: 1 }).catch(() => null);
    if (userPhotos && userPhotos.total_count > 0) {
      const fileId = userPhotos.photos[0][userPhotos.photos[0].length - 1].file_id;
      const file = await ctx.api.getFile(fileId);
      return `https://api.telegram.org/file/bot${ctx.api.token}/${file.file_path}`;
    }
  }

  const dbUser = await getUser(ctx.from?.id || 0);
  return dbUser?.last_image_url || null;
}

export async function faceSwapHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const arg = ctx.message?.text?.replace(/^\/faceswap\s*/i, "").trim().toLowerCase() || "";
  const { getLangForContext } = await import("../utils/i18n.js");
  const lang = await getLangForContext(ctx);

  if (arg === "list" || arg === "help" || arg === "styles" || arg === "all") {
    await replyEphemeral(ctx, getTemplateListText(), {
      reply_to_message_id: replyToId,
      parse_mode: "Markdown",
    });
    return;
  }

  let templateId: string;
  if (!arg || arg === "random" || arg === "rand") {
    templateId = getRandomTemplateId();
  } else {
    const info = getTemplateInfo(arg);
    if (!info) {
      const suggestion = getTemplateIds()
        .find((id) => id.includes(arg) || arg.includes(id));
      await replyEphemeral(
        ctx,
        lang === "en"
          ? `❌ Template \`${arg}\` not found!\n\n` +
            (suggestion ? `🤔 Did you mean: \`/faceswap ${suggestion}\`\n\n` : "") +
            `📋 View all templates with: \`/faceswap list\``
          : `❌ Template \`${arg}\` nahi mila!\n\n` +
            (suggestion ? `🤔 Kya tum yeh kehna chahte ho? \`/faceswap ${suggestion}\`\n\n` : "") +
            `📋 Saare templates dekhne ke liye: \`/faceswap list\``,
        { reply_to_message_id: replyToId, parse_mode: "Markdown" }
      );
      return;
    }
    templateId = info.id;
  }

  const template = getTemplateInfo(templateId)!;
  const statusMsg = await ctx.reply(
    lang === "en" ? `🎭 Generating *${template.name}* poster...` : `🎭 *${template.name}* poster ban raha hai...`,
    {
      reply_to_message_id: replyToId,
      parse_mode: "Markdown",
    }
  );

  try {
    const photoUrl = await resolvePhotoUrl(ctx);
    if (!photoUrl) {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        lang === "en"
          ? "❌ No profile picture or image found! Reply to a photo with `/faceswap`."
          : "❌ Koi profile photo ya image nahi mili! Kisi ki photo pe reply karke `/faceswap` chalo.",
        { parse_mode: "Markdown" }
      );
      return;
    }

    const faceBuf = await downloadImage(photoUrl);
    const targetName =
      ctx.message?.reply_to_message?.from?.first_name ||
      ctx.from?.first_name ||
      "LEGEND";

    const posterBuffer = await renderFaceSwap(templateId, faceBuf, targetName);
    const stickerBuffer = await imageToSticker(posterBuffer);

    await ctx.replyWithSticker(new InputFile(stickerBuffer, "faceswap.webp"), {
      reply_to_message_id: replyToId,
    });
    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
  } catch (err: any) {
    console.error("[FaceSwap] Error:", err.message);
    try {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        lang === "en"
          ? `❌ FaceSwap failed! Reason: ${err.message || "Invalid image"}`
          : `❌ FaceSwap fail ho gaya! Reason: ${err.message || "Invalid image"}`
      );
    } catch {}
  }
}
