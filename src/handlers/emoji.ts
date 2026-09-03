import { Context, InputFile } from "grammy";
import { renderEmojiStudio } from "../services/emoji-studio.js";
import { replyEphemeral } from "../utils/ephemeral.js";

const EMOJI_HELP_TEXT = `🎭 <b>EMOJI STICKER STUDIO</b> 🌟
━━━━━━━━━━━━━━━━━━━━━━━━━━━
Kuch bhi emoji likho, instant clean transparent sticker ban jayega!

<b>🔥 Easy Usage:</b>
• <b>Single Emoji (HD Sticker):</b>
  👉 <code>/emoji 🔥</code>
  👉 <code>/emoji 🤡</code>
  👉 <code>/emoji 👑</code>

• <b>Emoji Kitchen (2 Emojis Mashup):</b>
  👉 <code>/emoji 🤡🔥</code>
  👉 <code>/emoji 🐱🚀</code>
  👉 <code>/emoji 🐶🍕</code>

• <b>3D & AI Mascot:</b>
  👉 <code>/emoji baby dragon</code>
  👉 <code>/emoji cat -style anime</code>
  👉 <code>/emoji skull -style neon</code>

• <b>Emoji + Text Overlay:</b>
  👉 <code>/emoji 🤡 Oye Bhai</code>`;

export async function emojiHandler(ctx: Context) {
  let text = ctx.message?.text?.replace(/^\/emoji(?:@\w+)?\s*/, "").trim() || "";
  const replyToId = ctx.message?.reply_to_message?.message_id;

  // If command was sent empty in reply to a message, use replied text or sticker emoji
  if (!text && ctx.message?.reply_to_message) {
    const reply = ctx.message.reply_to_message;
    if (reply.text) {
      text = reply.text.trim();
    } else if (reply.sticker?.emoji) {
      text = reply.sticker.emoji;
    }
  }

  if (!text) {
    await replyEphemeral(ctx, EMOJI_HELP_TEXT, {
      parse_mode: "HTML",
      reply_to_message_id: replyToId,
    });
    return;
  }

  const statusMsg = await ctx.reply("✨ <b>Sticker ban raha hai...</b>", {
    parse_mode: "HTML",
    reply_to_message_id: replyToId,
  });

  try {
    const result = await renderEmojiStudio(text);

    // Send the generated sticker directly with ZERO menus or buttons!
    await ctx.replyWithSticker(
      new InputFile(result.buffer, "sticker.webp"),
      { reply_to_message_id: replyToId }
    );

    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});
  } catch (err: any) {
    console.error("[EmojiStudio] Error:", err?.message || err);
    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});
    await ctx.reply("❌ Sticker nahi ban paya! Valid emoji try karein (jaise: <code>/emoji 🔥</code> ya <code>/emoji 🤡🔥</code>).", {
      parse_mode: "HTML",
      reply_to_message_id: replyToId,
    });
  }
}

export async function emojiCallbackHandler(ctx: Context) {
  // Legacy callback handler for any older messages with buttons
  await ctx.answerCallbackQuery({ text: "Use /emoji directly for stickers!" }).catch(() => {});
}
