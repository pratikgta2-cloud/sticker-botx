import { Context, InputFile } from "grammy";
import { generateVoice, findVoice, listVoices } from "../services/tts.js";
import { getLangForContext } from "../utils/i18n.js";

const VOICE_TIMEOUT_MS = 30000;

function isHindiText(text: string): boolean {
  // Check for Devanagari Unicode block
  if (/[\u0900-\u097F]/.test(text)) return true;
  // Common Hinglish words check
  const hinglishTokens = /\b(bhai|kya|nahi|hoga|karein|bolo|sun|haan|yaar|kaise|achha|theek|kuch|tera|mera|hum|aap|tu)\b/i;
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
    await ctx.reply(
      `🗣️ <b>Text-to-Speech Voice Synthesizer</b> 🐾\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n` +
      `Text ko voice note me convert karein ya kisi message par reply karein:\n\n` +
      `• <code>/say &lt;text&gt;</code> — Natural voice note\n` +
      `• <code>/say swara &lt;text&gt;</code> — Hindi Swara voice\n` +
      `• <code>/say madhur &lt;text&gt;</code> — Hindi Madhur male voice\n` +
      `• <code>/say cute &lt;text&gt;</code> — Cute anime voice\n` +
      `• <code>/say funny &lt;text&gt;</code> — Funny effect voice\n` +
      `• <code>/voices</code> — Sabhi 28+ voices ki list\n\n` +
      `💡 <i>Reply mode: Kisi bhi text message par <code>/say</code> reply karein!</i>`,
      {
        parse_mode: "HTML",
        reply_parameters: ctx.message?.message_id ? { message_id: ctx.message.message_id } : undefined,
      }
    );
    return;
  }

  // Max 500 characters for snappy voice note generation
  if (speakText.length > 500) {
    speakText = speakText.slice(0, 500);
  }

  // Smart voice selection if user didn't specify voice:
  // If Hindi/Hinglish, default to Swara (Hindi Neural)
  if (!voiceName && isHindiText(speakText)) {
    voiceName = "swara";
  }

  const preview = speakText.length > 40 ? `${speakText.slice(0, 40)}...` : speakText;
  const targetReplyId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const statusMsg = await ctx.reply(`🎙️ <i>Voice generating: "${preview}"...</i>`, {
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
    hinglish: { emoji: "🇮🇳", title: "HINDI / HINGLISH" },
    cute: { emoji: "😊", title: "FEMALE ENGLISH" },
    horny: { emoji: "🫦", title: "HORNY / SEDUCTIVE" },
    male: { emoji: "👨", title: "MALE" },
    funny: { emoji: "🎭", title: "FUNNY EFFECTS" },
  };

  let msg = "🎤 <b>AVAILABLE VOICES (28+ PRESETS)</b>\n━━━━━━━━━━━━━━━━━━━━━\n\n";

  for (const [cat, info] of Object.entries(categories)) {
    const catVoices = voices.filter((v) => v.category === cat);
    if (catVoices.length === 0) continue;
    msg += `${info.emoji} <b>${info.title}</b>\n`;
    msg += catVoices.map((v) => `  • <code>${v.name}</code> — ${v.emoji} ${v.label}`).join("\n");
    msg += "\n\n";
  }

  msg += "━━━━━━━━━━━━━━━━━━━━━\n";
  msg += "Usage: <code>/say &lt;voice&gt; &lt;text&gt;</code>\n";
  msg += "Example: <code>/say swara namaste bhai</code>";

  await ctx.reply(msg, { parse_mode: "HTML" });
}
