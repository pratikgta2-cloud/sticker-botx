import { Context, InputFile } from "grammy";
import { convertToVideoSticker } from "../services/video-sticker.js";
import { getLangForContext } from "../utils/i18n.js";
import { replyEphemeral } from "../utils/ephemeral.js";

export async function gifHandler(ctx: Context) {
  const query = ctx.message?.text?.replace(/^\/gif\s*/i, "").trim();
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const lang = await getLangForContext(ctx);

  if (!query) {
    await replyEphemeral(
      ctx,
      `🎬 ANIMATED GIF STICKER 🐾\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `Usage: /gif <search term / prompt>\n\n` +
      `Examples:\n` +
      `• /gif cat dance\n` +
      `• /gif anime hype\n` +
      `• /gif rage reaction`,
      { reply_to_message_id: replyToId }
    );
    return;
  }

  const statusMsg = await ctx.reply(
    lang === "en" ? "🎬 Generating animated GIF sticker..." : "🎬 Animated GIF sticker ban raha hai...",
    {
      reply_to_message_id: replyToId,
    }
  );

  try {
    const tenorUrl = `https://tenor.com/search/${encodeURIComponent(query)}`;
    const response = await fetch(tenorUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
      }
    });

    if (!response.ok) {
      throw new Error(`Failed to search GIFs: ${response.statusText}`);
    }

    const html = await response.text();
    const gifRegex = /https:\/\/media\.tenor\.com\/[a-zA-Z0-9_\-\/]+\.gif/g;
    const matches = Array.from(new Set(html.match(gifRegex) || []));

    if (matches.length === 0) {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        lang === "en" ? "❌ No GIFs found for this search term!" : "❌ Koi GIF nahi mila is query ke liye!"
      );
      return;
    }

    const selectedGifUrl = matches[Math.floor(Math.random() * Math.min(matches.length, 5))];
    const gifRes = await fetch(selectedGifUrl);
    if (!gifRes.ok) throw new Error("GIF download failed");

    const gifBuffer = Buffer.from(await gifRes.arrayBuffer());
    const webmBuffer = await convertToVideoSticker(gifBuffer);

    await ctx.replyWithSticker(new InputFile(webmBuffer, "animated.webm"), {
      reply_to_message_id: replyToId,
    });
    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
  } catch (err: any) {
    console.error("[GIF] Error:", err.message);
    try {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        lang === "en"
          ? "❌ Failed to generate animated sticker! Please try again."
          : "❌ Animated sticker generate nahi ho paya! Dobara try karo."
      );
    } catch {}
  }
}
