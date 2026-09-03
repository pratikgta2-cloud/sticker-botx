import { Context, InlineKeyboard, InputFile } from "grammy";
import { renderEmojiStudio, EmojiStudioResult, EmojiStyle, splitEmojis } from "../services/emoji-studio.js";
import { addMemeStickerToPack } from "./kang.js";
import { replyEphemeral } from "../utils/ephemeral.js";

interface EmojiSession {
  userId: number;
  chatId: number;
  stickerMsgId: number;
  controlMsgId?: number;
  buffer: Buffer;
  query: string;
  emojis: string[];
  currentStyle: EmojiStyle;
}

const activeSessions = new Map<number, EmojiSession>();

const EMOJI_HELP_TEXT = `🎭 <b>ULTRA EMOJI STUDIO 2.0</b> 🌟
━━━━━━━━━━━━━━━━━━━━━━━━━━━
Kuch bhi emoji ya text likho, instant custom sticker ban jayega!

<b>🔥 Super Modes:</b>
• <b>Emoji Kitchen:</b> 2 emojis combine karo!
  👉 <code>/emoji 🤡🔥</code>
  👉 <code>/emoji 🐱🚀</code>
  👉 <code>/emoji 🐶🍕</code>

• <b>Official Brand HD:</b> Apple iOS, Google Noto, Twitter
  👉 <code>/emoji 🤡 -apple</code>
  👉 <code>/emoji 👑 -google</code>

• <b>3D Generative AI Mascot:</b>
  👉 <code>/emoji baby dragon</code>
  👉 <code>/emoji cat -style anime</code>
  👉 <code>/emoji skull -style neon</code>
  👉 <code>/emoji car -style gold</code>
  👉 <code>/emoji mario -style pixel</code>

• <b>Emoji + Text Overlay:</b>
  👉 <code>/emoji 🤡 Bhai ye kya dekh liya</code>

<i>✨ Saath mein live interactive buttons milenge style switch aur 1-tap pack add ke liye!</i>`;

function makeEmojiKeyboard(sessionKey: number, currentStyle: EmojiStyle, emojis: string[]): InlineKeyboard {
  const kb = new InlineKeyboard();

  if (emojis.length >= 1) {
    const isKitchen = currentStyle === "kitchen";
    const isApple = currentStyle === "apple";
    kb.text(`🧪 Kitchen ${isKitchen ? "✅" : ""}`, `emojw:kitchen:${sessionKey}`)
      .text(`🍎 Apple iOS ${isApple ? "✅" : ""}`, `emojw:brand:apple:${sessionKey}`)
      .row();
  }

  const is3d = currentStyle === "3d" || currentStyle === "claymation";
  const isNeon = currentStyle === "neon" || currentStyle === "cyberpunk";
  const isAnime = currentStyle === "anime";
  kb.text(`🤖 3D ${is3d ? "✅" : ""}`, `emojw:style:3d:${sessionKey}`)
    .text(`✨ Neon ${isNeon ? "✅" : ""}`, `emojw:style:neon:${sessionKey}`)
    .text(`🎌 Anime ${isAnime ? "✅" : ""}`, `emojw:style:anime:${sessionKey}`)
    .row();

  const isGold = currentStyle === "gold";
  const isPixel = currentStyle === "pixel";
  kb.text(`👑 Gold ${isGold ? "✅" : ""}`, `emojw:style:gold:${sessionKey}`)
    .text(`🧱 Pixel ${isPixel ? "✅" : ""}`, `emojw:style:pixel:${sessionKey}`)
    .text(`🎲 Re-roll`, `emojw:reroll:${sessionKey}`)
    .row();

  kb.text(`➕ Add to Sticker Pack`, `emojw:kang:${sessionKey}`);

  return kb;
}

function makeEmojiControlText(result: EmojiStudioResult): string {
  const emojiStr = result.emojis.length > 0 ? result.emojis.join(" ") : "✨";
  return (
    `🎨 <b>Emoji Studio 2.0</b> • <i>${result.sourceLabel}</i>\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
    `🏷️ <b>Query:</b> <code>${result.rawQuery}</code> ${emojiStr}\n` +
    `✨ <b>Active Mode:</b> <code>${result.style.toUpperCase()}</code>\n\n` +
    `<i>Tap any button below to switch style, mashup, or add to your pack:</i>`
  );
}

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

  const statusMsg = await ctx.reply("✨ <b>Emoji Studio ban raha hai...</b>", {
    parse_mode: "HTML",
    reply_to_message_id: replyToId,
  });

  try {
    const result = await renderEmojiStudio(text);

    // Send the generated sticker
    const sentSticker = await ctx.replyWithSticker(
      new InputFile(result.buffer, "sticker.webp"),
      { reply_to_message_id: replyToId }
    );

    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});

    // Create interactive session
    const userId = ctx.from?.id || ctx.chat!.id;
    const sessionKey = userId;

    const controlMsg = await ctx.reply(makeEmojiControlText(result), {
      parse_mode: "HTML",
      reply_markup: makeEmojiKeyboard(sessionKey, result.style, result.emojis),
    });

    activeSessions.set(sessionKey, {
      userId,
      chatId: ctx.chat!.id,
      stickerMsgId: sentSticker.message_id,
      controlMsgId: controlMsg.message_id,
      buffer: result.buffer,
      query: text,
      emojis: result.emojis,
      currentStyle: result.style,
    });
  } catch (err: any) {
    console.error("[EmojiStudio] Error:", err?.message || err);
    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});
    await ctx.reply("❌ Sticker nahi ban paya! Dobara try karein.", {
      reply_to_message_id: replyToId,
    });
  }
}

export async function emojiCallbackHandler(ctx: Context) {
  const cb = ctx.callbackQuery;
  if (!cb?.data) return;
  const parts = cb.data.split(":");
  const action = parts[1];
  const sessionKey = parseInt(parts[2] || "0", 10);
  const userId = ctx.from?.id;

  if (!sessionKey || !userId) {
    await ctx.answerCallbackQuery({ text: "⚠️ Session not found!" }).catch(() => {});
    return;
  }

  let session = activeSessions.get(sessionKey);
  if (!session) {
    await ctx.answerCallbackQuery({ text: "⚠️ Session expired! /emoji dobara chalayein." }).catch(() => {});
    return;
  }

  try {
    if (action === "kang") {
      await ctx.answerCallbackQuery({ text: "➕ Sticker pack me add ho raha hai..." });
      const emojiChar = session.emojis[0] || "✨";
      const kangRes = await addMemeStickerToPack(ctx, userId, session.buffer, false, emojiChar);
      if (kangRes.ok) {
        await ctx.reply(
          `✅ <b>Emoji Sticker Added to Your Pack!</b>\n\n` +
          `📦 <b>Pack:</b> <a href="${kangRes.packUrl}">${kangRes.packName}</a>\n` +
          `🔢 <b>Total Stickers:</b> ${kangRes.count}`,
          { parse_mode: "HTML" }
        );
      } else {
        await ctx.reply(`❌ Pack me add nahi ho paya: ${kangRes.error || "Unknown error"}`);
      }
      return;
    }

    let nextQuery = session.query;

    if (action === "kitchen") {
      await ctx.answerCallbackQuery({ text: "🧪 Mixing in Emoji Kitchen..." });
      if (session.emojis.length >= 2) {
        nextQuery = `${session.emojis[0]} ${session.emojis[1]} -kitchen`;
      } else if (session.emojis.length === 1) {
        nextQuery = `${session.emojis[0]} 🔥 -kitchen`;
      } else {
        nextQuery = `🤡 🔥 -kitchen`;
      }
    } else if (action === "brand") {
      const brand = parts[2] as "apple" | "google" | "twitter";
      const sKey = parseInt(parts[3] || "0", 10);
      session = activeSessions.get(sKey) || session;
      await ctx.answerCallbackQuery({ text: `🍎 Loading ${brand.toUpperCase()} HD...` });
      const emojiChar = session.emojis[0] || "🤡";
      nextQuery = `${emojiChar} -${brand}`;
    } else if (action === "style") {
      const styleName = parts[2] as EmojiStyle;
      const sKey = parseInt(parts[3] || "0", 10);
      session = activeSessions.get(sKey) || session;
      await ctx.answerCallbackQuery({ text: `🎨 Rendering ${styleName.toUpperCase()} style...` });
      const baseConcept = session.emojis.length > 0 ? session.emojis.join(" ") : session.query.replace(/-style\s+\w+|-apple|-google|-twitter|-kitchen|-neon|-3d|-anime|-gold|-pixel/g, "").trim();
      nextQuery = `${baseConcept} -style ${styleName}`;
    } else if (action === "reroll") {
      await ctx.answerCallbackQuery({ text: "🎲 Re-rolling with fresh seed..." });
      nextQuery = `${session.query} -seed ${Math.floor(Math.random() * 100000)}`;
    }

    const updatedResult = await renderEmojiStudio(nextQuery);

    // Send new sticker
    const newSticker = await ctx.api.sendSticker(
      session.chatId,
      new InputFile(updatedResult.buffer, "sticker.webp")
    );

    // Delete old sticker to maintain clean chat
    if (session.stickerMsgId) {
      await ctx.api.deleteMessage(session.chatId, session.stickerMsgId).catch(() => {});
    }

    session.stickerMsgId = newSticker.message_id;
    session.buffer = updatedResult.buffer;
    session.currentStyle = updatedResult.style;
    if (updatedResult.emojis.length > 0) session.emojis = updatedResult.emojis;

    // Update control panel message
    await ctx.editMessageText(makeEmojiControlText(updatedResult), {
      parse_mode: "HTML",
      reply_markup: makeEmojiKeyboard(sessionKey, updatedResult.style, session.emojis),
    });
  } catch (err: any) {
    console.error("[EmojiCallback] Error:", err?.message || err);
    await ctx.answerCallbackQuery({ text: "❌ Error updating emoji sticker!" }).catch(() => {});
  }
}
