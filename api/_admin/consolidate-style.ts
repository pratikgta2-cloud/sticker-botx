import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql } from "../../src/db/index.js";
import { updateGroupStyle, updateUserStyle } from "../../src/handlers/chatbot.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // 1. Verify Authorization (Vercel Cron Secret or Admin Key)
  const authHeader = req.headers['authorization'];
  const urlKey = req.query.key;
  
  if (urlKey !== 'Pratik8901' && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  console.log("[Cron] Consolidating styles for recently active chats...");

  try {
    // 2. Fetch groups active in the last 24 hours
    const activeGroups = await sql`
      SELECT DISTINCT group_id FROM chat_messages 
      WHERE created_at > now() - interval '24 hours'
    `;

    console.log(`[Cron] Found ${activeGroups.length} active groups.`);
    let groupsUpdated = 0;
    let usersUpdated = 0;

    for (const g of activeGroups) {
      const groupId = Number(g.group_id);
      
      // Update overall group style
      try {
        await updateGroupStyle(groupId);
        groupsUpdated++;
      } catch (err) {
        console.error(`[Cron] Failed to update group style for ${groupId}:`, err);
      }

      // Fetch users active in this group in the last 24 hours
      const activeUsers = await sql`
        SELECT DISTINCT user_id FROM chat_messages 
        WHERE group_id = ${groupId} AND created_at > now() - interval '24 hours'
      `;

      for (const u of activeUsers) {
        const userId = Number(u.user_id);
        try {
          await updateUserStyle(userId, groupId);
          usersUpdated++;
        } catch (err) {
          console.error(`[Cron] Failed to update user style for user ${userId} in group ${groupId}:`, err);
        }
      }
    }

    return res.status(200).json({
      status: "ok",
      active_groups_checked: activeGroups.length,
      groups_updated: groupsUpdated,
      users_updated: usersUpdated
    });
  } catch (err: any) {
    console.error("[Cron] Consolidate error:", err);
    return res.status(500).json({ error: err.message });
  }
}
