import { Context, InputFile } from "grammy";
import { upsertUser, setLastImage, setLastEnhancedPrompt, saveGeneration } from "../db/index.js";
import { generateImage, downloadImage, checkImageNSFW } from "../services/image-gen.js";
import { enhancePrompt } from "../services/prompt-enhancer.js";
import { setCachedImage } from "../services/image-cache.js";
import { afterGenKeyboard } from "../utils/keyboard.js";
import { getLangForContext } from "../utils/i18n.js";
import { replyEphemeral } from "../utils/ephemeral.js";

export async function genHandler(ctx: Context) {
  const user = ctx.from!;
  const prompt = ctx.message?.text?.replace(/^\/gen\s*/, "").trim();
  const replyToId = ctx.message?.reply_to_message?.message_id;
  const lang = await getLangForContext(ctx);

  if (!prompt) {
    await replyEphemeral(
      ctx,
      `🎨 IMAGE GENERATION\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `Usage: /gen <prompt>\n\n` +
      `Examples:\n` +
      `• /gen a red sports car\n` +
      `• /gen cyberpunk city\n` +
      `• /gen neon aesthetic cat\n` +
      `• /gen anime warrior with glowing sword`,
      { reply_to_message_id: replyToId }
    );
    return;
  }

  const NSFW_REGEX = /\b(porn|nude|naked|sex|boobs|tits|vagina|penis|dick|pussy|nsfw|gore|blowjob|fuck|hentai|slut|whore|nangi|gandi|randi|chut|lund|gaand|gand|chudai|chod|bhosd|madarchod|behenchod|sax|chuchi)\b/i;
  if (NSFW_REGEX.test(prompt)) {
    await ctx.reply(
      lang === "en" 
        ? "❌ NSFW or inappropriate prompts are not allowed." 
        : "❌ NSFW ya inappropriate prompts allowed nahi hain.",
      { reply_to_message_id: replyToId }
    );
    return;
  }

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

  const msg = await ctx.reply(lang === "en" ? "⚡ Generating image..." : "⚡ Image generate ho raha hai...");

  try {
    const { enhancedPrompt, disablePollinationsEnhance, mode } = await enhancePrompt(prompt);
    const imageUrl = generateImage(enhancedPrompt, disablePollinationsEnhance);

    // Parallel multi-model image fetch (< 1s)
    const buffer = await downloadImage(imageUrl, enhancedPrompt, disablePollinationsEnhance);
    
    // Check if generated image is NSFW
    const isNSFW = await checkImageNSFW(buffer);
    if (isNSFW) {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        msg.message_id,
        lang === "en" 
          ? "⚠️ The generated image was flagged as inappropriate and has been blocked." 
          : "⚠️ Generate hui image inappropriate thi isliye block kar di gayi hai."
      );
      return;
    }

    setCachedImage(user.id, buffer);

    const modeLabel = mode === "preserve" ? "✍️ Preserved" : "🎨 Enhanced";

    // Send photo and clean up status message concurrently
    await Promise.all([
      ctx.replyWithPhoto(new InputFile(buffer), {
        caption: `📝 Prompt: ${prompt}\n${modeLabel}`,
        reply_markup: afterGenKeyboard(),
        reply_to_message_id: replyToId,
      }),
      ctx.api.deleteMessage(ctx.chat!.id, msg.message_id).catch(() => {}),
    ]);

    // Database updates in background
    Promise.all([
      setLastImage(user.id, imageUrl).catch((e) => console.error("setLastImage failed:", e)),
      setLastEnhancedPrompt(user.id, enhancedPrompt).catch((e) => console.error("setLastEnhancedPrompt failed:", e)),
      saveGeneration(dbUser.id, ctx.chat!.id, prompt, imageUrl).catch((e) => console.error("saveGeneration failed:", e)),
    ]).catch(() => {});
  } catch (err) {
    console.error("Image gen error:", err);
    await ctx.api.editMessageText(
      ctx.chat!.id,
      msg.message_id,
      lang === "en" ? "❌ Failed to generate image! Please try again." : "❌ Image generate nahi ho paya! Dubara try karo."
    ).catch(() => ctx.reply(lang === "en" ? "❌ Failed to generate image!" : "❌ Image generate nahi ho paya!"));
  }
}
