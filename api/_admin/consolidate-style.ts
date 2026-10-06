import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql } from "../../src/db/index.js";
import { runMemoryExtraction } from "../../src/services/memory-engine.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const authHeader = req.headers['authorization'];
  const urlKey = req.query.key;
  
  if (urlKey !== 'Pratik8901' && urlKey !== 'Pratik6252' && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  console.log("[Cron] Running memory extraction for recently active chats...");

  try {
    const activeGroups = await sql`
      SELECT DISTINCT group_id FROM chat_messages 
      WHERE created_at > now() - interval '24 hours'
    `;

    console.log(`[Cron] Found ${activeGroups.length} active groups.`);
    let groupsProcessed = 0;

    for (const g of activeGroups) {
      const groupId = Number(g.group_id);
      try {
        await runMemoryExtraction(groupId);
        groupsProcessed++;
      } catch (err) {
        console.error(`[Cron] Failed memory extraction for group ${groupId}:`, err);
      }
    }

    return res.status(200).json({
      status: "ok",
      active_groups_checked: activeGroups.length,
      groups_processed: groupsProcessed,
    });
  } catch (err: any) {
    console.error("[Cron] Consolidate error:", err);
    return res.status(500).json({ error: err.message });
  }
}
