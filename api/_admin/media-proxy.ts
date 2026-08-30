import { VercelRequest, VercelResponse } from "@vercel/node";
import { BOT_TOKEN } from "../../src/config.js";

const filePathCache = new Map<string, string>();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const fileId = req.query.fileId as string;
  if (!fileId) {
    return res.status(400).send("fileId parameter is required");
  }

  try {
    let filePath = filePathCache.get(fileId);
    if (!filePath) {
      const infoRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getFile?file_id=${fileId}`);
      if (!infoRes.ok) return res.status(404).send("File not found");
      const infoJson = await infoRes.json();
      if (!infoJson.ok || !infoJson.result?.file_path) {
        return res.status(404).send("Telegram file error");
      }
      filePath = infoJson.result.file_path;
      filePathCache.set(fileId, filePath!);
    }

    const mediaRes = await fetch(`https://api.telegram.org/file/bot${BOT_TOKEN}/${filePath}`);
    if (!mediaRes.ok) return res.status(500).send("Failed to stream file");

    const arrayBuffer = await mediaRes.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let contentType = "application/octet-stream";
    const lower = filePath!.toLowerCase();
    if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) contentType = "image/jpeg";
    else if (lower.endsWith(".png")) contentType = "image/png";
    else if (lower.endsWith(".gif")) contentType = "image/gif";
    else if (lower.endsWith(".webp")) contentType = "image/webp";
    else if (lower.endsWith(".oga") || lower.endsWith(".ogg")) contentType = "audio/ogg";
    else if (lower.endsWith(".mp3")) contentType = "audio/mpeg";
    else if (lower.endsWith(".m4a") || lower.endsWith(".aac")) contentType = "audio/mp4";
    else if (lower.endsWith(".wav")) contentType = "audio/wav";
    else if (lower.endsWith(".webm")) contentType = "video/webm";
    else if (lower.endsWith(".mp4")) contentType = "video/mp4";
    else if (lower.endsWith(".mov")) contentType = "video/quicktime";
    else if (lower.endsWith(".pdf")) contentType = "application/pdf";
    else if (lower.endsWith(".tgs") || lower.endsWith(".json")) contentType = "application/json";

    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.setHeader("Access-Control-Allow-Origin", "*");
    return res.status(200).send(buffer);
  } catch (err: any) {
    console.error("[MEDIA-PROXY-ERR]", err);
    return res.status(500).send(err.message || "Proxy error");
  }
}
