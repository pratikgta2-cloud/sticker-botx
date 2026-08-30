import { Context, InputFile } from "grammy";
import { generateEmojiSticker } from "../services/emoji-sticker.js";
import { generateQuoteCard } from "../services/quote-card.js";
import { generateWantedPoster } from "../services/wanted-poster.js";
import { imageToSticker } from "../services/sticker.js";

const FUN_PHRASES = [
  "GG WP 🐱",
  "NOOB ALERTT 🤡",
  "Kalesh Ho Gaya 💀",
  "Rizzler 😎",
  "Moye Moye 😭",
  "Sher Hu Main 🦁",
  "Chill Vibes ☕",
  "Bhai Bhai Bhai 🤝",
  "Paisa Hi Paisa 💰",
  "Carry Le Lo 🎮",
  "System Hang 💻",
  "Trust Me Bro 🤞",
];

const FUN_QUOTES = [
  { text: "Jo log early morning uthte hain, unka bhi kuch nahi hota.", author: "Sharma Uncle" },
  { text: "Coding is like a book... miss a semicolon on page 400, the whole book dies.", author: "Compiler" },
  { text: "Success depends on your backspace key, not the enter key.", author: "Senior Dev" },
  { text: "Always remember that you are absolutely unique. Just like everyone else.", author: "A philosopher" },
  { text: "Padhlo beta, abhi bhi mauka hai, fir engineering karni padegi.", author: "Papa" },
  { text: "Bhai tu toh literally noob hai, teri arguments ka koi logic nahi hai.", author: "Kalesh Judge" },
];

const EMOJI_INPUTS = [
  "🐱", "🔥", "🤡", "💀", "😎💰", "🚗🔥", "🍕🍺", "🎮👾", "🚀🌕", "👿👻", "👑🦁"
];

const AUTHORS = ["Paw Paw 🐱", "Pratik", "Sheriff", "Kalesh Judge", "Anonymous"];

async function getPhotoBuffer(ctx: Context): Promise<Buffer | null> {
  try {
    const userId = ctx.from?.id;
    if (userId) {
      const profile = await ctx.api.getUserProfilePhotos(userId, { limit: 1 });
      if (profile.total_count > 0 && profile.photos[0]) {
        const photo = profile.photos[0][profile.photos[0].length - 1];
        const file = await ctx.api.getFile(photo.file_id);
        const url = `https://api.telegram.org/file/bot${ctx.api.token}/${file.file_path}`;
        const res = await fetch(url);
        return Buffer.from(await res.arrayBuffer());
      }
    }
  } catch {}
  return null;
}

export async function randomHandler(ctx: Context) {
  const msg = await ctx.reply("🎲 Surprise generate ho raha hai...");

  // Randomly select between: 0=Text Sticker, 1=Emoji Sticker, 2=Quote Card, 3=Wanted Poster
  let choice = Math.floor(Math.random() * 4);

  try {
    if (choice === 3) {
      // Wanted Poster requires a profile photo. If not found, fallback to Quote Card
      const photo = await getPhotoBuffer(ctx);
      if (photo) {
        const name = ctx.from?.first_name || "Outlaw";
        const poster = await generateWantedPoster(photo, name);
        const sticker = await imageToSticker(poster);
        await ctx.replyWithSticker(new InputFile(sticker, "sticker.webp"), {
          reply_to_message_id: ctx.message?.message_id,
        });
        await ctx.api.deleteMessage(ctx.chat!.id, msg.message_id);
        return;
      } else {
        choice = 2; // Fallback to quote
      }
    }

    if (choice === 0) {
      // Text Sticker
      const phrase = FUN_PHRASES[Math.floor(Math.random() * FUN_PHRASES.length)];
      const { generateTextSticker } = await import("../services/text-sticker.js");
      const sticker = await generateTextSticker(phrase);
      await ctx.replyWithSticker(new InputFile(sticker, "sticker.webp"), {
        reply_to_message_id: ctx.message?.message_id,
      });
    } else if (choice === 1) {
      // Emoji Sticker
      const emojiInput = EMOJI_INPUTS[Math.floor(Math.random() * EMOJI_INPUTS.length)];
      const sticker = await generateEmojiSticker(emojiInput);
      await ctx.replyWithSticker(new InputFile(sticker, "sticker.webp"), {
        reply_to_message_id: ctx.message?.message_id,
      });
    } else {
      // Quote Card
      const quoteObj = FUN_QUOTES[Math.floor(Math.random() * FUN_QUOTES.length)];
      const author = AUTHORS[Math.floor(Math.random() * AUTHORS.length)];
      const card = await generateQuoteCard(quoteObj.text, quoteObj.author || author);
      await ctx.replyWithSticker(new InputFile(card, "sticker.webp"), {
        reply_to_message_id: ctx.message?.message_id,
      });
    }

    await ctx.api.deleteMessage(ctx.chat!.id, msg.message_id);
  } catch (err) {
    console.error("[RandomHandler] Error:", err);
    await ctx.api.editMessageText(
      ctx.chat!.id,
      msg.message_id,
      "❌ Surprise failed! Dobara try karo /random"
    );
  }
}
