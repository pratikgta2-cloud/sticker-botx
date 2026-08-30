import { Context, InputFile, InlineKeyboard } from "grammy";
import { sql } from "../db/index.js";
import { loadAllFonts } from "../utils/font-loader.js";
import { getLangForContext } from "../utils/i18n.js";
import { generateGroupStatsImage, GroupStatsPayload, formatISTDate, formatTimeSpanDuration } from "../services/stats-canvas.js";

function formatHourRange(hour: number): string {
  const startHour12 = hour % 12 === 0 ? 12 : hour % 12;
  const startAmPm = hour >= 12 ? "PM" : "AM";
  const nextHour = (hour + 1) % 24;
  const endHour12 = nextHour % 12 === 0 ? 12 : nextHour % 12;
  const endAmPm = nextHour >= 12 ? "PM" : "AM";

  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `${pad(startHour12)}:00 ${startAmPm} - ${pad(endHour12)}:00 ${endAmPm}`;
}

export async function statsHandler(ctx: Context) {
  await loadAllFonts().catch(() => {});
  const lang = await getLangForContext(ctx);

  if (ctx.callbackQuery) {
    await ctx.answerCallbackQuery().catch(() => {});
  }

  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;

  if (!ctx.chat) {
    if (ctx.callbackQuery) {
      await ctx.answerCallbackQuery({
        text:
          lang === "en"
            ? "📈 Group Stats only works in Telegram Groups! Run /stats inside your group."
            : "📈 Group Stats sirf Telegram Groups me kaam karta hai! Group me /stats chalayein.",
        show_alert: true,
      }).catch(() => {});
    }
    return;
  }

  if (ctx.chat.type === "private") {
    const botUsername = ctx.me?.username || "PawPawKitten_bot";
    const addUrl = `https://t.me/${botUsername}?startgroup=true`;

    if (ctx.callbackQuery) {
      await ctx.answerCallbackQuery({
        text:
          lang === "en"
            ? "📈 Group Stats is only available in group chats!"
            : "📈 Group Stats sirf group chats mein use hota hai!",
        show_alert: true,
      }).catch(() => {});
    }

    await ctx.reply(
      `📈 *Group Stats — Realtime Pulse*\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n\n` +
        (lang === "en"
          ? `Group Stats is only available in Telegram groups!\n\n👇 Add Paw Paw Bot to your group and run \`/stats\` there:`
          : `Group Stats sirf Telegram groups me kaam karta hai!\n\n👇 Bot ko apne group mein add karein aur wahan \`/stats\` execute karein:`),
      {
        parse_mode: "Markdown",
        reply_markup: new InlineKeyboard()
          .url(lang === "en" ? "➕ Add to Group" : "➕ Add to Group", addUrl)
          .row()
          .text(lang === "en" ? "🏠 Main Menu" : "🏠 Main Menu", "menu:back"),
      }
    ).catch(() => {});
    return;
  }

  const chatId = ctx.chat.id;
  const statusMsg = await ctx.reply(
    lang === "en"
      ? "📈 Analyzing realtime group telemetry & activity stream... 🎨"
      : "📈 Realtime group stats & Activity chart ban raha hai... 🎨",
    {
      reply_to_message_id: replyToId,
    }
  ).catch(() => null);

  try {
    const senderId = ctx.from?.id || 0;
    const senderName = ctx.from?.first_name || ctx.from?.username || "Member";

    // 1. Fetch Group Aggregate Summary (Strictly for this group)
    const [summary] = await sql`
      SELECT 
        COUNT(*)::int as total_msgs,
        COUNT(DISTINCT user_id)::int as total_chatters,
        MIN(created_at) as min_date,
        MAX(created_at) as max_date,
        COUNT(*) FILTER (WHERE sticker_file_id IS NOT NULL OR photo_file_id IS NOT NULL OR media_url IS NOT NULL OR message = '')::int as media_count,
        COUNT(*) FILTER (WHERE sticker_file_id IS NULL AND photo_file_id IS NULL AND media_url IS NULL AND message != '')::int as text_count
      FROM chat_messages
      WHERE group_id = ${chatId} AND is_from_bot = FALSE
    `;

    const totalCount = Number(summary?.total_msgs || 0);
    const activeChatters = Number(summary?.total_chatters || 0);

    if (totalCount === 0) {
      if (statusMsg) {
        await ctx.api.editMessageText(
          ctx.chat.id,
          statusMsg.message_id,
          "🐾 <b>Is group me abhi tak koi messages logged nahi hain!</b>\nKuch baatein karein aur fir <code>/stats</code> try karein.",
          { parse_mode: "HTML" }
        ).catch(() => {});
      }
      return;
    }

    const minDate = summary?.min_date ? new Date(summary.min_date) : null;
    const maxDate = summary?.max_date ? new Date(summary.max_date) : null;
    const mediaCount = Number(summary?.media_count || 0);
    const textCount = Number(summary?.text_count || 0);

    // 2. Fetch Sender Rank & Message Count
    const [senderRankRow] = await sql`
      SELECT 
        count::int,
        rank::int
      FROM (
        SELECT 
          user_id,
          COUNT(*) as count,
          RANK() OVER (ORDER BY COUNT(*) DESC) as rank
        FROM chat_messages
        WHERE group_id = ${chatId} AND is_from_bot = FALSE
        GROUP BY user_id
      ) ranks
      WHERE user_id = ${senderId}
    `;

    const senderMsgCount = Number(senderRankRow?.count || 0);
    const senderRank = Number(senderRankRow?.rank || activeChatters || 1);
    const senderPct = totalCount > 0 ? Math.round((senderMsgCount / totalCount) * 1000) / 10 : 0;

    // 3. Fetch Top 5 Chatters Leaderboard (Group strictly by user_id to prevent duplicate rows)
    const topRows = await sql`
      SELECT 
        user_id,
        COALESCE(NULLIF(MAX(first_name), ''), NULLIF(MAX(username), ''), 'Member') as name,
        COUNT(*)::int as count
      FROM chat_messages
      WHERE group_id = ${chatId} AND is_from_bot = FALSE
      GROUP BY user_id
      ORDER BY count DESC
      LIMIT 5
    `;

    const topChatters = topRows.map((r: any) => ({
      name: r.name,
      count: Number(r.count),
      percent: totalCount > 0 ? Math.round((Number(r.count) / totalCount) * 1000) / 10 : 0,
    }));

    // 4. Fetch Peak Hour (IST)
    const [peakRow] = await sql`
      SELECT 
        EXTRACT(HOUR FROM created_at AT TIME ZONE 'Asia/Kolkata')::int as hour_ist,
        COUNT(*)::int as count
      FROM chat_messages
      WHERE group_id = ${chatId} AND is_from_bot = FALSE
      GROUP BY hour_ist
      ORDER BY count DESC
      LIMIT 1
    `;

    const peakHourIST = peakRow ? Number(peakRow.hour_ist) : 21;
    const peakHourFormatted = formatHourRange(peakHourIST);

    // 5. Fetch Daily Rhythm Breakdown (IST)
    const [rhythmRow] = await sql`
      SELECT 
        COUNT(*) FILTER (WHERE EXTRACT(HOUR FROM created_at AT TIME ZONE 'Asia/Kolkata') >= 23 OR EXTRACT(HOUR FROM created_at AT TIME ZONE 'Asia/Kolkata') < 6)::int as night_count,
        COUNT(*) FILTER (WHERE EXTRACT(HOUR FROM created_at AT TIME ZONE 'Asia/Kolkata') >= 6 AND EXTRACT(HOUR FROM created_at AT TIME ZONE 'Asia/Kolkata') < 18)::int as day_count,
        COUNT(*) FILTER (WHERE EXTRACT(HOUR FROM created_at AT TIME ZONE 'Asia/Kolkata') >= 18 AND EXTRACT(HOUR FROM created_at AT TIME ZONE 'Asia/Kolkata') < 23)::int as evening_count
      FROM chat_messages
      WHERE group_id = ${chatId} AND is_from_bot = FALSE
    `;

    const nightCount = Number(rhythmRow?.night_count || 0);
    const dayCount = Number(rhythmRow?.day_count || 0);
    const eveningCount = Number(rhythmRow?.evening_count || 0);

    const nightPercent = totalCount > 0 ? Math.round((nightCount / totalCount) * 100) : 30;
    const dayPercent = totalCount > 0 ? Math.round((dayCount / totalCount) * 100) : 40;
    const eveningPercent = Math.max(0, 100 - (nightPercent + dayPercent));

    // 6. Assemble Payload & Generate Canvas Card
    const payload: GroupStatsPayload = {
      groupTitle: ctx.chat.title || "Group Chat",
      totalMessages: totalCount,
      activeChatters,
      minDate,
      maxDate,
      peakHourFormatted,
      sender: {
        name: senderName,
        messageCount: senderMsgCount,
        percent: senderPct,
        rank: senderRank,
      },
      topChatters,
      distribution: {
        textCount,
        mediaCount,
        nightPercent,
        dayPercent,
        eveningPercent,
      },
      generatedAt: new Date(),
    };

    const cardBuffer = await generateGroupStatsImage(payload);

    const startStr = minDate ? formatISTDate(minDate, true) : "Initial Setup";
    const endStr = maxDate ? formatISTDate(maxDate, true) : "Live";
    const durationStr = formatTimeSpanDuration(minDate, maxDate);

    // 7. Send Photo with Telegram formatted caption
    await ctx.replyWithPhoto(new InputFile(cardBuffer, "group_stats.png"), {
      caption:
        `📊 <b>Group Activity Telemetry & Analytics</b> 🐾\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n` +
        `📅 <b>Tracking Window:</b> <code>${startStr} — ${endStr} (IST)</code>\n` +
        `⏳ <b>Duration:</b> <code>${durationStr} Coverage</code>\n\n` +
        `👥 <b>Active Members:</b> <code>${activeChatters.toLocaleString()}</code>\n` +
        `💬 <b>Total Messages:</b> <code>${totalCount.toLocaleString()}</code>\n` +
        `🔥 <b>Peak Activity:</b> <code>${peakHourFormatted} (IST)</code>\n` +
        `👤 <b>Your Contribution:</b> <code>${senderMsgCount.toLocaleString()} msgs (${senderPct}% • Rank #${senderRank})</code>\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n` +
        `<i>💡 Tap Refresh anytime for live group telemetry!</i>`,
      parse_mode: "HTML",
      reply_to_message_id: replyToId,
      reply_markup: new InlineKeyboard()
        .text("🔄 Refresh Live Stats", "action:run_stats")
        .url("🐱 Paw Paw", "https://t.me/PawPawKitten_bot"),
    });

    if (statusMsg) {
      await ctx.api.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});
    }
  } catch (err: any) {
    console.error("[Stats] Error:", err);
    if (statusMsg) {
      await ctx.api.editMessageText(
        ctx.chat.id,
        statusMsg.message_id,
        `❌ <b>Stats generate karne me error aayi:</b> <i>${err.message || ""}</i>`,
        { parse_mode: "HTML" }
      ).catch(() => {});
    }
  }
}

