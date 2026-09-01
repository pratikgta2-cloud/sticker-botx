import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql, initDB } from "../../src/db/index.js";
import { BOT_TOKEN } from "../../src/config.js";
import { Bot, InlineKeyboard } from "grammy";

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

  const { message, target, mediaType = "text", mediaUrl, buttonText, buttonUrl, pinMessage } = req.body;
  if ((!message && !mediaUrl) || !target) {
    return res.status(400).json({ error: "Missing required parameter message/mediaUrl or target" });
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

    // Build optional inline keyboard
    let replyMarkup: InlineKeyboard | undefined;
    if (buttonText && buttonUrl && buttonUrl.startsWith("http")) {
      replyMarkup = new InlineKeyboard().url(buttonText.trim(), buttonUrl.trim());
    }

    const broadcastId = `web_bc_${Date.now()}`;
    let successCount = 0;
    let failCount = 0;
    let blockedCount = 0;
    const deliveredGroups: { id: string; title: string }[] = [];

    const startTime = Date.now();
    const maxExecutionTime = 280000; // Allow up to 4.5 minutes on Vercel maxDuration 300
    const captionSnippet = (message || mediaUrl || "").substring(0, 150);

    for (const t of targets) {
      if (Date.now() - startTime > maxExecutionTime) {
        console.warn(`[BROADCAST] Approaching timeout threshold. Sent ${successCount}/${targets.length}`);
        break;
      }

      const targetId = Number(t.telegram_id);
      let sentMsgId: number | null = null;
      let lastError = "";

      // Helper for dispatching based on mediaType with format fallbacks
      const dispatchMessage = async (parseMode?: "HTML" | "Markdown") => {
        const extra: any = { reply_markup: replyMarkup };
        if (parseMode) extra.parse_mode = parseMode;

        if (mediaType === "photo" && mediaUrl) {
          if (message) extra.caption = message;
          return await bot.api.sendPhoto(targetId, mediaUrl, extra);
        } else if (mediaType === "video" && mediaUrl) {
          if (message) extra.caption = message;
          return await bot.api.sendVideo(targetId, mediaUrl, extra);
        } else if (mediaType === "animation" && mediaUrl) {
          if (message) extra.caption = message;
          return await bot.api.sendAnimation(targetId, mediaUrl, extra);
        } else if (mediaType === "document" && mediaUrl) {
          if (message) extra.caption = message;
          return await bot.api.sendDocument(targetId, mediaUrl, extra);
        } else if (mediaType === "audio" && mediaUrl) {
          if (message) extra.caption = message;
          return await bot.api.sendAudio(targetId, mediaUrl, extra);
        } else {
          // Text message
          extra.link_preview_options = { is_disabled: false };
          return await bot.api.sendMessage(targetId, message || mediaUrl || "📢 Broadcast", extra);
        }
      };

      // 1. Try sending with HTML formatting
      try {
        const resMsg = await dispatchMessage("HTML");
        sentMsgId = resMsg.message_id;
      } catch (e1: any) {
        lastError = e1.message || String(e1);
        // If error is formatting entity related, try Markdown
        if (lastError.includes("entity") || lastError.includes("parse") || lastError.includes("tag") || lastError.includes("can't parse")) {
          try {
            const resMsg = await dispatchMessage("Markdown");
            sentMsgId = resMsg.message_id;
          } catch (e2: any) {
            lastError = e2.message || String(e2);
            // If Markdown also fails, try plain text without parse_mode
            try {
              const resMsg = await dispatchMessage(undefined);
              sentMsgId = resMsg.message_id;
            } catch (e3: any) {
              lastError = e3.message || String(e3);
            }
          }
        }
      }

      if (sentMsgId !== null) {
        successCount++;
        if (targetId < 0) {
          deliveredGroups.push({ id: t.telegram_id, title: t.first_name || "Group Chat" });
        }

        // Optional message pinning
        if (pinMessage && targetId < 0) {
          bot.api.pinChatMessage(targetId, sentMsgId, { disable_notification: true }).catch(() => {});
        }

        sql`
          INSERT INTO broadcast_logs (broadcast_id, telegram_id, first_name, username, status, error_reason, message_id, media_type, caption)
          VALUES (${broadcastId}, ${targetId}, ${t.first_name}, ${t.username}, 'delivered', null, ${sentMsgId}, ${mediaType}, ${captionSnippet})
        `.catch(() => {});
      } else {
        const errorMsg = lastError || "Unknown error";
        if (errorMsg.includes("bot was blocked") || errorMsg.includes("user is deactivated") || errorMsg.includes("chat not found")) {
          blockedCount++;
          sql`
            INSERT INTO broadcast_logs (broadcast_id, telegram_id, first_name, username, status, error_reason, message_id, media_type, caption)
            VALUES (${broadcastId}, ${targetId}, ${t.first_name}, ${t.username}, 'blocked', ${errorMsg.substring(0, 200)}, null, ${mediaType}, ${captionSnippet})
          `.catch(() => {});
          if (targetId > 0) {
            sql`
              UPDATE users SET is_active = false WHERE telegram_id = ${t.telegram_id}
            `.catch(() => {});
          }
        } else {
          failCount++;
          sql`
            INSERT INTO broadcast_logs (broadcast_id, telegram_id, first_name, username, status, error_reason, message_id, media_type, caption)
            VALUES (${broadcastId}, ${targetId}, ${t.first_name}, ${t.username}, 'failed', ${errorMsg.substring(0, 200)}, null, ${mediaType}, ${captionSnippet})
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
