import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql, initDB } from "../../src/db/index.js";
import { BOT_TOKEN } from "../../src/config.js";
import { Bot } from "grammy";

let dbReady = false;
const bot = new Bot(BOT_TOKEN);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const key = req.query.key;
  if (key !== "Pratik8901") {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { message, target } = req.body;
  if (!message || !target) {
    return res.status(400).json({ error: "Missing parameter message or target" });
  }

  if (!dbReady) {
    await initDB();
    dbReady = true;
  }

  try {
    let targets: { telegram_id: string; first_name: string | null; username: string | null }[] = [];

    const getGroupTargets = async () => {
      const groupRows = await sql`
        SELECT DISTINCT all_chats.chat_id, COALESCE(gm.title, 'Group Chat') as title
        FROM (
          SELECT chat_id FROM group_metadata WHERE chat_id < 0
          UNION
          SELECT chat_id FROM user_chats WHERE chat_id < 0
          UNION
          SELECT chat_id FROM command_logs WHERE chat_id < 0
          UNION
          SELECT chat_id FROM generations WHERE chat_id < 0
          UNION
          SELECT group_id as chat_id FROM chat_messages WHERE group_id < 0
        ) AS all_chats
        LEFT JOIN group_metadata gm ON all_chats.chat_id = gm.chat_id
      `;
      return groupRows.map(g => ({
        telegram_id: g.chat_id.toString(),
        first_name: g.title,
        username: null
      }));
    };

    const getUserTargets = async () => {
      const userRows = await sql`
        SELECT telegram_id, first_name, username FROM users WHERE is_active = true AND telegram_id > 0
      `;
      return userRows.map(u => ({
        telegram_id: u.telegram_id.toString(),
        first_name: u.first_name,
        username: u.username
      }));
    };

    if (target === "all") {
      const users = await getUserTargets();
      const groups = await getGroupTargets();
      targets = [...users, ...groups];
    } else if (target === "users") {
      targets = await getUserTargets();
    } else if (target === "groups") {
      targets = await getGroupTargets();
    }

    if (targets.length === 0) {
      return res.status(200).json({ success: true, successCount: 0, failCount: 0, blockedCount: 0, totalCount: 0, deliveredGroups: [], message: "No targets found" });
    }

    const broadcastId = `web_bc_${Date.now()}`;
    let successCount = 0;
    let failCount = 0;
    let blockedCount = 0;
    const deliveredGroups: { id: string; title: string }[] = [];

    const startTime = Date.now();
    const maxExecutionTime = 280000; // Allow up to 4.5 minutes on Vercel maxDuration 300
    
    for (const t of targets) {
      if (Date.now() - startTime > maxExecutionTime) {
        console.warn(`[BROADCAST] Approaching timeout threshold. Sent ${successCount}/${targets.length}`);
        break;
      }

      const targetId = Number(t.telegram_id);
      let sent = false;
      let lastError = "";

      // 1. Try sending with HTML formatting
      try {
        await bot.api.sendMessage(targetId, message, { parse_mode: "HTML" });
        sent = true;
      } catch (e1: any) {
        lastError = e1.message || String(e1);
        // If error is formatting entity related, try Markdown
        if (lastError.includes("entity") || lastError.includes("parse") || lastError.includes("tag")) {
          try {
            await bot.api.sendMessage(targetId, message, { parse_mode: "Markdown" });
            sent = true;
          } catch (e2: any) {
            lastError = e2.message || String(e2);
            // If Markdown also fails, try plain text
            try {
              await bot.api.sendMessage(targetId, message);
              sent = true;
            } catch (e3: any) {
              lastError = e3.message || String(e3);
            }
          }
        }
      }

      if (sent) {
        successCount++;
        if (targetId < 0) {
          deliveredGroups.push({ id: t.telegram_id, title: t.first_name || "Group Chat" });
        }
        sql`
          INSERT INTO broadcast_logs (broadcast_id, telegram_id, first_name, username, status, error_reason)
          VALUES (${broadcastId}, ${targetId}, ${t.first_name}, ${t.username}, 'delivered', null)
        `.catch(() => {});
      } else {
        const errorMsg = lastError || "Unknown error";
        if (errorMsg.includes("bot was blocked") || errorMsg.includes("user is deactivated") || errorMsg.includes("chat not found")) {
          blockedCount++;
          sql`
            INSERT INTO broadcast_logs (broadcast_id, telegram_id, first_name, username, status, error_reason)
            VALUES (${broadcastId}, ${targetId}, ${t.first_name}, ${t.username}, 'blocked', ${errorMsg.substring(0, 200)})
          `.catch(() => {});
          if (targetId > 0) {
            sql`
              UPDATE users SET is_active = false WHERE telegram_id = ${t.telegram_id}
            `.catch(() => {});
          }
        } else {
          failCount++;
          sql`
            INSERT INTO broadcast_logs (broadcast_id, telegram_id, first_name, username, status, error_reason)
            VALUES (${broadcastId}, ${targetId}, ${t.first_name}, ${t.username}, 'failed', ${errorMsg.substring(0, 200)})
          `.catch(() => {});
        }

        // Handle FloodWait rate limiting
        if (errorMsg.includes("FLOOD_WAIT") || errorMsg.includes("Too Many Requests")) {
          const match = errorMsg.match(/retry after (\d+)/i) || errorMsg.match(/(\d+)\s*seconds/i);
          const waitSecs = match ? parseInt(match[1], 10) : 5;
          console.warn(`[BROADCAST] FloodWait hit. Pausing for ${waitSecs}s...`);
          await new Promise(r => setTimeout(r, (waitSecs + 1) * 1000));
        }
      }

      await new Promise(r => setTimeout(r, 40));
    }

    return res.status(200).json({
      success: true,
      broadcastId,
      totalCount: targets.length,
      successCount,
      failCount,
      blockedCount,
      deliveredGroups
    });

  } catch (err: any) {
    console.error("Broadcast trigger error:", err);
    return res.status(500).json({ error: err.message });
  }
}
