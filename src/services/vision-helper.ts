import { Context } from "grammy";
import { callAIRace, PROVIDERS } from "./ai-client.js";

/**
 * Analyzes photos or stickers (direct or replied) using Vision AI providers (Pixtral, Gemini, Groq Vision).
 * Returns a short 1-2 sentence description of the image/sticker for instant context understanding.
 */
export async function analyzeMediaMessage(ctx: Context): Promise<string> {
  let fileId = "";

  try {
    // 1. Direct photo or sticker
    if (ctx.message?.photo && ctx.message.photo.length > 0) {
      fileId = ctx.message.photo[ctx.message.photo.length - 1].file_id;
    } else if (ctx.message?.sticker) {
      fileId = ctx.message.sticker.thumbnail?.file_id || ctx.message.sticker.file_id;
    }
    // 2. Replied photo or sticker
    else if (ctx.message?.reply_to_message?.photo && ctx.message.reply_to_message.photo.length > 0) {
      fileId = ctx.message.reply_to_message.photo[ctx.message.reply_to_message.photo.length - 1].file_id;
    } else if (ctx.message?.reply_to_message?.sticker) {
      fileId = ctx.message.reply_to_message.sticker.thumbnail?.file_id || ctx.message.reply_to_message.sticker.file_id;
    }

    if (!fileId) return "";

    const file = await ctx.api.getFile(fileId);
    if (!file.file_path) return "";

    const downloadUrl = `https://api.telegram.org/file/bot${ctx.api.token}/${file.file_path}`;
    const downloadRes = await fetch(downloadUrl);
    if (!downloadRes.ok) return "";

    const arrayBuffer = await downloadRes.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString("base64");
    const extension = file.file_path.split(".").pop()?.toLowerCase() || "webp";
    const mimeType = extension === "jpg" || extension === "jpeg" ? "image/jpeg" : `image/${extension}`;
    const dataUrl = `data:${mimeType};base64,${base64}`;

    const visionMessages = [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: "Describe this image or sticker. What is the character, emotion, expression, mood, objects, or text written on it? Keep it short and precise (1-2 sentences)."
          },
          { type: "image_url", image_url: { url: dataUrl } }
        ]
      }
    ];

    const visionProviders = [
      PROVIDERS.mistral("pixtral-12b-2409"),
      PROVIDERS.groq("llama-3.2-11b-vision-preview"),
    ];

    const description = await callAIRace(
      visionProviders,
      visionMessages as any,
      { temperature: 0.2, maxTokens: 120 },
      "MediaVision"
    );

    return description ? description.trim() : "";
  } catch (err: any) {
    console.error("[Vision-Helper] Media analysis error:", err.message);
    return "";
  }
}
