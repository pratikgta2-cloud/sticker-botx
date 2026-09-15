import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql, initDB } from "../../src/db/index.js";

let dbReady = false;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const key = req.query.key;
  if (key !== "Pratik8901" && key !== "cyraxzod") {
    return res.status(401).json({ error: "Unauthorized" });
  }

  if (!dbReady) {
    await initDB();
    dbReady = true;
  }

  const broadcastId = req.query.broadcastId;

  try {
    if (broadcastId) {
      // Get detailed per-user logs for a specific broadcast
      const logs = await sql`
        SELECT id, telegram_id, message_id, first_name, username, status, error_reason, media_type, caption, created_at
        FROM broadcast_logs
        WHERE broadcast_id = ${broadcastId}
        ORDER BY status ASC, created_at ASC
      `;
      return res.status(200).json({ logs });
    } else {
      // Get broadcast session summaries
      const broadcasts = await sql`
        SELECT 
          broadcast_id,
          MIN(created_at) as started_at,
          COUNT(*) FILTER (WHERE status = 'delivered')::integer as delivered,
          COUNT(*) FILTER (WHERE status = 'deleted')::integer as deleted,
          COUNT(*) FILTER (WHERE status = 'blocked')::integer as blocked,
          COUNT(*) FILTER (WHERE status = 'failed')::integer as failed,
          COUNT(*)::integer as total,
          MAX(media_type) as media_type,
          MAX(caption) as caption
        FROM broadcast_logs
        GROUP BY broadcast_id
        ORDER BY MIN(created_at) DESC
        LIMIT 25
      `;
      return res.status(200).json({ broadcasts });
    }
  } catch (err: any) {
    console.error("Broadcast logs API error:", err);
    return res.status(500).json({ error: err.message });
  }
}
