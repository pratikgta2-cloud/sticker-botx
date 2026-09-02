import { Context } from "grammy";
import { BOT_TOKEN } from "../config.js";
import { transcribeAudio, resolveLanguageCode } from "../services/transcribe.js";

function escapeHTML(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function transcribeHandler(ctx: Context) {
  const msg = ctx.message;
  if (!msg) return;

  const replyMsg = msg.reply_to_message;

  // Determine target audio / voice note / video note
  const targetMsg = (replyMsg?.voice || replyMsg?.audio || replyMsg?.video_note)
    ? replyMsg
    : (msg.voice || msg.audio || msg.video_note)
    ? msg
    : null;

  const text = msg.text || msg.caption || "";
  const match = text.match(/^\/(?:tr|v2t|transcribe|stt|voicetotext)(?:@\w+)?(?:\s+(.+))?$/i);
  const rawLangArg = match?.[1]?.trim();
  const requestedLang = resolveLanguageCode(rawLangArg);

  if (!targetMsg) {
    await ctx.reply(
      `🎙️ <b>Voice Note Transcriber (Whisper AI)</b> 🐾\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n` +
      `Kisi bhi Voice Note ya Audio par <b>Reply</b> karke command use karein:\n\n` +
      `• <code>/tr</code> — Auto-detect language & transcribe\n` +
      `• <code>/tr hi</code> — Hindi / Hinglish transcription\n` +
      `• <code>/tr en</code> — English transcription\n` +
      `• <code>/tr ur</code> — Urdu transcription\n` +
      `• <code>/tr es</code> — Spanish (aur koi bhi bhasha)\n\n` +
      `💡 <i>Shortcuts: /v2t, /transcribe, /stt</i>`,
      {
        parse_mode: "HTML",
        reply_parameters: msg.message_id ? { message_id: msg.message_id } : undefined,
      }
    );
    return;
  }

  const voiceObj = targetMsg.voice || targetMsg.audio || targetMsg.video_note;
  const fileId = voiceObj?.file_id;
  const duration = voiceObj?.duration || 0;

  if (!fileId) {
    await ctx.reply("❌ Audio file ID nahi mila! Dobara try karein.", {
      reply_parameters: msg.message_id ? { message_id: msg.message_id } : undefined,
    });
    return;
  }

  // Size guard: Max 20MB for fast serverless processing
  const fileSize = (voiceObj as any).file_size || 0;
  if (fileSize > 20 * 1024 * 1024) {
    await ctx.reply("⚠️ Audio file bohot badi hai (Max 20MB supported).", {
      reply_parameters: msg.message_id ? { message_id: msg.message_id } : undefined,
    });
    return;
  }

  const targetReplyId = replyMsg?.message_id || msg.message_id;
  const statusMsg = await ctx.reply("🎙️ <i>Audio sun raha hoon... Whisper AI transcribing...</i>", {
    parse_mode: "HTML",
    reply_parameters: targetReplyId ? { message_id: targetReplyId } : undefined,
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

    const result = await transcribeAudio(audioBuffer, filename, {
      language: requestedLang,
    });

    if (!result.text) {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        "⚠️ <i>Audio me koi clear speech ya aawaz detect nahi hui (silent ya low volume).</i>",
        { parse_mode: "HTML" }
      );
      return;
    }

    const langDisplay = requestedLang
      ? requestedLang.toUpperCase()
      : result.language
      ? result.language.toUpperCase()
      : "AUTO";
    const durDisplay = result.duration || duration ? `${result.duration || duration}s` : "";
    const metaLine = [
      `🌐 <b>Language:</b> ${langDisplay}`,
      durDisplay ? `⏱️ <b>Duration:</b> ${durDisplay}` : null,
    ].filter(Boolean).join(" • ");

    const formattedCard =
      `🎙️ <b>VOICE NOTE TRANSCRIPTION</b> 📝\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n` +
      `${metaLine}\n\n` +
      `"${escapeHTML(result.text)}"\n\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n` +
      `⚡ <i>Transcribed via Paw Paw Whisper AI</i>`;

    await ctx.api.editMessageText(ctx.chat!.id, statusMsg.message_id, formattedCard, {
      parse_mode: "HTML",
    });
  } catch (err: any) {
    console.error("[Transcribe] Error:", err?.message || err);
    try {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        `❌ <b>Transcription Error:</b> ${escapeHTML(err?.message || "Internal error occurred")}`,
        { parse_mode: "HTML" }
      );
    } catch {}
  }
}
