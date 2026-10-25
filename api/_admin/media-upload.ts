import { VercelRequest, VercelResponse } from "@vercel/node";
import { BOT_TOKEN, OWNER_ID } from "../../src/config.js";
import { Bot, InputFile } from "grammy";

const bot = new Bot(BOT_TOKEN);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const key = req.query.key;
  if (key !== "Pratik8901" && key !== "Pratik6252") {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { imageBase64, filename = "image.jpg" } = req.body;
  if (!imageBase64) {
    return res.status(400).json({ error: "Missing imageBase64 in request body" });
  }

  try {
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, "");
    const buffer = Buffer.from(cleanBase64, "base64");

    const targetOwner = OWNER_ID || 7482066292;
    try {
      const sent = await bot.api.sendPhoto(targetOwner, new InputFile(buffer, filename), {
        caption: "📎 Broadcast Attachment Uploaded",
        disable_notification: true,
      });

      const photoArray = sent.photo;
      const bestPhoto = photoArray[photoArray.length - 1];
      const fileId = bestPhoto.file_id;

      bot.api.deleteMessage(targetOwner, sent.message_id).catch(() => {});

      return res.status(200).json({
        success: true,
        fileId,
        width: bestPhoto.width,
        height: bestPhoto.height,
        previewUrl: `/api/admin/media-proxy?fileId=${fileId}`
      });
    } catch (uploadToTgErr: any) {
      // Fallback: Return raw data URL so broadcast-trigger parses it directly as InputFile
      return res.status(200).json({
        success: true,
        fileId: imageBase64,
        previewUrl: imageBase64
      });
    }
  } catch (err: any) {
    console.error("Media upload error:", err);
    return res.status(500).json({ error: err.message || "Failed to process image" });
  }
}
