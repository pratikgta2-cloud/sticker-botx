import { Context, InputFile } from "grammy";
import { removeBackground } from "../services/bg-remover.js";
import { getMediaBuffer } from "../utils/media-buffer.js";
import { getLangForContext } from "../utils/i18n.js";
import { replyEphemeral } from "../utils/ephemeral.js";

export async function rmbgHandler(ctx: Context) {
  const msg = ctx.message;
  if (!msg) return;

  const replyToId = msg.reply_to_message?.message_id || msg.message_id;
  const cmdText = (msg.text || msg.caption || "").trim();
  const lang = await getLangForContext(ctx);

  // Model selection from command arguments: /rmbg u2net, /rmbg u2netp, /rmbg human
  let model: "u2net" | "u2netp" | "u2net_human_seg" = "u2netp";
  if (/human/i.test(cmdText)) {
    model = "u2net_human_seg";
  } else if (/u2net\b|full|hd/i.test(cmdText)) {
    model = "u2net";
  }

  const targetMsg = msg.reply_to_message || msg;
  const isStickerInput = Boolean(targetMsg.sticker);

  const mediaBuffer = await getMediaBuffer(ctx);
  if (!mediaBuffer) {
    await replyEphemeral(
      ctx,
      `✂️ *AI BACKGROUND REMOVER*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      (lang === "en"
        ? `**Reply** to any photo or sticker with \`/rmbg\` or send a photo with \`/rmbg\` in the caption — background will be removed instantly!`
        : `Kisi bhi photo ya sticker par **reply** karke \`/rmbg\` likho ya photo ke saath caption me bhejo — background turant hat jayega!`),
      { parse_mode: "Markdown", reply_to_message_id: replyToId }
    );
    return;
  }

  const startTime = Date.now();

  // Live timer status message: 1s, 2s, 3s...
  const statusMsg = await ctx.reply(`✂️ *Removing background...* \`0s\``, {
    parse_mode: "Markdown",
    reply_to_message_id: replyToId,
  });

  const timer = setInterval(() => {
    const sec = Math.floor((Date.now() - startTime) / 1000);
    ctx.api
      .editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        `✂️ *Removing background...* \`${sec}s\``,
        { parse_mode: "Markdown" }
      )
      .catch(() => {});
  }, 1000);

  const stopTimer = () => clearInterval(timer);

  try {
    const result = await removeBackground(mediaBuffer, model);

    if (isStickerInput) {
      // Sticker input → only the transparent sticker
      await ctx.replyWithSticker(new InputFile(result.stickerBuffer, "no-bg-sticker.webp"), {
        reply_to_message_id: replyToId,
      });
    } else {
      // Photo input → only the transparent PNG, no caption
      await ctx.replyWithDocument(new InputFile(result.pngBuffer, "transparent.png"), {
        reply_to_message_id: replyToId,
      });
    }

    stopTimer();
    try {
      await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
    } catch {}
  } catch (err: any) {
    console.error("[RMBG] Background removal error:", err);
    stopTimer();
    try {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        `❌ *Background remove karne me error aayi:*\n\`${err.message || err}\``,
        { parse_mode: "Markdown" }
      );
    } catch {}
  }
}