import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql, initDB, getAllReadDbs } from "../../src/db/index.js";

let dbReady = false;
let cachedStatsData: any = null;
let lastStatsFetchTime = 0;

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
  if (!forceRefresh && cachedStatsData && (Date.now() - lastStatsFetchTime < 6000)) {
    return res.status(200).json(cachedStatsData);
  }

  const dbs = getAllReadDbs();
  for (const currentDb of dbs) {
    try {
      const [
        usersCountResult,
        blockedCountResult,
        gensCountResult,
        groupsCountResult,
        totalCommandsResult,
        topGroups,
        topCommands,
        topUsers,
        botStateResult
      ] = await Promise.all([
        currentDb`SELECT COUNT(*)::integer as count FROM users`,
        currentDb`SELECT COUNT(*)::integer as count FROM users WHERE is_active = false`,
        currentDb`SELECT COUNT(*)::integer as count FROM generations`,
        currentDb`SELECT COUNT(*)::integer as count FROM group_metadata WHERE chat_id < 0`,
        currentDb`SELECT COUNT(*)::integer as count FROM command_logs`,
        currentDb`
          SELECT chat_id, title, members_count, admin_name, admin_username, invite_link, last_updated
          FROM group_metadata
          WHERE chat_id < 0
          ORDER BY members_count DESC
          LIMIT 10
        `.catch(() => []),
        currentDb`
          SELECT command, COUNT(*)::integer as count 
          FROM (SELECT command FROM command_logs ORDER BY id DESC LIMIT 10000) as cl 
          GROUP BY command 
          ORDER BY count DESC 
          LIMIT 8
        `.catch(() => []),
        currentDb`
          SELECT u.first_name, u.username, u.telegram_id, COUNT(c.id)::integer as command_count
          FROM (SELECT user_id, id FROM command_logs ORDER BY id DESC LIMIT 10000) as c
          JOIN users u ON c.user_id = u.id
          GROUP BY u.first_name, u.username, u.telegram_id
          ORDER BY command_count DESC
          LIMIT 5
        `.catch(() => []),
        currentDb`SELECT is_active FROM bot_state WHERE id = 1`.catch(() => [{ is_active: true }])
      ]);

      const botActive = botStateResult.length > 0 ? botStateResult[0].is_active : true;
      const totalUsers = parseInt(usersCountResult[0]?.count, 10) || 0;
      const totalBlocked = parseInt(blockedCountResult[0]?.count, 10) || 0;
      const totalGens = parseInt(gensCountResult[0]?.count, 10) || 0;
      const totalGroups = parseInt(groupsCountResult[0]?.count, 10) || 0;
      const totalCommands = parseInt(totalCommandsResult[0]?.count, 10) || 0;

      if (totalUsers > 0 || currentDb === dbs[dbs.length - 1]) {
        cachedStatsData = {
          totalUsers,
          totalBlocked,
          totalGens,
          totalGroups,
          totalCommands,
          topCommands,
          topUsers,
          topGroups,
          botActive,
          timestamp: Date.now()
        };
        lastStatsFetchTime = Date.now();
        return res.status(200).json(cachedStatsData);
      }
    } catch (err: any) {
      console.error("Stats API error for current DB:", err?.message || err);
    }
  }

  return res.status(200).json({
    totalUsers: 0,
    totalBlocked: 0,
    totalGens: 0,
    totalGroups: 0,
    totalCommands: 0,
    topCommands: [],
    topUsers: [],
    topGroups: [],
    botActive: true,
    timestamp: Date.now()
  });
}
