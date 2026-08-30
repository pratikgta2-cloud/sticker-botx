import { Context } from "grammy";
import { getUser, getUserChats, getUserActivityStats, getUserByUsername } from "../db/index.js";
import { isAdmin } from "./admin.js";

/**
 * Owner-only command to check profile and group chat details of any user.
 * Usage: /check <userid> or /check <@username>
 */
export async function checkHandler(ctx: Context) {
  const userId = ctx.from?.id;

  if (!isAdmin(userId)) {
    return;
  }

  const args = ctx.message?.text?.replace(/^\/check\s*/i, "").trim() || "";
  if (!args) {
    await ctx.reply(
      `❌ **Usage**:\n` +
      `• \`/check <userid>\`\n` +
      `• \`/check <@username>\` (must be registered in database)\n\n` +
      `Example: \`/check 8703900525\` or \`/check @username\``,
      { parse_mode: "Markdown" }
    );
    return;
  }

  let targetUserId = Number(args);

  if (isNaN(targetUserId)) {
    // Try to resolve from username
    try {
      const dbUser = await getUserByUsername(args);
      if (dbUser) {
        targetUserId = Number(dbUser.telegram_id);
      } else {
        await ctx.reply(`❌ Username **${args}** not found in the database.`, {
          parse_mode: "Markdown",
        });
        return;
      }
    } catch (err: any) {
      await ctx.reply(`❌ Error resolving username: ${err.message || err}`);
      return;
    }
  }

  const statusMsg = await ctx.reply("🔍 Fetching user database records...");

  try {
    const dbUser = await getUser(targetUserId);
    const stats = await getUserActivityStats(targetUserId);
    const chatIds = await getUserChats(targetUserId);

    let profileText = "";
    if (dbUser) {
      const usernameDisplay = dbUser.username ? `@${dbUser.username}` : "_None_";
      const statusDisplay = dbUser.is_active ? "🟢 Active" : "🔴 Banned/Inactive";
      const joinedDate = dbUser.created_at ? new Date(dbUser.created_at).toLocaleDateString() : "_Unknown_";

      profileText =
        `👤 **User Profile**:\n` +
        `• **First Name**: ${dbUser.first_name || "_Unknown_"}\n` +
        `• **Username**: ${usernameDisplay}\n` +
        `• **ID**: \`${targetUserId}\`\n` +
        `• **Status**: ${statusDisplay}\n` +
        `• **Joined**: ${joinedDate}\n\n`;
    } else {
      profileText =
        `👤 **User Profile**:\n` +
        `• **ID**: \`${targetUserId}\`\n` +
        `• *Profile not registered in database* (no direct private interactions yet).\n\n`;
    }

    const usageText =
      `📊 **Bot Interactions**:\n` +
      `• Commands Executed: **${stats.total_commands}**\n` +
      `• AI Images Generated: **${stats.total_generations}**\n\n`;

    let gcText = `👥 **Group Chats (${chatIds.length})**:\n`;

    if (chatIds.length === 0) {
      gcText += `_No group chats recorded for this user._`;
    } else {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        `🔍 Resolving group chat links for **${chatIds.length}** chats...`
      );

      for (let i = 0; i < chatIds.length; i++) {
        const chatId = chatIds[i];
        let chatName = `Chat ${chatId}`;
        let chatLink = "";

        try {
          const chat = await ctx.api.getChat(chatId);
          chatName = chat.title || chatName;

          if (chat.type !== "private") {
            if (chat.username) {
              chatLink = `https://t.me/${chat.username}`;
            } else {
              try {
                if (chat.invite_link) {
                  chatLink = chat.invite_link;
                } else {
                  const invite = await ctx.api.createChatInviteLink(chatId, { member_limit: 1 });
                  chatLink = invite.invite_link;
                }
              } catch {}
            }
          }
        } catch {
          chatName = `Unreachable Chat (${chatId})`;
        }

        const linkDisplay = chatLink ? `[Link](${chatLink})` : `_No link permissions_`;
        gcText += `${i + 1}. **${chatName}** (ID: \`${chatId}\`) — ${linkDisplay}\n`;
      }
    }

    const report =
      `🔍 **USER CHECK REPORT**\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      profileText +
      usageText +
      gcText;

    await ctx.api.editMessageText(ctx.chat!.id, statusMsg.message_id, report, {
      parse_mode: "Markdown",
      link_preview_options: { is_disabled: true },
    });
  } catch (err: any) {
    console.error("Check error:", err);
    await ctx.api.editMessageText(
      ctx.chat!.id,
      statusMsg.message_id,
      `❌ Check failed: ${err.message || err}`
    );
  }
}
