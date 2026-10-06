import { Context, InlineKeyboard } from "grammy";
import { getUserStats, getAllUsers, getAllGroupChats, getUserChats, getUserByUsername, setActive, saveBroadcastLog, getBroadcastRecipientsForDelete, markBroadcastLogDeleted } from "../db/index.js";
import { callAIRace, PROVIDERS } from "../services/ai-client.js";

const OWNER_ID = 8857254625;

export const BROADCAST_MESSAGE =
  `🐱 _*Paw Paw Bot is here!*_ 🐾\n\n` +
  `Hey! Here are the *top features* to supercharge your chats:\n\n` +
  `🎨 *STICKERS & CREATIVE*\n` +
  `• \`/gen\` _<prompt>_ ➨ Generate AI images\n` +
  `• \`/gen1\` ➨ Convert last AI image to sticker\n` +
  `• \`/txt\` _<text>_ ➨ Make custom text stickers\n` +
  `• \`/emoji\` _<text>_ ➨ Make custom emoji stickers\n` +
  `• \`/tnr\` _<query>_ ➨ Convert Tenor GIFs to animated stickers\n` +
  `• \`/wanted\` ➨ Generate wanted poster from photo\n` +
  `• \`/quote\` ➨ Generate quote card stickers\n\n` +
  `🎭 *GROUP FUN*\n` +
  `• \`/roast\` ➨ Savage AI roasts of replies/messages\n` +
  `• \`/vibe\` ➨ Run group chat vibe analysis\n` +
  `• \`/commentary\` ➨ Cricket-style chat commentary\n` +
  `• \`/judge\` ➨ Settle group arguments with AI verdict\n\n` +
  `📢 *SHARE THE FUN!*\n` +
  `Add me to your group chats & promote me to admin to unlock all features! 🐾\n\n` +
  `👉 [Add Paw Paw Bot to Group](https://t.me/PawPawKitten_bot?startgroup=true)`;

import { isOwner, OWNER_IDS } from "../config.js";

export function isAdmin(userId?: number): boolean {
  return isOwner(userId);
}

/**
 * Returns the admin keyboard panel
 */
function getAdminKeyboard() {
  return new InlineKeyboard()
    .text("🪄 AI Broadcast Formatter", "admin_ai_broadcast_info")
    .text("📢 Broadcast to All", "admin_broadcast_all")
    .row()
    .text("🔄 Refresh Stats", "admin_stats")
    .text("❓ Help & Syntax", "admin_broadcast_info")
    .row()
    .text("❌ Close Panel", "admin_close");
}

/**
 * Renders the stats string
 */
async function renderStatsText(): Promise<string> {
  const stats = await getUserStats();
  return (
    `👑 **OWNER CONTROL PANEL**\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `📊 **Bot Statistics**:\n` +
    `• Total Registered Users: **${stats.total_users}**\n` +
    `• Active Users: **${stats.active_users}**\n` +
    `• Total AI Image Generations: **${stats.total_generations}**\n` +
    `• Total Commands Executed: **${stats.total_commands}**\n\n` +
    `⏱️ Last updated: _${new Date().toLocaleTimeString("en-US", { timeZone: "Asia/Kolkata" })} (IST)_`
  );
}

/**
 * Handler for /admin command
 */
export async function adminHandler(ctx: Context) {
  const userId = ctx.from?.id;

  if (!isAdmin(userId)) {
    return;
  }

  const text = await renderStatsText();
  await ctx.reply(text, {
    parse_mode: "Markdown",
    reply_markup: getAdminKeyboard(),
  });
}

/**
 * Safely dispatches a broadcast message or media to a target chatId.
 * Handles photo/video/sticker/document replies, Markdown, and fallback to plain text if Markdown parsing fails.
 * Returns the sent message_id and media type so it can be recalled later.
 */
async function sendSafeBroadcastMessage(
  ctx: Context,
  targetChatId: number,
  reply: any,
  broadcastText: string
): Promise<{ success: boolean; messageId: number; mediaType: string }> {
  if (reply) {
    let mediaType = "media";
    if (reply.photo) mediaType = "photo";
    else if (reply.video) mediaType = "video";
    else if (reply.animation) mediaType = "animation";
    else if (reply.document) mediaType = "document";
    else if (reply.sticker) mediaType = "sticker";
    else if (reply.audio) mediaType = "audio";
    else if (reply.voice) mediaType = "voice";

    if (broadcastText) {
      try {
        const sent = await ctx.api.copyMessage(targetChatId, ctx.chat!.id, reply.message_id, {
          caption: broadcastText,
          parse_mode: "Markdown",
        });
        return { success: true, messageId: sent.message_id, mediaType };
      } catch (err: any) {
        const errStr = String(err).toLowerCase();
        if (errStr.includes("can't parse") || errStr.includes("parse_mode")) {
          const sent = await ctx.api.copyMessage(targetChatId, ctx.chat!.id, reply.message_id, {
            caption: broadcastText,
          });
          return { success: true, messageId: sent.message_id, mediaType };
        }
        throw err;
      }
    } else {
      const sent = await ctx.api.copyMessage(targetChatId, ctx.chat!.id, reply.message_id);
      return { success: true, messageId: sent.message_id, mediaType };
    }
  }

  if (!broadcastText) throw new Error("Empty message");

  try {
    const sent = await ctx.api.sendMessage(targetChatId, broadcastText, {
      parse_mode: "Markdown",
      link_preview_options: { is_disabled: false },
    });
    return { success: true, messageId: sent.message_id, mediaType: "text" };
  } catch (err: any) {
    const errStr = String(err).toLowerCase();
    if (errStr.includes("can't parse entities") || errStr.includes("parse_mode")) {
      const sent = await ctx.api.sendMessage(targetChatId, broadcastText, {
        link_preview_options: { is_disabled: false },
      });
      return { success: true, messageId: sent.message_id, mediaType: "text" };
    }
    throw err;
  }
}

interface AIDraft {
  draftId: string;
  originalText: string;
  formattedText: string;
  replyMedia?: any;
  createdAt: number;
}
const aiDrafts = new Map<string, AIDraft>();

/**
 * Uses AI to transform raw admin bullet points or announcements into a stunning, professional broadcast message.
 */
export async function formatBroadcastWithAI(draft: string): Promise<string> {
  const systemPrompt = `You are an expert Telegram announcement copywriter specializing in SHORT, CRISP, and COMPACT broadcast messages.
The admin will provide rough update notes or an announcement.
Transform it into a very concise, compact, and eye-catching Telegram broadcast message:
- STRICT LENGTH LIMIT: Keep it SHORT (maximum 4 to 6 lines total, strictly under 60-75 words).
- NEVER generate long paragraphs, lengthy explanations, or walls of text.
- Format structure:
  1. Catchy bold 1-line headline with emojis (e.g. 📢 *QUICK UPDATE!* 🚀)
  2. 2 to 3 short, punchy bullet points (max 10-12 words per bullet)
  3. 1 short CTA or command line at the end (e.g. 👉 Try now: \`/command\`)
- Match language tone (Hinglish/English) to the admin's draft.
- Use Telegram Markdown styling (*bold*, _italic_, \`code\`).
- Stay strictly factual to the admin's points; do not make up extra details.
- Output ONLY the compact broadcast message. Do not include quotes, greetings like 'Hello everyone', or conversational meta chatter.`;

  const providers = [
    PROVIDERS.sambanova(),
    PROVIDERS.groq(),
    PROVIDERS.mistral("mistral-small-latest"),
  ];

  const result = await callAIRace(
    providers,
    [
      { role: "system", content: systemPrompt },
      { role: "user", content: draft },
    ],
    { temperature: 0.3, maxTokens: 160 },
    "BroadcastAI"
  );

  return result.trim();
}

/**
 * Executes broadcast dispatch across users / groups with detailed logs and recall tracking.
 */
export async function executeBroadcastDispatch(
  ctx: Context,
  targetMode: "all" | "groups" | "users",
  broadcastText: string,
  reply: any = null,
  existingStatusMsgId?: number
): Promise<void> {
  const statusMsg = existingStatusMsgId
    ? { message_id: existingStatusMsgId }
    : await ctx.reply("📢 Initializing broadcast...");

  try {
    const rawUsers = (targetMode === "all" || targetMode === "users") ? await getAllUsers() : [];
    const rawGroups = (targetMode === "all" || targetMode === "groups") ? await getAllGroupChats() : [];

    // Deduplicate user DMs
    const userMap = new Map<number, any>();
    for (const u of rawUsers) {
      const tid = Number(u.telegram_id);
      if (tid > 0 && !userMap.has(tid) && !isOwner(tid)) {
        userMap.set(tid, u);
      }
    }
    const activeUsers = Array.from(userMap.values());

    // Deduplicate group chats
    const groupSet = new Set<number>();
    for (const g of rawGroups) {
      const gid = Number(g);
      if (gid < 0) {
        groupSet.add(gid);
      }
    }
    const groupChats = Array.from(groupSet);

    if (activeUsers.length === 0 && groupChats.length === 0) {
      await ctx.api.editMessageText(ctx.chat!.id, statusMsg.message_id, "❌ No users or groups to broadcast to.").catch(() => {});
      return;
    }

    const totalTargets = activeUsers.length + groupChats.length;
    await ctx.api.editMessageText(
      ctx.chat!.id,
      statusMsg.message_id,
      `📢 Broadcasting [Mode: ${targetMode.toUpperCase()}] to ${activeUsers.length} DMs + ${groupChats.length} groups...`
    ).catch(() => {});

    const broadcastId = `bc_${Date.now()}`;
    const captionSnippet = (broadcastText || (reply ? "Media broadcast" : "")).substring(0, 150);

    let userSuccess = 0;
    let userBlocked = 0;
    let userFail = 0;
    let groupSuccess = 0;
    let groupFail = 0;

    const startTime = Date.now();
    const maxDurationMs = 28_000; // Safeguard against Vercel serverless execution limit
    let lastEditTime = Date.now();

    // Unified target queue: prioritize groups first, then users
    interface DispatchTarget {
      id: number;
      isGroup: boolean;
      firstName?: string | null;
      username?: string | null;
    }

    const dispatchQueue: DispatchTarget[] = [
      ...groupChats.map(gid => ({ id: gid, isGroup: true })),
      ...activeUsers.map(u => ({ id: Number(u.telegram_id), isGroup: false, firstName: u.first_name, username: u.username }))
    ];

    const BATCH_SIZE = 8;
    for (let i = 0; i < dispatchQueue.length; i += BATCH_SIZE) {
      if (Date.now() - startTime > maxDurationMs) {
        console.warn(`[BROADCAST] Approaching runtime limit (${maxDurationMs}ms). Processed ${i}/${dispatchQueue.length}`);
        break;
      }

      const batch = dispatchQueue.slice(i, i + BATCH_SIZE);
      await Promise.allSettled(
        batch.map(async (target) => {
          if (target.isGroup) {
            try {
              const res = await sendSafeBroadcastMessage(ctx, target.id, reply, broadcastText);
              groupSuccess++;
              saveBroadcastLog(broadcastId, target.id, `Group_${target.id}`, null, 'delivered', null, res.messageId, res.mediaType, captionSnippet).catch(() => {});
            } catch (err: any) {
              groupFail++;
              const errorMsg = String(err).toLowerCase();
              saveBroadcastLog(broadcastId, target.id, `Group_${target.id}`, null, 'failed', errorMsg.substring(0, 200), null, null, captionSnippet).catch(() => {});
            }
          } else {
            try {
              const res = await sendSafeBroadcastMessage(ctx, target.id, reply, broadcastText);
              userSuccess++;
              saveBroadcastLog(broadcastId, target.id, target.firstName || null, target.username || null, 'delivered', null, res.messageId, res.mediaType, captionSnippet).catch(() => {});
            } catch (err: any) {
              const errorMsg = String(err).toLowerCase();
              if (
                errorMsg.includes("blocked") ||
                errorMsg.includes("deactivated") ||
                errorMsg.includes("initiate") ||
                errorMsg.includes("user_bot_to_bot") ||
                errorMsg.includes("chat not found")
              ) {
                userBlocked++;
                saveBroadcastLog(broadcastId, target.id, target.firstName || null, target.username || null, 'blocked', errorMsg.substring(0, 200), null, null, captionSnippet).catch(() => {});
                try { await setActive(target.id, false); } catch {}
              } else {
                userFail++;
                saveBroadcastLog(broadcastId, target.id, target.firstName || null, target.username || null, 'failed', errorMsg.substring(0, 200), null, null, captionSnippet).catch(() => {});
              }
            }
          }
        })
      );

      // Periodically edit status in Telegram so UI never appears stuck
      const processedCount = Math.min(i + BATCH_SIZE, dispatchQueue.length);
      if (Date.now() - lastEditTime > 2500 && processedCount < dispatchQueue.length) {
        lastEditTime = Date.now();
        await ctx.api.editMessageText(
          ctx.chat!.id,
          statusMsg.message_id,
          `📢 *Broadcasting [Mode: ${targetMode.toUpperCase()}]...*\n\n` +
          `⚡ Progress: *${processedCount}/${dispatchQueue.length}* targets\n` +
          `• Delivered: *${userSuccess + groupSuccess}*\n` +
          `• Inactive/Blocked: *${userBlocked}*\n` +
          `• Failed: *${userFail + groupFail}*`,
          { parse_mode: "Markdown" }
        ).catch(() => {});
      }

      await new Promise((r) => setTimeout(r, 25));
    }

    const reportText =
      `✅ *Broadcast Dispatch Complete!* [Mode: ${targetMode.toUpperCase()}]\n\n` +
      `🆔 Broadcast ID: \`${broadcastId}\`\n\n` +
      `👤 *Users (DMs):*\n` +
      `• Sent: *${userSuccess}*\n` +
      `• Blocked/Inactive: *${userBlocked}*\n` +
      `• Failed: *${userFail}*\n\n` +
      `👥 *Groups:*\n` +
      `• Sent: *${groupSuccess}*\n` +
      `• Failed: *${groupFail}*\n\n` +
      `🗑️ *To Recall/Delete:* \`/recall ${broadcastId}\``;

    const keyboard = new InlineKeyboard()
      .text("🗑️ Recall This Broadcast", `admin_recall_${broadcastId}`)
      .row()
      .text("❌ Dismiss", "admin_close");

    try {
      await ctx.api.editMessageText(ctx.chat!.id, statusMsg.message_id, reportText, {
        parse_mode: "Markdown",
        reply_markup: keyboard,
      });
    } catch {
      await ctx.api.editMessageText(ctx.chat!.id, statusMsg.message_id, reportText, {
        reply_markup: keyboard,
      });
    }
  } catch (err: any) {
    console.error("Broadcast failed:", err);
    await ctx.api.editMessageText(
      ctx.chat!.id,
      statusMsg.message_id,
      `❌ Broadcast failed: ${err.message || err}`
    ).catch(() => {});
  }
}

/**
 * Handler for /broadcast command
 */
export async function broadcastHandler(ctx: Context) {
  const userId = ctx.from?.id;

  if (!isAdmin(userId)) {
    return;
  }

  const reply = ctx.message?.reply_to_message;
  const rawText = ctx.message?.text || "";

  // Check if AI formatting mode requested (handles /, ., ! and broadcast/brodcast/bc)
  const isAIMode =
    /^[./!]?(?:broadcast|brodcast|bc|broadcast_ai|aibc)(?::\w+)?\s+ai\b/i.test(rawText) ||
    /^[./!]?(?:broadcast_ai|aibc)\b/i.test(rawText) ||
    /^[./!]?(?:broadcast|brodcast|bc)\s+ai$/i.test(rawText.trim());

  if (isAIMode) {
    let draftText = rawText
      .replace(/^[./!]?(?:broadcast|brodcast|bc|broadcast_ai|aibc)(?::\w+)?\s*/i, "")
      .replace(/^ai\s*/i, "")
      .trim();

    if (!draftText && (reply?.text || reply?.caption)) {
      draftText = (reply.text || reply.caption || "").trim();
    }

    if (!draftText) {
      await ctx.reply(
        `🪄 <b>AI Broadcast Formatter</b> 📢\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n` +
        `Aap kisi draft message par reply karke <code>/broadcast ai</code> likhein ya direct likhein:\n\n` +
        `• <code>/broadcast ai &lt;aapke rough notes / announcement&gt;</code>\n` +
        `• Ya message par reply karke: <code>/broadcast ai</code>\n\n` +
        `<i>AI turant usko ek eye-catching, professional broadcast format me design karega aur aapko preview buttons dega!</i>`,
        { parse_mode: "HTML", reply_parameters: { message_id: ctx.message!.message_id } }
      );
      return;
    }

    const waitMsg = await ctx.reply("🪄 <i>AI is designing your broadcast message...</i>", {
      parse_mode: "HTML",
      reply_parameters: { message_id: ctx.message!.message_id },
    });

    try {
      const formatted = await formatBroadcastWithAI(draftText);
      const draftId = `aidraft_${Date.now()}`;
      aiDrafts.set(draftId, {
        draftId,
        originalText: draftText,
        formattedText: formatted,
        replyMedia: reply,
        createdAt: Date.now(),
      });

      const previewText =
        `🪄 *AI BROADCAST PREVIEW* 📢\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `${formatted}\n\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
        `👇 *Choose where to send this broadcast:*`;

      const kb = new InlineKeyboard()
        .text("📢 Send to All (DMs + Groups)", `bc_ai_all:${draftId}`)
        .row()
        .text("👥 Send to Groups Only", `bc_ai_grp:${draftId}`)
        .text("👤 Send to DMs Only", `bc_ai_usr:${draftId}`)
        .row()
        .text("🔄 Re-generate AI", `bc_ai_reg:${draftId}`)
        .text("❌ Cancel", "admin_close");

      try {
        await ctx.api.editMessageText(ctx.chat!.id, waitMsg.message_id, previewText, {
          parse_mode: "Markdown",
          reply_markup: kb,
        });
      } catch {
        await ctx.api.editMessageText(ctx.chat!.id, waitMsg.message_id, previewText, {
          reply_markup: kb,
        });
      }
    } catch (err: any) {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        waitMsg.message_id,
        `❌ AI formatting error: ${err.message || err}`
      ).catch(() => {});
    }
    return;
  }

  // Parse broadcast mode (supports /, ., ! and broadcast/brodcast/bc)
  let targetMode: "all" | "groups" | "users" = "all";
  let broadcastText = rawText.replace(/^[./!]?(?:broadcast|brodcast|bc|broadcast_ai|aibc)(?::\w+)?\s*/i, "").trim();

  const modeMatch = rawText.match(/^[./!]?(?:broadcast|brodcast|bc):(\w+)/i);
  if (modeMatch) {
    const m = modeMatch[1].toLowerCase();
    if (m === "groups" || m === "group") targetMode = "groups";
    else if (m === "users" || m === "user") targetMode = "users";
    else if (m === "all") targetMode = "all";
  } else {
    const firstWordMatch = broadcastText.match(/^(groups|users|all):\s*(.+)/i);
    if (firstWordMatch) {
      targetMode = firstWordMatch[1].toLowerCase() as any;
      broadcastText = firstWordMatch[2].trim();
    }
  }

  if (!reply && !broadcastText) {
    await ctx.reply(
      `📢 *BROADCAST CONTROL PANEL*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `*Commands:*\n` +
      `• \`/broadcast <text>\` or \`.broadcast <text>\` (Send to All DMs + Groups)\n` +
      `• \`/broadcast ai <rough text>\` (✨ AI Polish & Preview)\n` +
      `• \`/broadcast:groups <text>\` (Send ONLY to Groups)\n` +
      `• \`/broadcast:users <text>\` (Send ONLY to User DMs)\n` +
      `• \`/recall <broadcast_id>\` (Recall / Delete from all recipients)\n\n` +
      `*Media Forwarding:*\n` +
      `• Reply to ANY photo, video, sticker, or document with \`/broadcast [custom caption]\` or \`/broadcast ai\` to send media + text together across GC and DM!`,
      { parse_mode: "Markdown" }
    );
    return;
  }

  await executeBroadcastDispatch(ctx, targetMode, broadcastText, reply);
}

/**
 * Handler for /wri command (admin only)
 * Syntax: /wri <userid|username> <message>
 * Or: reply to a message with /wri <userid|username>
 */
export async function writeHandler(ctx: Context) {
  const userId = ctx.from?.id;

  if (!isAdmin(userId)) {
    return;
  }

  const rawText = ctx.message?.text || "";
  const reply = ctx.message?.reply_to_message;

  const parts = rawText.replace(/^\/wri\s*/i, "").trim().split(/\s+/);
  const targetUserArg = parts[0];
  const directMessage = parts.slice(1).join(" ").trim();

  if (!targetUserArg) {
    await ctx.reply(
      `✍️ *WRITE TO USER CONTROL PANEL*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `*Usage:*\n` +
      `• \`/wri <user_id|username> <message>\`\n` +
      `• Reply to a photo/video/sticker with \`/wri <user_id|username>\`\n\n` +
      `*Examples:*\n` +
      `• \`/wri 123456789 Hello there!\`\n` +
      `• \`/wri @john_doe Check this out!\``,
      { parse_mode: "Markdown" }
    );
    return;
  }

  let targetChatId: number | null = null;
  let targetName = targetUserArg;

  if (/^\d+$/.test(targetUserArg)) {
    targetChatId = parseInt(targetUserArg, 10);
  } else if (targetUserArg.startsWith("@")) {
    const cleanUsername = targetUserArg.substring(1);
    const dbUser = await getUserByUsername(cleanUsername);
    if (dbUser) {
      targetChatId = Number(dbUser.telegram_id);
      targetName = dbUser.first_name || targetUserArg;
    }
  }

  if (!targetChatId) {
    await ctx.reply(`❌ Could not resolve user \`${targetUserArg}\`. Make sure they have interacted with the bot.`, { parse_mode: "Markdown" });
    return;
  }

  try {
    if (reply) {
      await ctx.api.copyMessage(targetChatId, ctx.chat!.id, reply.message_id);
    } else if (directMessage) {
      await sendSafeBroadcastMessage(ctx, targetChatId, null, directMessage);
    } else {
      await ctx.reply("❌ Please specify a message or reply to a media message.", { parse_mode: "Markdown" });
      return;
    }

    await ctx.reply(`✅ Message successfully sent to *${targetName}* (\`${targetChatId}\`)!`, { parse_mode: "Markdown" });
  } catch (err: any) {
    console.error(`Failed to send /wri message to ${targetChatId}:`, err);
    await ctx.reply(`❌ Failed to send message to \`${targetChatId}\`: ${err.message || err}`, { parse_mode: "Markdown" });
  }
}

/**
 * Admin Callback Handler for inline buttons
 */
export async function adminCallbackHandler(ctx: Context) {
  const userId = ctx.from?.id;

  if (!isAdmin(userId)) {
    await ctx.answerCallbackQuery({ text: "Unauthorized action.", show_alert: true });
    return;
  }

  const queryData = ctx.callbackQuery?.data;

  try {
    if (queryData === "admin_stats" || queryData === "menu:admin") {
      const text = await renderStatsText();
      await ctx.editMessageText(text, {
        parse_mode: "Markdown",
        reply_markup: getAdminKeyboard(),
      });
      await ctx.answerCallbackQuery();
    } else if (queryData === "admin_broadcast_info") {
      await ctx.reply(
        `📢 **How to Broadcast Messages**\n\n` +
        `• **Text only**: Type \`/broadcast Your message goes here\`\n` +
        `• **Media & Stickers**: Reply to any picture, GIF, video, document, or sticker with \`/broadcast\`. ` +
        `The bot will make an exact duplicate copy and send it to all active users.`,
        { parse_mode: "Markdown" }
      );
      await ctx.answerCallbackQuery();
    } else if (queryData === "admin_broadcast_all") {
      await ctx.editMessageText("📢 Broadcasting to all users (DMs) + groups...");
      const activeUsers = await getAllUsers();
      const groupChats = await getAllGroupChats();

      const broadcastId = `bc_all_${Date.now()}`;

      let userSuccess = 0, userBlocked = 0, userFail = 0;
      let groupSuccess = 0, groupFail = 0;

      // Users (DMs)
      for (const u of activeUsers) {
        const targetChatId = Number(u.telegram_id);
        if (isOwner(targetChatId)) continue;
        try {
          const res = await sendSafeBroadcastMessage(ctx, targetChatId, null, BROADCAST_MESSAGE);
          userSuccess++;
          saveBroadcastLog(broadcastId, targetChatId, u.first_name || null, u.username || null, 'delivered', null, res.messageId, res.mediaType, "Paw Paw Bot Feature Intro").catch(() => {});
        } catch (err) {
          const errorMsg = String(err).toLowerCase();
          if (errorMsg.includes("blocked") || errorMsg.includes("deactivated")) {
            userBlocked++;
            saveBroadcastLog(broadcastId, targetChatId, u.first_name || null, u.username || null, 'blocked', errorMsg.substring(0, 200), null, 'text', "Paw Paw Bot Feature Intro").catch(() => {});
            try { await setActive(targetChatId, false); } catch {}
          } else {
            userFail++;
            saveBroadcastLog(broadcastId, targetChatId, u.first_name || null, u.username || null, 'failed', errorMsg.substring(0, 200), null, 'text', "Paw Paw Bot Feature Intro").catch(() => {});
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }

      // Groups
      for (const chatId of groupChats) {
        try {
          const res = await sendSafeBroadcastMessage(ctx, chatId, null, BROADCAST_MESSAGE);
          groupSuccess++;
          saveBroadcastLog(broadcastId, chatId, `Group_${chatId}`, null, 'delivered', null, res.messageId, res.mediaType, "Paw Paw Bot Feature Intro").catch(() => {});
        } catch {
          groupFail++;
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }

      const reportMsg =
        `✅ **Broadcast to All Completed!** 🐱🐾\n\n` +
        `🆔 Broadcast ID: \`${broadcastId}\`\n\n` +
        `👤 **Users (DMs):**\n` +
        `• Sent: **${userSuccess}**\n` +
        `• Blocked: **${userBlocked}**\n` +
        `• Failed: **${userFail}**\n\n` +
        `👥 **Groups:**\n` +
        `• Sent: **${groupSuccess}**\n` +
        `• Failed: **${groupFail}**`;

      const recallKb = new InlineKeyboard()
        .text("🗑️ Recall This Broadcast", `admin_recall_${broadcastId}`)
        .row()
        .text("❌ Dismiss", "admin_close");

      try {
        await ctx.editMessageText(reportMsg, { parse_mode: "Markdown", reply_markup: recallKb });
      } catch {
        await ctx.editMessageText(reportMsg, { reply_markup: recallKb });
      }
      await ctx.answerCallbackQuery({ text: "Broadcast Completed!" });
    } else if (queryData === "admin_confirm_broadcast") {
      await ctx.editMessageText("📢 Initializing introduction broadcast to all active users...");
      const activeUsers = await getAllUsers();

      const broadcastId = `bc_intro_${Date.now()}`;

      let successCount = 0;
      let blockedCount = 0;
      let failCount = 0;

      for (const u of activeUsers) {
        const targetChatId = Number(u.telegram_id);
        if (isOwner(targetChatId)) continue;

        try {
          const res = await sendSafeBroadcastMessage(ctx, targetChatId, null, BROADCAST_MESSAGE);
          successCount++;
          saveBroadcastLog(broadcastId, targetChatId, u.first_name || null, u.username || null, 'delivered', null, res.messageId, res.mediaType, "Introduction Broadcast").catch(() => {});
        } catch (err) {
          const errorMsg = String(err).toLowerCase();
          if (errorMsg.includes("blocked") || errorMsg.includes("deactivated")) {
            blockedCount++;
            saveBroadcastLog(broadcastId, targetChatId, u.first_name || null, u.username || null, 'blocked', errorMsg.substring(0, 200), null, 'text', "Introduction Broadcast").catch(() => {});
            try { await setActive(targetChatId, false); } catch {}
          } else {
            failCount++;
            saveBroadcastLog(broadcastId, targetChatId, u.first_name || null, u.username || null, 'failed', errorMsg.substring(0, 200), null, 'text', "Introduction Broadcast").catch(() => {});
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }

      const introMsg =
        `✅ **Introduction Broadcast Completed!**\n\n` +
        `🆔 Broadcast ID: \`${broadcastId}\`\n\n` +
        `• Sent successfully: **${successCount}**\n` +
        `• Blocked/Deleted accounts: **${blockedCount}** (marked inactive)\n` +
        `• Other transmission failures: **${failCount}**`;

      const introKb = new InlineKeyboard()
        .text("🗑️ Recall This Broadcast", `admin_recall_${broadcastId}`)
        .row()
        .text("❌ Dismiss", "admin_close");

      try {
        await ctx.editMessageText(introMsg, { parse_mode: "Markdown", reply_markup: introKb });
      } catch {
        await ctx.editMessageText(introMsg, { reply_markup: introKb });
      }
      await ctx.answerCallbackQuery({ text: "Broadcast Completed!" });
    } else if (queryData === "admin_ai_broadcast_info") {
      await ctx.reply(
        `🪄 <b>AI Broadcast Composer Tool</b> 📢\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n` +
        `Admin ke rough ideas ya updates ko instant professional broadcast banane ke liye:\n\n` +
        `• <b>Command:</b> <code>/broadcast ai &lt;rough points&gt;</code>\n` +
        `• <b>Reply Mode:</b> Kisi bhi message par reply karke <code>/broadcast ai</code> likhein\n\n` +
        `🎯 <i>AI usko attractive headline, neat bullet points aur CTA buttons ke sath design karega, jisko aap preview karke 1-click me bhej sakte hain!</i>`,
        { parse_mode: "HTML" }
      );
      await ctx.answerCallbackQuery();
    } else if (queryData?.startsWith("bc_ai_all:")) {
      const draftId = queryData.replace("bc_ai_all:", "");
      const draft = aiDrafts.get(draftId);
      if (!draft) {
        await ctx.answerCallbackQuery({ text: "Draft expired! Please re-run /broadcast ai", show_alert: true });
        return;
      }
      await ctx.answerCallbackQuery({ text: "Broadcasting to All..." });
      await executeBroadcastDispatch(ctx, "all", draft.formattedText, draft.replyMedia, ctx.callbackQuery?.message?.message_id);
    } else if (queryData?.startsWith("bc_ai_grp:")) {
      const draftId = queryData.replace("bc_ai_grp:", "");
      const draft = aiDrafts.get(draftId);
      if (!draft) {
        await ctx.answerCallbackQuery({ text: "Draft expired! Please re-run /broadcast ai", show_alert: true });
        return;
      }
      await ctx.answerCallbackQuery({ text: "Broadcasting to Groups..." });
      await executeBroadcastDispatch(ctx, "groups", draft.formattedText, draft.replyMedia, ctx.callbackQuery?.message?.message_id);
    } else if (queryData?.startsWith("bc_ai_usr:")) {
      const draftId = queryData.replace("bc_ai_usr:", "");
      const draft = aiDrafts.get(draftId);
      if (!draft) {
        await ctx.answerCallbackQuery({ text: "Draft expired! Please re-run /broadcast ai", show_alert: true });
        return;
      }
      await ctx.answerCallbackQuery({ text: "Broadcasting to User DMs..." });
      await executeBroadcastDispatch(ctx, "users", draft.formattedText, draft.replyMedia, ctx.callbackQuery?.message?.message_id);
    } else if (queryData?.startsWith("bc_ai_reg:")) {
      const draftId = queryData.replace("bc_ai_reg:", "");
      const draft = aiDrafts.get(draftId);
      if (!draft) {
        await ctx.answerCallbackQuery({ text: "Draft expired! Please re-run /broadcast ai", show_alert: true });
        return;
      }
      await ctx.answerCallbackQuery({ text: "Re-generating variation with AI..." });
      try {
        const newFormatted = await formatBroadcastWithAI(draft.originalText);
        draft.formattedText = newFormatted;
        draft.createdAt = Date.now();
        aiDrafts.set(draftId, draft);

        const newPreview =
          `🪄 *AI BROADCAST PREVIEW* 📢\n` +
          `━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
          `${newFormatted}\n\n` +
          `━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
          `👇 *Choose where to send this broadcast:*`;

        const kb = new InlineKeyboard()
          .text("📢 Send to All (DMs + Groups)", `bc_ai_all:${draftId}`)
          .row()
          .text("👥 Send to Groups Only", `bc_ai_grp:${draftId}`)
          .text("👤 Send to DMs Only", `bc_ai_usr:${draftId}`)
          .row()
          .text("🔄 Re-generate AI", `bc_ai_reg:${draftId}`)
          .text("❌ Cancel", "admin_close");

        try {
          await ctx.editMessageText(newPreview, { parse_mode: "Markdown", reply_markup: kb });
        } catch {
          await ctx.editMessageText(newPreview, { reply_markup: kb });
        }
      } catch (e: any) {
        await ctx.reply(`❌ Re-generation error: ${e?.message || e}`);
      }
    } else if (queryData?.startsWith("admin_recall_")) {
      const broadcastId = queryData.replace("admin_recall_", "");
      await ctx.answerCallbackQuery({ text: "Starting recall process..." });
      await performBroadcastRecall(ctx, broadcastId);
    } else if (queryData === "admin_close") {
      if (ctx.chat?.id && ctx.callbackQuery?.message?.message_id) {
        await ctx.api.deleteMessage(ctx.chat.id, ctx.callbackQuery.message.message_id).catch(() => {});
      }
      await ctx.answerCallbackQuery();
    }
  } catch (err: any) {
    console.error("Admin callback error:", err);
    await ctx.answerCallbackQuery({ text: `Error: ${err.message || err}` });
  }
}

/**
 * Performs universal broadcast message deletion / recall across all DMs and groups
 */
export async function performBroadcastRecall(ctx: Context, broadcastId: string) {
  const statusMsg = await ctx.reply(`🗑️ Initializing recall for \`${broadcastId}\`...`, { parse_mode: "Markdown" });
  const recipients = await getBroadcastRecipientsForDelete(broadcastId);

  if (!recipients || recipients.length === 0) {
    await ctx.api.editMessageText(
      ctx.chat!.id,
      statusMsg.message_id,
      `❌ No active delivered messages found to recall for \`${broadcastId}\`. (They may already be deleted).`,
      { parse_mode: "Markdown" }
    ).catch(() => {});
    return;
  }

  let deletedCount = 0;
  let failCount = 0;

  for (let i = 0; i < recipients.length; i++) {
    const r = recipients[i];
    const targetChatId = Number(r.telegram_id);
    const messageId = Number(r.message_id);

    if (targetChatId && messageId) {
      try {
        await ctx.api.deleteMessage(targetChatId, messageId);
        deletedCount++;
        markBroadcastLogDeleted(r.id, "Recalled via Telegram bot").catch(() => {});
      } catch (err: any) {
        const errStr = String(err?.message || err).toLowerCase();
        if (
          errStr.includes("message to delete not found") ||
          errStr.includes("message can't be deleted") ||
          errStr.includes("chat not found")
        ) {
          deletedCount++;
          markBroadcastLogDeleted(r.id, "Already deleted / gone").catch(() => {});
        } else {
          failCount++;
        }
      }
    }

    if (i > 0 && i % 25 === 0) {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        `🗑️ Deleting broadcast messages: ${deletedCount}/${recipients.length}...`
      ).catch(() => {});
    }

    await new Promise((resolve) => setTimeout(resolve, 35));
  }

  const report =
    `✅ *Broadcast Recall Complete!* 🗑️\n\n` +
    `• Broadcast ID: \`${broadcastId}\`\n` +
    `• Successfully Deleted: *${deletedCount}*\n` +
    `• Failed to Delete: *${failCount}*\n` +
    `• Total Processed: *${recipients.length}*`;

  await ctx.api.editMessageText(
    ctx.chat!.id,
    statusMsg.message_id,
    report,
    { parse_mode: "Markdown" }
  ).catch(() => {});
}

/**
 * Handler for /recall or /broadcast_delete command
 * Syntax: /recall <broadcast_id>
 */
export async function recallBroadcastHandler(ctx: Context) {
  const userId = ctx.from?.id;
  if (!isAdmin(userId)) return;

  const rawText = ctx.message?.text || "";
  const parts = rawText.trim().split(/\s+/);
  const broadcastId = parts[1];

  if (!broadcastId) {
    await ctx.reply(
      `🗑️ *BROADCAST RECALL CONTROL*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `*Usage:*\n` +
      `• \`/recall <broadcast_id>\`\n` +
      `• \`/broadcast_delete <broadcast_id>\`\n\n` +
      `_Deletes the specified broadcast message from all recipient DMs and Groups._`,
      { parse_mode: "Markdown" }
    );
    return;
  }

  await performBroadcastRecall(ctx, broadcastId);
}

/**
 * Handles /sendupdate — Owner command to dispatch system update notification to all bot owners.
 */
export async function sendUpdateHandler(ctx: Context) {
  const userId = ctx.from?.id;
  const replyToId = ctx.message?.message_id;
  if (!isOwner(userId)) {
    await ctx.reply("❌ Only bot owners can use this command!", { reply_to_message_id: replyToId });
    return;
  }

  const updateText = `🌟 <b>STICKER BOT MAJOR SYSTEM UPDATE RELEASE</b> 🚀
━━━━━━━━━━━━━━━━━━━━━
✨ <b>1. 20 Premium Chat Modes (Live):</b>
• <code>/chatmode list</code> — 20 unique personalities (Cat 🐱, Chaos 🌀, Savage 😈, Cinematic 🎬, Detective 🕵, Mafia 👑, NPC 🤖, Gamer 🎮, Genius 🧠, Rizz 💘, Wizard 🧙, Sci-Fi 🚀, Grandma 👵, Debate 🥊, Villain 🎭, Sports 📺, News 📰, Dark Humor 💀, Random 🎲, Alien 👽).
• Commands: <code>/chatmode set &lt;id&gt;</code>, <code>/chatmode vote &lt;id&gt;</code>, <code>/chatmode custom &lt;prompt&gt;</code>, <code>/chatmode automatic</code>.

⚡ <b>2. Ultra-Fast Hinglish Engine:</b>
• Primary AI: <b>Groq Llama 3.3 70B Versatile</b> & <b>Gemini 2.0 Flash</b> (&lt; 0.5s response, fluent Hinglish).
• Native Role-Based Multi-Turn Context format so AI never forgets recent conversation thread.

🧠 <b>3. AI Memory System & Group Learning Mode:</b>
• User Commands: <code>/remember</code>, <code>/forget</code>, <code>/memories</code>, <code>/clear_memory</code>.
• Admin Command: <code>/groupmemory</code> to inspect learned group knowledge.
• Fast 15-msg background learning (topics, jokes, slang, FAQs, projects).
• <b>Game Filter:</b> UNO, Werewolf, Mafia & Game Bots chatter filtered out from memory!

🖼️ <b>4. Instant Vision AI for Photos & Stickers:</b>
• Instant photo & sticker context analysis (direct & replied) using Pixtral, Gemini Vision & Groq Vision.

🔄 <b>5. Seamless Fallback Continuation Context:</b>
• Fallback models receive exact prior turn context and seamlessly continue where previous model left off.

👑 <b>6. Co-Owner Access:</b>
• User <code>7024246514</code> added as co-owner with full admin privileges and AI protection rules!

🚀 Live & Deployed on Vercel Production!`;

  let count = 0;
  for (const ownerId of OWNER_IDS) {
    try {
      await ctx.api.sendMessage(ownerId, updateText, { parse_mode: "HTML" });
      count++;
    } catch (err: any) {
      console.error(`Failed to send update DM to owner ${ownerId}:`, err.message);
    }
  }

  await ctx.reply(`✅ Update notification sent to ${count} bot owners! 🚀`, { reply_to_message_id: replyToId });
}
