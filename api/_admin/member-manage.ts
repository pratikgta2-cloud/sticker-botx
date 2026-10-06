import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql, initDB } from "../../src/db/index.js";
import { BOT_TOKEN } from "../../src/config.js";
import { Bot } from "grammy";

let dbReady = false;
const bot = new Bot(BOT_TOKEN);

async function resolveUserId(userId: string | number): Promise<number | null> {
  const str = String(userId).trim().replace(/^@/, "");
  if (/^-?\d+$/.test(str)) {
    return Number(str);
  }
  // Try users table
  const uRows = await sql`SELECT telegram_id FROM users WHERE username ILIKE ${str} LIMIT 1`;
  if (uRows.length > 0 && uRows[0].telegram_id) return Number(uRows[0].telegram_id);
  // Try chat_messages table
  const mRows = await sql`SELECT user_id FROM chat_messages WHERE username ILIKE ${str} LIMIT 1`;
  if (mRows.length > 0 && mRows[0].user_id) return Number(mRows[0].user_id);
  return null;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const key = req.query.key || req.body?.key;
  if (key !== "Pratik8901" && key !== "Pratik6252") {
    return res.status(401).json({ error: "Unauthorized" });
  }

  if (!dbReady) {
    await initDB();
    dbReady = true;
  }

  const action = (req.query.action as string) || req.body?.action;

  try {
    // ─── Action: Add member to a group ───
    if (action === "add-member") {
      if (req.method !== "POST") {
        return res.status(405).json({ error: "POST required" });
      }
      const { chatId, userId } = req.body;
      if (!chatId || !userId) {
        return res.status(400).json({ error: "Missing chatId or userId" });
      }

      const numUser = await resolveUserId(userId);
      if (!numUser) {
        return res.status(400).json({ error: `User '${userId}' not found in database. Use their numeric Telegram ID instead.` });
      }

      // Bot needs to use unbanChatMember first to ensure user is not banned,
      // then use createChatInviteLink to create a personal invite link
      const numChat = Number(chatId);

      // Try to unban first (in case they were previously banned)
      try {
        await bot.api.unbanChatMember(numChat, numUser, { only_if_banned: true });
      } catch (e) {
        // Ignore — they might not be banned
      }

      // 1. Try direct add via approveChatJoinRequest first (if user sent join request)
      let directAdded = false;
      try {
        await bot.api.approveChatJoinRequest(numChat, numUser);
        directAdded = true;
      } catch (e) {
        // No pending request
      }

      // 2. Try creating invite link
      let inviteLinkUrl: string | null = null;
      if (!directAdded) {
        try {
          const inviteLink = await bot.api.createChatInviteLink(numChat, {
            member_limit: 1,
            name: `Admin-invite-${numUser}`,
            expire_date: Math.floor(Date.now() / 1000) + 86400, // 24 hours
          });
          inviteLinkUrl = inviteLink.invite_link;
        } catch (e: any) {
          // Try general chat invite link fallback
          try {
            const chatInfo = await bot.api.getChat(numChat) as any;
            inviteLinkUrl = chatInfo.invite_link || null;
            if (!inviteLinkUrl) {
              inviteLinkUrl = await bot.api.exportChatInviteLink(numChat);
            }
          } catch (e2: any) {
            return res.status(400).json({
              error: `Bot needs Admin rights in Group ${numChat} with "Invite Users via Link" permission.`
            });
          }
        }
      }

      // Get user info for logging
      let userName = `User ${numUser}`;
      try {
        const userRows = await sql`SELECT first_name, username FROM users WHERE telegram_id = ${numUser} LIMIT 1`;
        if (userRows.length > 0) {
          userName = userRows[0].first_name || userRows[0].username || userName;
        } else {
          const msgRows = await sql`SELECT first_name, username FROM chat_messages WHERE user_id = ${numUser} LIMIT 1`;
          if (msgRows.length > 0) userName = msgRows[0].first_name || msgRows[0].username || userName;
        }
      } catch (e) {}

      // Get group info for logging
      let groupTitle = `Chat ${numChat}`;
      try {
        const chatInfo = await bot.api.getChat(numChat) as any;
        groupTitle = chatInfo.title || groupTitle;
      } catch (e) {}

      console.log(`[MemberManage] Add member: ${userName} (${numUser}) → ${groupTitle} (${numChat}), directAdded=${directAdded}`);

      return res.status(200).json({
        success: true,
        directAdded,
        inviteLink: inviteLinkUrl,
        userName,
        groupTitle,
        message: directAdded
          ? `✅ ${userName} was directly added to ${groupTitle}`
          : `🔗 Personal invite link created for ${userName} to join ${groupTitle}`,
      });
    }

    // ─── Action: Approve join request ───
    if (action === "approve-request") {
      if (req.method !== "POST") {
        return res.status(405).json({ error: "POST required" });
      }
      const { chatId, userId } = req.body;
      if (!chatId || !userId) {
        return res.status(400).json({ error: "Missing chatId or userId" });
      }

      const numUser = await resolveUserId(userId);
      if (!numUser) {
        return res.status(400).json({ error: `User '${userId}' not found in database. Use their numeric Telegram ID instead.` });
      }
      const numChat = Number(chatId);

      await bot.api.approveChatJoinRequest(numChat, numUser);

      // Get user & group info for response
      let userName = `User ${numUser}`;
      let groupTitle = `Chat ${numChat}`;
      try {
        const userRows = await sql`SELECT first_name, username FROM users WHERE telegram_id = ${numUser} LIMIT 1`;
        if (userRows.length > 0) userName = userRows[0].first_name || userRows[0].username || userName;
      } catch (e) {}
      try {
        const chatInfo = await bot.api.getChat(numChat) as any;
        groupTitle = chatInfo.title || groupTitle;
      } catch (e) {}

      console.log(`[MemberManage] Approved join request: ${userName} (${numUser}) → ${groupTitle} (${numChat})`);

      return res.status(200).json({
        success: true,
        userName,
        groupTitle,
        message: `✅ Approved ${userName}'s join request to ${groupTitle}`,
      });
    }

    // ─── Action: Decline join request ───
    if (action === "decline-request") {
      if (req.method !== "POST") {
        return res.status(405).json({ error: "POST required" });
      }
      const { chatId, userId } = req.body;
      if (!chatId || !userId) {
        return res.status(400).json({ error: "Missing chatId or userId" });
      }

      const numUser = await resolveUserId(userId);
      if (!numUser) {
        return res.status(400).json({ error: `User '${userId}' not found in database.` });
      }
      const numChat = Number(chatId);

      await bot.api.declineChatJoinRequest(numChat, numUser);

      console.log(`[MemberManage] Declined join request: ${numUser} → ${numChat}`);

      return res.status(200).json({
        success: true,
        message: `❌ Declined join request from user ${numUser}`,
      });
    }

    // ─── Action: List groups (for dropdown selection) ───
    if (action === "list-groups") {
      const groupRows = await sql`
        WITH all_gcs AS (
          SELECT DISTINCT chat_id FROM (
            SELECT chat_id FROM group_metadata WHERE chat_id < 0
            UNION
            SELECT chat_id FROM generations WHERE chat_id < 0
            UNION
            SELECT chat_id FROM command_logs WHERE chat_id < 0
            UNION
            SELECT chat_id FROM user_chats WHERE chat_id < 0
            UNION
            SELECT group_id AS chat_id FROM chat_messages WHERE group_id < 0
          ) AS union_chats
        )
        SELECT 
          c.chat_id,
          COALESCE(
            gm.title, 
            (SELECT cm.chat_title FROM chat_messages cm WHERE cm.group_id = c.chat_id AND cm.chat_title IS NOT NULL AND cm.chat_title != '' ORDER BY cm.id DESC LIMIT 1),
            'Group ' || c.chat_id
          ) as title,
          COALESCE(gm.members_count, 0)::integer as members_count
        FROM all_gcs c
        LEFT JOIN group_metadata gm ON gm.chat_id = c.chat_id
        ORDER BY COALESCE(gm.title, 'ZZZZ') ASC
      `;
      return res.status(200).json({ success: true, groups: groupRows });
    }

    // ─── Action: Search users (for user picker) ───
    if (action === "search-users") {
      const q = (req.query.q as string) || "";
      let userRows;
      if (q) {
        const searchQ = `%${q}%`;
        userRows = await sql`
          SELECT id, telegram_id, first_name, username 
          FROM users 
          WHERE first_name ILIKE ${searchQ} 
             OR username ILIKE ${searchQ} 
             OR CAST(telegram_id AS TEXT) LIKE ${searchQ}
          ORDER BY first_name ASC 
          LIMIT 50
        `;
      } else {
        userRows = await sql`
          SELECT id, telegram_id, first_name, username 
          FROM users 
          ORDER BY id DESC 
          LIMIT 50
        `;
      }
      return res.status(200).json({ success: true, users: userRows });
    }

    return res.status(400).json({ error: `Unknown action: ${action}` });
  } catch (err: any) {
    console.error("[MemberManage] Error:", err);
    return res.status(500).json({ error: err.message || String(err) });
  }
}
