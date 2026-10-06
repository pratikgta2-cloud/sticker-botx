import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql, initDB, getBroadcastRecipientsForDelete, markBroadcastLogDeleted } from "../../src/db/index.js";
import { BOT_TOKEN } from "../../src/config.js";
import { Bot } from "grammy";

let dbReady = false;
const bot = new Bot(BOT_TOKEN);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const key = req.query.key;
  if (key !== "Pratik8901" && key !== "Pratik6252") {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { broadcastId, target = "all" } = req.body;
  if (!broadcastId) {
    return res.status(400).json({ error: "Missing parameter broadcastId" });
  }

  if (!dbReady) {
    await initDB();
    dbReady = true;
  }

  try {
    const recipients = await getBroadcastRecipientsForDelete(broadcastId, target);

    if (!recipients || recipients.length === 0) {
      return res.status(200).json({
        success: true,
        broadcastId,
        message: "No active delivered broadcast messages to recall/delete",
        deletedCount: 0,
        failedCount: 0,
        totalCount: 0
      });
    }

    let deletedCount = 0;
    let failedCount = 0;
    const startTime = Date.now();
    const maxExecutionTime = 280000; // 4.5 minutes

    for (const r of recipients) {
      if (Date.now() - startTime > maxExecutionTime) {
        console.warn(`[BROADCAST-DELETE] Time limit reached: deleted ${deletedCount}/${recipients.length}`);
        break;
      }

      const targetChatId = Number(r.telegram_id);
      const messageId = Number(r.message_id);

      if (!targetChatId || !messageId) continue;

      try {
        await bot.api.deleteMessage(targetChatId, messageId);
        deletedCount++;
        await markBroadcastLogDeleted(r.id, "Recalled / Deleted by admin");
      } catch (err: any) {
        const errStr = String(err?.message || err).toLowerCase();
        // If message was already deleted by user or bot, consider it cleaned
        if (
          errStr.includes("message to delete not found") ||
          errStr.includes("message can't be deleted") ||
          errStr.includes("chat not found")
        ) {
          deletedCount++;
          await markBroadcastLogDeleted(r.id, "Already deleted / gone");
        } else {
          failedCount++;
          console.warn(`[BROADCAST-DELETE] Failed to delete in ${targetChatId}: ${errStr}`);
        }

        // Handle FloodWait
        if (errStr.includes("flood_wait") || errStr.includes("too many requests")) {
          const match = errStr.match(/retry after (\d+)/i) || errStr.match(/(\d+)\s*seconds/i);
          const waitSecs = match ? parseInt(match[1], 10) : 5;
          await new Promise(resolve => setTimeout(resolve, (waitSecs + 1) * 1000));
        }
      }

      await new Promise(resolve => setTimeout(resolve, 35));
    }

    return res.status(200).json({
      success: true,
      broadcastId,
      deletedCount,
      failedCount,
      totalCount: recipients.length
    });
  } catch (err: any) {
    console.error("Broadcast delete API error:", err);
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
}
