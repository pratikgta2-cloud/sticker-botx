import { Context, InputFile, InlineKeyboard, Bot } from "grammy";
import { sql } from "../db/index.js";
import { fetchGroupWrappedData } from "../services/wrap-analytics.js";
import { renderMasterWrapCard } from "../services/wrap-canvas.js";
import { wrapMenuKeyboard, wrapGroupSelectKeyboard } from "../utils/keyboard.js";
import { getLangForContext } from "../utils/i18n.js";

// In-flight debounce lock to prevent duplicate wrap executions per chat
const activeWrapLocks = new Set<string>();

/** `/wrap` command handler — Universal Group Wrapped Engine */
export async function wrapHandler(ctx: Context) {
  const isPrivate = ctx.chat?.type === "private";
  const lang = await getLangForContext(ctx);

  // Parse command arguments: /wrap, /wrap daily, /wrap weekly, /wrap monthly, /wrap all
  let targetPeriod: "daily" | "weekly" | "monthly" | "all" = "daily";
  const match = ctx.match ? ctx.match.toString().trim().toLowerCase() : "";
  if (match.startsWith("w") || match.includes("week")) targetPeriod = "weekly";
  else if (match.startsWith("m") || match.includes("month")) targetPeriod = "monthly";
  else if (match.startsWith("a") || match.includes("all")) targetPeriod = "all";
  else if (match.startsWith("d") || match.includes("day") || match.includes("daily")) targetPeriod = "daily";

  if (isPrivate) {
    // Private DM: Let user choose from their active groups
    try {
      const groupRows = await sql`
        SELECT DISTINCT uc.chat_id, COALESCE(gm.title, 'Group Chat') as title
        FROM user_chats uc
        LEFT JOIN group_metadata gm ON uc.chat_id = gm.chat_id
        WHERE uc.telegram_id = ${ctx.from?.id || 0} AND uc.chat_id < 0
        LIMIT 10
      `;

      if (!groupRows || groupRows.length === 0) {
        await ctx.reply(
          `🎁 *GROUP WRAPPED CARD* 🐾\n` +
          `━━━━━━━━━━━━━━━━━━━━━\n\n` +
          (lang === "en"
            ? `You haven't been logged in any active group yet.\nAdd Paw Paw Bot to your group and type \`/wrap\` there! 🚀`
            : `Aapko kisi active group mein log nahi kiya gaya hai.\nPaw Paw Bot ko apne group mein add karke wahan \`/wrap\` type karo! 🚀`),
          {
            parse_mode: "Markdown",
            reply_markup: new InlineKeyboard().url(
              lang === "en" ? "🐱 Add Paw Paw to Group" : "🐱 Add Paw Paw to Group",
              "https://t.me/PawPawKitten_bot?startgroup=true"
            ),
          }
        );
        return;
      }

      await ctx.reply(
        `🎁 *SELECT A GROUP FOR WRAPPED CARD:* 🐾\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n\n` +
        (lang === "en"
          ? `Select one of the groups below to generate your Wrapped card:`
          : `Niche diye gaye groups mein se ek select karo:`),
        {
          parse_mode: "Markdown",
          reply_markup: wrapGroupSelectKeyboard(
            groupRows.map((r: any) => ({
              chat_id: Number(r.chat_id),
              title: r.title || "Group Chat",
            }))
          ),
        }
      );
      return;
    } catch (err: any) {
      console.error("[Wrap DM Error]:", err?.message || err);
      await ctx.reply(lang === "en" ? "❌ Error fetching your group list." : "❌ Group list fetch karne mein error aayi.");
      return;
    }
  }

  // Group Chat Execution
  const groupId = ctx.chat!.id;
  const groupTitle = ctx.chat!.title || "Group Chat";

  // Prevent duplicate trigger if already generating for this group
  const lockKey = `${groupId}:${targetPeriod}`;
  if (activeWrapLocks.has(lockKey)) {
    console.log(`[Wrap Handler] Skipping duplicate in-flight wrap request for group ${groupId}`);
    return;
  }
  activeWrapLocks.add(lockKey);

  let statusMsg: any = null;
  try {
    statusMsg = await ctx.reply(`🎁 *Generating ${groupTitle} ${targetPeriod.toUpperCase()} Wrapped...* ⚡`, {
      parse_mode: "Markdown",
    });

    const data = await fetchGroupWrappedData(groupId, groupTitle, targetPeriod);
    const imageBuffer = await renderMasterWrapCard(data);

    const caption =
      `🎁 *${data.groupTitle.toUpperCase()} ${targetPeriod.toUpperCase()} WRAPPED 2026* 🐾\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `💬 *Total Yaps:* ${data.totalMsgs.toLocaleString()}\n` +
      `👥 *Active Chatters:* ${data.totalChatters}\n` +
      `🏆 *Group MVP:* ${data.topChatters[0]?.firstName || "Squad Champion"}\n` +
      `🎭 *Group Vibe:* ${data.groupVibe}\n\n` +
      `👇 Switch time period below:`;

    await ctx.replyWithPhoto(new InputFile(imageBuffer, `wrapped-${groupId}-${targetPeriod}.png`), {
      caption,
      parse_mode: "Markdown",
      reply_markup: wrapMenuKeyboard(targetPeriod, groupId),
    });

    if (statusMsg) {
      await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});
    }
  } catch (err: any) {
    console.error("[Wrap Group Error]:", err?.message || err);
    if (statusMsg) {
      await ctx.api
        .editMessageText(ctx.chat!.id, statusMsg.message_id, `❌ Wrapped generation failed: ${err.message || err}`)
        .catch(() => {});
    }
  } finally {
    setTimeout(() => activeWrapLocks.delete(lockKey), 6000);
  }
}

/** Inline Callback Query Handler for `/wrap` period switching */
export async function wrapCallbackHandler(ctx: Context) {
  if (!ctx.callbackQuery?.data) return;

  const dataStr = ctx.callbackQuery.data;
  // Format: cat:wrap:<period>:<groupId> or wrap:period:<period>
  const parts = dataStr.split(":");
  let period: "daily" | "weekly" | "monthly" | "all" = "daily";
  let groupId = ctx.chat?.id || 0;

  if (parts.length >= 4) {
    period = (parts[2] as any) || "daily";
    groupId = Number(parts[3]) || ctx.chat?.id || 0;
  } else if (parts.length >= 3) {
    period = (parts[2] as any) || "daily";
  }

  if (!groupId || groupId >= 0) {
    groupId = ctx.chat?.id || 0;
  }

  const cbLockKey = `cb:${groupId}:${period}`;
  if (activeWrapLocks.has(cbLockKey)) {
    await ctx.answerCallbackQuery({ text: "Generating, please wait..." }).catch(() => {});
    return;
  }
  activeWrapLocks.add(cbLockKey);

  await ctx.answerCallbackQuery({ text: `Generating ${period.toUpperCase()} Wrapped...` }).catch(() => {});

  let groupTitle = ctx.chat?.title || "Group Chat";
  if (groupId < 0) {
    try {
      const [meta] = await sql`SELECT title FROM group_metadata WHERE chat_id = ${groupId}`;
      if (meta?.title) groupTitle = meta.title;
    } catch {}
  }

  try {
    const data = await fetchGroupWrappedData(groupId, groupTitle, period);
    const imageBuffer = await renderMasterWrapCard(data);

    const caption =
      `🎁 *${data.groupTitle.toUpperCase()} ${period.toUpperCase()} WRAPPED* 🐾\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `💬 *Total Yaps:* ${data.totalMsgs.toLocaleString()}\n` +
      `👥 *Active Chatters:* ${data.totalChatters}\n` +
      `🏆 *Group MVP:* ${data.topChatters[0]?.firstName || "Squad Champion"}\n` +
      `🎭 *Group Vibe:* ${data.groupVibe}\n\n` +
      `👇 Switch time period below:`;

    // Edit media in place
    try {
      await ctx.editMessageMedia(
        {
          type: "photo",
          media: new InputFile(imageBuffer, `wrapped-${groupId}-${period}.png`),
          caption,
          parse_mode: "Markdown",
        },
        {
          reply_markup: wrapMenuKeyboard(period, groupId),
        }
      );
    } catch (editErr: any) {
      if (editErr?.description?.includes("message is not modified")) {
        return;
      }
      console.warn("[Wrap Callback EditMedia Warning]:", editErr?.message || editErr);
      // Only reply if original message didn't have photo
      if (!ctx.callbackQuery?.message?.photo) {
        await ctx.replyWithPhoto(new InputFile(imageBuffer, `wrapped-${groupId}-${period}.png`), {
          caption,
          parse_mode: "Markdown",
          reply_markup: wrapMenuKeyboard(period, groupId),
        }).catch(() => {});
      }
    }
  } catch (err: any) {
    console.error("[Wrap Callback Error]:", err?.message || err);
  } finally {
    setTimeout(() => activeWrapLocks.delete(cbLockKey), 5000);
  }
}

/** Broadcast automated daily/weekly wrap card to all active group chats at 11:59 PM */
export async function sendAutoWrapToAllGroups(botInstance: any, forcePeriod?: "daily" | "weekly") {
  const period = forcePeriod || "daily";
  console.log(`[AUTO-WRAP] Running automated 11:59 PM ${period.toUpperCase()} wrap delivery...`);

  try {
    // Find all active group chats from past 24 hours
    const activeGroups = await sql`
      SELECT DISTINCT group_id, COALESCE(chat_title, 'Group Chat') as group_title
      FROM chat_messages
      WHERE group_id < 0 AND created_at >= now() - INTERVAL '24 hours'
    `;

    if (!activeGroups || activeGroups.length === 0) {
      console.log(`[AUTO-WRAP] No active group chats found in past 24 hours.`);
      return;
    }

    for (const g of activeGroups) {
      const groupId = Number(g.group_id);
      const title = g.group_title || "Group Chat";

      try {
        const data = await fetchGroupWrappedData(groupId, title, period);
        if (data.totalMsgs === 0) continue;

        const imageBuffer = await renderMasterWrapCard(data);

        const caption =
          `🎁 *AUTOMATED ${period.toUpperCase()} WRAPPED (11:59 PM)* 🐾\n` +
          `━━━━━━━━━━━━━━━━━━━━━\n\n` +
          `💬 *Total Yaps:* ${data.totalMsgs.toLocaleString()}\n` +
          `👥 *Active Members:* ${data.totalChatters}\n` +
          `🏆 *Top Yapper:* ${data.topChatters[0]?.firstName || "Squad Champion"}\n` +
          `🎭 *Group Vibe:* ${data.groupVibe}\n\n` +
          `✨ *Daily Paw Paw Wrap Deck Ready!*`;

        await botInstance.api.sendPhoto(groupId, new InputFile(imageBuffer, `auto-wrapped-${groupId}.png`), {
          caption,
          parse_mode: "Markdown",
          reply_markup: wrapMenuKeyboard(period, groupId),
        });

        console.log(`[AUTO-WRAP] Sent ${period} wrap to group ${groupId} (${title})`);
      } catch (err: any) {
        console.error(`[AUTO-WRAP-ERR] Group ${groupId}:`, err?.message || err);
      }
    }
  } catch (err: any) {
    console.error("[AUTO-WRAP-CRON-ERR]:", err?.message || err);
  }
}

let lastAutoWrapSentDate = "";

/** In-memory background scheduler running every 60s checking for 23:59 IST (11:59 PM IST) */
export function startWrapCronScheduler(botInstance: any) {
  setInterval(async () => {
    try {
      const nowIST = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
      const hours = nowIST.getHours();
      const minutes = nowIST.getMinutes();
      const dateStr = nowIST.toISOString().slice(0, 10);
      const dayOfWeek = nowIST.getDay(); // 0 = Sunday

      if (hours === 23 && minutes === 59 && lastAutoWrapSentDate !== dateStr) {
        lastAutoWrapSentDate = dateStr;
        console.log(`[CRON-SCHEDULER] Firing 11:59 PM IST Auto-Wrap for date: ${dateStr}`);

        // Send Daily Wrap
        await sendAutoWrapToAllGroups(botInstance, "daily");

        // On Sunday night at 11:59 PM, also send Weekly Wrap
        if (dayOfWeek === 0) {
          await sendAutoWrapToAllGroups(botInstance, "weekly");
        }
      }
    } catch (err: any) {
      console.error("[CRON-SCHEDULER-ERR]:", err?.message || err);
    }
  }, 60000);
}

/** Silent background check */
export async function checkAndSendAutoWrapped(_ctx: Context) {
  // Silent check
}
