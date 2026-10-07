import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql, initDB, getAllReadDbs } from "../../src/db/index.js";

let dbReady = false;
let cachedUsersData: any = null;
let lastUsersFetchTime = 0;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const key = req.query.key;
  if (key !== "Pratik8901" && key !== "Pratik6252") {
    return res.status(401).json({ error: "Unauthorized" });
  }

  if (!dbReady) {
    await initDB().catch(() => {});
    dbReady = true;
  }

  res.setHeader("Cache-Control", "private, no-cache, no-transform");

  const forceRefresh = req.query.refresh === "true" || req.query.refresh === "1";
  if (!forceRefresh && cachedUsersData && (Date.now() - lastUsersFetchTime < 6000)) {
    return res.status(200).json(cachedUsersData);
  }

  const userMap = new Map<number, any>();
  const groupMap = new Map<number, any>();

  for (const db of getAllReadDbs()) {
    try {
      const [dbUsers, dbGroups] = await Promise.all([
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

      for (const u of dbUsers) {
        const tid = Number(u.telegram_id);
        if (tid && !userMap.has(tid)) {
          userMap.set(tid, u);
        }
      }

      for (const g of dbGroups) {
        const cid = Number(g.chat_id);
        if (cid && !groupMap.has(cid)) {
          groupMap.set(cid, g);
        }
      }
    } catch (err: any) {
      console.error("Users API error on db:", err);
    }
  }

  const users = Array.from(userMap.values());
  const groups = Array.from(groupMap.values());

  if (users.length > 0 || groups.length > 0) {
    cachedUsersData = {
      users,
      groups,
      timestamp: Date.now()
    };
    lastUsersFetchTime = Date.now();
    return res.status(200).json(cachedUsersData);
  }

  return res.status(200).json({
    users: [],
    groups: [],
    timestamp: Date.now()
  });
}
