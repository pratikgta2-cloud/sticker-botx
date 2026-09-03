import { Context, InputFile } from "grammy";
import { renderEmojiStudio } from "../services/emoji-studio.js";
import { replyEphemeral } from "../utils/ephemeral.js";

const EMOJI_HELP_TEXT = `👑 <b>GOD-MODE 3D EMOJI STUDIO</b> 🌟
━━━━━━━━━━━━━━━━━━━━━━━━━━━
Direct transparent 3D stickers — No flat keyboard emojis, pure 3D!

<b>🔥 Easy Usage:</b>
• <b>3D Emoji Sticker:</b>
  👉 <code>/emoji 🔥</code>
  👉 <code>/emoji 🤡</code>
  👉 <code>/emoji 👑</code>

• <b>3D Multi-Emoji Fusion:</b>
  👉 <code>/emoji 🤡🔥</code>
  👉 <code>/emoji 🐱🚀</code>
  👉 <code>/emoji 👑🦁⚡</code>

• <b>God-Mode & AI 3D Mascot:</b>
  👉 <code>/emoji baby dragon</code>
  👉 <code>/emoji cyber samurai -style godmode</code>
  👉 <code>/emoji 🤡🔥 -ai</code>

• <b>3D Emoji + Custom Text:</b>
  👉 <code>/emoji 🤡 Oye Bhai</code>
  👉 <code>/emoji 🔥 System Hang</code>

• <b>Styles:</b> <code>-style godmode</code> | <code>-style pixar</code> | <code>-style glass</code> | <code>-style neon</code> | <code>-style anime</code> | <code>-style gold</code>`;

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

  // Send instant non-blocking chat action indicator
  ctx.replyWithChatAction("choose_sticker").catch(() => {});

  try {
    const result = await renderEmojiStudio(text);

    // Send the generated sticker directly with ZERO menus or buttons!
    await ctx.replyWithSticker(
      new InputFile(result.buffer, "sticker.webp"),
      { reply_to_message_id: replyToId }
    );
  } catch (err: any) {
    console.error("[EmojiStudio] Error:", err?.message || err);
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
