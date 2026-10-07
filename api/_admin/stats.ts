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
  let aggTotalUsers = 0;
  let aggTotalBlocked = 0;
  let aggTotalGens = 0;
  let aggTotalGroups = 0;
  let aggTotalCommands = 0;
  let botActive = true;

  const commandMap = new Map<string, number>();
  const userMap = new Map<number, { first_name: string; username: string; telegram_id: number; command_count: number }>();
  const groupMap = new Map<number, any>();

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
        currentDb`SELECT COUNT(*)::integer as count FROM users`.catch(() => [{ count: 0 }]),
        currentDb`SELECT COUNT(*)::integer as count FROM users WHERE is_active = false`.catch(() => [{ count: 0 }]),
        currentDb`SELECT COUNT(*)::integer as count FROM generations`.catch(() => [{ count: 0 }]),
        currentDb`SELECT COUNT(*)::integer as count FROM group_metadata WHERE chat_id < 0`.catch(() => [{ count: 0 }]),
        currentDb`SELECT COUNT(*)::integer as count FROM command_logs`.catch(() => [{ count: 0 }]),
        currentDb`
          SELECT chat_id, title, members_count, admin_name, admin_username, invite_link, last_updated
          FROM group_metadata
          WHERE chat_id < 0
          ORDER BY members_count DESC
          LIMIT 15
        `.catch(() => []),
        currentDb`
          SELECT command, COUNT(*)::integer as count 
          FROM (SELECT command FROM command_logs ORDER BY id DESC LIMIT 10000) as cl 
          GROUP BY command 
          ORDER BY count DESC 
          LIMIT 15
        `.catch(() => []),
        currentDb`
          SELECT u.first_name, u.username, u.telegram_id, COUNT(c.id)::integer as command_count
          FROM (SELECT user_id, id FROM command_logs ORDER BY id DESC LIMIT 10000) as c
          JOIN users u ON c.user_id = u.id
          GROUP BY u.first_name, u.username, u.telegram_id
          ORDER BY command_count DESC
          LIMIT 10
        `.catch(() => []),
        currentDb`SELECT is_active FROM bot_state WHERE id = 1`.catch(() => [{ is_active: true }])
      ]);

      if (currentDb === dbs[0] && botStateResult.length > 0) {
        botActive = botStateResult[0].is_active;
      }

      const usersCnt = parseInt(usersCountResult[0]?.count, 10) || 0;
      const blockedCnt = parseInt(blockedCountResult[0]?.count, 10) || 0;
      const gensCnt = parseInt(gensCountResult[0]?.count, 10) || 0;
      const groupsCnt = parseInt(groupsCountResult[0]?.count, 10) || 0;
      const cmdsCnt = parseInt(totalCommandsResult[0]?.count, 10) || 0;

      // Users and groups: take highest or accumulate
      aggTotalUsers = Math.max(aggTotalUsers, usersCnt);
      aggTotalBlocked = Math.max(aggTotalBlocked, blockedCnt);
      aggTotalGroups = Math.max(aggTotalGroups, groupsCnt);

      // Commands and generations: sum across databases for total historical activity
      aggTotalCommands += cmdsCnt;
      aggTotalGens += gensCnt;

      // Aggregate top commands
      for (const tc of topCommands) {
        const cmdName = String(tc.command || "");
        if (cmdName) {
          commandMap.set(cmdName, (commandMap.get(cmdName) || 0) + (Number(tc.count) || 0));
        }
      }

      // Aggregate top users
      for (const tu of topUsers) {
        const tgId = Number(tu.telegram_id);
        if (tgId) {
          const existing = userMap.get(tgId);
          if (existing) {
            existing.command_count += (Number(tu.command_count) || 0);
          } else {
            userMap.set(tgId, {
              first_name: tu.first_name,
              username: tu.username,
              telegram_id: tgId,
              command_count: Number(tu.command_count) || 0
            });
          }
        }
      }

      // Aggregate top groups
      for (const tg of topGroups) {
        const cId = Number(tg.chat_id);
        if (cId && !groupMap.has(cId)) {
          groupMap.set(cId, tg);
        }
      }
    } catch (err: any) {
      console.error("Stats API error for current DB:", err?.message || err);
    }
  }

  const sortedTopCommands = Array.from(commandMap.entries())
    .map(([command, count]) => ({ command, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const sortedTopUsers = Array.from(userMap.values())
    .sort((a, b) => b.command_count - a.command_count)
    .slice(0, 5);

  const sortedTopGroups = Array.from(groupMap.values())
    .sort((a, b) => (b.members_count || 0) - (a.members_count || 0))
    .slice(0, 10);

  cachedStatsData = {
    totalUsers: aggTotalUsers,
    totalBlocked: aggTotalBlocked,
    totalGens: aggTotalGens,
    totalGroups: aggTotalGroups,
    totalCommands: aggTotalCommands,
    topCommands: sortedTopCommands,
    topUsers: sortedTopUsers,
    topGroups: sortedTopGroups,
    botActive,
    timestamp: Date.now()
  };
  lastStatsFetchTime = Date.now();
  return res.status(200).json(cachedStatsData);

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
