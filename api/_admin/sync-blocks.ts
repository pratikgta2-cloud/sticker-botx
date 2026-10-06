import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql, initDB } from "../../src/db/index.js";
import { BOT_TOKEN } from "../../src/config.js";

let dbReady = false;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const key = req.query.key;
  if (key !== "Pratik8901" && key !== "Pratik6252") {
    return res.status(401).json({ error: "Unauthorized" });
  }

  if (!dbReady) {
    await initDB();
    dbReady = true;
  }

  try {
    const users = await sql`SELECT id, telegram_id, is_active FROM users`;
    console.log(`[SyncBlocks] Starting status check for ${users.length} users...`);

    let activeCount = 0;
    let blockedCount = 0;

    for (const user of users) {
      const userId = Number(user.telegram_id);
      let currentlyActive = true;

      try {
        // Send a silent 'typing' chat action to test if user has blocked the bot
        const url = `https://api.telegram.org/bot${BOT_TOKEN}/sendChatAction`;
        const testRes = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: userId,
            action: "typing"
          })
        });

        const data = await testRes.json() as any;
        if (!testRes.ok || !data.ok) {
          if (
            data.description?.includes("bot was blocked") || 
            data.description?.includes("user is deactivated")
          ) {
            currentlyActive = false;
          }
        }
      } catch (err) {
        // Network/other error, assume active for now to avoid false positives
        console.warn(`[SyncBlocks] Request failed for ${userId}:`, err);
      }

      // Update database if status changed
      if (currentlyActive !== user.is_active) {
        await sql`UPDATE users SET is_active = ${currentlyActive} WHERE id = ${user.id}`;
      }

      if (currentlyActive) {
        activeCount++;
      } else {
        blockedCount++;
      }

      // Small throttle to avoid hit limits
      await new Promise(r => setTimeout(r, 60));
    }

    return res.status(200).json({
      success: true,
      totalUsers: users.length,
      activeCount,
      blockedCount
    });
  } catch (err: any) {
    console.error("Sync blocks error:", err);
    return res.status(500).json({ error: err.message });
  }
}
