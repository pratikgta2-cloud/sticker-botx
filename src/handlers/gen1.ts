import { Context, InputFile } from "grammy";
import { upsertUser } from "../db/index.js";
import { downloadImage } from "../services/image-gen.js";
import { imageToSticker } from "../services/sticker.js";
import { getCachedImage } from "../services/image-cache.js";
import { afterStickerKeyboard } from "../utils/keyboard.js";
import { getLangForContext } from "../utils/i18n.js";

export async function gen1Handler(ctx: Context) {
  const user = ctx.from!;
  const replyToId = ctx.message?.reply_to_message?.message_id;
  const lang = await getLangForContext(ctx);

  const dbUser = await upsertUser(user.id, user.username, user.first_name);
  if (dbUser.is_active === false) {
    await ctx.reply(
      lang === "en"
        ? "❌ Bot is disabled for you. Use /start to enable!"
        : "❌ Bot is disabled for you. /start se enable karo!",
      {
        reply_to_message_id: replyToId,
      }
    );
    return;
  }

  if (!dbUser.last_image_url) {
    await ctx.reply(
      lang === "en"
        ? `🖼️ No recent image found!\n\nGenerate an image first with /gen <prompt>.`
        : `🖼️ Koi image nahi mili!\n\nPehle /gen <prompt> se image generate karo.`,
      { reply_to_message_id: replyToId }
    );
    return;
  }

  const msg = await ctx.reply(lang === "en" ? "🖼️ Creating sticker..." : "🖼️ Sticker ban raha hai...");

  try {
    // Try cached image first (instant), then fallback to download
    let imageBuffer = getCachedImage(user.id);

    if (!imageBuffer) {
      try {
        imageBuffer = await downloadImage(dbUser.last_image_url);
      } catch {
        await ctx.api.deleteMessage(ctx.chat!.id, msg.message_id).catch(() => {});
        await ctx.reply(
          lang === "en"
            ? "❌ Failed to download image! Pollinations service might be busy, please generate a new image with /gen."
            : "❌ Image download nahi ho paya! Pollinations service down ho sakti hai, dubara /gen se image banao.",
          {
            reply_to_message_id: replyToId,
          }
        );
        return;
      }
    }

    const stickerBuffer = await imageToSticker(imageBuffer);

    await ctx.replyWithSticker(new InputFile(stickerBuffer, "sticker.webp"), {
      reply_to_message_id: replyToId,
    });

    await ctx.reply(lang === "en" ? "✅ Sticker Ready!" : "✅ Sticker Ready!", {
      reply_markup: afterStickerKeyboard(),
      reply_to_message_id: replyToId,
    });

    await ctx.api.deleteMessage(ctx.chat!.id, msg.message_id);
  } catch (err) {
    console.error("Sticker conversion error:", err);
    await ctx.api.deleteMessage(ctx.chat!.id, msg.message_id).catch(() => {});
    await ctx.reply(
      lang === "en"
        ? "❌ Failed to make sticker! Generate an image first with /gen, or try again."
        : "❌ Sticker nahi ban paya! Pehle /gen se image generate karo, ya dubara try karo.",
      {
        reply_to_message_id: replyToId,
      }
    );
  }
}
