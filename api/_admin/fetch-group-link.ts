import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql, initDB } from "../../src/db/index.js";
import { BOT_TOKEN } from "../../src/config.js";
import { Bot } from "grammy";

let dbReady = false;
const bot = new Bot(BOT_TOKEN);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const key = req.query.key;
  if (key !== "Pratik8901" && key !== "Pratik6252") {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { chatId } = req.query;
  if (!chatId) {
    return res.status(400).json({ error: "Missing chatId" });
  }

  if (!dbReady) {
    await initDB();
    dbReady = true;
  }

  try {
    const chatNum = Number(chatId);
    
    // 1. Fetch group details from Telegram
    const chatInfo = await bot.api.getChat(chatNum) as any;
    let inviteLink = chatInfo.invite_link || null;

    // 2. Try exporting invite link if bot is administrator
    if (!inviteLink) {
      try {
        inviteLink = await bot.api.exportChatInviteLink(chatNum);
      } catch (e) {
        console.warn(`[FetchGroupLink] Could not export link for group ${chatId}:`, e);
      }
    }

    const title = chatInfo.title || "Group Chat";
    const membersCount = await bot.api.getChatMemberCount(chatNum);

    // Get admin details
    let adminName = null;
    let adminUsername = null;
    try {
      const admins = await bot.api.getChatAdministrators(chatNum);
      const creator = admins.find((a: any) => a.status === "creator");
      const chosenAdmin = creator || admins[0];
      if (chosenAdmin) {
        adminName = chosenAdmin.user.first_name || null;
        adminUsername = chosenAdmin.user.username || null;
      }
    } catch (e) {
      console.warn(`[FetchGroupLink] Could not get admins for group ${chatId}:`, e);
    }

    // 3. Update database
    await sql`
      INSERT INTO group_metadata (chat_id, title, members_count, admin_name, admin_username, invite_link, last_updated)
      VALUES (${chatNum}, ${title}, ${membersCount}, ${adminName}, ${adminUsername}, ${inviteLink}, now())
      ON CONFLICT (chat_id) DO UPDATE SET
        title = ${title},
        members_count = ${membersCount},
        admin_name = COALESCE(${adminName}, group_metadata.admin_name),
        admin_username = COALESCE(${adminUsername}, group_metadata.admin_username),
        invite_link = COALESCE(${inviteLink}, group_metadata.invite_link),
        last_updated = now()
    `;

    return res.status(200).json({
      success: true,
      chatId: chatNum,
      title,
      membersCount,
      adminName,
      adminUsername,
      inviteLink
    });
  } catch (err: any) {
    console.error("[FetchGroupLink] Error:", err);
    return res.status(500).json({ error: err.message });
  }
}
