import { Context, InputFile } from "grammy";
import { generateVoice, findVoice, listVoices } from "../services/tts.js";
import { getLangForContext } from "../utils/i18n.js";

const VOICE_TIMEOUT_MS = 30000;

export async function voiceHandler(ctx: Context) {
  const text = ctx.message?.text?.trim();
  if (!text) return;

  const args = text.split(/\s+/).slice(1);
  if (args.length === 0) {
    await ctx.reply(
      "🎤 *Voice Synthesizer*\n\n" +
      "`/voice <text>` — random voice\n" +
      "`/voice swara <text>` — specific voice\n" +
      "`/voice horny <text>` — random seductive voice\n" +
      "`/voice cute <text>` — random cute voice\n" +
      "`/voice funny <text>` — random funny effect\n" +
      "`/voices` — list all voices\n\n" +
      "Example: `/voice swara namaste bhai`",
      { parse_mode: "Markdown" }
    );
    return;
  }

  let voiceName: string | undefined;
  let speakText: string;

  const firstArg = args[0].toLowerCase();
  const isCategory = ["cute", "horny", "hinglish", "male", "funny", "random"].includes(firstArg);
  const isVoice = findVoice(firstArg);

  if (args.length >= 2 && (isVoice || isCategory)) {
    voiceName = firstArg;
    speakText = args.slice(1).join(" ");
  } else {
    voiceName = undefined;
    speakText = args.join(" ");
  }

  const statusMsg = await ctx.reply(`🎤 *Voice*: "${speakText.slice(0, 50)}${speakText.length > 50 ? "..." : ""}"\n⏳ Generating...`, { parse_mode: "Markdown" });

  try {
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("TIMEOUT")), VOICE_TIMEOUT_MS)
    );

    const audioBuffer = await Promise.race([
      generateVoice(speakText, voiceName),
      timeoutPromise,
    ]);

    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});
    await ctx.replyWithVoice(new InputFile(audioBuffer, "voice.ogg"));
  } catch (err: any) {
    console.error("[Voice] Error:", err.message);
    try {
      const lang = await getLangForContext(ctx);
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        lang === "en"
          ? "❌ Voice generation failed! Please try again."
          : "❌ Voice generate nahi ho paya! Try again."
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

  let msg = "🎤 *AVAILABLE VOICES*\n━━━━━━━━━━━━━━━━━━━━━\n\n";

  for (const [cat, info] of Object.entries(categories)) {
    const catVoices = voices.filter((v) => v.category === cat);
    if (catVoices.length === 0) continue;
    msg += `${info.emoji} *${info.title}*\n`;
    msg += catVoices.map((v) => `  \`${v.name}\` — ${v.emoji} ${v.label}`).join("\n");
    msg += "\n\n";
  }

  msg += "━━━━━━━━━━━━━━━━━━━━━\n";
  msg += "Usage: `/voice <name> <text>`\n";
  msg += "Example: `/voice sensual mujhe bulao`";

  await ctx.reply(msg, { parse_mode: "Markdown" });
}
