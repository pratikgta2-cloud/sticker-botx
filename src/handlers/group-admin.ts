import { Context, InlineKeyboard } from "grammy";
import { sql, logGroupEvent, getUserByUsername } from "../db/index.js";
import { isOwner } from "../config.js";
import { getLangForContext } from "../utils/i18n.js";
import { replyEphemeral } from "../utils/ephemeral.js";

// ═══════════════════════════════════════
//  ADMIN PERMISSION HELPERS
// ═══════════════════════════════════════
const adminCache = new Map<string, { isAdmin: boolean; timestamp: number }>();
const ADMIN_CACHE_TTL = 30000; // 30s TTL

export async function isGroupAdmin(ctx: Context): Promise<boolean> {
  if (!ctx.chat || ctx.chat.type === "private") return false;
  if (!ctx.from) return false;
  if (isOwner(ctx.from.id)) return true;

  // Support Telegram anonymous group admin / channel post sender
  if (ctx.senderChat && ctx.senderChat.id === ctx.chat.id) return true;
  if (ctx.from.id === 1087968824) return true;

  const key = `${ctx.chat.id}:${ctx.from.id}`;
  const cached = adminCache.get(key);
  const now = Date.now();
  if (cached && now - cached.timestamp < ADMIN_CACHE_TTL) {
    return cached.isAdmin;
  }

  try {
    const member = await ctx.api.getChatMember(ctx.chat.id, ctx.from.id);
    const isAdmin = member.status === "administrator" || member.status === "creator";
    adminCache.set(key, { isAdmin, timestamp: now });
    return isAdmin;
  } catch {
    return false;
  }
}

export function parseDurationSeconds(timeStr: string): number {
  if (!timeStr) return 3600; // Default 1 hour
  const unit = timeStr.slice(-1).toLowerCase();
  const val = parseInt(timeStr.slice(0, -1), 10);
  if (isNaN(val)) return 3600;

  if (unit === "m") return val * 60;
  if (unit === "h") return val * 3600;
  if (unit === "d") return val * 86400;
  if (unit === "w") return val * 604800;
  return val;
}

export function extractDurationString(text: string, defaultDuration: string = "1h"): { durationStr: string; seconds: number } {
  const cleaned = text.replace(/^\/[a-zA-Z0-9_]+(@[a-zA-Z0-9_]+)?\s*/i, "");
  const match = cleaned.match(/\b(\d+)([smhdw])\b/i);
  if (match) {
    const val = parseInt(match[1], 10);
    const unit = match[2].toLowerCase();
    let seconds = 3600;
    if (unit === "s") seconds = val;
    else if (unit === "m") seconds = val * 60;
    else if (unit === "h") seconds = val * 3600;
    else if (unit === "d") seconds = val * 86400;
    else if (unit === "w") seconds = val * 604800;
    return { durationStr: `${val}${unit}`, seconds };
  }
  return { durationStr: defaultDuration, seconds: parseDurationSeconds(defaultDuration) };
}

export async function extractTargetUser(ctx: Context): Promise<{ userId: number; name: string; username?: string } | null> {
  if (ctx.message?.reply_to_message?.from) {
    const u = ctx.message.reply_to_message.from;
    return { userId: u.id, name: u.first_name || u.username || `User ${u.id}`, username: u.username };
  }

  // Check text_mention entity (e.g. user selected from mention autocomplete)
  const mentionEntity = ctx.message?.entities?.find((e: any) => e.type === "text_mention" && (e as any).user);
  if (mentionEntity && (mentionEntity as any).user) {
    const u = (mentionEntity as any).user;
    return { userId: u.id, name: u.first_name || u.username || `User ${u.id}`, username: u.username };
  }

  const rawText = ctx.message?.text || "";
  // Strip command and bot username at start (e.g. "/ban@PawPawKitten_bot " -> " ")
  const textWithoutCmd = rawText.replace(/^\/[a-zA-Z0-9_]+(@[a-zA-Z0-9_]+)?\s*/i, "");

  const matchId = textWithoutCmd.match(/\b(\d{6,12})\b/);
  if (matchId) {
    const targetId = parseInt(matchId[1], 10);
    return { userId: targetId, name: `User ${targetId}` };
  }

  const matchUser = textWithoutCmd.match(/@([a-zA-Z0-9_]{4,32})/);
  if (matchUser) {
    const cleanUsername = matchUser[1];
    const botUsername = ctx.me?.username || "";
    if (botUsername && cleanUsername.toLowerCase() === botUsername.toLowerCase()) {
      return null;
    }

    try {
      const dbUser = await getUserByUsername(cleanUsername);
      if (dbUser?.telegram_id) {
        return {
          userId: Number(dbUser.telegram_id),
          name: dbUser.first_name || `@${cleanUsername}`,
          username: cleanUsername,
        };
      }
      const [row] = await sql`
        SELECT telegram_id, first_name, username FROM users
        WHERE LOWER(username) = LOWER(${cleanUsername})
        LIMIT 1
      `;
      if (row?.telegram_id) {
        return {
          userId: Number(row.telegram_id),
          name: row.first_name || `@${cleanUsername}`,
          username: cleanUsername,
        };
      }
      const [chatRow] = await sql`
        SELECT user_id, first_name, username FROM chat_messages
        WHERE LOWER(username) = LOWER(${cleanUsername})
        ORDER BY id DESC LIMIT 1
      `;
      if (chatRow?.user_id) {
        return {
          userId: Number(chatRow.user_id),
          name: chatRow.first_name || `@${cleanUsername}`,
          username: cleanUsername,
        };
      }
      const [afkRow] = await sql`
        SELECT telegram_id, first_name, username FROM afk_status
        WHERE LOWER(username) = LOWER(${cleanUsername})
        LIMIT 1
      `;
      if (afkRow?.telegram_id) {
        return {
          userId: Number(afkRow.telegram_id),
          name: afkRow.first_name || `@${cleanUsername}`,
          username: cleanUsername,
        };
      }
    } catch {}

    return { userId: 0, name: `@${cleanUsername}`, username: cleanUsername };
  }

  return null;
}

// ═══════════════════════════════════════
// 1. BAN / UNBAN / TBAN / DBAN
// ═══════════════════════════════════════
export async function banHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const lang = await getLangForContext(ctx);

  if (!ctx.chat || ctx.chat.type === "private") {
    await ctx.reply(lang === "en" ? "🔨 This command only works in groups!" : "🔨 Command sirf groups mein chal sakti hai!", { reply_to_message_id: replyToId });
    return;
  }

  if (!(await isGroupAdmin(ctx))) {
    await replyEphemeral(ctx, lang === "en" ? "❌ Only Group Admins can run this command!" : "❌ Ye command sirf Group Admins chala sakte hain!", { reply_to_message_id: replyToId });
    return;
  }

  const target = await extractTargetUser(ctx);
  if (!target || !target.userId) {
    const errMsg = target?.username
      ? `⚠️ User @${target.username} ki numerical ID nahi mili.\n💡 Kripya uske message par reply karke command chalaayein!`
      : (lang === "en"
          ? "⚠️ Specify target user! Reply to a message or mention User ID.\nUsage: `/ban @user [reason]`"
          : "⚠️ Target user batao! Kisi message pe reply karo ya User ID mention karo.\nUsage: `/ban @user [reason]`");
    await replyEphemeral(ctx, errMsg, {
      parse_mode: "Markdown",
      reply_to_message_id: replyToId,
    });
    return;
  }

  const command = ctx.message?.text?.split(" ")[0].toLowerCase() || "";
  const isDban = command.includes("dban");
  const isTban = command.includes("tban");

  try {
    if (isDban && ctx.message?.reply_to_message) {
      await ctx.api.deleteMessage(ctx.chat.id, ctx.message.reply_to_message.message_id).catch(() => {});
    }

    if (isTban) {
      const { durationStr, seconds } = extractDurationString(ctx.message?.text || "", "1h");
      const untilDate = Math.floor(Date.now() / 1000) + seconds;

      await ctx.banChatMember(target.userId, { until_date: untilDate });
      await ctx.reply(lang === "en" ? `🔨 *Temp Banned:* ${target.name} for ${durationStr}!` : `🔨 *Temp Banned:* ${target.name} for ${durationStr}!`, {
        parse_mode: "Markdown",
        reply_to_message_id: replyToId,
      });
    } else {
      await ctx.banChatMember(target.userId);
      logGroupEvent({ chatId: ctx.chat.id, chatTitle: ctx.chat.title, eventType: "member_banned", userId: target.userId, userName: target.name, username: target.username, actorName: ctx.from?.first_name || "Admin" });
      await ctx.reply(lang === "en" ? `🔨 *Banned:* ${target.name} has been removed and banned from the group!` : `🔨 *Banned:* ${target.name} ko group se nikal kar ban kar diya gaya!`, {
        parse_mode: "Markdown",
        reply_to_message_id: replyToId,
      });
    }
  } catch (err: any) {
    console.error("[Ban Error]:", err.message);
    await ctx.reply(lang === "en" ? `❌ Ban failed: ${err.message || "Check bot admin permissions"}` : `❌ Ban fail ho gaya: ${err.message || "Bot admin permissions check karo"}`, { reply_to_message_id: replyToId });
  }
}

export async function unbanHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const lang = await getLangForContext(ctx);

  if (!ctx.chat || ctx.chat.type === "private") return;
  if (!(await isGroupAdmin(ctx))) {
    await ctx.reply(lang === "en" ? "❌ Only Group Admins can run this command!" : "❌ Ye command sirf Group Admins chala sakte hain!", { reply_to_message_id: replyToId });
    return;
  }

  const target = await extractTargetUser(ctx);
  if (!target || !target.userId) {
    const errMsg = target?.username
      ? `⚠️ User @${target.username} ki numerical ID nahi mili.\n💡 Kripya uske message par reply karke command chalaayein!`
      : "⚠️ Target user ID batao! Usage: `/unban 123456789`";
    await ctx.reply(errMsg, { parse_mode: "Markdown", reply_to_message_id: replyToId });
    return;
  }

  try {
    await ctx.unbanChatMember(target.userId, { only_if_banned: true });
    logGroupEvent({ chatId: ctx.chat.id, chatTitle: ctx.chat.title, eventType: "member_unbanned", userId: target.userId, userName: target.name, username: target.username, actorName: ctx.from?.first_name || "Admin" });
    await ctx.reply(`✅ *Unbanned:* ${target.name} ko unban kar diya gaya!`, { parse_mode: "Markdown", reply_to_message_id: replyToId });
  } catch (err: any) {
    await ctx.reply(`❌ Unban fail: ${err.message || "Error"}`);
  }
}

// ═══════════════════════════════════════
// 2. MUTE / UNMUTE / TMUTE / DMUTE
// ═══════════════════════════════════════
export async function muteHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  if (!ctx.chat || ctx.chat.type === "private") return;
  if (!(await isGroupAdmin(ctx))) {
    await replyEphemeral(ctx, "❌ Ye command sirf Group Admins ke liye hai!", { reply_to_message_id: replyToId });
    return;
  }

  const target = await extractTargetUser(ctx);
  if (!target || !target.userId) {
    const errMsg = target?.username
      ? `⚠️ User @${target.username} ki numerical ID nahi mili.\n💡 Kripya uske message par reply karke command chalaayein!`
      : "⚠️ Target user batao! Usage: `/mute @user` ya reply karo.";
    await replyEphemeral(ctx, errMsg, { parse_mode: "Markdown", reply_to_message_id: replyToId });
    return;
  }

  const command = ctx.message?.text?.split(" ")[0].toLowerCase() || "";
  const isDmute = command.includes("dmute");
  const isTmute = command.includes("tmute");

  try {
    if (isDmute && ctx.message?.reply_to_message) {
      await ctx.api.deleteMessage(ctx.chat.id, ctx.message.reply_to_message.message_id).catch(() => {});
    }

    let untilDate: number | undefined = undefined;
    let durationLabel = "permanently";

    if (isTmute) {
      const { durationStr, seconds } = extractDurationString(ctx.message?.text || "", "30m");
      untilDate = Math.floor(Date.now() / 1000) + seconds;
      durationLabel = `for ${durationStr}`;
    }

    await ctx.restrictChatMember(target.userId, { can_send_messages: false }, { until_date: untilDate });
    await ctx.reply(`🔇 *Muted:* ${target.name} has been muted ${durationLabel}!`, {
      parse_mode: "Markdown",
      reply_to_message_id: replyToId,
    });
  } catch (err: any) {
    await ctx.reply(`❌ Mute fail: ${err.message || "Permissions check karo"}`);
  }
}

export async function unmuteHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  if (!ctx.chat || ctx.chat.type === "private") return;
  if (!(await isGroupAdmin(ctx))) {
    await ctx.reply("❌ Ye command sirf Group Admins chala sakte hain!", { reply_to_message_id: replyToId });
    return;
  }

  const target = await extractTargetUser(ctx);
  if (!target || !target.userId) {
    const errMsg = target?.username
      ? `⚠️ User @${target.username} ki numerical ID nahi mili.\n💡 Kripya uske message par reply karke command chalaayein!`
      : "⚠️ Target user batao! Usage: `/unmute @user`";
    await ctx.reply(errMsg, { parse_mode: "Markdown", reply_to_message_id: replyToId });
    return;
  }

  try {
    await ctx.restrictChatMember(target.userId, {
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
    await ctx.reply(`🔊 *Unmuted:* ${target.name} is now unmuted!`, { parse_mode: "Markdown", reply_to_message_id: replyToId });
  } catch (err: any) {
    await ctx.reply(`❌ Unmute fail: ${err.message || "Error"}`);
  }
}

// ═══════════════════════════════════════
// 3. KICK / DKICK
// ═══════════════════════════════════════
export async function kickHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const lang = await getLangForContext(ctx);

  if (!ctx.chat || ctx.chat.type === "private") return;
  if (!(await isGroupAdmin(ctx))) {
    await ctx.reply(
      lang === "en" ? "❌ Only Group Admins can run this command!" : "❌ Ye command sirf Group Admins chala sakte hain!",
      { reply_to_message_id: replyToId }
    );
    return;
  }

  const target = await extractTargetUser(ctx);
  if (!target || !target.userId) {
    const errMsg = target?.username
      ? `⚠️ User @${target.username} ki numerical ID nahi mili.\n💡 Kripya uske message par reply karke command chalaayein!`
      : (lang === "en" ? "⚠️ Specify target user! Usage: `/kick @user`" : "⚠️ Target user batao! Usage: `/kick @user`");
    await ctx.reply(errMsg, { parse_mode: "Markdown", reply_to_message_id: replyToId });
    return;
  }

  const command = ctx.message?.text?.split(" ")[0].toLowerCase() || "";
  if (command.includes("dkick") && ctx.message?.reply_to_message) {
    await ctx.api.deleteMessage(ctx.chat.id, ctx.message.reply_to_message.message_id).catch(() => {});
  }

  try {
    await ctx.banChatMember(target.userId);
    await ctx.unbanChatMember(target.userId); // Immediate unban allows rejoining
    logGroupEvent({ chatId: ctx.chat.id, chatTitle: ctx.chat.title, eventType: "member_kicked", userId: target.userId, userName: target.name, username: target.username, actorName: ctx.from?.first_name || "Admin" });
    await ctx.reply(
      lang === "en"
        ? `👢 *Kicked:* ${target.name} has been kicked from the group!`
        : `👢 *Kicked:* ${target.name} ko group se kick kar diya gaya!`,
      { parse_mode: "Markdown", reply_to_message_id: replyToId }
    );
  } catch (err: any) {
    await ctx.reply(`❌ Kick fail: ${err.message || "Error"}`);
  }
}

// ═══════════════════════════════════════
// 4. WARN SYSTEM (/warn, /warns, /resetwarns)
// ═══════════════════════════════════════
export async function warnHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  if (!ctx.chat || ctx.chat.type === "private") return;
  if (!(await isGroupAdmin(ctx))) {
    await ctx.reply("❌ Ye command sirf Group Admins ke liye hai!", { reply_to_message_id: replyToId });
    return;
  }

  const target = await extractTargetUser(ctx);
  if (!target || !target.userId) {
    const errMsg = target?.username
      ? `⚠️ User @${target.username} ki numerical ID nahi mili.\n💡 Kripya uske message par reply karke command chalaayein!`
      : "⚠️ Warn dene ke liye message pe reply karo ya user tag karo!\nUsage: `/warn @user [reason]`";
    await ctx.reply(errMsg, { parse_mode: "Markdown", reply_to_message_id: replyToId });
    return;
  }

  const command = ctx.message?.text?.split(" ")[0].toLowerCase() || "";
  if (command.includes("dwarn") && ctx.message?.reply_to_message) {
    await ctx.api.deleteMessage(ctx.chat.id, ctx.message.reply_to_message.message_id).catch(() => {});
  }

  const rawText = ctx.message?.text || "";
  let reason = rawText.replace(/^\/(warn|dwarn)(@[a-zA-Z0-9_]+)?\s*/i, "").trim();
  if (target.username) {
    reason = reason.replace(new RegExp(`@${target.username}\\b`, "i"), "").trim();
  }
  if (target.userId) {
    reason = reason.replace(new RegExp(`\\b${target.userId}\\b`), "").trim();
  }
  if (!reason) reason = "Rule Violation";
  const chatId = ctx.chat.id;

  try {
    const [row] = await sql`
      INSERT INTO group_warns (chat_id, user_id, user_name, warn_count, reasons)
      VALUES (${chatId}, ${target.userId}, ${target.name}, 1, ARRAY[${reason}])
      ON CONFLICT (chat_id, user_id) DO UPDATE
      SET warn_count = group_warns.warn_count + 1,
          reasons = array_append(group_warns.reasons, ${reason}),
          updated_at = now()
      RETURNING warn_count
    `;

    const count = row.warn_count;
    const MAX_WARNS = 3;

    if (count >= MAX_WARNS) {
      // Auto-mute for 24 hours
      const untilDate = Math.floor(Date.now() / 1000) + 86400;
      await ctx.restrictChatMember(target.userId, { can_send_messages: false }, { until_date: untilDate });
      await sql`DELETE FROM group_warns WHERE chat_id = ${chatId} AND user_id = ${target.userId}`;

      await ctx.reply(
        `🚨 *WARN LIMIT REACHED (${count}/${MAX_WARNS})*\n` +
        `👤 User: ${target.name}\n` +
        `🔒 *Action:* Muted for 24 hours due to repeated warnings!`,
        { parse_mode: "Markdown", reply_to_message_id: replyToId }
      );
    } else {
      await ctx.reply(
        `⚠️ *WARNING ISSUED (${count}/${MAX_WARNS})*\n` +
        `👤 User: ${target.name}\n` +
        `❓ Reason: "${reason}"\n` +
        `⚡ ${MAX_WARNS - count} warnings remaining before 24h mute!`,
        { parse_mode: "Markdown", reply_to_message_id: replyToId }
      );
    }
  } catch (err: any) {
    console.error("[Warn Error]:", err.message);
    await ctx.reply("❌ Warn apply nahi ho paya!");
  }
}

export async function warnsHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  if (!ctx.chat || ctx.chat.type === "private") return;

  const target = (await extractTargetUser(ctx)) || { userId: ctx.from!.id, name: ctx.from!.first_name };

  const [row] = await sql`
    SELECT warn_count, reasons FROM group_warns
    WHERE chat_id = ${ctx.chat.id} AND user_id = ${target.userId}
  `;

  if (!row || row.warn_count === 0) {
    await ctx.reply(`🟢 *${target.name}* has 0 active warnings! Clean record ✨`, {
      parse_mode: "Markdown",
      reply_to_message_id: replyToId,
    });
    return;
  }

  const reasonsList = (row.reasons || []).map((r: string, i: number) => `${i + 1}. ${r}`).join("\n");
  await ctx.reply(
    `⚠️ *WARNINGS RECORD for ${target.name}*\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n` +
    `Total Warnings: *${row.warn_count} / 3*\n\n` +
    `Reasons:\n${reasonsList}\n` +
    `━━━━━━━━━━━━━━━━━━━━━`,
    { parse_mode: "Markdown", reply_to_message_id: replyToId }
  );
}

export async function resetWarnsHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  if (!ctx.chat || ctx.chat.type === "private") return;
  if (!(await isGroupAdmin(ctx))) {
    await ctx.reply("❌ Ye command sirf Group Admins chala sakte hain!", { reply_to_message_id: replyToId });
    return;
  }

  const target = await extractTargetUser(ctx);
  if (!target || !target.userId) {
    await ctx.reply("⚠️ Target user batao! Usage: `/resetwarns @user`", { parse_mode: "Markdown", reply_to_message_id: replyToId });
    return;
  }

  await sql`DELETE FROM group_warns WHERE chat_id = ${ctx.chat.id} AND user_id = ${target.userId}`;
  await ctx.reply(`✅ *Reset Warns:* ${target.name} ke saare warnings clear kar diye gaye!`, {
    parse_mode: "Markdown",
    reply_to_message_id: replyToId,
  });
}

// ═══════════════════════════════════════
// 5. PIN / UNPIN / PURGE / DEL
// ═══════════════════════════════════════
export async function pinHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id;
  if (!ctx.chat || ctx.chat.type === "private") return;
  if (!(await isGroupAdmin(ctx))) {
    await ctx.reply("❌ Ye command sirf Group Admins chala sakte hain!");
    return;
  }

  if (!replyToId) {
    await ctx.reply("📌 Pehle kisi message pe reply karke `/pin` chalo!", { parse_mode: "Markdown" });
    return;
  }

  const isSilent = ctx.message?.text?.includes("silent") || false;
  try {
    await ctx.pinChatMessage(replyToId, { disable_notification: isSilent });
    await ctx.reply("📌 Message pinned successfully!");
  } catch (err: any) {
    await ctx.reply(`❌ Pin failed: ${err.message || "Error"}`);
  }
}

export async function unpinHandler(ctx: Context) {
  if (!ctx.chat || ctx.chat.type === "private") return;
  if (!(await isGroupAdmin(ctx))) {
    await ctx.reply("❌ Ye command sirf Group Admins chala sakte hain!");
    return;
  }

  const isAll = ctx.message?.text?.includes("unpinall") || false;
  try {
    if (isAll) {
      await ctx.unpinAllChatMessages();
      await ctx.reply("📌 Group ke saare pinned messages unpin kar diye gaye!");
    } else {
      await ctx.unpinChatMessage();
      await ctx.reply("📌 Latest pinned message unpin ho gaya!");
    }
  } catch (err: any) {
    await ctx.reply(`❌ Unpin failed: ${err.message || "Error"}`);
  }
}

export async function purgeHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id;
  if (!ctx.chat || ctx.chat.type === "private") return;
  if (!(await isGroupAdmin(ctx))) {
    await ctx.reply("❌ Ye command sirf Group Admins chala sakte hain!");
    return;
  }

  if (!replyToId) {
    await ctx.reply("🧹 Jaha se purge karna hai us message pe reply karke `/purge` chalo!", { parse_mode: "Markdown" });
    return;
  }

  const currentMsgId = ctx.message!.message_id;
  const count = currentMsgId - replyToId;

  if (count <= 0) return;
  const idsToDelete: number[] = [];
  for (let id = replyToId; id <= currentMsgId; id++) {
    idsToDelete.push(id);
  }

  const chatId = ctx.chat.id;
  try {
    await ctx.api.deleteMessages(chatId, idsToDelete).catch(async () => {
      // Fallback one by one
      for (const id of idsToDelete) {
        await ctx.api.deleteMessage(chatId, id).catch(() => {});
      }
    });

    const statusMsg = await ctx.reply(`🧹 Purged *${idsToDelete.length}* messages!`, { parse_mode: "Markdown" });
    setTimeout(() => {
      ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});
    }, 4000);
  } catch (err: any) {
    console.error("[Purge Error]:", err.message);
  }
}

export async function delHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id;
  if (!ctx.chat || ctx.chat.type === "private") return;
  if (!(await isGroupAdmin(ctx))) {
    await ctx.reply("❌ Ye command sirf Group Admins chala sakte hain!");
    return;
  }

  if (replyToId) {
    await ctx.api.deleteMessage(ctx.chat.id, replyToId).catch(() => {});
    await ctx.api.deleteMessage(ctx.chat.id, ctx.message!.message_id).catch(() => {});
  }
}

// ═══════════════════════════════════════
// 6. NOTES SYSTEM (/save, /notes, /clearnote)
// ═══════════════════════════════════════
export async function saveNoteHandler(ctx: Context) {
  if (!ctx.chat || ctx.chat.type === "private") return;
  if (!(await isGroupAdmin(ctx))) {
    await ctx.reply("❌ Ye command sirf Group Admins chala sakte hain!");
    return;
  }

  const text = ctx.message?.text?.replace(/^\/save(@[a-zA-Z0-9_]+)?\s*/i, "").trim() || "";
  const parts = text.split(" ");
  const noteName = parts[0]?.replace(/^#/, "").toLowerCase();
  const noteText = parts.slice(1).join(" ") || ctx.message?.reply_to_message?.text || "";

  if (!noteName || !noteText) {
    await ctx.reply("⚠️ Usage: `/save #notename Your note text here`", { parse_mode: "Markdown" });
    return;
  }

  await sql`
    INSERT INTO group_notes (chat_id, note_name, note_text)
    VALUES (${ctx.chat.id}, ${noteName}, ${noteText})
    ON CONFLICT (chat_id, note_name) DO UPDATE
    SET note_text = ${noteText}, updated_at = now()
  `;

  await ctx.reply(`📝 Saved note *#${noteName}*! Members can view with \`#${noteName}\` or \`/get ${noteName}\``, {
    parse_mode: "Markdown",
  });
}

export async function getNoteHandler(ctx: Context) {
  if (!ctx.chat) return;
  const text = ctx.message?.text || "";
  let noteName = text.replace(/^\/get(@[a-zA-Z0-9_]+)?\s*/i, "").trim().replace(/^#/, "").toLowerCase();

  if (text.startsWith("#")) {
    noteName = text.split(" ")[0].replace(/^#/, "").toLowerCase();
  }

  if (!noteName) return;

  const [row] = await sql`
    SELECT note_text FROM group_notes
    WHERE chat_id = ${ctx.chat.id} AND note_name = ${noteName}
  `;

  if (row) {
    await ctx.reply(row.note_text, { reply_to_message_id: ctx.message?.message_id });
  }
}

export async function notesListHandler(ctx: Context) {
  if (!ctx.chat) return;

  const rows = await sql`
    SELECT note_name FROM group_notes WHERE chat_id = ${ctx.chat.id}
  `;

  if (rows.length === 0) {
    await ctx.reply("📝 No saved notes in this group! Use `/save #notename text` to add.", { parse_mode: "Markdown" });
    return;
  }

  const list = rows.map((r: any) => `• \`#${r.note_name}\``).join("\n");
  await ctx.reply(`📝 *SAVED GROUP NOTES*\n━━━━━━━━━━━━━━━━━━━━━\n${list}`, { parse_mode: "Markdown" });
}

export async function clearNoteHandler(ctx: Context) {
  if (!ctx.chat || ctx.chat.type === "private") return;
  if (!(await isGroupAdmin(ctx))) {
    await ctx.reply("❌ Ye command sirf Group Admins chala sakte hain!");
    return;
  }

  const noteName = ctx.message?.text?.replace(/^\/clearnote(@[a-zA-Z0-9_]+)?\s*/i, "").trim().replace(/^#/, "").toLowerCase();
  if (!noteName) {
    await ctx.reply("⚠️ Usage: `/clearnote #notename`", { parse_mode: "Markdown" });
    return;
  }

  await sql`DELETE FROM group_notes WHERE chat_id = ${ctx.chat.id} AND note_name = ${noteName}`;
  await ctx.reply(`🗑️ Note *#${noteName}* deleted!`, { parse_mode: "Markdown" });
}

// ═══════════════════════════════════════
// 7. RULES SYSTEM (/rules, /setrules, /clearrules)
// ═══════════════════════════════════════
export async function rulesHandler(ctx: Context) {
  if (!ctx.chat) return;

  const [row] = await sql`
    SELECT rules_text FROM group_rules WHERE chat_id = ${ctx.chat.id}
  `;

  if (!row) {
    await ctx.reply("📜 Is group mein abhi tak koi rules set nahi kiye gaye hain!", {
      reply_to_message_id: ctx.message?.message_id,
    });
    return;
  }

  await ctx.reply(
    `📜 *GROUP RULES for ${ctx.chat.title || "Group"}*\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `${row.rules_text}\n\n` +
    `━━━━━━━━━━━━━━━━━━━━━`,
    { parse_mode: "Markdown", reply_to_message_id: ctx.message?.message_id }
  );
}

export async function setRulesHandler(ctx: Context) {
  if (!ctx.chat || ctx.chat.type === "private") return;
  if (!(await isGroupAdmin(ctx))) {
    await ctx.reply("❌ Ye command sirf Group Admins chala sakte hain!");
    return;
  }

  const rulesText = ctx.message?.text?.replace(/^\/setrules(@[a-zA-Z0-9_]+)?\s*/i, "").trim() || "";
  if (!rulesText) {
    await ctx.reply("⚠️ Usage: `/setrules 1. Be respectful\n2. No spamming`", { parse_mode: "Markdown" });
    return;
  }

  await sql`
    INSERT INTO group_rules (chat_id, rules_text)
    VALUES (${ctx.chat.id}, ${rulesText})
    ON CONFLICT (chat_id) DO UPDATE
    SET rules_text = ${rulesText}, updated_at = now()
  `;

  await ctx.reply("✅ Group rules set successfully! Members can view with `/rules`", { parse_mode: "Markdown" });
}

export async function clearRulesHandler(ctx: Context) {
  if (!ctx.chat || ctx.chat.type === "private") return;
  if (!(await isGroupAdmin(ctx))) {
    await ctx.reply("❌ Ye command sirf Group Admins chala sakte hain!");
    return;
  }

  await sql`DELETE FROM group_rules WHERE chat_id = ${ctx.chat.id}`;
  await ctx.reply("🗑️ Group rules cleared!", { parse_mode: "Markdown" });
}
