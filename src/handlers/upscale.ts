import { Context, InputFile } from "grammy";
import { upscaleImage, parseUpscaleCommand, convertStickerHd } from "../services/image-upscaler.js";
import { getMediaBuffer } from "../utils/media-buffer.js";
import { replyEphemeral } from "../utils/ephemeral.js";

const MODE_LABEL: Record<string, string> = {
  general: "Real-ESRGAN",
  anime: "Anime HD",
  face: "Face Restore",
};

function modeLabel(mode: string): string {
  return MODE_LABEL[mode] ?? "Real-ESRGAN";
}

function helpMenu(): string {
  return (
    `✨ *AI Image Upscaler*\n` +
    `━━━━━━━━━━━━━━━━━━\n\n` +
    `Bhejein kisi *photo ya sticker* ko *reply* karke:\n\n` +
    `*Quick Commands:*\n` +
    `• \`/upscale\` \`2x\` \`4x\` \`8x\`\n` +
    `• \`/anime\` — Anime & sticker model\n` +
    `• \`/face\` — Face restoration\n\n` +
    `*Examples:*\n` +
    `\`/upscale 4x\`  \`/anime 2x\`  \`/face\`\n\n` +
    `💡 Result me HD *photo + full PNG* (ya *sticker + PNG*) milega.`
  );
}

function statusLine(mode: string, scale: number, sec: number): string {
  return `⏳ *${modeLabel(mode)} Upscaler (${scale}x)* — \`${sec}s\``;
}

function successCaption(args: {
  method: string;
  origW: number;
  origH: number;
  width: number;
  height: number;
  elapsed: string;
  isSticker: boolean;
}): string {
  const inSize = `${args.origW}×${args.origH}`;
  const outSize = `${args.width}×${args.height}`;
  const kind = args.isSticker ? "Sticker" : "Photo";
  return (
    `✅ *${args.method}* — *${kind} HD Ready*\n` +
    `━━━━━━━━━━━━━━━━━━\n` +
    `📐 ${inSize} → *${outSize}* px\n` +
    `⚡ Model: \`${args.method}\`\n` +
    `⏱️ Time: \`${args.elapsed}s\``
  );
}

function fullPngCaption(width: number, height: number): string {
  return (
    `📁 *Full ${width}×${height}px PNG*\n` +
    `100% uncompressed, exact aspect ratio`
  );
}

export async function upscaleHandler(ctx: Context) {
  const msg = ctx.message;
  if (!msg) return;

  const replyToId = msg.reply_to_message?.message_id || msg.message_id;
  const cmdText = (msg.text || msg.caption || "").trim();

  const { scale, mode } = parseUpscaleCommand(cmdText);
  const targetMsg = msg.reply_to_message || msg;
  const isStickerInput = Boolean(targetMsg.sticker);

  const mediaBuffer = await getMediaBuffer(ctx);
  if (!mediaBuffer) {
    await replyEphemeral(ctx, helpMenu(), {
      parse_mode: "Markdown",
      reply_to_message_id: replyToId,
    });
    return;
  }

  const startTime = Date.now();
  const statusMsg = await ctx.reply(
    statusLine(mode, scale, 0),
    {
      parse_mode: "Markdown",
      reply_to_message_id: replyToId,
    }
  );

  const timer = setInterval(() => {
    const sec = Math.floor((Date.now() - startTime) / 1000);
    ctx.api
      .editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        statusLine(mode, scale, sec),
        { parse_mode: "Markdown" }
      )
      .catch(() => {});
  }, 1000);

  const stopTimer = () => clearInterval(timer);

  try {
    const result = await upscaleImage(mediaBuffer, scale, mode);
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

    const caption = successCaption({
      method: result.method,
      origW: result.origWidth,
      origH: result.origHeight,
      width: result.width,
      height: result.height,
      elapsed,
      isSticker: isStickerInput,
    });

    if (isStickerInput) {
      const stickerBuf = await convertStickerHd(result.buffer);
      await ctx.replyWithSticker(
        new InputFile(stickerBuf, "upscaled-sticker.webp"),
        { reply_to_message_id: replyToId }
      );
      await ctx.replyWithDocument(
        new InputFile(result.buffer, `sticker-${mode}-${result.width}x${result.height}.png`),
        {
          reply_to_message_id: replyToId,
          caption: caption + `\n\n` + fullPngCaption(result.width, result.height),
          parse_mode: "Markdown",
        }
      );
    } else {
      try {
        await ctx.replyWithPhoto(
          new InputFile(result.buffer, `upscaled-${scale}x.jpg`),
          {
            reply_to_message_id: replyToId,
            caption,
            parse_mode: "Markdown",
          }
        );
      } catch {
        // photo too large → fall through to document
      }

      await ctx.replyWithDocument(
        new InputFile(result.buffer, `ultra-hd-${mode}-${result.width}x${result.height}.png`),
        {
          reply_to_message_id: replyToId,
          caption: fullPngCaption(result.width, result.height),
          parse_mode: "Markdown",
        }
      );
    }

    stopTimer();
    try {
      await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
    } catch {}
  } catch (err: any) {
    console.error("[UPSCALE] Error:", err);
    stopTimer();
    try {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        `❌ *Upscale failed*\n\`${err.message || err}\``,
        { parse_mode: "Markdown" }
      );
    } catch {}
  }
}
