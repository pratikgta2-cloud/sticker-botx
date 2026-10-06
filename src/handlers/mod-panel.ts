import { Context, InlineKeyboard } from "grammy";
import { isGroupAdmin } from "./group-admin.js";
import { sql, logGroupEvent } from "../db/index.js";
import { invalidateGroupSettingsCache } from "../services/anti-nuke.js";

interface BasicGroupSettings {
  slowModeSeconds: number;
  floodProtectionEnabled: boolean;
  massDeleteProtection: boolean;
  massInviteProtection: boolean;
  linkScannerEnabled: boolean;
}

async function getGroupModSettings(chatId: number): Promise<BasicGroupSettings> {
  try {
    const [row] = await sql`
      SELECT slow_mode_seconds, flood_protection_enabled, mass_delete_protection, mass_invite_protection, link_scanner_enabled
      FROM group_ai_moderation WHERE chat_id = ${chatId}
    `;
    if (!row) {
      return {
        slowModeSeconds: 0,
        floodProtectionEnabled: true,
        massDeleteProtection: true,
        massInviteProtection: true,
        linkScannerEnabled: true,
      };
    }
    return {
      slowModeSeconds: Number(row.slow_mode_seconds || 0),
      floodProtectionEnabled: row.flood_protection_enabled !== false,
      massDeleteProtection: row.mass_delete_protection !== false,
      massInviteProtection: row.mass_invite_protection !== false,
      linkScannerEnabled: row.link_scanner_enabled !== false,
    };
  } catch {
    return {
      slowModeSeconds: 0,
      floodProtectionEnabled: true,
      massDeleteProtection: true,
      massInviteProtection: true,
      linkScannerEnabled: true,
    };
  }
}

function getModMainKeyboard(targetUserId?: number, targetMsgId?: number): InlineKeyboard {
  const suffix = targetUserId ? `:${targetUserId}:${targetMsgId || 0}` : "";
  return new InlineKeyboard()
    .text("🔨 Quick Actions", `mod:actions${suffix}`)
    .text("⚙️ Group Settings", `mod:settings${suffix}`)
    .row()
    .text("📌 Messages", `mod:messages${suffix}`)
    .text("📋 Notes & Rules", `mod:notes${suffix}`)
    .row()
    .text("❌ Close Panel", "mod:close");
}

function getActionsKeyboard(targetUserId?: number, targetMsgId?: number): InlineKeyboard {
  const suffix = targetUserId ? `:${targetUserId}:${targetMsgId || 0}` : "";
  return new InlineKeyboard()
    .text("🔨 Ban User", `mod_act:ban${suffix}`)
    .text("🗑️ Delete+Ban", `mod_act:dban${suffix}`)
    .text("⏳ Temp Ban (2h)", `mod_act:tban${suffix}`)
    .row()
    .text("🔇 Mute User", `mod_act:mute${suffix}`)
    .text("🗑️ Delete+Mute", `mod_act:dmute${suffix}`)
    .text("⏳ Temp Mute (30m)", `mod_act:tmute${suffix}`)
    .row()
    .text("👢 Kick User", `mod_act:kick${suffix}`)
    .text("🗑️ Delete+Kick", `mod_act:dkick${suffix}`)
    .row()
    .text("⚠️ Warn User", `mod_act:warn${suffix}`)
    .text("🗑️ Delete+Warn", `mod_act:dwarn${suffix}`)
    .row()
    .text("🔁 Unban User", `mod_act:unban${suffix}`)
    .text("🔊 Unmute User", `mod_act:unmute${suffix}`)
    .row()
    .text("🔄 Reset Warns", `mod_act:resetwarns${suffix}`)
    .text("📊 Check Warns", `mod_act:warns${suffix}`)
    .row()
    .text("⬅️ Back to Menu", `mod:main${suffix}`);
}

function getSettingsKeyboard(chatId: number, targetUserId?: number, targetMsgId?: number) {
  return async () => {
    const s = await getGroupModSettings(chatId);
    const slowLabel = s.slowModeSeconds === 0 ? "OFF" : `${s.slowModeSeconds}s`;
    const suffix = targetUserId ? `:${targetUserId}:${targetMsgId || 0}` : "";
    return new InlineKeyboard()
      .text("🐌 Slow Mode", `mod_settings:slowmode${suffix}`)
      .text(`Current: ${slowLabel}`, `mod_settings:noop`)
      .row()
      .text(`${s.floodProtectionEnabled ? "🟢" : "🔴"} Anti-Flood`, `mod_settings:flood${suffix}`)
      .text(`${s.massDeleteProtection ? "🟢" : "🔴"} Anti-Delete`, `mod_settings:massdelete${suffix}`)
      .row()
      .text(`${s.massInviteProtection ? "🟢" : "🔴"} Anti-Invite`, `mod_settings:massinvite${suffix}`)
      .text(`${s.linkScannerEnabled ? "🟢" : "🔴"} Link Scanner`, `mod_settings:linkscan${suffix}`)
      .row()
      .text("⬅️ Back to Menu", `mod:main${suffix}`);
  };
}

function getMessagesKeyboard(targetUserId?: number, targetMsgId?: number): InlineKeyboard {
  const suffix = targetUserId ? `:${targetUserId}:${targetMsgId || 0}` : "";
  return new InlineKeyboard()
    .text("🧹 Purge Messages", `mod_msg:purge${suffix}`)
    .row()
    .text("📌 Pin Message", `mod_msg:pin${suffix}`)
    .text("📌 Unpin Message", `mod_msg:unpin${suffix}`)
    .row()
    .text("📌 Unpin All Messages", `mod_msg:unpinall${suffix}`)
    .text("❌ Delete Replied", `mod_msg:del${suffix}`)
    .row()
    .text("⬅️ Back to Menu", `mod:main${suffix}`);
}

function getNotesKeyboard(targetUserId?: number, targetMsgId?: number): InlineKeyboard {
  const suffix = targetUserId ? `:${targetUserId}:${targetMsgId || 0}` : "";
  return new InlineKeyboard()
    .text("📝 View All Notes", `mod_notes:list${suffix}`)
    .text("📜 View Rules", `mod_notes:rules${suffix}`)
    .row()
    .text("✏️ Save Note Help", `mod_notes:savenote${suffix}`)
    .text("🗑️ Clear Note Help", `mod_notes:clearnote${suffix}`)
    .row()
    .text("📜 Set Rules Help", `mod_notes:setrules${suffix}`)
    .text("🗑️ Clear All Rules", `mod_notes:clearrules${suffix}`)
    .row()
    .text("⬅️ Back to Menu", `mod:main${suffix}`);
}

export async function modPanelHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  if (!ctx.chat || ctx.chat.type === "private") {
    const botUsername = ctx.me?.username || "PawPawKitten_bot";
    const addUrl = `https://t.me/${botUsername}?startgroup=true&admin=change_info+restrict_members+delete_messages+pin_messages`;
    const kb = new InlineKeyboard()
      .url("➕ Add Paw Paw to Group as Admin", addUrl)
      .row()
      .text("⬅️ Main Menu", "menu:back");

    await ctx.reply(
      `🛡️ *GROUP SHIELD & MODERATION SUITE*\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `Paw Paw Bot features an enterprise-grade automated Shield and Admin Toolkit for Telegram groups:\n\n` +
      `🌊 *Anti-Flood:* Auto-restricts spammers (>5 msgs in 10s)\n` +
      `🔗 *Link Scanner:* Auto-deletes scam, phishing & crypto links\n` +
      `📨 *Anti-Invite:* Blocks mass Telegram joinchat/invite links\n` +
      `🐌 *Slow Mode:* Native customizable slow mode delay\n` +
      `🔨 *Admin Toolkit:* /ban, /mute, /kick, /warn, /pin, /purge, /del\n` +
      `📝 *Notes & Rules:* /save, /notes, /rules, /setrules\n\n` +
      `👉 *How to use:* Add Paw Paw Bot to your group as an administrator and send \`/mod\` or \`/shield\`!`,
      { parse_mode: "Markdown", reply_markup: kb, reply_to_message_id: replyToId }
    );
    return;
  }

  const repliedUser = ctx.message?.reply_to_message?.from;
  const targetUserId = repliedUser?.id;
  const targetUserName = repliedUser ? (repliedUser.first_name || repliedUser.username || `User ${targetUserId}`) : null;
  const targetMsgId = ctx.message?.reply_to_message?.message_id;

  const targetLine = targetUserId
    ? `🎯 *Target User:* [${targetUserName}](tg://user?id=${targetUserId}) (\`${targetUserId}\`)\n`
    : `🎯 *Target:* _None (Tip: Reply to a user's message with /mod for 1-click instant actions!)_\n`;

  const text =
    `🛡️ *GROUP MODERATION PANEL*\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n` +
    `👥 Group: *${ctx.chat.title || "Group"}*\n` +
    targetLine +
    `━━━━━━━━━━━━━━━━━━━━━\n` +
    `Select a section below:`;

  await ctx.reply(text, {
    parse_mode: "Markdown",
    reply_markup: getModMainKeyboard(targetUserId, targetMsgId),
    reply_to_message_id: replyToId,
  });
}

export async function modPanelCallbackHandler(ctx: Context) {
  const data = ctx.callbackQuery?.data;
  if (!data || !data.startsWith("mod")) return;

  if (!ctx.chat || ctx.chat.type === "private") {
    const botUsername = ctx.me?.username || "PawPawKitten_bot";
    const addUrl = `https://t.me/${botUsername}?startgroup=true&admin=change_info+restrict_members+delete_messages+pin_messages`;
    const kb = new InlineKeyboard()
      .url("➕ Add Paw Paw to Group as Admin", addUrl)
      .row()
      .text("⬅️ Main Menu", "menu:back");

    await ctx.editMessageText(
      `🛡️ *GROUP SHIELD & MODERATION SUITE*\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `Paw Paw Bot features an enterprise-grade automated Shield and Admin Toolkit for Telegram groups:\n\n` +
      `🌊 *Anti-Flood:* Auto-restricts spammers (>5 msgs in 10s)\n` +
      `🔗 *Link Scanner:* Auto-deletes scam, phishing & crypto links\n` +
      `📨 *Anti-Invite:* Blocks mass Telegram joinchat/invite links\n` +
      `🐌 *Slow Mode:* Native customizable slow mode delay\n` +
      `🔨 *Admin Toolkit:* /ban, /mute, /kick, /warn, /pin, /purge, /del\n` +
      `📝 *Notes & Rules:* /save, /notes, /rules, /setrules\n\n` +
      `👉 *How to use:* Add Paw Paw to your group as an administrator and send \`/mod\` or \`/shield\`!`,
      { parse_mode: "Markdown", reply_markup: kb }
    ).catch(() => {});
    await ctx.answerCallbackQuery().catch(() => {});
    return;
  }

  // Permission check for ALL moderation actions
  if (!(await isGroupAdmin(ctx))) {
    await ctx.answerCallbackQuery({
      text: "❌ Sirf Group Owner aur Group Admins hi is panel ko use kar sakte hain!",
      show_alert: true,
    }).catch(() => {});
    return;
  }

  const chatId = ctx.chat.id;

  // Extract target details from data if present (format: "action:subaction:targetUserId:targetMsgId")
  const parts = data.split(":");
  const mainCmd = parts[0];
  const subCmd = parts[1];
  const targetUserId = parts[2] ? parseInt(parts[2], 10) : undefined;
  const targetMsgId = parts[3] ? parseInt(parts[3], 10) : undefined;

  if (data === "mod:close") {
    await ctx.deleteMessage().catch(() => {});
    return;
  }

  // ── Main Menu Router ──
  if (mainCmd === "mod" && subCmd === "main") {
    const targetLine = targetUserId
      ? `🎯 *Target User:* \`${targetUserId}\`\n`
      : `🎯 *Target:* _None_\n`;

    await ctx.editMessageText(
      `🛡️ *GROUP MODERATION PANEL*\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n` +
      `👥 Group: *${ctx.chat.title || "Group"}*\n` +
      targetLine +
      `━━━━━━━━━━━━━━━━━━━━━\n` +
      `Select a section below:`,
      { parse_mode: "Markdown", reply_markup: getModMainKeyboard(targetUserId, targetMsgId) }
    ).catch(() => {});
    await ctx.answerCallbackQuery();
    return;
  }

  // ── Quick Actions View ──
  if (mainCmd === "mod" && subCmd === "actions") {
    const targetLine = targetUserId
      ? `🎯 *Active Target:* \`${targetUserId}\`\n⚡ _Clicking action buttons below will execute directly on target!_`
      : `⚠️ *No User Selected!*\n_Open /mod by replying to a user's message to execute 1-click ban/mute/warn._`;

    await ctx.editMessageText(
      `🔨 *QUICK MODERATION ACTIONS*\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n` +
      `${targetLine}\n` +
      `━━━━━━━━━━━━━━━━━━━━━`,
      { parse_mode: "Markdown", reply_markup: getActionsKeyboard(targetUserId, targetMsgId) }
    ).catch(() => {});
    await ctx.answerCallbackQuery();
    return;
  }

  // ── Execute Actions (mod_act:...) ──
  if (mainCmd === "mod_act") {
    const action = subCmd;

    if (!targetUserId) {
      await ctx.answerCallbackQuery({
        text: "⚠️ Koi user select nahi hai! Kisi user ke message pe /mod reply karo.",
        show_alert: true,
      });
      return;
    }

    try {
      if (action === "ban") {
        await ctx.banChatMember(targetUserId);
        logGroupEvent({ chatId, chatTitle: ctx.chat.title, eventType: "member_banned", userId: targetUserId, userName: `User ${targetUserId}`, actorName: ctx.from?.first_name || "Admin" });
        await ctx.answerCallbackQuery({ text: `🔨 User ${targetUserId} has been banned!`, show_alert: true });
        await ctx.reply(`🔨 *Action Executed:* User \`${targetUserId}\` ko group se ban kar diya gaya!`, { parse_mode: "Markdown" });
      } else if (action === "dban") {
        if (targetMsgId) await ctx.api.deleteMessage(chatId, targetMsgId).catch(() => {});
        await ctx.banChatMember(targetUserId);
        await ctx.answerCallbackQuery({ text: `🗑️ Message deleted & User ${targetUserId} banned!`, show_alert: true });
        await ctx.reply(`🗑️🔨 *Action Executed:* Message delete karke User \`${targetUserId}\` ko ban kar diya!`, { parse_mode: "Markdown" });
      } else if (action === "tban") {
        const untilDate = Math.floor(Date.now() / 1000) + 7200; // 2 hours
        await ctx.banChatMember(targetUserId, { until_date: untilDate });
        logGroupEvent({ chatId, chatTitle: ctx.chat.title, eventType: "member_banned", userId: targetUserId, userName: `User ${targetUserId}`, actorName: ctx.from?.first_name || "Admin" });
        await ctx.answerCallbackQuery({ text: `⏳ User ${targetUserId} temp-banned for 2 hours!`, show_alert: true });
        await ctx.reply(`⏳🔨 *Action Executed:* User \`${targetUserId}\` ko 2 ghante ke liye temp-ban kar diya!`, { parse_mode: "Markdown" });
      } else if (action === "mute") {
        await ctx.restrictChatMember(targetUserId, { can_send_messages: false });
        await ctx.answerCallbackQuery({ text: `🔇 User ${targetUserId} has been muted!`, show_alert: true });
        await ctx.reply(`🔇 *Action Executed:* User \`${targetUserId}\` ko mute kar diya gaya!`, { parse_mode: "Markdown" });
      } else if (action === "dmute") {
        if (targetMsgId) await ctx.api.deleteMessage(chatId, targetMsgId).catch(() => {});
        await ctx.restrictChatMember(targetUserId, { can_send_messages: false });
        await ctx.answerCallbackQuery({ text: `🗑️ Message deleted & User ${targetUserId} muted!`, show_alert: true });
        await ctx.reply(`🗑️🔇 *Action Executed:* Message delete karke User \`${targetUserId}\` ko mute kar diya!`, { parse_mode: "Markdown" });
      } else if (action === "tmute") {
        const untilDate = Math.floor(Date.now() / 1000) + 1800; // 30 mins
        await ctx.restrictChatMember(targetUserId, { can_send_messages: false }, { until_date: untilDate });
        await ctx.answerCallbackQuery({ text: `⏳ User ${targetUserId} temp-muted for 30 minutes!`, show_alert: true });
        await ctx.reply(`⏳🔇 *Action Executed:* User \`${targetUserId}\` ko 30 minutes ke liye mute kar diya!`, { parse_mode: "Markdown" });
      } else if (action === "kick") {
        await ctx.banChatMember(targetUserId);
        await ctx.unbanChatMember(targetUserId);
        logGroupEvent({ chatId, chatTitle: ctx.chat.title, eventType: "member_kicked", userId: targetUserId, userName: `User ${targetUserId}`, actorName: ctx.from?.first_name || "Admin" });
        await ctx.answerCallbackQuery({ text: `👢 User ${targetUserId} has been kicked!`, show_alert: true });
        await ctx.reply(`👢 *Action Executed:* User \`${targetUserId}\` ko group se kick kar diya!`, { parse_mode: "Markdown" });
      } else if (action === "dkick") {
        if (targetMsgId) await ctx.api.deleteMessage(chatId, targetMsgId).catch(() => {});
        await ctx.banChatMember(targetUserId);
        await ctx.unbanChatMember(targetUserId);
        await ctx.answerCallbackQuery({ text: `🗑️ Message deleted & User ${targetUserId} kicked!`, show_alert: true });
        await ctx.reply(`🗑️👢 *Action Executed:* Message delete karke User \`${targetUserId}\` ko kick kar diya!`, { parse_mode: "Markdown" });
      } else if (action === "warn" || action === "dwarn") {
        if (action === "dwarn" && targetMsgId) {
          await ctx.api.deleteMessage(chatId, targetMsgId).catch(() => {});
        }
        const reason = "Mod Panel Inline Warning";
        const [row] = await sql`
          INSERT INTO group_warns (chat_id, user_id, user_name, warn_count, reasons)
          VALUES (${chatId}, ${targetUserId}, ${`User ${targetUserId}`}, 1, ARRAY[${reason}])
          ON CONFLICT (chat_id, user_id) DO UPDATE
          SET warn_count = group_warns.warn_count + 1,
              reasons = array_append(group_warns.reasons, ${reason}),
              updated_at = now()
          RETURNING warn_count
        `;
        const count = row.warn_count;
        const MAX_WARNS = 3;
        if (count >= MAX_WARNS) {
          const untilDate = Math.floor(Date.now() / 1000) + 86400;
          await ctx.restrictChatMember(targetUserId, { can_send_messages: false }, { until_date: untilDate });
          await sql`DELETE FROM group_warns WHERE chat_id = ${chatId} AND user_id = ${targetUserId}`;
          await ctx.answerCallbackQuery({ text: `🚨 Warn limit reached! User ${targetUserId} muted for 24h.`, show_alert: true });
          await ctx.reply(`🚨 *WARN LIMIT REACHED (${count}/${MAX_WARNS})*\nUser \`${targetUserId}\` ko 24 ghante ke liye auto-mute kar diya gaya!`, { parse_mode: "Markdown" });
        } else {
          await ctx.answerCallbackQuery({ text: `⚠️ Warning ${count}/${MAX_WARNS} issued!`, show_alert: true });
          await ctx.reply(`⚠️ *WARNING ISSUED (${count}/${MAX_WARNS})*\nUser: \`${targetUserId}\`\n⚡ ${MAX_WARNS - count} warnings remaining before 24h mute!`, { parse_mode: "Markdown" });
        }
      } else if (action === "unban") {
        await ctx.unbanChatMember(targetUserId, { only_if_banned: true });
        logGroupEvent({ chatId, chatTitle: ctx.chat.title, eventType: "member_unbanned", userId: targetUserId, userName: `User ${targetUserId}`, actorName: ctx.from?.first_name || "Admin" });
        await ctx.answerCallbackQuery({ text: `✅ User ${targetUserId} unbanned!`, show_alert: true });
        await ctx.reply(`✅ *Action Executed:* User \`${targetUserId}\` ko unban kar diya gaya!`, { parse_mode: "Markdown" });
      } else if (action === "unmute") {
        await ctx.restrictChatMember(targetUserId, {
          can_send_messages: true,
          can_send_audios: true,
          can_send_documents: true,
          can_send_photos: true,
          can_send_videos: true,
          can_send_video_notes: true,
          can_send_voice_notes: true,
          can_send_polls: true,
          can_send_other_messages: true,
          can_add_web_page_previews: true,
        });
        await ctx.answerCallbackQuery({ text: `🔊 User ${targetUserId} unmuted!`, show_alert: true });
        await ctx.reply(`🔊 *Action Executed:* User \`${targetUserId}\` ko unmute kar diya gaya!`, { parse_mode: "Markdown" });
      } else if (action === "resetwarns") {
        await sql`DELETE FROM group_warns WHERE chat_id = ${chatId} AND user_id = ${targetUserId}`;
        await ctx.answerCallbackQuery({ text: `🔄 Warnings reset for User ${targetUserId}!`, show_alert: true });
        await ctx.reply(`🔄 *Action Executed:* User \`${targetUserId}\` ke saare warnings clear kar diye gaye!`, { parse_mode: "Markdown" });
      } else if (action === "warns") {
        const [row] = await sql`
          SELECT warn_count, reasons FROM group_warns
          WHERE chat_id = ${chatId} AND user_id = ${targetUserId}
        `;
        if (!row || row.warn_count === 0) {
          await ctx.answerCallbackQuery({ text: `🟢 User ${targetUserId} has 0 warnings! Clean record ✨`, show_alert: true });
        } else {
          const reasonsList = (row.reasons || []).map((r: string, i: number) => `${i + 1}. ${r}`).join("\n");
          await ctx.answerCallbackQuery();
          await ctx.reply(
            `⚠️ *WARNINGS RECORD for User \`${targetUserId}\`*\n` +
            `━━━━━━━━━━━━━━━━━━━━━\n` +
            `Total Warnings: *${row.warn_count} / 3*\n\n` +
            `Reasons:\n${reasonsList}\n` +
            `━━━━━━━━━━━━━━━━━━━━━`,
            { parse_mode: "Markdown" }
          );
        }
      }
    } catch (err: any) {
      console.error("[Mod Act Error]:", err?.message || err);
      await ctx.answerCallbackQuery({
        text: `❌ Action failed: ${err?.message || "Bot admin permissions check karo"}`,
        show_alert: true,
      });
    }
    return;
  }

  // ── Group Settings View & Toggles ──
  if (mainCmd === "mod" && subCmd === "settings") {
    const kb = await getSettingsKeyboard(chatId, targetUserId, targetMsgId)();
    const s = await getGroupModSettings(chatId);
    const slowLabel = s.slowModeSeconds === 0 ? "OFF" : `${s.slowModeSeconds}s`;
    await ctx.editMessageText(
      `⚙️ *GROUP MODERATION SETTINGS*\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `🐌 Slow Mode: *${slowLabel}*\n` +
      `🌊 Anti-Flood: *${s.floodProtectionEnabled ? "ON" : "OFF"}*\n` +
      `🗑️ Anti-Delete: *${s.massDeleteProtection ? "ON" : "OFF"}*\n` +
      `📨 Anti-Invite: *${s.massInviteProtection ? "ON" : "OFF"}*\n` +
      `🔗 Link Scanner: *${s.linkScannerEnabled ? "ON" : "OFF"}*\n\n` +
      `Click buttons below to toggle instantly:`,
      { parse_mode: "Markdown", reply_markup: kb }
    ).catch(() => {});
    await ctx.answerCallbackQuery();
    return;
  }

  if (mainCmd === "mod_settings") {
    const feature = subCmd;

    if (feature === "noop") {
      await ctx.answerCallbackQuery();
      return;
    }

    if (feature === "slowmode") {
      const suffix = targetUserId ? `:${targetUserId}:${targetMsgId || 0}` : "";
      await ctx.editMessageText(
        `🐌 *SLOW MODE SELECTOR*\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n` +
        `Choose slow mode duration:`,
        {
          parse_mode: "Markdown",
          reply_markup: new InlineKeyboard()
            .text("❌ OFF", `mod_slow:0${suffix}`)
            .text("30 seconds", `mod_slow:30${suffix}`)
            .row()
            .text("1 minute", `mod_slow:60${suffix}`)
            .text("5 minutes", `mod_slow:300${suffix}`)
            .row()
            .text("15 minutes", `mod_slow:900${suffix}`)
            .row()
            .text("⬅️ Back to Settings", `mod:settings${suffix}`),
        }
      ).catch(() => {});
      await ctx.answerCallbackQuery();
      return;
    }

    if (feature === "flood" || feature === "massdelete" || feature === "massinvite" || feature === "linkscan") {
      try {
        const current = await getGroupModSettings(chatId);
        if (feature === "flood") {
          const newVal = !current.floodProtectionEnabled;
          await sql`
            INSERT INTO group_ai_moderation (chat_id, flood_protection_enabled)
            VALUES (${chatId}, ${newVal})
            ON CONFLICT (chat_id) DO UPDATE SET flood_protection_enabled = ${newVal}, updated_at = now()
          `;
          invalidateGroupSettingsCache(chatId);
          await ctx.answerCallbackQuery({ text: `🌊 Anti-Flood set to ${newVal ? "ON 🟢" : "OFF 🔴"}` });
        } else if (feature === "massdelete") {
          const newVal = !current.massDeleteProtection;
          await sql`
            INSERT INTO group_ai_moderation (chat_id, mass_delete_protection)
            VALUES (${chatId}, ${newVal})
            ON CONFLICT (chat_id) DO UPDATE SET mass_delete_protection = ${newVal}, updated_at = now()
          `;
          invalidateGroupSettingsCache(chatId);
          await ctx.answerCallbackQuery({ text: `🗑️ Anti-Delete set to ${newVal ? "ON 🟢" : "OFF 🔴"}` });
        } else if (feature === "massinvite") {
          const newVal = !current.massInviteProtection;
          await sql`
            INSERT INTO group_ai_moderation (chat_id, mass_invite_protection)
            VALUES (${chatId}, ${newVal})
            ON CONFLICT (chat_id) DO UPDATE SET mass_invite_protection = ${newVal}, updated_at = now()
          `;
          invalidateGroupSettingsCache(chatId);
          await ctx.answerCallbackQuery({ text: `📨 Anti-Invite set to ${newVal ? "ON 🟢" : "OFF 🔴"}` });
        } else if (feature === "linkscan") {
          const newVal = !current.linkScannerEnabled;
          await sql`
            INSERT INTO group_ai_moderation (chat_id, link_scanner_enabled)
            VALUES (${chatId}, ${newVal})
            ON CONFLICT (chat_id) DO UPDATE SET link_scanner_enabled = ${newVal}, updated_at = now()
          `;
          invalidateGroupSettingsCache(chatId);
          await ctx.answerCallbackQuery({ text: `🔗 Link Scanner set to ${newVal ? "ON 🟢" : "OFF 🔴"}` });
        }

        const kb = await getSettingsKeyboard(chatId, targetUserId, targetMsgId)();
        const s = await getGroupModSettings(chatId);
        const slowLabel = s.slowModeSeconds === 0 ? "OFF" : `${s.slowModeSeconds}s`;
        await ctx.editMessageText(
          `⚙️ *GROUP MODERATION SETTINGS*\n` +
          `━━━━━━━━━━━━━━━━━━━━━\n\n` +
          `🐌 Slow Mode: *${slowLabel}*\n` +
          `🌊 Anti-Flood: *${s.floodProtectionEnabled ? "ON" : "OFF"}*\n` +
          `🗑️ Anti-Delete: *${s.massDeleteProtection ? "ON" : "OFF"}*\n` +
          `📨 Anti-Invite: *${s.massInviteProtection ? "ON" : "OFF"}*\n` +
          `🔗 Link Scanner: *${s.linkScannerEnabled ? "ON" : "OFF"}*\n\n` +
          `Click buttons below to toggle instantly:`,
          { parse_mode: "Markdown", reply_markup: kb }
        ).catch(() => {});
      } catch (err: any) {
        console.error("[mod_settings toggle error]:", err?.message || err);
        await ctx.answerCallbackQuery({ text: "⚠️ Could not update setting." }).catch(() => {});
      }
      return;
    }
  }

  // ── Slow Mode Selector ──
  if (mainCmd === "mod_slow") {
    try {
      const seconds = parseInt(subCmd, 10);
      await sql`
        INSERT INTO group_ai_moderation (chat_id, slow_mode_seconds)
        VALUES (${chatId}, ${seconds})
        ON CONFLICT (chat_id) DO UPDATE SET slow_mode_seconds = ${seconds}, updated_at = now()
      `;
      invalidateGroupSettingsCache(chatId);

      // Enforce natively in Telegram supergroup
      await (ctx.api.raw as any).setChatSlowModeDelay({ chat_id: chatId, slow_mode_delay: seconds }).catch((err: any) => {
        console.warn("[setChatSlowModeDelay error]:", err?.message || err);
      });

      const kb = await getSettingsKeyboard(chatId, targetUserId, targetMsgId)();
      const s = await getGroupModSettings(chatId);
      const slowLabel = s.slowModeSeconds === 0 ? "OFF" : `${s.slowModeSeconds}s`;
      await ctx.answerCallbackQuery({ text: `🐌 Slow mode set to ${slowLabel}!` });
      await ctx.editMessageText(
        `⚙️ *GROUP MODERATION SETTINGS*\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `🐌 Slow Mode: *${slowLabel}*\n` +
        `🌊 Anti-Flood: *${s.floodProtectionEnabled ? "ON" : "OFF"}*\n` +
        `🗑️ Anti-Delete: *${s.massDeleteProtection ? "ON" : "OFF"}*\n` +
        `📨 Anti-Invite: *${s.massInviteProtection ? "ON" : "OFF"}*\n` +
        `🔗 Link Scanner: *${s.linkScannerEnabled ? "ON" : "OFF"}*\n\n` +
        `Click buttons below to toggle instantly:`,
        { parse_mode: "Markdown", reply_markup: kb }
      ).catch(() => {});
    } catch (err: any) {
      console.error("[mod_slow error]:", err?.message || err);
      await ctx.answerCallbackQuery({ text: "⚠️ Could not set slow mode." }).catch(() => {});
    }
    return;
  }

  // ── Messages View ──
  if (mainCmd === "mod" && subCmd === "messages") {
    const targetLine = targetMsgId
      ? `🎯 *Replied Message ID:* \`${targetMsgId}\`\n⚡ _Clicking Pin / Delete / Purge below will execute directly on this message!_`
      : `⚠️ *No Message Replied!*\n_Open /mod as a reply to a message to pin, delete, or purge it with 1-click._`;

    await ctx.editMessageText(
      `📌 *MESSAGE MANAGEMENT*\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `${targetLine}\n` +
      `━━━━━━━━━━━━━━━━━━━━━`,
      { parse_mode: "Markdown", reply_markup: getMessagesKeyboard(targetUserId, targetMsgId) }
    ).catch(() => {});
    await ctx.answerCallbackQuery();
    return;
  }

  // ── Execute Message Actions (mod_msg:...) ──
  if (mainCmd === "mod_msg") {
    const action = subCmd;

    try {
      if (action === "pin") {
        if (!targetMsgId) {
          await ctx.answerCallbackQuery({ text: "⚠️ Pehle kisi message pe /mod reply karo!", show_alert: true });
          return;
        }
        await ctx.pinChatMessage(targetMsgId);
        await ctx.answerCallbackQuery({ text: "📌 Message successfully pinned!", show_alert: true });
        await ctx.reply(`📌 *Action Executed:* Message \`${targetMsgId}\` ko pin kar diya gaya!`, { parse_mode: "Markdown" });
      } else if (action === "unpin") {
        if (!targetMsgId) {
          await ctx.answerCallbackQuery({ text: "⚠️ Pehle kisi message pe /mod reply karo!", show_alert: true });
          return;
        }
        await ctx.unpinChatMessage(targetMsgId);
        await ctx.answerCallbackQuery({ text: "📌 Message unpinned!", show_alert: true });
        await ctx.reply(`📌 *Action Executed:* Message \`${targetMsgId}\` ko unpin kar diya gaya!`, { parse_mode: "Markdown" });
      } else if (action === "unpinall") {
        await ctx.unpinAllChatMessages();
        await ctx.answerCallbackQuery({ text: "📌 All messages unpinned!", show_alert: true });
        await ctx.reply("📌 *Action Executed:* Group ke saare pinned messages unpin kar diye gaye!", { parse_mode: "Markdown" });
      } else if (action === "del") {
        if (!targetMsgId) {
          await ctx.answerCallbackQuery({ text: "⚠️ Pehle kisi message pe /mod reply karo!", show_alert: true });
          return;
        }
        await ctx.api.deleteMessage(chatId, targetMsgId);
        await ctx.answerCallbackQuery({ text: "❌ Message deleted!", show_alert: true });
      } else if (action === "purge") {
        if (!targetMsgId) {
          await ctx.answerCallbackQuery({ text: "⚠️ Pehle starting message pe /mod reply karo!", show_alert: true });
          return;
        }
        const currentMsgId = ctx.callbackQuery.message?.message_id || targetMsgId;
        const msgIdsToDelete: number[] = [];
        for (let id = targetMsgId; id <= currentMsgId; id++) {
          msgIdsToDelete.push(id);
        }
        // Batch delete up to 100 messages
        const batch = msgIdsToDelete.slice(0, 100);
        await ctx.api.deleteMessages(chatId, batch).catch(() => {});
        await ctx.answerCallbackQuery({ text: `🧹 Purged ${batch.length} messages!`, show_alert: true });
      }
    } catch (err: any) {
      console.error("[Mod Msg Error]:", err?.message || err);
      await ctx.answerCallbackQuery({ text: `❌ Failed: ${err?.message || "Error"}`, show_alert: true });
    }
    return;
  }

  // ── Notes & Rules View ──
  if (mainCmd === "mod" && subCmd === "notes") {
    await ctx.editMessageText(
      `📋 *NOTES & RULES MANAGEMENT*\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📝 *Notes:* View & manage custom saved notes.\n` +
      `📜 *Rules:* View, set & clear group rules.\n\n` +
      `Select an option below:`,
      { parse_mode: "Markdown", reply_markup: getNotesKeyboard(targetUserId, targetMsgId) }
    ).catch(() => {});
    await ctx.answerCallbackQuery();
    return;
  }

  // ── Execute Notes & Rules Actions (mod_notes:...) ──
  if (mainCmd === "mod_notes") {
    const action = subCmd;

    if (action === "list") {
      try {
        const rows = await sql`SELECT note_name FROM group_notes WHERE chat_id = ${chatId}`;
        if (rows.length === 0) {
          await ctx.answerCallbackQuery({ text: "📝 No saved notes found in this group!", show_alert: true });
        } else {
          const list = rows.map((r: any) => `• \`#${r.note_name}\``).join("\n");
          await ctx.answerCallbackQuery();
          await ctx.reply(`📝 *SAVED GROUP NOTES*\n━━━━━━━━━━━━━━━━━━━━━\n${list}\n\n_Use /notes to view any note._`, { parse_mode: "Markdown" });
        }
      } catch {
        await ctx.answerCallbackQuery({ text: "❌ Notes load nahi ho paye!", show_alert: true });
      }
    } else if (action === "rules") {
      try {
        const [row] = await sql`SELECT rules_text FROM group_rules WHERE chat_id = ${chatId}`;
        if (!row) {
          await ctx.answerCallbackQuery({ text: "📜 No group rules set yet! Use /setrules.", show_alert: true });
        } else {
          await ctx.answerCallbackQuery();
          await ctx.reply(
            `📜 *GROUP RULES*\n━━━━━━━━━━━━━━━━━━━━━\n\n${row.rules_text}\n\n━━━━━━━━━━━━━━━━━━━━━`,
            { parse_mode: "Markdown" }
          );
        }
      } catch {
        await ctx.answerCallbackQuery({ text: "❌ Rules load nahi ho paye!", show_alert: true });
      }
    } else if (action === "clearrules") {
      try {
        await sql`DELETE FROM group_rules WHERE chat_id = ${chatId}`;
        await ctx.answerCallbackQuery({ text: "🗑️ All group rules deleted successfully!", show_alert: true });
        await ctx.reply("🗑️ *Group rules clear kar diye gaye!*", { parse_mode: "Markdown" });
      } catch {
        await ctx.answerCallbackQuery({ text: "❌ Rules clear fail ho gaya!", show_alert: true });
      }
    } else if (action === "savenote") {
      await ctx.answerCallbackQuery();
      await ctx.reply(
        `✏️ *How to Save a Note:*\n\n` +
        `Type: \`/save #notename [text]\`\n\n` +
        `*Example:*\n` +
        `\`/save #rules Welcome to our group! Please be respectful to everyone.\``,
        { parse_mode: "Markdown" }
      );
    } else if (action === "clearnote") {
      await ctx.answerCallbackQuery();
      await ctx.reply(
        `🗑️ *How to Delete a Note:*\n\n` +
        `Type: \`/clearnote #notename\`\n\n` +
        `*Example:*\n` +
        `\`/clearnote #rules\``,
        { parse_mode: "Markdown" }
      );
    } else if (action === "setrules") {
      await ctx.answerCallbackQuery();
      await ctx.reply(
        `📜 *How to Set Group Rules:*\n\n` +
        `Type: \`/setrules [rules text]\`\n\n` +
        `*Example:*\n` +
        `\`/setrules 1. Be polite\n2. No spam or self-promo\n3. Respect all admins\``,
        { parse_mode: "Markdown" }
      );
    }
    return;
  }
}
