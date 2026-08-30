import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql, initDB, getAllReadDbs } from "../../src/db/index.js";

let dbReady = false;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const key = req.query.key;
  if (key !== "Pratik8901") {
    return res.status(401).json({ error: "Unauthorized" });
  }

  if (!dbReady) {
    await initDB().catch(() => {});
    dbReady = true;
  }

  res.setHeader("Cache-Control", "private, no-cache, no-transform");

  for (const db of getAllReadDbs()) {
    try {
      const [users, groups] = await Promise.all([
        db`
          SELECT id, telegram_id, username, first_name, is_active, created_at
          FROM users
          ORDER BY id DESC
          LIMIT 500
        `.catch(() => []),
        db`
          SELECT 
            chat_id,
            0 as generations_count,
            last_updated as last_active,
            COALESCE(title, 'Group Chat') as title,
            COALESCE(members_count, 0)::integer as members_count,
            admin_name,
            admin_username,
            invite_link
          FROM group_metadata
          WHERE chat_id < 0
          ORDER BY last_updated DESC
          LIMIT 500
        `.catch(() => [])
      ]);

      if (users.length > 0 || groups.length > 0) {
        return res.status(200).json({
          users,
          groups,
          timestamp: Date.now()
        });
      }
    } catch (err: any) {
      console.error("Users API error on db:", err);
    }
  }

  return res.status(200).json({
    users: [],
    groups: [],
    timestamp: Date.now()
  });
}
