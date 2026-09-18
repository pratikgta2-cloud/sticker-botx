import { VercelRequest, VercelResponse } from "@vercel/node";
import { waitUntil } from "@vercel/functions";
import { bot } from "../../src/bot.js";
import { popStickersFromJob } from "../../src/db/index.js";
import { convertToStickerBuffer, updateStatusMessage } from "../../src/handlers/emoji-kang.js";
import { uploadStickerWithRetry } from "../../src/services/pack-queue.js";
import { InputFile } from "grammy";
import fetch from "node-fetch";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).send("Method Not Allowed");
  const { jobId } = req.body;
  if (!jobId) return res.status(400).send("Missing jobId");

  try {
    const jobResult = await popStickersFromJob(jobId, 0); // peek first to check format
    if (!jobResult || !jobResult.job) return res.status(200).send("Job completed or not found");

    const format = jobResult.job.format as "static" | "animated" | "video";
    const limit = format === "static" ? 30 : 15;
    
    // Now pop the actual chunk
    const popResult = await popStickersFromJob(jobId, limit);
    if (!popResult || !popResult.chunk || popResult.chunk.length === 0) {
      return res.status(200).send("Job fully completed");
    }

    const { job, chunk } = popResult;
    const CHUNK_SIZE = format === "static" ? 4 : 2;

    const processedStickers: any[] = [];
    let chunkCompletedCount = 0;

    for (let i = 0; i < chunk.length; i += CHUNK_SIZE) {
      const slice = chunk.slice(i, i + CHUNK_SIZE);
      const results = await Promise.all(
        slice.map(async (s: any, idx: number) => {
          try {
            const fileId = s.custom_emoji_id;
            const fileUrl = await bot.api.getFile(fileId).then((f) => `https://api.telegram.org/file/bot${bot.token}/${f.file_path}`);
            const buf = await fetch(fileUrl).then((r) => r.buffer());
            const stickerBuf = await convertToStickerBuffer(buf, format);
            
            const emojis = s.emoji ? [s.emoji] : ["✨"];
            const uploadedFileId = await uploadStickerWithRetry(
              { api: bot.api } as any, // Mock ctx for uploadStickerWithRetry
              Number(job.user_id),
              format,
              new InputFile(stickerBuf)
            );
            return {
              sticker: uploadedFileId,
              emoji_list: emojis,
              format
            };
          } catch (e: any) {
            console.error(`[PackJob] Error processing sticker ${s.custom_emoji_id}:`, e?.message);
            return null;
          }
        })
      );
      
      const validResults = results.filter(Boolean);
      processedStickers.push(...validResults);
      chunkCompletedCount += validResults.length;
    }

    if (processedStickers.length > 0) {
      // Add the processed stickers to the newly created pack
      for (const st of processedStickers) {
        try {
          await bot.api.addStickerToSet(Number(job.user_id), job.new_pack_name, {
            sticker: st.sticker,
            emoji_list: st.emoji_list,
            format: job.format as "static" | "animated" | "video"
          });
        } catch (addErr: any) {
          console.error(`[PackJob] Error adding sticker to set:`, addErr?.message);
        }
      }
    }

    // Check if there are more stickers remaining
    const peekNext = await popStickersFromJob(jobId, 0); // peek again
    const remainingCount = peekNext?.job ? (peekNext.job.stickers_json as any[]).length : 0;
    const newProcessedTotal = (job.processed_count || 0) + chunk.length;
    const totalCount = job.total_count || 0;

    if (remainingCount > 0) {
      // Update progress
      await updateStatusMessage(
        { api: bot.api } as any,
        Number(job.status_msg_id),
        `⏳ Processing ${newProcessedTotal} / ${totalCount} emojis from "${job.original_pack_name}"...`,
        Number(job.reply_to_id)
      );

      // Trigger the next chunk asynchronously
      const host = req.headers.host;
      const protocol = host?.includes("localhost") ? "http" : "https";
      const selfUrl = `${protocol}://${host}/api/internal/process-pack`;
      
      waitUntil(
        fetch(selfUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jobId }),
        }).catch(err => console.error("[PackJob] Failed to trigger next chunk:", err))
      );
    } else {
      // Job fully done!
      const botUser = await bot.api.getMe();
      const packUrl = `https://t.me/addstickers/${job.new_pack_name}`;
      await updateStatusMessage(
        { api: bot.api } as any,
        Number(job.status_msg_id),
        `✅ Successfully cloned **${newProcessedTotal}** emojis!\n\n📦 **Pack:** [${job.new_pack_title}](${packUrl})\n\n🔗 Share Link: \`https://t.me/addstickers/${job.new_pack_name}\``,
        Number(job.reply_to_id)
      );
    }

    return res.status(200).send("Chunk processed");
  } catch (err: any) {
    console.error("[PackJob] process-pack error:", err?.message);
    return res.status(500).send("Error processing chunk");
  }
}
