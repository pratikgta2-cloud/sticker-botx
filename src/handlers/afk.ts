import { Context } from "grammy";
import { setAfk, removeAfk, getAfk, getAllAfk, AfkRecord } from "../db/index.js";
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

export async function afkHandler(ctx: Context) {
  const text = ctx.message?.text?.trim() || ctx.message?.caption?.trim();
  if (!ctx.from || !ctx.chat) return;

  const lang = await getLangForContext(ctx);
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
  const timeStr = formatTime(now);

  const cardText =
    `🚶‍♂️ <b>${escapeHtml(name)} is now AFK!</b>\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
    `┌─ <b>STATUS:</b> 🔴 <i>Away From Keyboard</i>\n` +
    `├─ 📝 <b>Reason:</b> ${escapeHtml(reason)}\n` +
    `├─ ⏰ <b>Since:</b> ${timeStr}\n` +
    `└─ 🔕 <b>Mode:</b> Do Not Disturb Active\n\n` +
    `<i>💡 Tag karoge toh bot notify karega!</i>`;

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

  await ctx.reply(cardText, {
    parse_mode: "HTML",
    reply_parameters: replyTargetId ? { message_id: replyTargetId } : undefined,
  });
}

function formatTime(date: Date): string {
  const ist = new Date(date.getTime() + (5.5 * 60 * 60 * 1000));
  const h = ist.getUTCHours().toString().padStart(2, "0");
  const m = ist.getUTCMinutes().toString().padStart(2, "0");
  return `${h}:${m} IST`;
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
  const duration = formatDuration(new Date(existing.set_at));

  const returnCard =
    `👋 <b>Welcome back, ${escapeHtml(name)}!</b>\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
    `┌─ <b>STATUS:</b> 🟢 <i>Online & Active</i>\n` +
    `├─ ⏱️ <b>AFK Duration:</b> ${duration}\n` +
    `├─ 📝 <b>Reason Was:</b> ${escapeHtml(existing.reason)}\n` +
    `└─ ✨ <i>AFK status removed automatically!</i>`;

  await ctx.reply(returnCard, {
    parse_mode: "HTML",
    reply_parameters: { message_id: ctx.message.message_id },
  });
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
  // This keeps the pool free on normal chat messages (no per-message query).
  const couldMention = replyToId != null || mentionUserIds.size > 0 || mentionUsernames.size > 0 || text.includes("@");
  if (!couldMention) return;

  const allAfk = await getAllAfk(); // cached in db layer (10s TTL)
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
      // Fallback: client didn't send entities — scan raw text
      if (mentionUsernames.size === 0 && text.toLowerCase().includes(`@${afkUsername}`)) {
        mentionedAfkUser = afk;
        break;
      }
    }
  }

  if (!mentionedAfkUser) return;

  const displayName = mentionedAfkUser.first_name
    || (mentionedAfkUser.username ? `@${mentionedAfkUser.username}` : `User ${mentionedAfkUser.telegram_id}`);
  const duration = formatDuration(new Date(mentionedAfkUser.set_at));
  const timeStr = formatTime(new Date(mentionedAfkUser.set_at));

  const alertCard =
    `⏳ <b>${escapeHtml(displayName)} is currently AFK!</b>\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
    `┌─ <b>STATUS:</b> 🔴 <i>Away From Keyboard</i>\n` +
    `├─ 📝 <b>Reason:</b> ${escapeHtml(mentionedAfkUser.reason)}\n` +
    `├─ ⏱️ <b>Away Since:</b> ${duration} ago (${timeStr})\n` +
    `└─ 🔕 <i>Please do not spam mentions!</i>`;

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

  await ctx.reply(alertCard, {
    parse_mode: "HTML",
    reply_parameters: { message_id: targetMsgId },
  });
}

function formatDuration(date: Date): string {
  const diff = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  const remainMins = mins % 60;
  if (hours < 24) return `${hours}h ${remainMins}m`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`;
}
