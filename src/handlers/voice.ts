import { Context, InputFile } from "grammy";
import { generateVoice, findVoice, listVoices } from "../services/tts.js";
import { getLangForContext } from "../utils/i18n.js";
import { replyEphemeral } from "../utils/ephemeral.js";

const VOICE_TIMEOUT_MS = 30000;

function isHindiText(text: string): boolean {
  // Check for Devanagari Unicode block
  if (/[\u0900-\u097F]/.test(text)) return true;
  // Common Hinglish words check
  const hinglishTokens = /\b(bhai|kya|nahi|hoga|karein|bolo|sun|haan|yaar|kaise|achha|theek|kuch|tera|mera|hum|aap|tu|chal|aaj|raha|rahi|wala|wali|mat|dekh|baat|oye|suno|karo)\b/i;
  return hinglishTokens.test(text);
}

export async function voiceHandler(ctx: Context) {
  const text = ctx.message?.text?.trim();
  if (!text) return;

  const args = text.split(/\s+/).slice(1);
  const replyText = ctx.message?.reply_to_message?.text || ctx.message?.reply_to_message?.caption;

  let voiceName: string | undefined;
  let speakText = "";

  const firstArg = args[0]?.toLowerCase();
  const isCategory = ["cute", "horny", "hinglish", "male", "funny", "random"].includes(firstArg);
  const isVoice = firstArg ? findVoice(firstArg) : undefined;

  if (args.length >= 2 && (isVoice || isCategory)) {
    voiceName = firstArg;
    speakText = args.slice(1).join(" ");
  } else if (args.length === 1 && (isVoice || isCategory) && replyText) {
    voiceName = firstArg;
    speakText = replyText;
  } else if (args.length >= 1) {
    voiceName = undefined;
    speakText = args.join(" ");
  } else if (replyText) {
    voiceName = undefined;
    speakText = replyText;
  }

  if (!speakText) {
    await replyEphemeral(
      ctx,
      `🗣️ <b>Natural Human Text-to-Speech Engine</b> 🎙️\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n` +
      `Text ko realistic human voice me sunne ke liye message par reply karein ya text likhein:\n\n` +
      `• <code>/say &lt;text&gt;</code> — Natural Hinglish Voice (Auto Human Emotion)\n` +
      `• <code>/say swara &lt;text&gt;</code> — Swara (Hindi Female — Warm & Lifelike)\n` +
      `• <code>/say madhur &lt;text&gt;</code> — Madhur (Hindi Male — Deep & Expressive)\n` +
      `• <code>/say neerja &lt;text&gt;</code> — Neerja (Indian English / Hinglish Expressive)\n` +
      `• <code>/say google &lt;text&gt;</code> — Google Translate Voice\n` +
      `• <code>/say ana &lt;text&gt;</code> — Cute Anime Voice\n` +
      `• <code>/voices</code> — Sabhi voices ki poori list\n\n` +
      `💡 <i>Tip: Kisi ke message par reply karke bhi <code>/say</code> likh sakte ho!</i>`,
      {
        parse_mode: "HTML",
        reply_to_message_id: ctx.message?.message_id,
      }
    );
    return;
  }

  // Max 500 characters for snappy voice note generation
  if (speakText.length > 500) {
    speakText = speakText.slice(0, 500);
  }

  // Default to Swara for Hindi/Hinglish, or Neerja for English
  if (!voiceName) {
    voiceName = isHindiText(speakText) ? "swara" : "neerja";
  }

  const preview = speakText.length > 40 ? `${speakText.slice(0, 40)}...` : speakText;
  const targetReplyId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const statusMsg = await ctx.reply(`🎙️ <i>Generating realistic voice: "${preview}"...</i>`, {
    parse_mode: "HTML",
    reply_parameters: targetReplyId ? { message_id: targetReplyId } : undefined,
  });

  try {
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("TIMEOUT")), VOICE_TIMEOUT_MS)
    );

    const audioBuffer = await Promise.race([
      generateVoice(speakText, voiceName),
      timeoutPromise,
    ]);

    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});
    await ctx.replyWithVoice(new InputFile(audioBuffer, "voice.ogg"), {
      reply_parameters: targetReplyId ? { message_id: targetReplyId } : undefined,
    });
  } catch (err: any) {
    console.error("[Voice] Error:", err?.message || err);
    try {
      const lang = await getLangForContext(ctx);
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        lang === "en"
          ? "❌ Voice generation failed! Please try again."
          : "❌ Voice generate nahi ho paya! Please try again."
      );
    } catch {}
  }
}

export async function voicesHandler(ctx: Context) {
  const voices = listVoices();

  const categories: Record<string, { emoji: string; title: string }> = {
    hinglish: { emoji: "🇮🇳", title: "NATURAL HINDI & HINGLISH (HUMAN)" },
    male: { emoji: "👨", title: "MALE EXPRESSIVE" },
    cute: { emoji: "🎀", title: "CUTE & CHEERFUL" },
    horny: { emoji: "🫦", title: "ROMANTIC & WHISPER" },
    funny: { emoji: "🎭", title: "FUNNY EFFECTS" },
  };

  let msg = "🎤 <b>AVAILABLE REALISTIC VOICES</b>\n━━━━━━━━━━━━━━━━━━━━━\n\n";

  for (const [cat, info] of Object.entries(categories)) {
    const catVoices = voices.filter((v) => v.category === cat);
    if (catVoices.length === 0) continue;
    msg += `${info.emoji} <b>${info.title}</b>\n`;
    msg += catVoices.map((v) => `  • <code>${v.name}</code> — ${v.emoji} ${v.label}`).join("\n");
    msg += "\n\n";
  }

  msg += "━━━━━━━━━━━━━━━━━━━━━\n";
  msg += "Usage: <code>/say &lt;voice&gt; &lt;text&gt;</code>\n";
  msg += "Example: <code>/say swara bhai sun na kahan ja raha hai</code>";

  await replyEphemeral(ctx, msg, { parse_mode: "HTML" });
}
