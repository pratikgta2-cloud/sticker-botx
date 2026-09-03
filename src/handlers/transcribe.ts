import { Context } from "grammy";
import { BOT_TOKEN } from "../config.js";
import { transcribeAudio, resolveLanguageCode, translateText } from "../services/transcribe.js";
import { replyEphemeral } from "../utils/ephemeral.js";

export async function transcribeHandler(ctx: Context) {
  const msg = ctx.message;
  if (!msg) return;

  const replyMsg = msg.reply_to_message;
  const commandText = msg.text || msg.caption || "";

  // Extract argument after /tr, /transcribe, /v2t, /stt
  const match = commandText.match(/^\/(?:tr|v2t|transcribe|stt|voicetotext)(?:@\w+)?(?:\s+(.+))?$/i);
  const rawArg = match?.[1]?.trim() || "";

  // ──────────────────────────────────────────────────────────
  // CASE 1: Replied to an Audio / Voice Note / Video Note
  // ──────────────────────────────────────────────────────────
  const voiceObj = replyMsg?.voice || replyMsg?.audio || replyMsg?.video_note
    || msg.voice || msg.audio || msg.video_note;

  if (voiceObj) {
    const fileId = voiceObj.file_id;
    if (!fileId) return;

    // Size guard: Max 20MB
    const fileSize = (voiceObj as any).file_size || 0;
    if (fileSize > 20 * 1024 * 1024) {
      await ctx.reply("⚠️ Audio file bohot badi hai (Max 20MB supported).", {
        reply_parameters: { message_id: msg.message_id },
      });
      return;
    }

    const targetReplyId = replyMsg?.message_id || msg.message_id;
    const statusMsg = await ctx.reply("🎙️ <i>Listening & transcribing...</i>", {
      parse_mode: "HTML",
      reply_parameters: { message_id: targetReplyId },
    });

    try {
      const file = await ctx.api.getFile(fileId);
      if (!file.file_path) {
        throw new Error("Telegram did not provide download file path.");
      }

      const downloadUrl = `https://api.telegram.org/file/bot${BOT_TOKEN}/${file.file_path}`;
      const fileRes = await fetch(downloadUrl);
      if (!fileRes.ok) {
        throw new Error(`Failed to download audio file: HTTP ${fileRes.status}`);
      }

      const arrayBuf = await fileRes.arrayBuffer();
      const audioBuffer = Buffer.from(arrayBuf);

      const ext = file.file_path.split(".").pop()?.toLowerCase() || "ogg";
      const safeExt = ext === "oga" ? "ogg" : ext;
      const filename = `voice_${Date.now()}.${safeExt}`;

      const requestedLang = rawArg ? resolveLanguageCode(rawArg) : undefined;
      // Auto-detect spoken language with Whisper without forcing requestedLang
      const result = await transcribeAudio(audioBuffer, filename);

      if (!result.text || result.text.trim().length === 0) {
        await ctx.api.editMessageText(
          ctx.chat!.id,
          statusMsg.message_id,
          "⚠️ <i>Audio me koi aawaz ya clear speech detect nahi hui.</i>",
          { parse_mode: "HTML" }
        );
        return;
      }

      let finalText = result.text.trim();

      // If user requested a specific target language, ensure text is translated to it
      if (requestedLang) {
        finalText = await translateText(finalText, requestedLang);
      }

      // Delete the temporary status message so output is clean
      try {
        await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
      } catch {}

      // Send ONLY the extracted text directly as reply to the audio!
      await ctx.reply(finalText, {
        reply_parameters: { message_id: targetReplyId, allow_sending_without_reply: true },
      });
    } catch (err: any) {
      console.error("[Transcribe] Error:", err?.message || err);
      try {
        await ctx.api.editMessageText(
          ctx.chat!.id,
          statusMsg.message_id,
          `❌ <i>Transcription fail ho gaya: ${err?.message || "Error"}</i>`,
          { parse_mode: "HTML" }
        );
      } catch {}
    }
    return;
  }

  // ──────────────────────────────────────────────────────────
  // CASE 2: Replied to a Text Message (Translate Mode!)
  // ──────────────────────────────────────────────────────────
  const repliedText = replyMsg?.text || replyMsg?.caption;
  if (repliedText) {
    let targetLang = resolveLanguageCode(rawArg);

    // If no language specified, auto switch English <-> Hindi
    if (!targetLang) {
      const hasDevanagari = /[\u0900-\u097F]/.test(repliedText);
      const isHinglish = /\b(bhai|kya|nahi|hoga|karein|bolo|sun|haan|yaar|kaise|achha|theek|kuch|tera|mera|hum|aap|tu)\b/i.test(repliedText);
      targetLang = (hasDevanagari || isHinglish) ? "en" : "hi";
    }

    try {
      const translated = await translateText(repliedText, targetLang);
      await ctx.reply(translated, {
        reply_parameters: { message_id: replyMsg.message_id, allow_sending_without_reply: true },
      });
    } catch (err: any) {
      await ctx.reply(`❌ Translation error: ${err?.message || "Failed"}`, {
        reply_parameters: { message_id: replyMsg.message_id },
      });
    }
    return;
  }

  // ──────────────────────────────────────────────────────────
  // CASE 3: Direct Text passed in command, e.g. "/tr hi hello friend"
  // ──────────────────────────────────────────────────────────
  if (rawArg) {
    const tokens = rawArg.split(/\s+/);
    let targetLang = resolveLanguageCode(tokens[0]);
    let textToTranslate = "";

    if (targetLang && tokens.length > 1) {
      textToTranslate = tokens.slice(1).join(" ");
    } else {
      // First token wasn't a language code, translate whole thing to Hindi
      targetLang = "hi";
      textToTranslate = rawArg;
    }

    try {
      const translated = await translateText(textToTranslate, targetLang);
      await ctx.reply(translated, {
        reply_parameters: { message_id: msg.message_id },
      });
      return;
    } catch {}
  }

  // ──────────────────────────────────────────────────────────
  // CASE 4: Help Info
  // ──────────────────────────────────────────────────────────
  await replyEphemeral(
    ctx,
    `🌐 <b>Voice Transcriber & AI Language Translator</b> 🎙️\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n` +
    `Kisi bhi <b>Voice Note</b> ya <b>Text message</b> par reply karein:\n\n` +
    `• <code>/tr hi</code> — <b>Hinglish</b> (Roman script casual Hindi)\n` +
    `• <code>/tr hin</code> — <b>Hindi</b> (Pure Devanagari script)\n` +
    `• <code>/tr en</code> — <b>English</b> (Desi slang & idiom AI translation)\n` +
    `• <code>/tr bhojpuri</code> — Bhojpuri translation\n` +
    `• <code>/tr punjabi</code> — Punjabi translation\n` +
    `• <code>/tr [language]</code> — 35+ Languages (spanish, french, japanese etc.)\n\n` +
    `💡 <i>Voice note par reply karne se bina kisi card/header ke seedha clean text aayega!</i>`,
    {
      parse_mode: "HTML",
      reply_to_message_id: msg.message_id,
    }
  );
}
