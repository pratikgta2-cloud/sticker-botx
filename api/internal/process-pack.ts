import { VercelRequest, VercelResponse } from "@vercel/node";
import { waitUntil } from "@vercel/functions";
import { bot } from "../../src/bot.js";
import { BOT_TOKEN } from "../../src/config.js";
import { getPackJob, popStickersFromJob } from "../../src/db/index.js";
import { convertToStickerBuffer } from "../../src/handlers/emoji-kang.js";
import { uploadStickerWithRetry } from "../../src/services/pack-queue.js";
import { InputFile } from "grammy";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function safeEditStatus(chatId: number, messageId: number, text: string, replyToId?: number) {
  try {
    await bot.api.editMessageText(chatId, messageId, text, { parse_mode: "Markdown" });
  } catch {
    try {
      await bot.api.editMessageText(chatId, messageId, text);
    } catch {
      try {
        await bot.api.sendMessage(chatId, text, { parse_mode: "Markdown", reply_to_message_id: replyToId });
      } catch {}
    }
  }
}

async function addStickerToSetWithRetry(
  userId: number,
  packName: string,
  sticker: { sticker: string; emoji_list: string[]; format: "static" | "animated" | "video" },
  maxRetries = 3
): Promise<boolean> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await bot.api.addStickerToSet(userId, packName, sticker);
      return true;
    } catch (err: any) {
      const msg = (err.message || "").toLowerCase();
      const desc = (err.description || "").toLowerCase();
      const isFlood = msg.includes("too many") || desc.includes("too many") || msg.includes("flood") || desc.includes("flood");
      const retryAfter = err.parameters?.retry_after || (attempt * 2);

      if (isFlood && attempt < maxRetries) {
        console.warn(`[AddStickerRetry] FloodWait hit. Waiting ${retryAfter + 1}s before retry ${attempt}/${maxRetries}...`);
        await sleep((retryAfter + 1) * 1000);
        continue;
      }
      if (attempt === maxRetries) {
        console.error(`[AddStickerRetry] Failed to add sticker to set:`, err?.message || err);
        return false;
      }
      await sleep(1000);
    }
  }
  return false;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).send("Method Not Allowed");
  const { jobId } = req.body || {};
  if (!jobId) return res.status(400).send("Missing jobId");

  const jobIdStr = String(jobId);

  try {
    const initialJob = await getPackJob(jobIdStr);
    if (!initialJob) {
      console.log(`[PackJob] Job ${jobIdStr} not found or already completed.`);
      return res.status(200).send("Job completed or not found");
    }

    const format = (initialJob.format || "static") as "static" | "animated" | "video";
    const limit = format === "static" ? 20 : format === "animated" ? 15 : 5;

    // Pop the next chunk from DB
    const popResult = await popStickersFromJob(jobIdStr, limit);
    if (!popResult || !popResult.chunk || popResult.chunk.length === 0) {
      console.log(`[PackJob] Job ${jobIdStr} has no more chunks to process.`);
      return res.status(200).send("Job fully completed");
    }

    const { job, chunk, remainingCount, newProcessed } = popResult;
    console.log(`[PackJob] Processing chunk of ${chunk.length} stickers for job ${jobIdStr} (${remainingCount} remaining after)...`);

    const ext = format === "animated" ? "tgs" : format === "video" ? "webm" : "webp";
    const processedStickers: { sticker: string; emoji_list: string[]; format: "static" | "animated" | "video" }[] = [];

    // Process chunk in parallel batches
    const BATCH_SIZE = format === "static" ? 4 : 2;
    for (let i = 0; i < chunk.length; i += BATCH_SIZE) {
      const slice = chunk.slice(i, i + BATCH_SIZE);
      const results = await Promise.all(
        slice.map(async (s: any, idx: number) => {
          try {
            let fileId = s.file_id;
            if (!fileId && s.custom_emoji_id) {
              const customStickers = await bot.api.getCustomEmojiStickers([s.custom_emoji_id]);
              fileId = customStickers[0]?.file_id;
            }

            if (!fileId) {
              console.warn(`[PackJob] No file_id found for sticker:`, s);
              return null;
            }

            const file = await bot.api.getFile(fileId);
            const fileUrl = `https://api.telegram.org/file/bot${BOT_TOKEN}/${file.file_path}`;
            const fetchRes = await fetch(fileUrl);
            if (!fetchRes.ok) throw new Error(`Download HTTP error: ${fetchRes.status}`);
            const buf = Buffer.from(await fetchRes.arrayBuffer());

            const stickerBuf = await convertToStickerBuffer(buf, format);
            const filename = `e_${i + idx}.${ext}`;

            const uploadedFileId = await uploadStickerWithRetry(
              { api: bot.api } as any,
              Number(job.user_id),
              format,
              new InputFile(stickerBuf, filename)
            );

            const emojiList = s.emoji ? [s.emoji] : ["✨"];
            return {
              sticker: uploadedFileId,
              emoji_list: emojiList,
              format
            };
          } catch (e: any) {
            console.error(`[PackJob] Error processing sticker in job ${jobIdStr}:`, e?.message || e);
            return null;
          }
        })
      );

      for (const r of results) {
        if (r) processedStickers.push(r);
      }
    }

    // Add each uploaded sticker to the set on Telegram
    if (processedStickers.length > 0) {
      for (let i = 0; i < processedStickers.length; i++) {
        const st = processedStickers[i];
        await addStickerToSetWithRetry(Number(job.user_id), job.new_pack_name, st);
        if (i < processedStickers.length - 1) {
          await sleep(300);
        }
      }
    }

    const totalCount = Number(job.total_count) || (newProcessed + remainingCount);

    if (remainingCount > 0) {
      // Update intermediate progress
      await safeEditStatus(
        Number(job.chat_id),
        Number(job.status_msg_id),
        `⏳ **Cloning Emojis...** (${newProcessed}/${totalCount})\n\n📦 **Pack:** ${job.new_pack_title}\n_Processing remaining ${remainingCount} emojis in the background..._`,
        Number(job.reply_to_id)
      );

      // Trigger the next chunk asynchronously
      const host = req.headers.host || process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || "sticker-bot-coral.vercel.app";
      const protocol = host.includes("localhost") ? "http" : "https";
      const selfUrl = `${protocol}://${host}/api/internal/process-pack`;

      console.log(`[PackJob] Triggering next chunk for job ${jobIdStr} at ${selfUrl} (${remainingCount} remaining)...`);

      const nextPromise = fetch(selfUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: jobIdStr }),
      }).then(r => console.log(`[PackJob] Next chunk triggered response status: ${r.status}`))
        .catch(err => console.error("[PackJob] Failed to trigger next chunk:", err));

      waitUntil(nextPromise);
      await Promise.race([nextPromise, sleep(1500)]);
    } else {
      // Job 100% finished!
      const packUrl = `https://t.me/addstickers/${job.new_pack_name}`;
      await safeEditStatus(
        Number(job.chat_id),
        Number(job.status_msg_id),
        `🎉 **Emoji Pack Cloned Successfully!**\n\n` +
        `📦 **Pack:** [${job.new_pack_title}](${packUrl})\n` +
        `✨ **Total Stickers:** ${newProcessed} emojis\n` +
        `👑 **Created by:** @${job.bot_username} (by @Pratik6252)\n\n` +
        `📥 [Tap Here to Add Sticker Pack](${packUrl})`,
        Number(job.reply_to_id)
      );
      console.log(`[PackJob] Job ${jobIdStr} 100% complete! Total: ${newProcessed} stickers.`);
    }

    return res.status(200).send("Chunk processed");
  } catch (err: any) {
    console.error("[PackJob] process-pack error:", err?.message || err);
    return res.status(500).send("Error processing chunk");
  }
}
