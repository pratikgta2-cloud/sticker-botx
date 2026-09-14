import { Context } from "grammy";
import { getUser, getUserByUsername, getUserNameHistory, recordNameHistoryIfChanged, UserNameHistoryEntry } from "../db/index.js";
import { isSangMataBridgeConfigured, queryOfficialSangMata } from "../services/sangmata-bridge.js";

function escapeHtml(str: string = ""): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatDate(d: Date | string): string {
  try {
    const date = new Date(d);
    return date.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "Unknown";
  }
}

/**
 * SangMata-style Name and Username History Tracker.
 * Usage:
 *   /sg (reply to user)
 *   /sg <user_id>
 *   /sg <@username>
 *   /sg (on own message for self lookup)
 */
export async function historyHandler(ctx: Context) {
  const replyMessage = ctx.message?.reply_to_message;

  // If replying to a channel / anonymous sender
  if (replyMessage?.sender_chat) {
    await ctx.reply("❌ This message was sent by a channel or anonymous sender. History is only tracked for regular users.", {
      reply_to_message_id: ctx.message?.message_id,
    });
    return;
  }

  const replyUser = replyMessage?.from;
  const rawText = ctx.message?.text || "";
  const args = rawText.replace(/^\/(?:sg|history|namehistory|names)(?:@\w+)?\s*/i, "").trim();

  let targetUserId: number | null = null;
  let knownUser: { id: number; first_name?: string; last_name?: string; username?: string } | null = null;

  if (replyUser) {
    // 1. Target from reply
    targetUserId = replyUser.id;
    knownUser = {
      id: replyUser.id,
      first_name: replyUser.first_name,
      last_name: replyUser.last_name,
      username: replyUser.username,
    };
    // Ensure this current state is recorded in DB
    recordNameHistoryIfChanged(replyUser.id, replyUser.first_name, replyUser.last_name, replyUser.username).catch(() => {});
  } else if (args) {
    // 2. Target from argument: numeric ID or username
    const numericId = Number(args);
    if (!isNaN(numericId) && numericId > 0) {
      targetUserId = numericId;
    } else {
      // Lookup by username
      const cleanUsername = args.replace(/^@/, "").toLowerCase();
      try {
        const dbUser = await getUserByUsername(cleanUsername);
        if (dbUser) {
          targetUserId = Number(dbUser.telegram_id);
          knownUser = {
            id: targetUserId,
            first_name: dbUser.first_name,
            last_name: dbUser.last_name,
            username: dbUser.username,
          };
        } else {
          await ctx.reply(
            `❌ Username <b>@${escapeHtml(cleanUsername)}</b> not found in database.\n\n` +
            `💡 <i>Tip: The bot must share at least one group with the user to track them.</i>`,
            { parse_mode: "HTML", reply_to_message_id: ctx.message?.message_id }
          );
          return;
        }
      } catch (err: any) {
        await ctx.reply(`❌ Error looking up username: ${escapeHtml(err.message || String(err))}`);
        return;
      }
    }
  } else if (ctx.from) {
    // 3. Target is sender themselves
    targetUserId = ctx.from.id;
    knownUser = {
      id: ctx.from.id,
      first_name: ctx.from.first_name,
      last_name: ctx.from.last_name,
      username: ctx.from.username,
    };
    recordNameHistoryIfChanged(ctx.from.id, ctx.from.first_name, ctx.from.last_name, ctx.from.username).catch(() => {});
  }

  if (!targetUserId) {
    await ctx.reply(
      `ℹ️ <b>SangMata Name Tracker Usage:</b>\n\n` +
      `• Reply to any user with <code>/sg</code> or <code>/history</code>\n` +
      `• Use <code>/sg &lt;user_id&gt;</code>\n` +
      `• Use <code>/sg @username</code>\n` +
      `• Or just send <code>/sg</code> to view your own history`,
      { parse_mode: "HTML", reply_to_message_id: ctx.message?.message_id }
    );
    return;
  }

  // 1. If Official SangMata Bridge is configured, query official bot first!
  if (isSangMataBridgeConfigured()) {
    let statusMsg: any = null;
    try {
      statusMsg = await ctx.reply("🔍 <i>Querying official SangMata database...</i>", {
        parse_mode: "HTML",
        reply_to_message_id: ctx.message?.message_id,
      });

      const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 15000));
      const officialResponse = await Promise.race([queryOfficialSangMata(targetUserId), timeoutPromise]);
      if (officialResponse) {
        await ctx.api.editMessageText(
          ctx.chat!.id,
          statusMsg.message_id,
          `🔍 <b>Official SangMata Record:</b>\n━━━━━━━━━━━━━━━━━━━━━\n${escapeHtml(officialResponse)}\n━━━━━━━━━━━━━━━━━━━━━\n💡 <i>Fetched via Official SangMata Bridge</i>`,
          { parse_mode: "HTML" }
        );
        return;
      }

      // If official bot timed out or rate limited, silently delete status message and fallback to local DB
      await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});
    } catch (bridgeErr) {
      console.error("[SangMata] Bridge query failed, falling back to local DB:", bridgeErr);
      if (statusMsg) {
        await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});
      }
    }
  }

  // 2. Fetch history from local DB
  let history: UserNameHistoryEntry[] = await getUserNameHistory(targetUserId);

  // If no records in history table yet, check users table or knownUser
  if (history.length === 0) {
    const dbUser = await getUser(targetUserId);
    if (dbUser) {
      knownUser = {
        id: targetUserId,
        first_name: dbUser.first_name,
        last_name: dbUser.last_name,
        username: dbUser.username,
      };
      // Seed initial history record
      await recordNameHistoryIfChanged(targetUserId, dbUser.first_name, dbUser.last_name, dbUser.username);
      history = await getUserNameHistory(targetUserId);
    } else if (knownUser) {
      await recordNameHistoryIfChanged(targetUserId, knownUser.first_name, knownUser.last_name, knownUser.username);
      history = await getUserNameHistory(targetUserId);
    }
  }

  // Extract sequential name changes
  const nameChanges: { name: string; date: string }[] = [];
  let lastSeenName: string | null = null;

  for (const h of history) {
    const fullName = [h.first_name, h.last_name].filter(Boolean).join(" ").trim() || "No Name";
    if (fullName !== lastSeenName) {
      nameChanges.push({ name: fullName, date: formatDate(h.changed_at) });
      lastSeenName = fullName;
    }
  }

  // Extract sequential username changes
  const usernameChanges: { username: string; date: string }[] = [];
  let lastSeenUsername: string | null = null;

  for (const h of history) {
    const u = h.username ? `@${h.username}` : "No username";
    if (u !== lastSeenUsername) {
      usernameChanges.push({ username: u, date: formatDate(h.changed_at) });
      lastSeenUsername = u;
    }
  }

  // Current display details
  const latestEntry = history[history.length - 1];
  const currentFirst = knownUser?.first_name ?? latestEntry?.first_name ?? "";
  const currentLast = knownUser?.last_name ?? latestEntry?.last_name ?? "";
  const currentDisplayName = [currentFirst, currentLast].filter(Boolean).join(" ").trim() || `User ${targetUserId}`;
  const currentUsername = knownUser?.username ?? latestEntry?.username ?? null;

  // Build message
  let msg = `🔍 <b>SangMata — User History</b>\n`;
  msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
  msg += `👤 <b>User:</b> <a href="tg://user?id=${targetUserId}">${escapeHtml(currentDisplayName)}</a>\n`;
  msg += `🆔 <b>ID:</b> <code>${targetUserId}</code>\n`;
  if (currentUsername) {
    msg += `🏷 <b>Current Username:</b> @${escapeHtml(currentUsername)}\n`;
  }
  msg += `━━━━━━━━━━━━━━━━━━━━━\n\n`;

  // Name history section
  msg += `📜 <b>Name History:</b>\n`;
  if (nameChanges.length === 0) {
    msg += `• <i>No name records available yet.</i>\n\n`;
  } else if (nameChanges.length === 1) {
    msg += `1. [${nameChanges[0].date}] ${escapeHtml(nameChanges[0].name)}\n`;
    msg += `   └ <i>(No name changes detected yet)</i>\n\n`;
  } else {
    // Limit to latest 15 entries to avoid message overflow
    const displayNames = nameChanges.slice(-15);
    displayNames.forEach((item, idx) => {
      msg += `${idx + 1}. [${item.date}] ${escapeHtml(item.name)}\n`;
    });
    if (nameChanges.length > 15) {
      msg += `<i>...and ${nameChanges.length - 15} older name records.</i>\n`;
    }
    msg += `\n`;
  }

  // Username history section
  msg += `🏷 <b>Username History:</b>\n`;
  if (usernameChanges.length === 0) {
    msg += `• <i>No username records available yet.</i>\n\n`;
  } else if (usernameChanges.length === 1) {
    msg += `1. [${usernameChanges[0].date}] ${escapeHtml(usernameChanges[0].username)}\n`;
    msg += `   └ <i>(No username changes detected yet)</i>\n\n`;
  } else {
    const displayUsernames = usernameChanges.slice(-15);
    displayUsernames.forEach((item, idx) => {
      msg += `${idx + 1}. [${item.date}] ${escapeHtml(item.username)}\n`;
    });
    if (usernameChanges.length > 15) {
      msg += `<i>...and ${usernameChanges.length - 15} older username records.</i>\n`;
    }
    msg += `\n`;
  }

  msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
  msg += `💡 <i>History is recorded automatically in groups where this bot is present.</i>`;

  await ctx.reply(msg, {
    parse_mode: "HTML",
    reply_to_message_id: ctx.message?.message_id,
  });
}
