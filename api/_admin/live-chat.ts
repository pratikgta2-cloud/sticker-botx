import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql, initDB, logChatMessage, getSql2, initMemoryAndGenreTables, getAllReadDbs, writeAll, pendingDbWrites } from "../../src/db/index.js";
import { BOT_TOKEN } from "../../src/config.js";
import { bot } from "../../src/bot.js";
import { InputFile } from "grammy";
import { extractInstagramUrl, downloadInstagramReel } from "../../src/services/insta-reel.js";
import { extractYoutubeUrl, downloadYoutubeShort } from "../../src/services/yt-downloader.js";

let dbReady = false;
let sql2Ready = false;

const avatarCache = new Map<string, string>();
const fileUrlCache = new Map<string, string>();

async function getTelegramFilePath(fileId: string): Promise<string | null> {
  if (!fileId) return null;
  if (fileUrlCache.has(fileId)) return fileUrlCache.get(fileId)!;
  try {
    const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getFile?file_id=${fileId}`);
    if (!res.ok) return null;
    const json = await res.json();
    if (json.ok && json.result?.file_path) {
      const url = `https://api.telegram.org/file/bot${BOT_TOKEN}/${json.result.file_path}`;
      fileUrlCache.set(fileId, url);
      return url;
    }
  } catch (err) {
    console.error("[TELEGRAM-FILE-ERR]", err);
  }
  return null;
}

async function getTelegramUserAvatar(userId: number | string): Promise<string | null> {
  const uidStr = String(userId);
  if (!uidStr || uidStr === "0") return null;
  if (avatarCache.has(uidStr)) return avatarCache.get(uidStr)!;

  for (const db of getAllReadDbs()) {
    try {
      const rows = await db`SELECT avatar_url FROM users WHERE telegram_id = ${parseInt(uidStr, 10)}`;
      if (rows.length > 0 && rows[0].avatar_url) {
        avatarCache.set(uidStr, rows[0].avatar_url);
        return rows[0].avatar_url;
      }
    } catch (e) { }
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getUserProfilePhotos?user_id=${uidStr}&limit=1`);
    if (!res.ok) return null;
    const json = await res.json();
    if (json.ok && json.result?.photos?.length > 0 && json.result.photos[0]?.length > 0) {
      const fileId = json.result.photos[0][0].file_id;
      const avatarUrl = await getTelegramFilePath(fileId);
      if (avatarUrl) {
        avatarCache.set(uidStr, avatarUrl);
        writeAll(async (db) => {
          await db`UPDATE users SET avatar_url = ${avatarUrl} WHERE telegram_id = ${parseInt(uidStr, 10)}`;
        }).catch(() => { });
        return avatarUrl;
      }
    }
  } catch (err) {
    console.error("[TELEGRAM-AVATAR-ERR]", err);
  }
  return null;
}

// PERF FIX: bot info is static — cache forever instead of hitting Telegram API on every send
let cachedBotInfo: any = null;
async function getBotInfo() {
  if (cachedBotInfo) return cachedBotInfo;
  try {
    const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getMe`);
    const json = await res.json();
    if (json.ok) {
      cachedBotInfo = json.result;
      return cachedBotInfo;
    }
    return null;
  } catch (e) {
    return null;
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const key = req.query.key || req.body?.key;
  if (key !== "Pratik8901" && key !== "Pratik6252") {
    return res.status(401).json({ error: "Unauthorized" });
  }

  if (!dbReady) {
    await initDB().catch(() => { });
    dbReady = true;
  }
  const s2 = sql;
  if (!sql2Ready && getSql2()) sql2Ready = true;

  const action = (req.query.action || req.body?.action || "").toString();

  // DELETE: Delete message from Telegram & DB
  if (req.method === "DELETE" || action === "delete") {
    try {
      const body = req.body || {};
      const dbId = body.dbId || req.query.dbId;
      const dbIdBig = dbId ? (() => { try { return BigInt(String(dbId)); } catch { return null; } })() : null;
      let chatId = body.chatId || req.query.chatId;
      let telegramMsgId = body.telegramMsgId || req.query.telegramMsgId;

      if (dbIdBig !== null && (!telegramMsgId || !chatId)) {
        const rows = await s2`SELECT group_id, telegram_msg_id FROM chat_messages WHERE id = ${dbIdBig.toString()}`;
        if (rows.length > 0) {
          if (!chatId) chatId = rows[0].group_id;
          if (!telegramMsgId) telegramMsgId = rows[0].telegram_msg_id;
        }
      }

      let tgResult = null;
      if (chatId && telegramMsgId) {
        const tgRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/deleteMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: String(chatId),
            message_id: parseInt(String(telegramMsgId), 10)
          })
        });
        tgResult = await tgRes.json();
      }

      if (dbIdBig !== null) {
        const idStr = dbIdBig.toString();
        await s2`DELETE FROM chat_messages WHERE id = ${idStr}`;
        await sql`DELETE FROM chat_messages WHERE id = ${idStr}`;
      }

      return res.status(200).json({ success: true, message: "Message deleted from Telegram and DB", tgResult });
    } catch (err: any) {
      console.error("[LIVE-CHAT-DELETE-ERR]", err);
      return res.status(500).json({ error: err.message || "Failed to delete message" });
    }
  }

  // REACTION: Set emoji reaction on Telegram message
  if (action === "reaction") {
    try {
      const body = req.body || {};
      const chatId = body.chatId || req.query.chatId;
      const messageId = body.messageId || req.query.messageId;
      const emoji = body.emoji || req.query.emoji;

      if (!chatId || !messageId || !emoji) {
        return res.status(400).json({ error: "chatId, messageId, and emoji are required" });
      }

      const tgRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setMessageReaction`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: String(chatId),
          message_id: parseInt(String(messageId), 10),
          reaction: [{ type: "emoji", emoji: emoji }]
        })
      });

      const tgData = await tgRes.json();
      return res.status(200).json({ success: tgData.ok, result: tgData.result, emoji });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to set reaction" });
    }
  }

  // PIN: Pin message on Telegram
  if (action === "pin") {
    try {
      const body = req.body || {};
      let chatId = body.chatId || req.query.chatId;
      let messageId = body.messageId || req.query.messageId;
      const dbId = body.dbId || req.query.dbId;
      const dbIdBig = dbId ? (() => { try { return BigInt(String(dbId)); } catch { return null; } })() : null;

      if ((!chatId || !messageId) && dbIdBig !== null) {
        const rows = await s2`SELECT group_id, telegram_msg_id FROM chat_messages WHERE id = ${dbIdBig.toString()}`;
        if (rows.length > 0) {
          if (!chatId) chatId = rows[0].group_id;
          if (!messageId) messageId = rows[0].telegram_msg_id;
        }
      }

      if (!chatId || !messageId) {
        return res.status(400).json({ error: "chatId and messageId are required" });
      }

      let actualMsgId = parseInt(String(messageId), 10);
      let tgRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/pinChatMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: String(chatId),
          message_id: actualMsgId
        })
      });

      let tgData = await tgRes.json();
      // If Telegram returned error and messageId might be internal DB id, lookup telegram_msg_id
      if (!tgData.ok) {
        try {
          const actualMsgIdBig = (() => { try { return BigInt(String(messageId)); } catch { return null; } })();
          if (actualMsgIdBig !== null) {
            const rows = await s2`SELECT telegram_msg_id FROM chat_messages WHERE id = ${actualMsgIdBig.toString()} LIMIT 1`;
            if (rows.length > 0 && rows[0].telegram_msg_id && rows[0].telegram_msg_id !== actualMsgId) {
              actualMsgId = rows[0].telegram_msg_id;
              tgRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/pinChatMessage`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  chat_id: String(chatId),
                  message_id: actualMsgId
                })
              });
              tgData = await tgRes.json();
            }
          }
        } catch { }
      }

      return res.status(200).json({ success: tgData.ok, result: tgData.result, error: tgData.ok ? undefined : (tgData.description || "Failed to pin message") });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to pin message" });
    }
  }

  // BAN: Ban chat member
  if (action === "ban") {
    try {
      const body = req.body || {};
      const chatId = body.chatId || req.query.chatId;
      const userId = body.userId || req.query.userId;

      if (!chatId || !userId) {
        return res.status(400).json({ error: "chatId and userId are required" });
      }

      const tgRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/banChatMember`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: String(chatId),
          user_id: parseInt(String(userId), 10)
        })
      });

      const tgData = await tgRes.json();
      return res.status(200).json({ success: tgData.ok, result: tgData.result });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to ban member" });
    }
  }

  // RESTRICT: Restrict / mute member
  if (action === "restrict") {
    try {
      const body = req.body || {};
      const chatId = body.chatId || req.query.chatId;
      const userId = body.userId || req.query.userId;

      if (!chatId || !userId) {
        return res.status(400).json({ error: "chatId and userId are required" });
      }

      const tgRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/restrictChatMember`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: String(chatId),
          user_id: parseInt(String(userId), 10),
          permissions: { can_send_messages: false }
        })
      });

      const tgData = await tgRes.json();
      return res.status(200).json({ success: tgData.ok, result: tgData.result });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to restrict member" });
    }
  }

  // USER-INTEL: Fetch comprehensive user dossier (profile, stats, AI memory traits)
  if (action === "user-intel") {
    try {
      const userId = req.query.userId || req.body?.userId;
      if (!userId) return res.status(400).json({ error: "userId is required" });
      const uid = parseInt(String(userId), 10);

      // Ensure memory tables exist
      await initMemoryAndGenreTables(s2).catch(() => { });

      const [userRow] = await s2`SELECT * FROM users WHERE telegram_id = ${uid} LIMIT 1`.catch(() => [null]);
      const [msgStats] = await s2`SELECT COUNT(*)::bigint as total_messages FROM chat_messages WHERE user_id = ${uid}`.catch(() => [{ total_messages: 0 }]);
      const [cmdStats] = await s2`SELECT COUNT(*)::bigint as total_commands FROM command_logs cl JOIN users u ON u.id = cl.user_id WHERE u.telegram_id = ${uid}`.catch(() => [{ total_commands: 0 }]);
      const [genStats] = await s2`SELECT COUNT(*)::bigint as total_generations FROM generations g JOIN users u ON u.id = g.user_id WHERE u.telegram_id = ${uid}`.catch(() => [{ total_generations: 0 }]);

      const memories = await s2`
        SELECT fact_type, fact_text, confidence, reinforce_count, last_reinforced 
        FROM user_memory 
        WHERE user_id = ${uid} AND is_active = TRUE 
        ORDER BY id DESC 
        LIMIT 20
      `.catch(() => []);

      const insights = await s2`
        SELECT insight_category, insight_text, applied_status, last_updated 
        FROM user_learning_insights 
        WHERE user_id = ${uid} AND is_active = TRUE 
        ORDER BY id DESC 
        LIMIT 20
      `.catch(() => []);

      return res.status(200).json({
        success: true,
        user: userRow || { telegram_id: uid, first_name: "User", username: null },
        stats: {
          totalMessages: Number(msgStats?.total_messages || 0),
          totalCommands: Number(cmdStats?.total_commands || 0),
          totalGenerations: Number(genStats?.total_generations || 0),
        },
        memories: memories || [],
        insights: insights || []
      });
    } catch (err: any) {
      console.error("[USER-INTEL-ERR]", err);
      return res.status(500).json({ error: err.message || "Failed to fetch user dossier" });
    }
  }

  // GROUP-MEMBERS: Fetch all active members of a specific group
  if (action === "group-members") {
    try {
      const chatId = req.query.chatId || req.body?.chatId;
      if (!chatId) return res.status(400).json({ error: "chatId required" });
      const chatIdNum = parseInt(String(chatId), 10);

      // Fetch group admins from Telegram if bot is in group
      const adminIds = new Set<number>();
      try {
        const tgRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getChatAdministrators?chat_id=${chatId}`);
        const tgData = await tgRes.json();
        if (tgData.ok && Array.isArray(tgData.result)) {
          tgData.result.forEach((adm: any) => {
            if (adm.user?.id) adminIds.add(adm.user.id);
          });
        }
      } catch (e) { }

      let members: any[] = [];
      for (const d of getAllReadDbs()) {
        try {
          members = await d`
            SELECT 
              cm.user_id,
              COALESCE(MAX(cm.first_name), MAX(u.first_name), MAX(cm.username), 'Member') as first_name,
              COALESCE(MAX(cm.username), MAX(u.username), '') as username,
              COUNT(*)::bigint as message_count,
              MAX(cm.created_at) as last_seen,
              MAX(u.avatar_url) as avatar_url
            FROM chat_messages cm
            LEFT JOIN users u ON u.telegram_id = cm.user_id
            WHERE (cm.group_id = ${chatIdNum} OR cm.group_id::text = ${String(chatId)}) AND cm.is_from_bot = FALSE
            GROUP BY cm.user_id
            ORDER BY last_seen DESC NULLS LAST, message_count DESC
            LIMIT 2500
          `;
          if (members && members.length > 0) break;
        } catch { }
      }

      const formattedMembers = (members || []).map((m: any) => ({
        ...m,
        message_count: Number(m.message_count || 0),
        is_admin: adminIds.has(Number(m.user_id))
      }));

      return res.status(200).json({
        ok: true,
        chatId: chatIdNum,
        total: formattedMembers.length,
        members: formattedMembers
      });
    } catch (err: any) {
      console.error("[GROUP-MEMBERS-ERR]", err);
      return res.status(500).json({ error: err.message || "Failed to fetch group members" });
    }
  }

  // SPY-INTEL: Fetch bot rights, invite link, link counts
  if (action === "spy-intel") {
    try {
      const chatId = req.query.chatId || req.body?.chatId;
      if (!chatId) return res.status(400).json({ error: "chatId required" });

      const botInfo = await getBotInfo();
      let botMember: any = null;
      if (botInfo) {
        try {
          const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getChatMember?chat_id=${chatId}&user_id=${botInfo.id}`);
          const json = await res.json();
          if (json.ok) botMember = json.result;
        } catch (e) { }
      }

      let inviteLink = null;
      try {
        const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/exportChatInviteLink`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: String(chatId) })
        });
        const json = await res.json();
        if (json.ok) inviteLink = json.result;
      } catch (e) { }

      // Fallback check stored group invite link
      if (!inviteLink) {
        for (const d of getAllReadDbs()) {
          try {
            const metaRows = await d`SELECT invite_link FROM group_metadata WHERE chat_id = ${parseInt(String(chatId), 10)}`;
            if (metaRows.length > 0 && metaRows[0].invite_link) {
              inviteLink = metaRows[0].invite_link;
              break;
            }
          } catch (e) { }
        }
      }

      const rights = {
        is_admin: botMember ? (botMember.status === 'administrator' || botMember.status === 'creator') : false,
        can_delete_messages: botMember ? Boolean(botMember.can_delete_messages || botMember.status === 'creator') : false,
        can_restrict_members: botMember ? Boolean(botMember.can_restrict_members || botMember.status === 'creator') : false,
        can_pin_messages: botMember ? Boolean(botMember.can_pin_messages || botMember.status === 'creator') : false,
        can_invite_users: botMember ? Boolean(botMember.can_invite_users || botMember.status === 'creator') : false,
        can_promote_members: botMember ? Boolean(botMember.can_promote_members || botMember.status === 'creator') : false,
        status: botMember ? botMember.status : 'member'
      };

      let extractedLinksCount = 0;
      for (const d of getAllReadDbs()) {
        try {
          const linksCountRows = await d`SELECT COUNT(*)::bigint as total FROM extracted_links WHERE group_id = ${parseInt(String(chatId), 10)}`;
          extractedLinksCount = Number(linksCountRows[0]?.total || 0);
          if (extractedLinksCount > 0) break;
        } catch { }
      }

      if (extractedLinksCount === 0) {
        for (const d of getAllReadDbs()) {
          try {
            const msgLinkCountRows = await d`
              SELECT COUNT(*)::bigint as total FROM chat_messages 
              WHERE group_id = ${parseInt(String(chatId), 10)} AND (message LIKE '%http%' OR message LIKE '%t.me%' OR message LIKE '%telegram.me%' OR message LIKE '%@%')
            `;
            extractedLinksCount = Number(msgLinkCountRows[0]?.total || 0);
            if (extractedLinksCount > 0) break;
          } catch { }
        }
      }

      return res.status(200).json({
        ok: true,
        rights,
        inviteLink,
        extractedLinksCount
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to fetch spy intel" });
    }
  }

  // LINKS: Fetch extracted links for chat (combines extracted_links and chat_messages link extraction)
  if (action === "links") {
    try {
      const chatId = req.query.chatId || req.body?.chatId;
      const chatIdNum = chatId ? parseInt(String(chatId), 10) : 0;

      const linksMap = new Map<string, { url: string; sender: string; created_at: any }>();

      if (chatIdNum) {
        const dbLinks = await s2`SELECT url, sender, created_at FROM extracted_links WHERE group_id = ${chatIdNum} ORDER BY id DESC LIMIT 100`;
        dbLinks.forEach((l: any) => {
          if (l.url) linksMap.set(l.url, { url: l.url, sender: l.sender || 'Member', created_at: l.created_at });
        });

        const msgs = await s2`
          SELECT message, COALESCE(first_name, username, 'Member') as sender, created_at 
          FROM chat_messages 
          WHERE group_id = ${chatIdNum} AND (message LIKE '%http%' OR message LIKE '%t.me%' OR message LIKE '%telegram.me%' OR message LIKE '%@%')
          ORDER BY id DESC LIMIT 200
        `;

        const linkRegex = /(https?:\/\/[^\s]+|t\.me\/[^\s]+|telegram\.me\/[^\s]+|@[a-zA-Z0-9_]{5,})/gi;
        msgs.forEach((m: any) => {
          if (m.message) {
            const matches = m.message.match(linkRegex);
            if (matches) {
              matches.forEach((u: string) => {
                if (!linksMap.has(u)) {
                  linksMap.set(u, { url: u, sender: m.sender, created_at: m.created_at });
                }
              });
            }
          }
        });
      } else {
        const dbLinks = await s2`SELECT url, sender, created_at FROM extracted_links ORDER BY id DESC LIMIT 100`;
        dbLinks.forEach((l: any) => {
          if (l.url) linksMap.set(l.url, { url: l.url, sender: l.sender || 'Member', created_at: l.created_at });
        });
      }

      const links = Array.from(linksMap.values());
      return res.status(200).json({ ok: true, count: links.length, links });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  }

  // EXPORT: Export chat transcript JSON
  if (action === "export") {
    try {
      const chatId = req.query.chatId || req.body?.chatId;
      if (!chatId) return res.status(400).json({ error: "chatId required" });

      const chatIdNum = parseInt(String(chatId), 10);
      const msgs = await s2`SELECT * FROM chat_messages WHERE group_id = ${chatIdNum} ORDER BY id ASC`;
      const links = await s2`SELECT * FROM extracted_links WHERE group_id = ${chatIdNum} ORDER BY id ASC`;

      return res.status(200).json({
        ok: true,
        chatId,
        totalMessages: msgs.length,
        totalLinks: links.length,
        messages: msgs,
        extractedLinks: links,
        exportedAt: new Date().toISOString()
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  }

  // POST: Dispatch message as Telegram Bot (Text or Rich Media / Audio / Video / Photo)
  if (action === "send" || (req.method === "POST" && !action)) {
    try {
      const body = req.body || {};
      const chatId = body.chatId || req.query.chatId;
      const text = (body.text || req.query.text || "").trim();
      const mediaType = body.mediaType || req.query.mediaType; // 'photo' | 'audio' | 'voice' | 'video' | 'document' | 'animation'
      const mediaUrl = body.mediaUrl || req.query.mediaUrl;
      const mediaBase64 = body.mediaBase64 || req.query.mediaBase64;
      const filename = body.filename || req.query.filename || "file";
      const replyToMsgId = body.replyToMsgId || req.query.replyToMsgId;
      const replyToText = body.replyToText || req.query.replyToText;
      const replyToUserId = body.replyToUserId || req.query.replyToUserId;
      const replyToUserName = body.replyToUserName || req.query.replyToUserName;
      const replyToUsername = body.replyToUsername || req.query.replyToUsername;

      if (!chatId || (!text && !mediaUrl && !mediaBase64)) {
        return res.status(400).json({ error: "chatId and message text or media are required" });
      }

      const targetId = parseInt(String(chatId), 10);
      const botInfo = await getBotInfo();
      const botId = botInfo?.id || 8758582365;
      const botUsername = botInfo?.username || "PawPawKitten_bot";
      const botName = botInfo?.first_name || "Bot";

      // Auto-download Instagram Reels & YouTube Videos when posted in Live Chat
      let downloadedMediaBuf: Buffer | null = null;
      let downloadedMediaName: string = "reel.mp4";
      let downloadedMediaType: string = "video";
      let downloadedCaption: string = text;
      let isReelDownload = false;

      const instaUrl = (!mediaType && !mediaBase64 && !mediaUrl) ? extractInstagramUrl(text) : null;
      const ytUrl = (!mediaType && !mediaBase64 && !mediaUrl && !instaUrl) ? extractYoutubeUrl(text) : null;

      if (instaUrl) {
        try {
          console.log(`[LIVE-CHAT] Auto-downloading Instagram reel: ${instaUrl} for chat ${targetId}...`);
          const videoBuf = await downloadInstagramReel(instaUrl);
          if (videoBuf && videoBuf.length > 1000) {
            downloadedMediaBuf = videoBuf;
            downloadedMediaName = "reel.mp4";
            downloadedMediaType = "video";
            isReelDownload = true;

            // Strip the URL and commands so NO reel link is ever sent in the caption
            const cleanComment = text
              .replace(instaUrl, "")
              .replace(/^\/(?:reel|insta|ig|r)\s*/i, "")
              .replace(/https?:\/\/[^\s]+/gi, "")
              .trim();

            downloadedCaption = cleanComment || "";
            console.log(`[LIVE-CHAT] Successfully downloaded Instagram reel (${videoBuf.length} bytes)`);
          }
        } catch (instaErr: any) {
          console.warn("[LIVE-CHAT] Instagram reel download failed:", instaErr?.message);
        }

        // USER RULE: "i want ki reels ka link na jaye bas video jaye"
        // If it was a reel URL and downloading failed, NEVER send the link as text!
        if (!downloadedMediaBuf) {
          return res.status(400).json({
            error: "Reel video download nahi ho saki! Link private ya expired ho sakti hai. (Link GC me nahi bheji gayi)."
          });
        }
      } else if (ytUrl) {
        try {
          console.log(`[LIVE-CHAT] Auto-downloading YouTube video: ${ytUrl} for chat ${targetId}...`);
          const ytRes = await downloadYoutubeShort(ytUrl);
          if (ytRes?.buffer && ytRes.buffer.length > 1000) {
            downloadedMediaBuf = ytRes.buffer;
            downloadedMediaName = "short.mp4";
            downloadedMediaType = "video";

            const cleanComment = text
              .replace(ytUrl, "")
              .replace(/^\/(?:yt|ytdl|ytshort|shorts)\s*/i, "")
              .replace(/https?:\/\/[^\s]+/gi, "")
              .trim();

            downloadedCaption = cleanComment || "";
            console.log(`[LIVE-CHAT] Successfully downloaded YouTube video (${ytRes.buffer.length} bytes)`);
          }
        } catch (ytErr: any) {
          console.warn("[LIVE-CHAT] YouTube video download failed:", ytErr?.message);
        }

        if (!downloadedMediaBuf) {
          return res.status(400).json({
            error: "YouTube video download nahi ho saki. (Link GC me nahi bheji gayi)."
          });
        }
      }

      // If text is a bot command or AI prompt (and not handled by reel/video download), execute via bot command pipeline
      const isCmd = Boolean(body.isCommand) || text.startsWith("/") || /^(?:paw\s?paw|kitten|bot\b|mira\b)/i.test(text.trim());
      if (!downloadedMediaBuf && !mediaType && !mediaBase64 && !mediaUrl && isCmd) {
        try {
          const entities: any[] = [];
          if (text.startsWith("/")) {
            const cmdMatch = text.match(/^\/([a-zA-Z0-9_]+)(?:@\w+)?/);
            if (cmdMatch) {
              entities.push({
                type: "bot_command",
                offset: 0,
                length: cmdMatch[0].length
              });
            }
          }

          let chatTitle = "Chat";
          if (targetId < 0) {
            for (const d of getAllReadDbs()) {
              try {
                const gRows = await d`SELECT title FROM group_metadata WHERE chat_id = ${targetId} LIMIT 1`;
                if (gRows.length > 0 && gRows[0].title) {
                  chatTitle = gRows[0].title;
                  break;
                }
              } catch { }
            }
          }

          const syntheticUpdate: any = {
            update_id: Math.floor(Date.now() % 2147483647),
            message: {
              message_id: Math.floor(Date.now() % 2147483647),
              from: {
                id: 8247812602,
                is_bot: false,
                first_name: "Pratik",
                username: "Pratik6252"
              },
              chat: {
                id: targetId,
                type: String(chatId).startsWith("-100") ? "supergroup" : "private",
                title: chatTitle
              },
              date: Math.floor(Date.now() / 1000),
              text: text,
              entities: entities.length > 0 ? entities : undefined
            }
          };

          if (replyToMsgId) {
            const rawReplyId = String(replyToMsgId);
            const numId = parseInt(rawReplyId, 10);
            const bigReplyId = (() => { try { return BigInt(rawReplyId); } catch { return null; } })();
            if (!isNaN(numId) && numId > 0) {
              let replyRow: any = null;
              for (const d of getAllReadDbs()) {
                try {
                  const rows = bigReplyId !== null ? await d`
                    SELECT * FROM chat_messages 
                    WHERE (telegram_msg_id = ${numId} OR id = ${bigReplyId.toString()}) 
                    LIMIT 1
                  ` : await d`
                    SELECT * FROM chat_messages 
                    WHERE telegram_msg_id = ${numId} 
                    LIMIT 1
                  `;
                  if (rows.length > 0) {
                    replyRow = rows[0];
                    break;
                  }
                } catch { }
              }

              const rSenderId = replyRow?.user_id ? Number(replyRow.user_id) : (replyToUserId ? parseInt(String(replyToUserId), 10) : 1000000);
              const rFirstName = replyRow?.first_name || replyToUserName || "Member";
              const rUsername = replyRow?.username || replyToUsername || undefined;
              const rText = replyRow?.message || replyToText || "Message";

              const replyObj: any = {
                message_id: replyRow?.telegram_msg_id ? Number(replyRow.telegram_msg_id) : numId,
                from: {
                  id: rSenderId,
                  is_bot: replyRow ? Boolean(replyRow.is_from_bot) : false,
                  first_name: rFirstName,
                  username: rUsername
                },
                chat: syntheticUpdate.message.chat,
                date: Math.floor(Date.now() / 1000),
                text: rText
              };

              if (replyRow?.photo_file_id) {
                const pid = replyRow.photo_file_id;
                replyObj.photo = [
                  { file_id: pid, file_unique_id: `fid_${pid.slice(-8)}`, width: 1280, height: 720 }
                ];
              }

              if (replyRow?.sticker_file_id) {
                const sid = replyRow.sticker_file_id;
                replyObj.sticker = {
                  file_id: sid,
                  file_unique_id: `sid_${sid.slice(-8)}`,
                  width: 512,
                  height: 512,
                  is_animated: false,
                  is_video: false
                };
              }

              syntheticUpdate.message.reply_to_message = replyObj;
            }
          }

          await bot.handleUpdate(syntheticUpdate);
          if (pendingDbWrites.size > 0) {
            await Promise.race([
              Promise.allSettled(Array.from(pendingDbWrites)),
              new Promise((resolve) => setTimeout(resolve, 3000))
            ]);
          }
          return res.status(200).json({ success: true, commandExecuted: true, text });
        } catch (cmdErr: any) {
          console.error("[LIVE-CHAT-CMD-ERR]", cmdErr);
        }
      }

      // Check if media is being sent (including auto-downloaded Reels/Videos)
      let mediaInput: string | InputFile | null = null;
      let finalMediaType: string | null = mediaType || null;

      if (downloadedMediaBuf) {
        mediaInput = new InputFile(downloadedMediaBuf, downloadedMediaName);
        finalMediaType = downloadedMediaType;
      } else if (mediaBase64) {
        const cleanBase64 = String(mediaBase64).replace(/^data:[^;]+;base64,/, "");
        const buffer = Buffer.from(cleanBase64, "base64");
        const defaultExt = (mediaType === "audio" || mediaType === "voice") ? "mp3" : (mediaType === "video" ? "mp4" : "jpg");
        const safeName = filename.includes(".") ? filename : `${filename}.${defaultExt}`;
        mediaInput = new InputFile(buffer, safeName);
        finalMediaType = mediaType || (safeName.endsWith(".mp4") ? "video" : "photo");
      } else if (mediaUrl) {
        mediaInput = mediaUrl;
        finalMediaType = mediaType || "photo";
      }

      const extra: any = {};
      if (replyToMsgId) {
        const numId = parseInt(String(replyToMsgId), 10);
        if (!isNaN(numId) && numId > 0) {
          extra.reply_to_message_id = numId;
        }
      }
      if (downloadedMediaBuf) {
        if (downloadedCaption && downloadedCaption.trim().length > 0) {
          extra.caption = downloadedCaption;
          extra.parse_mode = "Markdown";
        }
      } else if (text) {
        extra.caption = text;
      }

      let sentMsg: any = null;

      if (mediaInput) {
        try {
          if (finalMediaType === "audio") {
            sentMsg = await bot.api.sendAudio(targetId, mediaInput, extra);
          } else if (finalMediaType === "voice") {
            sentMsg = await bot.api.sendVoice(targetId, mediaInput, extra);
          } else if (finalMediaType === "video") {
            sentMsg = await bot.api.sendVideo(targetId, mediaInput, extra);
          } else if (finalMediaType === "animation") {
            sentMsg = await bot.api.sendAnimation(targetId, mediaInput, extra);
          } else if (finalMediaType === "document") {
            sentMsg = await bot.api.sendDocument(targetId, mediaInput, extra);
          } else {
            // Default photo
            finalMediaType = "photo";
            sentMsg = await bot.api.sendPhoto(targetId, mediaInput, extra);
          }
        } catch (tgMediaErr: any) {
          // If failed with reply_to_message_id or parse_mode, retry without them
          if (extra.reply_to_message_id || extra.parse_mode) {
            delete extra.reply_to_message_id;
            delete extra.parse_mode;
            try {
              if (finalMediaType === "audio") sentMsg = await bot.api.sendAudio(targetId, mediaInput, extra);
              else if (finalMediaType === "voice") sentMsg = await bot.api.sendVoice(targetId, mediaInput, extra);
              else if (finalMediaType === "video") sentMsg = await bot.api.sendVideo(targetId, mediaInput, extra);
              else if (finalMediaType === "animation") sentMsg = await bot.api.sendAnimation(targetId, mediaInput, extra);
              else if (finalMediaType === "document") sentMsg = await bot.api.sendDocument(targetId, mediaInput, extra);
              else sentMsg = await bot.api.sendPhoto(targetId, mediaInput, extra);
            } catch (retryErr: any) {
              throw retryErr;
            }
          } else {
            throw tgMediaErr;
          }
        }
      } else {
        // Plain text message
        let payload: any = { chat_id: targetId, text: text };
        if (extra.reply_to_message_id) payload.reply_to_message_id = extra.reply_to_message_id;

        let tgRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        let tgData = await tgRes.json();

        if (!tgData.ok && payload.reply_to_message_id) {
          delete payload.reply_to_message_id;
          tgRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
          });
          tgData = await tgRes.json();
        }

        if (!tgData.ok) {
          return res.status(400).json({ error: tgData.description || "Failed to send Telegram message" });
        }
        sentMsg = tgData.result;
      }

      const msgId = sentMsg?.message_id;

      // Extract media file ID if applicable
      let savedFileId: string | null = null;
      let savedMediaUrl: string | null = null;

      if (sentMsg?.photo && Array.isArray(sentMsg.photo) && sentMsg.photo.length > 0) {
        savedFileId = sentMsg.photo[sentMsg.photo.length - 1].file_id;
      } else if (sentMsg?.audio?.file_id) {
        savedFileId = sentMsg.audio.file_id;
      } else if (sentMsg?.voice?.file_id) {
        savedFileId = sentMsg.voice.file_id;
      } else if (sentMsg?.video?.file_id) {
        savedFileId = sentMsg.video.file_id;
      } else if (sentMsg?.animation?.file_id) {
        savedFileId = sentMsg.animation.file_id;
      } else if (sentMsg?.document?.file_id) {
        savedFileId = sentMsg.document.file_id;
      }

      if (savedFileId) {
        savedMediaUrl = `/api/admin/media-proxy?fileId=${savedFileId}${finalMediaType ? `&type=${finalMediaType}` : ""}`;
      } else if (mediaUrl && !String(mediaUrl).startsWith("data:")) {
        savedMediaUrl = mediaUrl;
      }

      const messageContent = downloadedMediaBuf ? (downloadedCaption || "🎥 Reel Video") : (text || (finalMediaType ? `[${finalMediaType.toUpperCase()}]` : ""));

      // Save sent message to chat_messages DB
      await logChatMessage(
        targetId,
        botId,
        botUsername,
        messageContent,
        replyToText ? String(replyToText).slice(0, 50) : null,
        null,
        botName,
        "Chat",
        true,
        finalMediaType === "sticker" ? savedFileId : null,
        finalMediaType === "photo" ? savedFileId : null,
        savedMediaUrl,
        msgId
      );

      const createdMsg = {
        id: String(Date.now()),
        telegram_msg_id: msgId ? String(msgId) : null,
        group_id: String(targetId),
        user_id: String(botId),
        username: botUsername,
        first_name: botName,
        message: messageContent,
        reply_to: replyToText ? String(replyToText).slice(0, 50) : null,
        is_from_bot: true,
        created_at: new Date().toISOString(),
        sticker_file_id: finalMediaType === "sticker" ? savedFileId : null,
        photo_file_id: finalMediaType === "photo" ? savedFileId : null,
        media_url: savedMediaUrl,
        media_type: finalMediaType,
        avatar_url: "/mascot.png"
      };

      // Auto-pin message in chat if requested
      let isPinned = false;
      const shouldPin = Boolean(body.pin || req.query.pin);
      if (shouldPin && msgId && targetId) {
        try {
          const pinRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/pinChatMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: String(targetId),
              message_id: parseInt(String(msgId), 10)
            })
          });
          const pinData = await pinRes.json();
          isPinned = Boolean(pinData.ok);
          if (!pinData.ok) {
            console.warn("[LIVE-CHAT-AUTO-PIN-WARN]", pinData.description);
          }
        } catch (pinErr: any) {
          console.warn("[LIVE-CHAT-AUTO-PIN-ERR]", pinErr?.message);
        }
      }

      return res.status(200).json({
        success: true,
        messageId: msgId,
        mediaType: finalMediaType,
        mediaUrl: savedMediaUrl,
        reelDownloaded: isReelDownload,
        pinned: isPinned,
        message: createdMsg,
        result: sentMsg
      });
    } catch (err: any) {
      console.error("[LIVE-CHAT-SEND-ERR]", err);
      return res.status(500).json({ error: err.message || "Failed to dispatch message" });
    }
  }

  let cachedChatsSummary: any = null;
  let lastChatsSummaryTime = 0;
  let cachedMembersSummary: any = null;
  let lastMembersSummaryTime = 0;

  async function getCachedChatsSummary(db: any) {
    const now = Date.now();
    if (cachedChatsSummary && cachedChatsSummary.length > 0 && (now - lastChatsSummaryTime < 15000)) {
      return cachedChatsSummary;
    }
    for (const d of getAllReadDbs()) {
      try {
        const rows = await d`
        SELECT 
          cm.group_id,
          COALESCE(MAX(gm.title), MAX(cm.chat_title), 'Group ' || cm.group_id) as title,
          COALESCE(MAX(gm.members_count), 0)::bigint as members_count,
          COUNT(cm.id)::bigint as total_messages,
          MAX(cm.created_at) as last_active,
          MAX(cm.id)::bigint as max_id
        FROM (SELECT id, group_id, chat_title, created_at FROM chat_messages WHERE group_id < 0 ORDER BY id DESC LIMIT 2500) cm
        LEFT JOIN group_metadata gm ON gm.chat_id = cm.group_id
        GROUP BY cm.group_id
        ORDER BY last_active DESC
        LIMIT 200
      `;
        if (rows && rows.length > 0) {
          cachedChatsSummary = rows.map((r: any) => ({
            ...r,
            members_count: Number(r.members_count || 0),
            total_messages: Number(r.total_messages || 0)
          }));
          lastChatsSummaryTime = now;
          return cachedChatsSummary;
        }
      } catch { }
    }
    return cachedChatsSummary || [];
  }

  async function getCachedMembersSummary(db: any) {
    const now = Date.now();
    if (cachedMembersSummary && cachedMembersSummary.length > 0 && (now - lastMembersSummaryTime < 15000)) {
      return cachedMembersSummary;
    }
    for (const d of getAllReadDbs()) {
      try {
        const rows = await d`
        SELECT 
          u.telegram_id as user_id,
          COALESCE(u.first_name, u.username, 'User') as first_name,
          COALESCE(u.username, '') as username,
          COALESCE(dm_stats.dm_count, 0)::bigint as total_messages,
          COALESCE(dm_stats.last_dm, u.created_at) as last_active,
          dm_stats.max_id,
          u.avatar_url
        FROM users u
        LEFT JOIN (
          SELECT 
            user_id,
            COUNT(*)::bigint as dm_count,
            MAX(created_at) as last_dm,
            MAX(id)::bigint as max_id
          FROM chat_messages
          WHERE group_id > 0 AND is_from_bot = FALSE
          GROUP BY user_id
        ) dm_stats ON dm_stats.user_id = u.telegram_id
        WHERE u.is_active = TRUE
        ORDER BY dm_stats.last_dm DESC NULLS LAST, u.created_at DESC
        LIMIT 250
      `;
        if (rows && rows.length > 0) {
          cachedMembersSummary = rows.map((r: any) => ({
            ...r,
            total_messages: Number(r.total_messages || 0)
          }));
          lastMembersSummaryTime = now;
          return cachedMembersSummary;
        }
      } catch { }
    }
    return cachedMembersSummary || [];
  }

  let cachedBotStatus: any = null;
  let lastBotStatusTime = 0;
  const liveBotCheckCache = new Map<string, { status: string; at: number }>();

  async function verifyBotInChat(chatId: number, botId: number): Promise<boolean> {
    try {
      const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getChatMember`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, user_id: botId })
      });
      const json: any = await res.json();
      if (json.ok && json.result?.status) {
        return json.result.status !== "left" && json.result.status !== "kicked";
      }
    } catch { }
    return true; // assume active on API error to avoid false negatives
  }

  // Bot group status: event-sourced (bot added/kicked/left) + live Telegram verification
  async function getCachedBotStatus(db: any) {
    const now = Date.now();
    if (cachedBotStatus && (now - lastBotStatusTime < 15000)) return cachedBotStatus;
    const map: any = {};
    // 1) Event-sourced status
    try {
      const rows = await db`
        SELECT DISTINCT ON (chat_id) chat_id, chat_title, event_type, actor_name, created_at
        FROM group_events
        WHERE event_type IN ('bot_added', 'bot_kicked', 'bot_left')
        ORDER BY chat_id, created_at DESC
      `;
      (rows || []).forEach((r: any) => {
        map[String(r.chat_id)] = {
          status: r.event_type === "bot_added" ? "active" : (r.event_type === "bot_kicked" ? "kicked" : "left"),
          title: r.chat_title || null,
          by: r.actor_name || null,
          at: r.created_at,
          verified: false
        };
      });
    } catch { }
    // 2) Live Telegram verification for chats without fresh event data (max 15 per refresh, 10-min TTL)
    try {
      const botInfo = await getBotInfo();
      if (botInfo?.id) {
        const recentChats = await db`
          SELECT DISTINCT cm.group_id AS chat_id, MAX(cm.created_at) AS last_active
          FROM chat_messages cm WHERE cm.group_id < 0
          GROUP BY cm.group_id ORDER BY last_active DESC LIMIT 40`;
        let checked = 0;
        for (const ch of (recentChats || [])) {
          const gid = String(ch.chat_id);
          const known = map[gid];
          if (known && known.status === "kicked") continue; // stays kicked until a re-add event
          if (known && known.status === "active" && known.at && (now - new Date(known.at).getTime() < 86400000)) continue; // event <24h old
          const cached = liveBotCheckCache.get(gid);
          if (cached && (now - cached.at < 600000)) {
            map[gid] = { status: cached.status, title: known?.title || null, by: known?.by || null, at: known?.at || cached.at, verified: true };
            continue;
          }
          if (checked >= 15) {
            if (cached) map[gid] = { status: cached.status, title: known?.title || null, by: known?.by || null, at: known?.at || cached.at, verified: true };
            continue;
          }
          checked++;
          const ok = await verifyBotInChat(Number(ch.chat_id), botInfo.id);
          liveBotCheckCache.set(gid, { status: ok ? "active" : "left", at: now });
          map[gid] = { status: ok ? "active" : "left", title: known?.title || null, by: known?.by || null, at: known?.at || now, verified: true };
        }
      }
    } catch { }
    cachedBotStatus = map;
    lastBotStatusTime = now;
    return map;
  }

  let cachedKickedMembers: any = null;
  let lastKickedMembersTime = 0;

  async function getCachedKickedMembers(db: any) {
    const now = Date.now();
    if (cachedKickedMembers && (now - lastKickedMembersTime < 15000)) return cachedKickedMembers;
    try {
      const rows = await db`
        SELECT id, chat_id, chat_title, event_type, user_id, user_name, username, actor_name, created_at
        FROM group_events
        WHERE event_type IN ('member_kicked', 'member_banned', 'member_left', 'member_unbanned', 'bot_kicked', 'bot_left')
        ORDER BY created_at DESC
        LIMIT 60
      `;
      if (rows) {
        cachedKickedMembers = rows;
        lastKickedMembersTime = now;
        return rows;
      }
    } catch { }
    return cachedKickedMembers || [];
  }

  async function fetchMessagesQuery(
    chatId: string | null,
    userId: string | null,
    sinceIdBig: bigint | null,
    beforeIdBig: bigint | null,
    limit: number
  ) {
    let chatIdStr: string | null = null;
    if (chatId) {
      try { chatIdStr = BigInt(chatId).toString(); } catch { chatIdStr = null; }
    }
    let userIdStr: string | null = null;
    if (userId) {
      try { userIdStr = BigInt(userId).toString(); } catch { userIdStr = null; }
    }
    const sinceIdStr = sinceIdBig !== null ? sinceIdBig.toString() : null;
    const beforeIdStr = beforeIdBig !== null ? beforeIdBig.toString() : null;

    for (const d of getAllReadDbs()) {
      try {
        if (chatIdStr !== null) {
          if (sinceIdStr !== null) {
            return await d`
            SELECT cm.id, cm.group_id, cm.user_id, cm.username, 
                   COALESCE(cm.first_name, u.first_name, cm.username, 'Member') as first_name, 
                   cm.chat_title, cm.message, cm.reply_to, cm.is_from_bot, 
                   cm.sticker_file_id, cm.photo_file_id, cm.media_url, cm.telegram_msg_id, cm.created_at,
                   u.avatar_url
            FROM chat_messages cm
            LEFT JOIN users u ON u.telegram_id = cm.user_id
            WHERE cm.group_id = ${chatIdStr} AND cm.id > ${sinceIdStr}
            ORDER BY cm.id ASC
            LIMIT ${limit}
          `;
          } else if (beforeIdStr !== null) {
            const rows = await d`
            SELECT cm.id, cm.group_id, cm.user_id, cm.username, 
                   COALESCE(cm.first_name, u.first_name, cm.username, 'Member') as first_name, 
                   cm.chat_title, cm.message, cm.reply_to, cm.is_from_bot, 
                   cm.sticker_file_id, cm.photo_file_id, cm.media_url, cm.telegram_msg_id, cm.created_at,
                   u.avatar_url
            FROM chat_messages cm
            LEFT JOIN users u ON u.telegram_id = cm.user_id
            WHERE cm.group_id = ${chatIdStr} AND cm.id < ${beforeIdStr}
            ORDER BY cm.id DESC
            LIMIT ${limit}
          `;
            return rows.reverse();
          } else {
            const rows = await d`
            SELECT cm.id, cm.group_id, cm.user_id, cm.username, 
                   COALESCE(cm.first_name, u.first_name, cm.username, 'Member') as first_name, 
                   cm.chat_title, cm.message, cm.reply_to, cm.is_from_bot, 
                   cm.sticker_file_id, cm.photo_file_id, cm.media_url, cm.telegram_msg_id, cm.created_at,
                   u.avatar_url
            FROM chat_messages cm
            LEFT JOIN users u ON u.telegram_id = cm.user_id
            WHERE cm.group_id = ${chatIdStr}
            ORDER BY cm.id DESC
            LIMIT ${limit}
          `;
            return rows.reverse();
          }
        } else if (userIdStr !== null) {
          if (sinceIdStr !== null) {
            return await d`
            SELECT cm.id, cm.group_id, cm.user_id, cm.username, 
                   COALESCE(cm.first_name, u.first_name, cm.username, 'Member') as first_name, 
                   cm.chat_title, cm.message, cm.reply_to, cm.is_from_bot, 
                   cm.sticker_file_id, cm.photo_file_id, cm.media_url, cm.telegram_msg_id, cm.created_at,
                   u.avatar_url
            FROM chat_messages cm
            LEFT JOIN users u ON u.telegram_id = cm.user_id
            WHERE (cm.group_id = ${userIdStr} OR (cm.user_id = ${userIdStr} AND cm.group_id > 0)) AND cm.id > ${sinceIdStr}
            ORDER BY cm.id ASC
            LIMIT ${limit}
          `;
          } else if (beforeIdStr !== null) {
            const rows = await d`
            SELECT cm.id, cm.group_id, cm.user_id, cm.username, 
                   COALESCE(cm.first_name, u.first_name, cm.username, 'Member') as first_name, 
                   cm.chat_title, cm.message, cm.reply_to, cm.is_from_bot, 
                   cm.sticker_file_id, cm.photo_file_id, cm.media_url, cm.telegram_msg_id, cm.created_at,
                   u.avatar_url
            FROM chat_messages cm
            LEFT JOIN users u ON u.telegram_id = cm.user_id
            WHERE (cm.group_id = ${userIdStr} OR (cm.user_id = ${userIdStr} AND cm.group_id > 0)) AND cm.id < ${beforeIdStr}
            ORDER BY cm.id DESC
            LIMIT ${limit}
          `;
            return rows.reverse();
          } else {
            const rows = await d`
            SELECT cm.id, cm.group_id, cm.user_id, cm.username, 
                   COALESCE(cm.first_name, u.first_name, cm.username, 'Member') as first_name, 
                   cm.chat_title, cm.message, cm.reply_to, cm.is_from_bot, 
                   cm.sticker_file_id, cm.photo_file_id, cm.media_url, cm.telegram_msg_id, cm.created_at,
                   u.avatar_url
            FROM chat_messages cm
            LEFT JOIN users u ON u.telegram_id = cm.user_id
            WHERE (cm.group_id = ${userIdStr} OR (cm.user_id = ${userIdStr} AND cm.group_id > 0))
            ORDER BY cm.id DESC
            LIMIT ${limit}
          `;
            return rows.reverse();
          }
        } else {
          // All Live Stream
          if (sinceIdStr !== null) {
            return await d`
            SELECT cm.id, cm.group_id, cm.user_id, cm.username, 
                   COALESCE(cm.first_name, u.first_name, cm.username, 'Member') as first_name, 
                   cm.chat_title, cm.message, cm.reply_to, cm.is_from_bot, 
                   cm.sticker_file_id, cm.photo_file_id, cm.media_url, cm.telegram_msg_id, cm.created_at,
                   u.avatar_url
            FROM chat_messages cm
            LEFT JOIN users u ON u.telegram_id = cm.user_id
            WHERE cm.id > ${sinceIdStr}
            ORDER BY cm.id ASC
            LIMIT ${limit}
          `;
          } else if (beforeIdStr !== null) {
            const rows = await d`
            SELECT cm.id, cm.group_id, cm.user_id, cm.username, 
                   COALESCE(cm.first_name, u.first_name, cm.username, 'Member') as first_name, 
                   cm.chat_title, cm.message, cm.reply_to, cm.is_from_bot, 
                   cm.sticker_file_id, cm.photo_file_id, cm.media_url, cm.telegram_msg_id, cm.created_at,
                   u.avatar_url
            FROM chat_messages cm
            LEFT JOIN users u ON u.telegram_id = cm.user_id
            WHERE cm.id < ${beforeIdStr}
            ORDER BY cm.id DESC
            LIMIT ${limit}
          `;
            return rows.reverse();
          } else {
            const rows = await d`
            SELECT cm.id, cm.group_id, cm.user_id, cm.username, 
                   COALESCE(cm.first_name, u.first_name, cm.username, 'Member') as first_name, 
                   cm.chat_title, cm.message, cm.reply_to, cm.is_from_bot, 
                   cm.sticker_file_id, cm.photo_file_id, cm.media_url, cm.telegram_msg_id, cm.created_at,
                   u.avatar_url
            FROM chat_messages cm
            LEFT JOIN users u ON u.telegram_id = cm.user_id
            ORDER BY cm.id DESC
            LIMIT ${limit}
          `;
            return rows.reverse();
          }
        }
      } catch (e: any) {
        console.error("[LIVE-CHAT-QUERY-ERR]", e?.message || e);
      }
    }
    return [];
  }

  // SUMMARY: Fetch only sidebar summaries (fast cached query)
  if (action === "summary") {
    try {
      const [chats, members, botStatus, kickedMembers] = await Promise.all([
        getCachedChatsSummary(s2),
        getCachedMembersSummary(s2),
        getCachedBotStatus(s2),
        getCachedKickedMembers(s2)
      ]);
      return res.status(200).json({ ok: true, chats, members, botStatus, kickedMembers });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }

  // GET: Fetch telemetry (Instant Long-Polling or Ultra-Fast DB Query)
  try {
    res.setHeader("Cache-Control", "private, no-cache, no-transform");

    const chatId = req.query.chatId ? String(req.query.chatId).trim() : null;
    const userId = req.query.userId ? String(req.query.userId).trim() : null;
    let sinceIdBig: bigint | null = null;
    if (req.query.sinceId) {
      try {
        const raw = String(req.query.sinceId).trim();
        if (raw && raw !== "0" && /^\d+$/.test(raw)) {
          sinceIdBig = BigInt(raw);
        }
      } catch {
        sinceIdBig = null;
      }
    }

    let beforeIdBig: bigint | null = null;
    if (req.query.beforeId) {
      try {
        const raw = String(req.query.beforeId).trim();
        if (raw && raw !== "0" && /^\d+$/.test(raw)) {
          beforeIdBig = BigInt(raw);
        }
      } catch {
        beforeIdBig = null;
      }
    }

    const withSummary = req.query.withSummary === "true" || (sinceIdBig === null && beforeIdBig === null);
    const limit = Math.min(parseInt(String(req.query.limit || (beforeIdBig ? 60 : 100)), 10), 300);
    const waitMode = (req.query.wait === "true" || req.query.wait === "1") && sinceIdBig !== null && beforeIdBig === null;

    let messages: any[] = await fetchMessagesQuery(chatId, userId, sinceIdBig, beforeIdBig, limit);

    // If waitMode is enabled and no new messages yet, hold request up to 10s with 400ms check loop
    // PERF FIX: was 150ms (66 DB queries per long-poll) — 400ms keeps instant feel at 6x fewer queries
    if (waitMode && messages.length === 0) {
      const waitDeadline = Date.now() + 10000;
      while (Date.now() < waitDeadline) {
        await new Promise((r) => setTimeout(r, 400));
        messages = await fetchMessagesQuery(chatId, userId, sinceIdBig, beforeIdBig, limit);
        if (messages.length > 0) {
          break;
        }
      }
    }

    // Attach media URLs instantly with rich media types & preserve 64-bit IDs as string
    messages.forEach((m: any) => {
      m.id = String(m.id);
      if (m.group_id != null) m.group_id = String(m.group_id);
      if (m.user_id != null) m.user_id = String(m.user_id);
      if (m.telegram_msg_id != null) m.telegram_msg_id = String(m.telegram_msg_id);
      if (m.is_from_bot) {
        m.avatar_url = "/mascot.png";
      }
      const stickerFileId = m.sticker_file_id;
      const photoFileId = m.photo_file_id;
      const fileId = stickerFileId || photoFileId;
      const msgText = (m.message || "").toLowerCase();

      if (fileId) {
        m.media_url = `/api/admin?endpoint=media-proxy&fileId=${encodeURIComponent(fileId)}`;
        if (stickerFileId || msgText.startsWith("[sticker")) {
          m.media_type = "sticker";
        } else if (msgText.startsWith("[voice note") || msgText.includes("voice note")) {
          m.media_type = "voice";
        } else if (msgText.startsWith("[audio") || msgText.includes("audio:")) {
          m.media_type = "audio";
        } else if (msgText.startsWith("[video message") || msgText.startsWith("[video note")) {
          m.media_type = "video_note";
        } else if (msgText.startsWith("[gif") || msgText.startsWith("[animation")) {
          m.media_type = "animation";
        } else if (msgText.startsWith("[video")) {
          m.media_type = "video";
        } else if (msgText.startsWith("[document")) {
          m.media_type = "document";
        } else {
          m.media_type = "photo";
        }
      } else if (m.media_url) {
        if (m.media_url.includes(".webm") || m.media_url.includes(".mp4") || m.media_url.includes(".mov")) {
          m.media_type = "video";
        } else if (m.media_url.includes(".oga") || m.media_url.includes(".ogg") || m.media_url.includes(".mp3") || m.media_url.includes(".wav") || m.media_url.includes(".m4a")) {
          m.media_type = "audio";
        } else if (m.media_url.includes(".gif")) {
          m.media_type = "animation";
        } else if (m.media_url.includes(".webp")) {
          m.media_type = "sticker";
        } else if (m.media_url.includes(".pdf") || m.media_url.includes(".zip")) {
          m.media_type = "document";
        } else {
          m.media_type = "photo";
        }
      }
    });

    let chatsSummary = undefined;
    let membersSummary = undefined;
    let botStatusSummary: any = undefined;
    let kickedMembersSummary: any = undefined;

    if (withSummary) {
      const [chats, members, botStatus, kickedMembers] = await Promise.all([
        getCachedChatsSummary(s2),
        getCachedMembersSummary(s2),
        getCachedBotStatus(s2),
        getCachedKickedMembers(s2)
      ]);
      chatsSummary = chats;
      membersSummary = members;
      botStatusSummary = botStatus;
      kickedMembersSummary = kickedMembers;
    }

    return res.status(200).json({
      messages,
      ...(chatsSummary !== undefined ? { chats: chatsSummary } : {}),
      ...(membersSummary !== undefined ? { members: membersSummary } : {}),
      ...(botStatusSummary !== undefined ? { botStatus: botStatusSummary } : {}),
      ...(kickedMembersSummary !== undefined ? { kickedMembers: kickedMembersSummary } : {}),
      timestamp: Date.now()
    });
  } catch (err: any) {
    console.error("[LIVE-CHAT-API] Error:", err);
    return res.status(500).json({ error: "Failed to load live chat telemetry", details: err.message });
  }
}
