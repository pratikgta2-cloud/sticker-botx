import { Context, InputFile } from "grammy";
import fs from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { BOT_TOKEN } from "../config.js";
import { getDubuSticker } from "../services/dudu-bubu-sticker.js";
import { replyEphemeral } from "../utils/ephemeral.js";

const cacheDir = join(tmpdir(), "dubu_stickers");

async function getStickerBuffer(ctx: Context, fileId: string): Promise<{ buffer: Buffer; extension: string }> {
  if (!fs.existsSync(cacheDir)) {
    fs.mkdirSync(cacheDir, { recursive: true });
  }

  const fileInfo = await ctx.api.getFile(fileId);
  if (!fileInfo.file_path) {
    throw new Error("TELEGRAM_FILE_PATH_MISSING");
  }

  const extension = fileInfo.file_path.split(".").pop() || "webp";
  const cachedFilePath = join(cacheDir, `${fileId}.${extension}`);

  if (fs.existsSync(cachedFilePath)) {
    return { buffer: fs.readFileSync(cachedFilePath), extension };
  }

  const fileUrl = `https://api.telegram.org/file/bot${BOT_TOKEN}/${fileInfo.file_path}`;
  const response = await fetch(fileUrl);
  if (!response.ok) {
    throw new Error(`TELEGRAM_DOWNLOAD_FAILED: ${response.statusText}`);
  }

  const buffer = Buffer.from(await response.arrayBuffer());

  try {
    fs.writeFileSync(cachedFilePath, buffer);
  } catch (err: any) {
    console.error("[StickerCache] Failed to write cache:", err.message);
  }

  return { buffer, extension };
}

export async function dubuHandler(ctx: Context) {
  const text = ctx.message?.text?.replace(/^\/dubu\s*/i, "").trim();
  const replyToId = ctx.message?.reply_to_message?.message_id;

  if (!text) {
    await replyEphemeral(
      ctx,
      `🐻🐼 DUBU CARTOON STICKER\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `Usage: /dubu <emoji or action>\n\n` +
      `Examples:\n` +
      `• /dubu 😡\n` +
      `• /dubu 😍\n` +
      `• /dubu sleeping`,
      { reply_to_message_id: replyToId }
    );
    return;
  }

  try {
    // 1. Get mapped sticker file_id from database
    const stickerFileId = getDubuSticker(text);

    // 2. Download and read it as a Buffer to send as a fresh custom upload
    const { buffer, extension } = await getStickerBuffer(ctx, stickerFileId);

    // 3. Send it as new raw InputFile so that Telegram doesn't associate any sticker set / source pack with it.
    await ctx.replyWithSticker(new InputFile(buffer, `sticker.${extension}`), {
      reply_to_message_id: replyToId,
    });
  } catch (err) {
    console.error("[DubuSticker] Error:", err);
  }
}
