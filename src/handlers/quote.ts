import { Context, InputFile } from "grammy";
import type { Message } from "grammy/types";
import { generateQuoteCard } from "../services/quote-card.js";
import { BOT_TOKEN } from "../config.js";
import { sql } from "../db/index.js";
import { getLangForContext } from "../utils/i18n.js";
import { replyEphemeral } from "../utils/ephemeral.js";

// ═══════════════════════════════════════
//  /quote — Elegant Quote Sticker
// ═══════════════════════════════════════

export async function quoteHandler(ctx: Context) {
  let text = "";
  let author = "";
  const msg = ctx.message;
  const replyToId = msg?.reply_to_message?.message_id;
  const lang = await getLangForContext(ctx);

  if (msg?.reply_to_message) {
    text = msg.reply_to_message.text || msg.reply_to_message.caption || "";
    const sender = msg.reply_to_message.from;
    author = sender ? `${sender.first_name} ${sender.last_name || ""}`.trim() : "Anonymous";
    const cmdText = msg.text?.replace(/^\/(?:quote|qote|qoute)(?:@\w+)?\s*/, "").trim();
    if (cmdText) author = cmdText;
  } else {
    const cmdText = msg?.text?.replace(/^\/(?:quote|qote|qoute)(?:@\w+)?\s*/, "").trim() || "";
    if (cmdText.includes("|")) {
      const parts = cmdText.split("|").map((p) => p.trim());
      text = parts[0];
      author = parts[1] || "Anonymous";
    } else {
      text = cmdText;
      author = ctx.from ? `${ctx.from.first_name} ${ctx.from.last_name || ""}`.trim() : "Anonymous";
    }
  }

  if (!text) {
    await replyEphemeral(
      ctx,
      `💬 QUOTE STICKER\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `Usage:\n` +
      `• /quote <your text>\n` +
      `• /quote <your text> | <author>\n` +
      `• Reply to a message with /quote`,
      { reply_to_message_id: replyToId }
    );
    return;
  }

  const statusMsg = await ctx.reply(lang === "en" ? "💬 Generating quote card..." : "💬 Quote sticker ban raha hai...");

  try {
    const stickerBuffer = await generateQuoteCard(text, author);

    await ctx.replyWithSticker(new InputFile(stickerBuffer, "sticker.webp"), {
      reply_to_message_id: replyToId,
    });

    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
  } catch (err) {
    console.error("[QuoteCard] Error:", err);
    try {
      await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
    } catch (e) {}
    // Never fail silently — the user was watching a status message disappear.
    await ctx.reply(
      lang === "en" ? "❌ Failed to create quote card! Try again." : "❌ Quote sticker nahi ban paya! Dobara try karo.",
      {
        reply_to_message_id: replyToId,
      }
    ).catch(() => {});
  }
}
