import { Context, InputFile } from "grammy";
import { generateHandwritingImage } from "../services/handwriting.js";
import { afterWriteKeyboard } from "../utils/keyboard.js";
import { getLangForContext } from "../utils/i18n.js";
import { replyEphemeral } from "../utils/ephemeral.js";

const lastWriteTexts = new Map<number, string>();
const MAX_TEXT_LENGTH = 500;

export async function handwritingHandler(ctx: Context) {
  const text = ctx.message?.text?.replace(/^\/write\s*/, "").trim();
  const replyToId = ctx.message?.reply_to_message?.message_id;
  const lang = await getLangForContext(ctx);

  if (!text) {
    if (lang === "en") {
      await replyEphemeral(
        ctx,
        "✍️ **WRITE** — Handwritten on notebook paper!\n" +
        "━━━━━━━━━━━━━━━━━━━━━\n\n" +
        "Usage: `/write <text>`\n\n" +
        "Examples:\n" +
        "• `/write Hello, how are you?`\n" +
        "• `/write Today was a wonderful day...`\n\n" +
        "✏️ Realistic ink variations & notebook paper styles!",
        { parse_mode: "Markdown", reply_to_message_id: replyToId }
      );
    } else {
      await replyEphemeral(
        ctx,
        "✍️ **WRITE** — Notebook pe likho!\n" +
        "━━━━━━━━━━━━━━━━━━━━━\n\n" +
        "Usage: `/write <text>`\n\n" +
        "Examples:\n" +
        "• `/write Hello, kaise ho?`\n" +
        "• `/write Aaj bahut acha din tha...`\n\n" +
        "✏️ Realistic writing with ink variation & notebook paper!",
        { parse_mode: "Markdown", reply_to_message_id: replyToId }
      );
    }
    return;
  }

  if (text.length > MAX_TEXT_LENGTH) {
    await ctx.reply(
      lang === "en"
        ? `❌ Text is too long! (${text.length}/${MAX_TEXT_LENGTH} chars max)`
        : `❌ Text bahut lamba hai! (${text.length}/${MAX_TEXT_LENGTH} chars max)`,
      { reply_to_message_id: replyToId }
    );
    return;
  }

  lastWriteTexts.set(ctx.from!.id, text);

  const statusMsg = await ctx.reply(
    lang === "en" ? "✍️ Generating handwriting..." : "✍️ Writing bana raha hai..."
  );

  try {
    const buffer = await generateHandwritingImage(text);
    await ctx.replyWithPhoto(new InputFile(buffer, "writing.png"), {
      reply_markup: afterWriteKeyboard(),
      reply_to_message_id: replyToId,
    });
    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
  } catch (err) {
    console.error("[Write] Error:", err);
    try {
      await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
    } catch {}
    await ctx.reply(
      lang === "en"
        ? "❌ Failed to generate handwriting! Try again in a moment."
        : "❌ Writing nahi ban paya! Thodi der baad try karo.",
      { reply_to_message_id: replyToId }
    );
  }
}

export async function writeRegenerate(ctx: Context) {
  const userId = ctx.from?.id;
  const lang = await getLangForContext(ctx);
  if (!userId || !lastWriteTexts.has(userId)) {
    await ctx.answerCallbackQuery({
      text: lang === "en" ? "Send text with /write first!" : "Pehle /write se text bhejo!",
      show_alert: true,
    });
    return;
  }

  const text = lastWriteTexts.get(userId)!;
  await ctx.answerCallbackQuery();

  try {
    const buffer = await generateHandwritingImage(text);
    await ctx.replyWithPhoto(new InputFile(buffer, "writing.png"), {
      reply_markup: afterWriteKeyboard(),
    });
  } catch (err) {
    console.error("[Write] Regenerate error:", err);
    await ctx.reply(lang === "en" ? "❌ Failed to regenerate!" : "❌ Regenerate nahi ho paya!");
  }
}

export async function writeNewInk(ctx: Context) {
  const userId = ctx.from?.id;
  const lang = await getLangForContext(ctx);
  if (!userId || !lastWriteTexts.has(userId)) {
    await ctx.answerCallbackQuery({
      text: lang === "en" ? "Send text with /write first!" : "Pehle /write se text bhejo!",
      show_alert: true,
    });
    return;
  }

  const text = lastWriteTexts.get(userId)!;
  await ctx.answerCallbackQuery();

  try {
    const buffer = await generateHandwritingImage(text);
    await ctx.replyWithPhoto(new InputFile(buffer, "writing.png"), {
      reply_markup: afterWriteKeyboard(),
    });
  } catch (err) {
    console.error("[Write] NewInk error:", err);
    await ctx.reply(lang === "en" ? "❌ Failed to create new ink!" : "❌ Naya ink nahi ban paya!");
  }
}
