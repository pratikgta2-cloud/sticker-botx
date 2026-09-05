import { Context, InputFile } from "grammy";
import { generateVoice, findVoice, listVoices } from "../services/tts.js";
import { getLangForContext } from "../utils/i18n.js";
import { replyEphemeral } from "../utils/ephemeral.js";

const VOICE_TIMEOUT_MS = 30000;

export async function voiceHandler(ctx: Context) {
  const text = ctx.message?.text?.trim();
  if (!text) return;

  const args = text.split(/\s+/).slice(1);
  const replyText = ctx.message?.reply_to_message?.text || ctx.message?.reply_to_message?.caption;

  let voiceName: string | undefined;
  let speakText = "";

  const firstArg = args[0]?.toLowerCase();
  const isCategory = ["ultra", "desi", "male", "female", "girl", "random"].includes(firstArg);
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
      `🎙️ <b>Realistic Voice Studio</b> 🗣️\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n` +
      `Text ko realistic human voice me sunne ke liye message par reply karein ya text likhein:\n\n` +
      `• <code>/say &lt;text&gt;</code> — 🎲 Auto-Shuffle (Rachel / Shweta)\n` +
      `• <code>/say shweta &lt;text&gt;</code> — 🌺 Shweta (Sweet Native Hindi Female)\n` +
      `• <code>/say rachel &lt;text&gt;</code> — 👩 Rachel (Ultra-Realistic Female)\n` +
      `• <code>/say adm &lt;text&gt;</code> — 👨 Adam (Deep Charismatic Male)\n` +
      `• <code>/voices</code> — Available voices ki list\n\n` +
      `💡 <i>Tip: Kisi bhi message par reply karke <code>/say</code> likh sakte ho!</i>`,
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
  let msg = "🎤 <b>AVAILABLE REALISTIC VOICES</b>\n━━━━━━━━━━━━━━━━━━━━━\n\n";
  msg += "🌺 <b>Shweta</b> — <code>/say shweta &lt;text&gt;</code>\n";
  msg += "   • Sweet, natural native Indian Hindi female voice (Sarvam AI)\n\n";
  msg += "👩 <b>Rachel</b> — <code>/say rachel &lt;text&gt;</code>\n";
  msg += "   • Ultra-realistic conversational female voice (ElevenLabs)\n\n";
  msg += "👨 <b>Adam (adm)</b> — <code>/say adm &lt;text&gt;</code>\n";
  msg += "   • Deep, charismatic realistic male voice (ElevenLabs)\n\n";
  msg += "━━━━━━━━━━━━━━━━━━━━━\n";
  msg += "🎲 <b>Default:</b> <code>/say &lt;text&gt;</code> randomly shuffles between Shweta and Rachel.\n\n";
  msg += "<b>Examples:</b>\n";
  msg += "• <code>/say shweta suno na ek baat bolu?</code>\n";
  msg += "• <code>/say rachel hey what are you doing today?</code>\n";
  msg += "• <code>/say adm kya haal chal bhai sab theek?</code>";

  await replyEphemeral(ctx, msg, { parse_mode: "HTML" });
}
