import { Context, InlineKeyboard } from "grammy";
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

export function formatTimeIST(date: Date | string): string {
  try {
    const d = new Date(date);
    return (
      d.toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }) + " IST"
    );
  } catch {
    const ist = new Date(new Date(date).getTime() + 5.5 * 60 * 60 * 1000);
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

export function buildAfkKeyboard(afkId: number): InlineKeyboard {
  return new InlineKeyboard().text("🔄 Refresh Live Timer", `afk_rf:${afkId}`);
}

export function buildAfkActivationCard(
  afkId: number,
  name: string,
  reason: string,
  setAt: Date | string,
  blinkState: boolean = false
): string {
  const timeStr = formatTimeIST(setAt);
  const timer = formatDetailedTimer(setAt);
  const dot = blinkState ? "🔴" : "🟢";
  return (
    `💤 <b>AFK Mode Activated</b>\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
    `👤 <b>Member:</b> <a href="tg://user?id=${afkId}">${escapeHtml(name)}</a>\n` +
    `📝 <b>Reason:</b> <i>${escapeHtml(reason)}</i>\n` +
    `⏰ <b>Started At:</b> <code>${timeStr}</code>\n` +
    `⏱️ <b>Live Timer:</b> ${timer.formattedTimer} ${dot} <i>Live</i>\n` +
    `🔕 <b>Status:</b> 🔴 <code>AWAY FROM KEYBOARD</code>\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
    `<i>💡 Tag karoge toh exact live timer ke sath alert aayega!</i>`
  );
}

export function buildAfkMentionCard(
  afkId: number,
  displayName: string,
  reason: string,
  setAt: Date | string,
  mentionsCount: number,
  blinkState: boolean = false
): string {
  const timeStr = formatTimeIST(setAt);
  const timer = formatDetailedTimer(setAt);
  const dot = blinkState ? "🔴" : "🟢";
  return (
    `⏳ <b>User is Currently AFK!</b>\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
    `👤 <b>Member:</b> <a href="tg://user?id=${afkId}">${escapeHtml(displayName)}</a>\n` +
    `📝 <b>Reason:</b> <i>${escapeHtml(reason || "Stepped away")}</i>\n` +
    `⏱️ <b>Away Since:</b> ${timer.formattedTimer} ${dot} <i>Live</i>\n` +
    `⏰ <b>Since:</b> <code>${timeStr}</code>\n` +
    `🔔 <b>Mentions:</b> <code>${mentionsCount} ${mentionsCount === 1 ? "time" : "times"} while AFK</code>\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
    `<i>🔕 Please do not spam mentions!</i>`
  );
}

// Active tickers to avoid multiple tickers editing the exact same message concurrently
const activeTickers = new Set<string>();

export async function startLiveAfkTicker(
  api: Context["api"],
  chatId: number,
  messageId: number,
  afkId: number,
  isCaption: boolean,
  type: "activation" | "mention",
  name: string,
  reason: string,
  maxTicks: number = 8 // 8 ticks * 2.5s = ~20 seconds of live updating
) {
  const tickerKey = `${chatId}_${messageId}`;
  if (activeTickers.has(tickerKey)) return;
  activeTickers.add(tickerKey);

  let blink = false;
  let tickCount = 0;

  try {
    while (tickCount < maxTicks) {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      tickCount++;
      blink = !blink;

      // 1. Verify user is still AFK
      const currentAfk = await getAfk(afkId, chatId);
      if (!currentAfk) break;

      const keyboard = buildAfkKeyboard(afkId);
      let updatedText: string;

      if (type === "activation") {
        updatedText = buildAfkActivationCard(afkId, name, currentAfk.reason || reason, currentAfk.set_at, blink);
      } else {
        const count = currentAfk.mentions_count || 0;
        updatedText = buildAfkMentionCard(afkId, name, currentAfk.reason || reason, currentAfk.set_at, count, blink);
      }

      try {
        if (isCaption) {
          await api.editMessageCaption(chatId, messageId, {
            caption: updatedText,
            parse_mode: "HTML",
            reply_markup: keyboard,
          });
        } else {
          await api.editMessageText(chatId, messageId, updatedText, {
            parse_mode: "HTML",
            reply_markup: keyboard,
          });
        }
      } catch (err: any) {
        if (err?.message?.includes("message is not modified")) continue;
        // Break on delete, blocked or rate limit
        break;
      }
    }
  } catch (err) {
    console.error("[AFK-Ticker] Error:", err);
  } finally {
    activeTickers.delete(tickerKey);
  }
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
    const cardText = buildAfkActivationCard(ctx.from.id, name, reason, now, false);
    const keyboard = buildAfkKeyboard(ctx.from.id);
    const replyTargetId = ctx.message?.message_id;

    let sentMsg: any = null;

    if (mediaFileId && mediaType === "sticker") {
      try {
        await ctx.replyWithSticker(mediaFileId, {
          reply_parameters: replyTargetId ? { message_id: replyTargetId } : undefined,
        });
        sentMsg = await ctx.reply(cardText, { parse_mode: "HTML", reply_markup: keyboard });
      } catch {}
    } else if (mediaFileId && mediaType === "photo") {
      try {
        sentMsg = await ctx.replyWithPhoto(mediaFileId, {
          caption: cardText,
          parse_mode: "HTML",
          reply_parameters: replyTargetId ? { message_id: replyTargetId } : undefined,
          reply_markup: keyboard,
        });
      } catch {}
    } else if (mediaFileId && mediaType === "animation") {
      try {
        sentMsg = await ctx.replyWithAnimation(mediaFileId, {
          caption: cardText,
          parse_mode: "HTML",
          reply_parameters: replyTargetId ? { message_id: replyTargetId } : undefined,
          reply_markup: keyboard,
        });
      } catch {}
    }

    if (!sentMsg) {
      try {
        sentMsg = await ctx.reply(cardText, {
          parse_mode: "HTML",
          reply_parameters: replyTargetId ? { message_id: replyTargetId } : undefined,
          reply_markup: keyboard,
        });
      } catch {
        sentMsg = await ctx.reply(cardText, { parse_mode: "HTML", reply_markup: keyboard }).catch(() => null);
      }
    }

    // Start live dynamic timer ticking directly on the sent message!
    if (sentMsg?.message_id && ctx.chat?.id) {
      const isCaption = !!(mediaFileId && (mediaType === "photo" || mediaType === "animation"));
      await startLiveAfkTicker(
        ctx.api,
        ctx.chat.id,
        sentMsg.message_id,
        ctx.from.id,
        isCaption,
        "activation",
        name,
        reason,
        8
      );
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

  // Collect mention targets from Telegram entities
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

  const displayName =
    mentionedAfkUser.first_name ||
    (mentionedAfkUser.username ? `@${mentionedAfkUser.username}` : `User ${mentionedAfkUser.telegram_id}`);
  const cardText = buildAfkMentionCard(
    afkId,
    displayName,
    mentionedAfkUser.reason || "Stepped away",
    mentionedAfkUser.set_at,
    currentMentions,
    false
  );
  const keyboard = buildAfkKeyboard(afkId);
  const targetMsgId = ctx.message.message_id;

  let sentMsg: any = null;

  if (mentionedAfkUser.media_file_id && mentionedAfkUser.media_type === "sticker") {
    try {
      await ctx.replyWithSticker(mentionedAfkUser.media_file_id, {
        reply_parameters: { message_id: targetMsgId },
      });
      sentMsg = await ctx.reply(cardText, { parse_mode: "HTML", reply_markup: keyboard });
    } catch {}
  } else if (mentionedAfkUser.media_file_id && mentionedAfkUser.media_type === "photo") {
    try {
      sentMsg = await ctx.replyWithPhoto(mentionedAfkUser.media_file_id, {
        caption: cardText,
        parse_mode: "HTML",
        reply_parameters: { message_id: targetMsgId },
        reply_markup: keyboard,
      });
    } catch {}
  } else if (mentionedAfkUser.media_file_id && mentionedAfkUser.media_type === "animation") {
    try {
      sentMsg = await ctx.replyWithAnimation(mentionedAfkUser.media_file_id, {
        caption: cardText,
        parse_mode: "HTML",
        reply_parameters: { message_id: targetMsgId },
        reply_markup: keyboard,
      });
    } catch {}
  }

  if (!sentMsg) {
    try {
      sentMsg = await ctx.reply(cardText, {
        parse_mode: "HTML",
        reply_parameters: { message_id: targetMsgId },
        reply_markup: keyboard,
      });
    } catch {
      sentMsg = await ctx.reply(cardText, { parse_mode: "HTML", reply_markup: keyboard }).catch(() => null);
    }
  }

  // Start live ticking on the mention alert card in group!
  if (sentMsg?.message_id && ctx.chat?.id) {
    const isCaption = !!(
      mentionedAfkUser.media_file_id &&
      (mentionedAfkUser.media_type === "photo" || mentionedAfkUser.media_type === "animation")
    );
    await startLiveAfkTicker(
      ctx.api,
      ctx.chat.id,
      sentMsg.message_id,
      afkId,
      isCaption,
      "mention",
      displayName,
      mentionedAfkUser.reason || "Stepped away",
      8
    );
  }
}

export async function afkRefreshCallbackHandler(ctx: Context) {
  const match = ctx.callbackQuery?.data?.match(/^afk_rf:(\d+)$/);
  if (!match || !ctx.chat || !ctx.callbackQuery?.message) return;

  const afkId = Number(match[1]);
  const chatId = ctx.chat.id;
  const messageId = ctx.callbackQuery.message.message_id;
  const isCaption = !!ctx.callbackQuery.message.caption;

  const currentAfk = await getAfk(afkId, chatId);
  if (!currentAfk) {
    await ctx.answerCallbackQuery({ text: "🟢 Member is no longer AFK!" }).catch(() => {});
    try {
      if (isCaption) {
        await ctx.editMessageCaption({ caption: "🟢 <b>Member is back online!</b>", parse_mode: "HTML" });
      } else {
        await ctx.editMessageText("🟢 <b>Member is back online!</b>", { parse_mode: "HTML" });
      }
    } catch {}
    return;
  }

  await ctx.answerCallbackQuery({ text: "⏱️ Live timer updated!" }).catch(() => {});

  const displayName = currentAfk.first_name || (currentAfk.username ? `@${currentAfk.username}` : `User ${afkId}`);
  const keyboard = buildAfkKeyboard(afkId);
  const updatedText = buildAfkMentionCard(
    afkId,
    displayName,
    currentAfk.reason || "Stepped away",
    currentAfk.set_at,
    currentAfk.mentions_count || 0,
    false
  );

  try {
    if (isCaption) {
      await ctx.api.editMessageCaption(chatId, messageId, {
        caption: updatedText,
        parse_mode: "HTML",
        reply_markup: keyboard,
      });
    } else {
      await ctx.api.editMessageText(chatId, messageId, updatedText, {
        parse_mode: "HTML",
        reply_markup: keyboard,
      });
    }
  } catch {}

  // Run another 8 live ticks!
  await startLiveAfkTicker(
    ctx.api,
    chatId,
    messageId,
    afkId,
    isCaption,
    "mention",
    displayName,
    currentAfk.reason || "Stepped away",
    8
  );
}
