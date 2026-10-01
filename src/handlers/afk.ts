import { Context } from "grammy";
import { setAfk, removeAfk, getAfk, getAllAfk, incrementAfkMentions, AfkRecord } from "../db/index.js";
import { getLangForContext } from "../utils/i18n.js";

function escapeHtml(text: string): string {
  if (!text) return "";
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatTimeIST(date: Date | string): string {
  try {
    const d = new Date(date);
    return d.toLocaleTimeString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }) + " IST";
  } catch {
    const ist = new Date(new Date(date).getTime() + (5.5 * 60 * 60 * 1000));
    const h = ist.getUTCHours().toString().padStart(2, "0");
    const m = ist.getUTCMinutes().toString().padStart(2, "0");
    return `${h}:${m} IST`;
  }
}

export function formatDetailedTimer(date: Date | string): {
  formattedTimer: string;
  formattedText: string;
  totalSeconds: number;
} {
  const startMs = new Date(date).getTime();
  const diffMs = Math.max(0, Date.now() - startMs);
  const totalSeconds = Math.floor(diffMs / 1000);

  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => n.toString().padStart(2, "0");

  let timerBoxes: string;
  if (days > 0) {
    timerBoxes = `<code>${pad(days)}d : ${pad(hours)}h : ${pad(minutes)}m : ${pad(seconds)}s</code>`;
  } else {
    timerBoxes = `<code>${pad(hours)}h : ${pad(minutes)}m : ${pad(seconds)}s</code>`;
  }

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0 || days > 0) parts.push(`${hours}h`);
  if (minutes > 0 || hours > 0 || days > 0) parts.push(`${minutes}m`);
  parts.push(`${seconds}s`);

  return {
    formattedTimer: timerBoxes,
    formattedText: parts.join(" "),
    totalSeconds,
  };
}

// In-memory anti-spam cooldown for AFK mention alerts (10s per user per chat)
const afkAlertCooldown = new Map<string, number>();

export async function afkHandler(ctx: Context) {
  try {
    const text = ctx.message?.text?.trim() || ctx.message?.caption?.trim();
    if (!ctx.from || !ctx.chat) return;

    const lang = await getLangForContext(ctx).catch(() => "en");
    const rawReason = text ? text.split(/\s+/).slice(1).join(" ").trim() : "";
    const reason = rawReason || (lang === "en" ? "Busy / Stepped away 💤" : "Kuch kaam se busy hoon 💤");
    const now = new Date();

    // Extract sticker / photo / animation from replied message or direct message
    const repliedSticker = ctx.message?.reply_to_message?.sticker;
    const repliedPhoto = ctx.message?.reply_to_message?.photo;
    const repliedAnimation = ctx.message?.reply_to_message?.animation;

    let mediaFileId: string | null = null;
    let mediaType: "sticker" | "photo" | "animation" | null = null;

    if (repliedSticker) {
      mediaFileId = repliedSticker.file_id;
      mediaType = "sticker";
    } else if (repliedAnimation) {
      mediaFileId = repliedAnimation.file_id;
      mediaType = "animation";
    } else if (repliedPhoto && repliedPhoto.length > 0) {
      mediaFileId = repliedPhoto[repliedPhoto.length - 1].file_id;
      mediaType = "photo";
    } else if (ctx.message?.sticker) {
      mediaFileId = ctx.message.sticker.file_id;
      mediaType = "sticker";
    } else if (ctx.message?.animation) {
      mediaFileId = ctx.message.animation.file_id;
      mediaType = "animation";
    } else if (ctx.message?.photo && ctx.message.photo.length > 0) {
      mediaFileId = ctx.message.photo[ctx.message.photo.length - 1].file_id;
      mediaType = "photo";
    }

    await setAfk(ctx.from.id, ctx.chat.id, reason, mediaFileId, mediaType, ctx.from.username, ctx.from.first_name);

    const name = ctx.from.first_name || "User";
    const timeStr = formatTimeIST(now);

    const cardText =
      `💤 <b>AFK Mode Activated</b>\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `👤 <b>Member:</b> <a href="tg://user?id=${ctx.from.id}">${escapeHtml(name)}</a>\n` +
      `📝 <b>Reason:</b> <i>${escapeHtml(reason)}</i>\n` +
      `⏰ <b>Started At:</b> <code>${timeStr}</code>\n` +
      `🔕 <b>Status:</b> 🔴 <code>AWAY FROM KEYBOARD</code>\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `<i>💡 Tag karoge toh exact timer ke sath notification aayega!</i>`;

    const replyTargetId = ctx.message?.message_id;

    if (mediaFileId && mediaType === "sticker") {
      try {
        await ctx.replyWithSticker(mediaFileId, {
          reply_parameters: replyTargetId ? { message_id: replyTargetId } : undefined,
        });
        await ctx.reply(cardText, { parse_mode: "HTML" });
        return;
      } catch {}
    } else if (mediaFileId && mediaType === "photo") {
      try {
        await ctx.replyWithPhoto(mediaFileId, {
          caption: cardText,
          parse_mode: "HTML",
          reply_parameters: replyTargetId ? { message_id: replyTargetId } : undefined,
        });
        return;
      } catch {}
    } else if (mediaFileId && mediaType === "animation") {
      try {
        await ctx.replyWithAnimation(mediaFileId, {
          caption: cardText,
          parse_mode: "HTML",
          reply_parameters: replyTargetId ? { message_id: replyTargetId } : undefined,
        });
        return;
      } catch {}
    }

    try {
      await ctx.reply(cardText, {
        parse_mode: "HTML",
        reply_parameters: replyTargetId ? { message_id: replyTargetId } : undefined,
      });
    } catch {
      await ctx.reply(cardText, { parse_mode: "HTML" }).catch(() => {});
    }
  } catch (err: any) {
    console.error("[AFK] Error activating AFK:", err?.message || err);
    try {
      await ctx.reply("💤 <b>AFK Mode Activated!</b>", { parse_mode: "HTML" });
    } catch {}
  }
}

export async function handleAfkReturn(ctx: Context) {
  if (!ctx.from || !ctx.chat) return;
  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
  if (!isGroup) return;
  if (!ctx.message?.text && !ctx.message?.sticker && !ctx.message?.photo && !ctx.message?.video) return;

  // Don't trigger return if user is executing /afk command
  if (ctx.message.text?.startsWith("/afk")) return;

  const existing = await getAfk(ctx.from.id, ctx.chat.id);
  if (!existing) return;

  // Avoid immediate return if set within 5 seconds
  const diffMs = Date.now() - new Date(existing.set_at).getTime();
  if (diffMs < 5000) return;

  await removeAfk(ctx.from.id, ctx.chat.id);

  const name = ctx.from.first_name || "User";
  const timer = formatDetailedTimer(existing.set_at);
  const mentionsMissed = existing.mentions_count || 0;

  const returnCard =
    `👋 <b>Welcome Back, ${escapeHtml(name)}!</b>\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
    `🟢 <b>Status:</b> <code>ONLINE &amp; ACTIVE</code>\n` +
    `⏱️ <b>Total AFK Time:</b> ${timer.formattedTimer}\n` +
    `📝 <b>Reason Was:</b> <i>${escapeHtml(existing.reason || "Busy")}</i>\n` +
    `🔔 <b>Mentions Missed:</b> <code>${mentionsMissed} ${mentionsMissed === 1 ? "mention" : "mentions"} while away</code>\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
    `✨ <i>AFK status removed automatically!</i>`;

  try {
    await ctx.reply(returnCard, {
      parse_mode: "HTML",
      reply_parameters: { message_id: ctx.message.message_id },
    });
  } catch {
    await ctx.reply(returnCard, { parse_mode: "HTML" }).catch(() => {});
  }
}

export async function handleAfkMention(ctx: Context) {
  if (!ctx.message || !ctx.chat || !ctx.from) return;

  const chatType = ctx.chat.type;
  if (chatType !== "group" && chatType !== "supergroup") return;

  const msg = ctx.message;
  const text = msg.text || msg.caption || "";
  const replyToId = msg.reply_to_message?.from?.id;

  // Collect mention targets from Telegram entities (works for @username AND
  // for users without a username via text_mention).
  const entities = [...(msg.entities || []), ...(msg.caption_entities || [])];
  const mentionUsernames = new Set<string>();
  const mentionUserIds = new Set<number>();
  for (const ent of entities) {
    if (ent.type === "mention") {
      const raw = text.slice(ent.offset, ent.offset + ent.length);
      mentionUsernames.add(raw.replace(/^@/, "").toLowerCase());
    } else if (ent.type === "text_mention" && ent.user?.id) {
      mentionUserIds.add(ent.user.id);
    }
  }

  // FAST PATH: nothing that could reference an AFK user → skip the DB entirely.
  const couldMention = replyToId != null || mentionUserIds.size > 0 || mentionUsernames.size > 0 || text.includes("@");
  if (!couldMention) return;

  const allAfk = await getAllAfk();
  if (allAfk.length === 0) return;

  let mentionedAfkUser: AfkRecord | undefined;

  for (const afk of allAfk) {
    const afkId = Number(afk.telegram_id);
    if (afkId === ctx.from.id) continue;

    // 1. Direct reply to the AFK user's message
    if (replyToId != null && replyToId === afkId) {
      mentionedAfkUser = afk;
      break;
    }

    // 2. Mention via text_mention entity (user without a username)
    if (mentionUserIds.size > 0 && mentionUserIds.has(afkId)) {
      mentionedAfkUser = afk;
      break;
    }

    // 3. Mention via @username entity or plain text
    const afkUsername = afk.username?.toLowerCase();
    if (afkUsername) {
      if (mentionUsernames.has(afkUsername)) {
        mentionedAfkUser = afk;
        break;
      }
      if (mentionUsernames.size === 0 && text.toLowerCase().includes(`@${afkUsername}`)) {
        mentionedAfkUser = afk;
        break;
      }
    }
  }

  if (!mentionedAfkUser) return;

  const afkId = Number(mentionedAfkUser.telegram_id);
  const cooldownKey = `${ctx.chat.id}_${afkId}`;
  const now = Date.now();
  const lastAlert = afkAlertCooldown.get(cooldownKey) || 0;

  // Always increment mention count in DB (even if rate limited)
  const currentMentions = await incrementAfkMentions(afkId);

  // Anti-spam cooldown: only send alert once per 10s per AFK user per chat
  if (now - lastAlert < 10000) return;
  afkAlertCooldown.set(cooldownKey, now);

  const displayName = mentionedAfkUser.first_name
    || (mentionedAfkUser.username ? `@${mentionedAfkUser.username}` : `User ${mentionedAfkUser.telegram_id}`);
  const timer = formatDetailedTimer(mentionedAfkUser.set_at);
  const timeStr = formatTimeIST(mentionedAfkUser.set_at);

  const alertCard =
    `⏳ <b>User is Currently AFK!</b>\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
    `👤 <b>Member:</b> <a href="tg://user?id=${afkId}">${escapeHtml(displayName)}</a>\n` +
    `📝 <b>Reason:</b> <i>${escapeHtml(mentionedAfkUser.reason || "Stepped away")}</i>\n` +
    `⏱️ <b>Away Since:</b> ${timer.formattedTimer} ago\n` +
    `⏰ <b>Since:</b> <code>${timeStr}</code>\n` +
    `🔔 <b>Mentions:</b> <code>${currentMentions} ${currentMentions === 1 ? "time" : "times"} while AFK</code>\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
    `<i>🔕 Please do not spam mentions!</i>`;

  const targetMsgId = ctx.message.message_id;

  if (mentionedAfkUser.media_file_id && mentionedAfkUser.media_type === "sticker") {
    try {
      await ctx.replyWithSticker(mentionedAfkUser.media_file_id, {
        reply_parameters: { message_id: targetMsgId },
      });
      await ctx.reply(alertCard, { parse_mode: "HTML" });
      return;
    } catch {}
  } else if (mentionedAfkUser.media_file_id && mentionedAfkUser.media_type === "photo") {
    try {
      await ctx.replyWithPhoto(mentionedAfkUser.media_file_id, {
        caption: alertCard,
        parse_mode: "HTML",
        reply_parameters: { message_id: targetMsgId },
      });
      return;
    } catch {}
  } else if (mentionedAfkUser.media_file_id && mentionedAfkUser.media_type === "animation") {
    try {
      await ctx.replyWithAnimation(mentionedAfkUser.media_file_id, {
        caption: alertCard,
        parse_mode: "HTML",
        reply_parameters: { message_id: targetMsgId },
      });
      return;
    } catch {}
  }

  try {
    await ctx.reply(alertCard, {
      parse_mode: "HTML",
      reply_parameters: { message_id: targetMsgId },
    });
  } catch {
    await ctx.reply(alertCard, { parse_mode: "HTML" }).catch(() => {});
  }
}
