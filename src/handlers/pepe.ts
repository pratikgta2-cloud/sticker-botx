import { Context, InputFile, InlineKeyboard } from "grammy";
import { generatePepeResponse } from "../services/pepe.js";
import { generateImage, downloadImage } from "../services/image-gen.js";
import { getChatHistoryAsync } from "../services/chat-history.js";
import { assembleContext } from "../services/context-builder.js";
import { runMemoryExtraction } from "../services/memory-engine.js";
import { getLangForContext } from "../utils/i18n.js";
import { isOwner } from "../config.js";

function afterPepeKeyboard() {
  return new InlineKeyboard().text("🏠 Menu", "menu:back");
}

function formatMentions(text: string): string {
  // Step 1: Protect existing HTML tags by temporarily replacing them
  const tagPlaceholders: string[] = [];
  let protectedText = text.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>/g, (match) => {
    const idx = tagPlaceholders.length;
    tagPlaceholders.push(match);
    return `__HTMLTAG_${idx}__`;
  });

  // Step 2: Escape remaining < > and &
  protectedText = protectedText
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  // Step 3: Convert Name (ID: 123) patterns to clickable mentions
  protectedText = protectedText.replace(
    /([^\n()]+)\s*\(ID:\s*(\d+)\)/g,
    (match, name, id) => {
      const safeName = name.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      return `<a href="tg://user?id=${id}">${safeName.trim()}</a>`;
    }
  );

  // Step 4: Restore HTML tags
  protectedText = protectedText.replace(/__HTMLTAG_(\d+)__/g, (_, idx) => {
    return tagPlaceholders[parseInt(idx)];
  });

  return protectedText;
}

export async function pepeHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id;
  const lang = await getLangForContext(ctx);
  const isEn = lang === "en";

  if (!ctx.chat || ctx.chat.type === "private") {
    await ctx.reply(
      isEn ? "🐱 This command only works in group chats! 🐾" : "🐱 Ye command sirf groups mein kaam karta hai! 🐾",
      {
        reply_to_message_id: replyToId,
      }
    );
    return;
  }

  // Owner is off-limits: his messages never reach the squad review
  const history = (await getChatHistoryAsync(ctx.chat.id, 150)).filter((m) => !isOwner(m.userId));

  const msg = await ctx.reply(isEn ? "🐱 Paw Paw is analyzing the squad... 🐾" : "🐱 Paw Paw aa raha hai... squad review karne... 🐾", {
    reply_to_message_id: replyToId,
  });

  try {
    await ctx.api.editMessageText(ctx.chat.id, msg.message_id, isEn ? "🐱 Reading chat & preparing review... 🐾" : "🐱 Paw Paw chat padh raha hai... roast ki taiyari... 🐾");

    let chatMessages = history.map((h) => ({
      name: h.name,
      text: h.text,
      userId: h.userId,
      username: h.username,
    }));

    if (chatMessages.length === 0) {
      const senderName = ctx.from?.first_name || ctx.from?.username || "Group Member";
      const chatTitle = ctx.chat.title || "Group";
      chatMessages = [
        {
          name: senderName,
          text: `Paw Paw squad review request for group ${chatTitle}`,
          userId: ctx.from?.id || 0,
          username: ctx.from?.username,
        },
      ];
    }


    // Learned group memories (inside jokes, slang) sharpen the squad review
    const { systemPrompt: contextBlock } = await assembleContext(ctx.chat.id, undefined, "");
    const result = await generatePepeResponse(chatMessages, contextBlock, lang);

    const textRoast = formatMentions(result.squadReview);
    const imagePrompt = result.imagePrompt;

    if (imagePrompt) {
      try {
        await ctx.api.editMessageText(ctx.chat.id, msg.message_id, isEn ? "🖼️ Generating caricature image..." : "🖼️ Image bana raha hai...");
        const imageUrl = generateImage(imagePrompt);
        const buffer = await downloadImage(imageUrl);

        await ctx.replyWithPhoto(new InputFile(buffer), {
          caption: textRoast,
          parse_mode: "HTML",
          reply_markup: afterPepeKeyboard(),
          reply_to_message_id: replyToId,
        }).catch(async () => {
          const plainRoast = textRoast.replace(/<[^>]+>/g, "");
          await ctx.replyWithPhoto(new InputFile(buffer), {
            caption: plainRoast,
            reply_markup: afterPepeKeyboard(),
            reply_to_message_id: replyToId,
          });
        });
      } catch (imgErr) {
        console.error("[Pepe] Image generation failed:", imgErr);
        await ctx.reply(textRoast, {
          parse_mode: "HTML",
          reply_markup: afterPepeKeyboard(),
          reply_to_message_id: replyToId,
        }).catch(async () => {
          const plainRoast = textRoast.replace(/<[^>]+>/g, "");
          await ctx.reply(plainRoast, {
            reply_markup: afterPepeKeyboard(),
            reply_to_message_id: replyToId,
          });
        });
      }
    } else {
      await ctx.reply(textRoast, {
        parse_mode: "HTML",
        reply_markup: afterPepeKeyboard(),
        reply_to_message_id: replyToId,
      }).catch(async () => {
        const plainRoast = textRoast.replace(/<[^>]+>/g, "");
        await ctx.reply(plainRoast, {
          reply_markup: afterPepeKeyboard(),
          reply_to_message_id: replyToId,
        });
      });
    }

    await ctx.api.deleteMessage(ctx.chat.id, msg.message_id);

    // Self-learning: distil fresh chat into long-term memories (fire-and-forget)
    runMemoryExtraction(ctx.chat.id).catch(() => {});
  } catch (err) {
    console.error("Pepe error:", err);
    try {
      await ctx.api.editMessageText(
        ctx.chat.id,
        msg.message_id,
        "❌ Paw Paw ki tabiyat kharab ho gayi! Dobara try karo. 🐱"
      );
    } catch (e) {}
  }
}
