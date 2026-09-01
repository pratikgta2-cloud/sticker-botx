import { Context, InputFile } from "grammy";
import { convertToVideoSticker } from "../services/video-sticker.js";
import { replyEphemeral } from "../utils/ephemeral.js";

/**
 * Scrapes Tenor search page for animated GIFs, downloads the source GIF,
 * transcodes it dynamically using ffmpeg to a compliant WebM VP9 format,
 * and sends it as a white-label animated video sticker.
 * Shows a temporary loading message that is deleted once the sticker is delivered.
 */
export async function tnrHandler(ctx: Context) {
  const query = ctx.message?.text?.replace(/^\/tnr\s*/i, "").trim();
  const replyToId = ctx.message?.reply_to_message?.message_id;

  if (!query) {
    await replyEphemeral(
      ctx,
      `🐼🐻 ANIMATED STICKER\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `Usage: /tnr <search query>\n\n` +
      `Examples:\n` +
      `• /tnr dudu bubu sleep\n` +
      `• /tnr cat dance`,
      { reply_to_message_id: replyToId }
    );
    return;
  }

  let loadingMsg: any = null;

  try {
    // Send a temporary loading indicator
    loadingMsg = await ctx.reply("⏳");

    const url = `https://tenor.com/search/${encodeURIComponent(query)}`;
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
      }
    });

    if (!response.ok) {
      throw new Error(`Failed to load search page: ${response.statusText}`);
    }

    const html = await response.text();

    // Match all .gif links
    const gifRegex = /https:\/\/media\.tenor\.com\/[a-zA-Z0-9_\-\/]+\.gif/g;
    const gifMatches = html.match(gifRegex) || [];
    const uniqueGifs = Array.from(new Set(gifMatches));

    if (uniqueGifs.length === 0) {
      throw new Error("No GIFs found");
    }

    // Pick randomly from top results (up to 6)
    const topCount = Math.min(uniqueGifs.length, 6);
    const randomIndex = Math.floor(Math.random() * topCount);
    const selectedGifUrl = uniqueGifs[randomIndex];

    // Download the source GIF
    const gifRes = await fetch(selectedGifUrl);
    if (!gifRes.ok) {
      throw new Error("GIF download failed");
    }
    const gifBuffer = Buffer.from(await gifRes.arrayBuffer());

    // Convert GIF to WebM VP9 video sticker with transparent background support
    const webmBuffer = await convertToVideoSticker(gifBuffer);

    // Send as a raw video sticker (fully white-label, no pack association)
    await ctx.replyWithSticker(new InputFile(webmBuffer, "sticker.webm"), {
      reply_to_message_id: replyToId,
    });
  } catch (err: any) {
    console.error("[TnrHandler] Error:", err.message);
  } finally {
    // Clean up/delete the loading message
    if (loadingMsg && ctx.chat?.id) {
      try {
        await ctx.api.deleteMessage(ctx.chat.id, loadingMsg.message_id);
      } catch (delErr) {
        console.error("[TnrHandler] Failed to delete loading message:", delErr);
      }
    }
  }
}
