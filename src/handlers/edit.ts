import { Context, InputFile, InlineKeyboard } from "grammy";
import { getMediaBuffer, hasStaticMedia } from "../utils/media-buffer.js";
import { getLangForContext } from "../utils/i18n.js";
import { replyEphemeral } from "../utils/ephemeral.js";
import { removeBackground, convertToStickerWebp } from "../services/bg-remover.js";
import * as editor from "../services/image-editor.js";
import { isUserFloodThrottled } from "../services/flood-control.js";

function buildEditKeyboard(category = "main") {
  const kb = new InlineKeyboard();

  if (category === "main") {
    kb.text("✂️ Core & BG", "editcat_core")
      .text("🎨 Color & Light", "editcat_color").row()
      .text("🎞 Filters & Vintage", "editcat_filters")
      .text("✨ Artistic & FX", "editcat_art").row()
      .text("💧 Details & Blur", "editcat_details")
      .text("❓ Help", "edit_help").row()
      .text("✅ Make Sticker", "edit_makesticker");
  } else if (category === "core") {
    kb.text("✂️ Remove BG", "edit_rmbg")
      .text("⭕ Circle Crop", "edit_circlecrop").row()
      .text("🔲 Round Corners", "edit_roundcorners")
      .text("↔️ Mirror", "edit_mirror").row()
      .text("🔙 Back", "editcat_main");
  } else if (category === "color") {
    kb.text("☀️ Brighten", "edit_brighten")
      .text("🌑 Darken", "edit_darken").row()
      .text("🌈 Vibrant", "edit_vibrant")
      .text("🌫 Muted", "edit_muted").row()
      .text("✨ High Contrast", "edit_highcontrast")
      .text("🔴 Red Tint", "edit_tintred").row()
      .text("🔙 Back", "editcat_main");
  } else if (category === "filters") {
    kb.text("🎞 Grayscale", "edit_grayscale")
      .text("📜 Sepia", "edit_sepia").row()
      .text("🔄 Invert", "edit_invert")
      .text("📺 Vintage", "edit_vintage").row()
      .text("🌑 Vignette", "edit_vignette")
      .text("📻 Scanlines", "edit_scanlines").row()
      .text("🔙 Back", "editcat_main");
  } else if (category === "art") {
    kb.text("🎨 Oil Paint", "edit_oilpainting")
      .text("✏️ Sketch", "edit_pencilsketch").row()
      .text("🖼 Posterize", "edit_posterize")
      .text("🗯 Comic", "edit_comic").row()
      .text("💎 Neon Glow", "edit_neon")
      .text("🌆 Cyberpunk", "edit_cyberpunk").row()
      .text("🌩 Glitch", "edit_glitch")
      .text("☁️ Dreamy", "edit_dreamy").row()
      .text("🔙 Back", "editcat_main");
  } else if (category === "details") {
    kb.text("💧 Blur", "edit_blur")
      .text("🔪 Sharpen", "edit_sharpen").row()
      .text("👾 Pixelate", "edit_pixelate")
      .text("🪨 Emboss", "edit_emboss").row()
      .text("🖌 Outline", "edit_outline")
      .text("🌡 Thermal", "edit_thermal").row()
      .text("🔙 Back", "editcat_main");
  }
  return kb;
}

export async function editHandler(ctx: Context) {
  const msg = ctx.message;
  if (!msg) return;

  const replyToId = msg.reply_to_message?.message_id || msg.message_id;
  const lang = await getLangForContext(ctx);

  const targetMsg = msg.reply_to_message || msg;
  const isOriginalSticker = !!targetMsg.sticker;

  if (!hasStaticMedia(targetMsg)) {
    await replyEphemeral(
      ctx,
      `🖼 *IMAGE EDITOR STUDIO 3.0*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      (lang === "en"
        ? `**Reply** to any photo or static sticker with \`/edit\` to access 30+ unique effects!`
        : `Kisi bhi photo ya sticker par **reply** karke \`/edit\` likho 30+ unique effects use karne ke liye!`),
      { parse_mode: "Markdown", reply_to_message_id: replyToId }
    );
    return;
  }

  const mediaBuffer = await getMediaBuffer(ctx);
  if (!mediaBuffer) {
    await ctx.reply("❌ Error downloading media.", { reply_to_message_id: replyToId });
    return;
  }

  const telegramId = ctx.from?.id;
  if (!telegramId) return;

  const keyboard = buildEditKeyboard("main");

  if (isOriginalSticker) {
    const stickerBuffer = await convertToStickerWebp(mediaBuffer);
    await ctx.replyWithSticker(new InputFile(stickerBuffer, `original.webp`), {
      reply_markup: keyboard,
      reply_to_message_id: replyToId
    });
  } else {
    await ctx.replyWithPhoto(new InputFile(mediaBuffer, `original.jpg`), {
      caption: "🎨 *Image Editor Studio*\nSelect a category and apply effects! They stack infinitely.",
      parse_mode: "Markdown",
      reply_to_message_id: replyToId,
      reply_markup: keyboard
    });
  }
}

export async function editCallbackHandler(ctx: Context) {
  const query = ctx.callbackQuery;
  if (!query || !query.data) return;

  const telegramId = ctx.from?.id;
  if (!telegramId) return;

  if (await isUserFloodThrottled(telegramId)) {
    await ctx.answerCallbackQuery({ text: "⏳ Please slow down!", show_alert: true });
    return;
  }

  if (query.data.startsWith("editcat_")) {
    const category = query.data.split("_")[1];
    await ctx.editMessageReplyMarkup({ reply_markup: buildEditKeyboard(category) }).catch(() => {});
    await ctx.answerCallbackQuery();
    return;
  }

  if (!query.data.startsWith("edit_")) return;
  const effect = query.data.split("_")[1];

  if (effect === "help") {
    await ctx.answerCallbackQuery({ 
      text: "🖼 HOW TO USE:\n1. Choose an effect to apply it.\n2. You can stack multiple effects (e.g. Blur + Neon).\n3. The session NEVER expires!\n4. Click 'Make Sticker' when done.", 
      show_alert: true 
    });
    return;
  }

  let fileId: string | undefined;
  let isOriginalSticker = false;

  if (query.message?.photo && query.message.photo.length > 0) {
    fileId = query.message.photo[query.message.photo.length - 1].file_id;
  } else if (query.message?.sticker) {
    fileId = query.message.sticker.file_id;
    isOriginalSticker = true;
  } else if (query.message?.document) {
    fileId = query.message.document.file_id;
  }

  if (!fileId) {
    await ctx.answerCallbackQuery({ text: "❌ Media not found in this message.", show_alert: true });
    return;
  }

  if (effect === "makesticker") {
    await ctx.answerCallbackQuery({ text: "Generating final sticker... ⏳" });
    try {
      const file = await ctx.api.getFile(fileId);
      const url = `https://api.telegram.org/file/bot${ctx.api.token}/${file.file_path}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch file");
      const inputBuffer = Buffer.from(await res.arrayBuffer());

      const stickerBuffer = await convertToStickerWebp(inputBuffer);
      await ctx.replyWithSticker(new InputFile(stickerBuffer, "edited_sticker.webp"), {
        reply_to_message_id: query.message?.reply_to_message?.message_id || query.message?.message_id
      });
      await ctx.api.deleteMessage(ctx.chat!.id, query.message!.message_id).catch(() => {});
    } catch (e: any) {
      await ctx.answerCallbackQuery({ text: "Error: " + e.message, show_alert: true });
    }
    return;
  }

  await ctx.answerCallbackQuery({ text: `Applying ${effect}... ⏳` });
  
  try {
    const file = await ctx.api.getFile(fileId);
    const url = `https://api.telegram.org/file/bot${ctx.api.token}/${file.file_path}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("Failed to fetch file");
    const inputBuffer = Buffer.from(await res.arrayBuffer());

    let resultBuffer: Buffer = inputBuffer;

    switch (effect) {
      case "rmbg":
        const bgResult = await removeBackground(inputBuffer, "u2netp");
        resultBuffer = bgResult.pngBuffer; 
        break;
      case "roundcorners": resultBuffer = await editor.applyRoundCorners(inputBuffer); break;
      case "circlecrop": resultBuffer = await editor.applyCircleCrop(inputBuffer); break;
      case "mirror": resultBuffer = await editor.applyMirror(inputBuffer); break;
      case "brighten": resultBuffer = await editor.applyBrighten(inputBuffer); break;
      case "darken": resultBuffer = await editor.applyDarken(inputBuffer); break;
      case "vibrant": resultBuffer = await editor.applyVibrant(inputBuffer); break;
      case "muted": resultBuffer = await editor.applyMuted(inputBuffer); break;
      case "highcontrast": resultBuffer = await editor.applyHighContrast(inputBuffer); break;
      case "tintred": resultBuffer = await editor.applyTint(inputBuffer, 255, 0, 0); break;
      case "grayscale": resultBuffer = await editor.applyGrayscale(inputBuffer); break;
      case "sepia": resultBuffer = await editor.applySepia(inputBuffer); break;
      case "invert": resultBuffer = await editor.applyInvert(inputBuffer); break;
      case "vintage": resultBuffer = await editor.applyVintage(inputBuffer); break;
      case "vignette": resultBuffer = await editor.applyVignette(inputBuffer); break;
      case "scanlines": resultBuffer = await editor.applyScanlines(inputBuffer); break;
      case "oilpainting": resultBuffer = await editor.applyOilPainting(inputBuffer); break;
      case "pencilsketch": resultBuffer = await editor.applyPencilSketch(inputBuffer); break;
      case "posterize": resultBuffer = await editor.applyPosterize(inputBuffer); break;
      case "comic": resultBuffer = await editor.applyComic(inputBuffer); break;
      case "neon": resultBuffer = await editor.applyGlow(inputBuffer, { r: 0, g: 255, b: 255 }); break;
      case "cyberpunk": resultBuffer = await editor.applyCyberpunk(inputBuffer); break;
      case "border": resultBuffer = await editor.applyGlow(inputBuffer, { r: 255, g: 0, b: 255 }); break;
      case "glitch": resultBuffer = await editor.applyGlitch(inputBuffer); break;
      case "dreamy": resultBuffer = await editor.applyDreamy(inputBuffer); break;
      case "thermal": resultBuffer = await editor.applyThermal(inputBuffer); break;
      case "blur": resultBuffer = await editor.applyBlur(inputBuffer); break;
      case "sharpen": resultBuffer = await editor.applySharpen(inputBuffer); break;
      case "pixelate": resultBuffer = await editor.applyPixelate(inputBuffer); break;
      case "emboss": resultBuffer = await editor.applyEmboss(inputBuffer); break;
      case "outline": resultBuffer = await editor.applyOutline(inputBuffer); break;
      default: break;
    }

    const isTransparentEffect = ["rmbg", "border", "neon", "roundcorners", "circlecrop", "outline", "scanlines", "cyberpunk"].includes(effect);
    const keyboard = buildEditKeyboard("main");
    let sentMsg;

    if (isOriginalSticker || isTransparentEffect) {
      const stickerBuffer = await convertToStickerWebp(resultBuffer);
      sentMsg = await ctx.replyWithSticker(new InputFile(stickerBuffer, `preview_${effect}.webp`), {
        reply_markup: keyboard,
        reply_to_message_id: query.message?.reply_to_message?.message_id || query.message?.message_id
      });
    } else {
      sentMsg = await ctx.replyWithPhoto(new InputFile(resultBuffer, `preview_${effect}.jpg`), {
        caption: "🎨 *Image Editor Studio*\nEffect applied! Keep stacking or click Make Sticker.",
        parse_mode: "Markdown",
        reply_markup: keyboard,
        reply_to_message_id: query.message?.reply_to_message?.message_id || query.message?.message_id
      });
    }

    if (sentMsg) {
      await ctx.api.deleteMessage(ctx.chat!.id, query.message!.message_id).catch(() => {});
    }

  } catch (error: any) {
    console.error("[Edit Command Error]:", error);
    await ctx.answerCallbackQuery({ text: `❌ Error: ${error.message || "Unknown error"}`, show_alert: true });
  }
}
