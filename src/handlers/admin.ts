import { Context, InlineKeyboard } from "grammy";
import { getUserStats, getAllUsers, getAllGroupChats, getUserChats, getUserByUsername, setActive, saveBroadcastLog } from "../db/index.js";

const OWNER_ID = 8703900525;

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
  `• \`/pepe\` ➨ Paw Paw's squad review & caricature 🐱\n` +
  `• \`/commentary\` ➨ Cricket-style chat commentary\n` +
  `• \`/judge\` ➨ Settle group arguments with AI verdict\n\n` +
  `📢 *SHARE THE FUN!*\n` +
  `Add me to your group chats & promote me to admin to unlock all features! 🐾\n\n` +
  `👉 [Add Paw Paw Bot to Group](https://t.me/PawPawKitten_bot?startgroup=true)`;

import { isOwner } from "../config.js";

export function isAdmin(userId?: number): boolean {
  return isOwner(userId);
}

/**
 * Returns the admin keyboard panel
 */
function getAdminKeyboard() {
  return new InlineKeyboard()
    .text("🔄 Refresh Stats", "admin_stats")
    .text("📢 Broadcast to All", "admin_broadcast_all")
    .row()
    .text("❓ Broadcast Help", "admin_broadcast_info")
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
 */
async function sendSafeBroadcastMessage(
  ctx: Context,
  targetChatId: number,
  reply: any,
  broadcastText: string
): Promise<boolean> {
  if (reply) {
    await ctx.api.copyMessage(targetChatId, ctx.chat!.id, reply.message_id);
    return true;
  }

  if (!broadcastText) return false;

  try {
    await ctx.api.sendMessage(targetChatId, broadcastText, {
      parse_mode: "Markdown",
      link_preview_options: { is_disabled: true },
    });
    return true;
  } catch (err: any) {
    const errStr = String(err).toLowerCase();
    if (errStr.includes("can't parse entities") || errStr.includes("parse_mode")) {
      await ctx.api.sendMessage(targetChatId, broadcastText, {
        link_preview_options: { is_disabled: true },
      });
      return true;
    }
    throw err;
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

  // Parse broadcast mode
  let targetMode: "all" | "groups" | "users" = "all";
  let broadcastText = rawText.replace(/^\/broadcast(?::\w+)?\s*/i, "").trim();

  const modeMatch = rawText.match(/^\/broadcast:(\w+)/i);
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
      `• \`/broadcast <text>\` (Send to All DMs + Groups)\n` +
      `• \`/broadcast:groups <text>\` (Send ONLY to Groups)\n` +
      `• \`/broadcast:users <text>\` (Send ONLY to User DMs)\n\n` +
      `*Media Forwarding:*\n` +
      `• Reply to ANY photo, video, sticker, or document with \`/broadcast\`, \`/broadcast:groups\`, or \`/broadcast:users\`.`,
      { parse_mode: "Markdown" }
    );
    return;
  }

  const statusMsg = await ctx.reply("📢 Initializing broadcast...");

  try {
    const activeUsers = (targetMode === "all" || targetMode === "users") ? await getAllUsers() : [];
    const groupChats = (targetMode === "all" || targetMode === "groups") ? await getAllGroupChats() : [];

    if (activeUsers.length === 0 && groupChats.length === 0) {
      await ctx.api.editMessageText(ctx.chat!.id, statusMsg.message_id, "❌ No users or groups to broadcast to.").catch(() => {});
      return;
    }

    await ctx.api.editMessageText(
      ctx.chat!.id,
      statusMsg.message_id,
      `📢 Broadcasting [Mode: ${targetMode.toUpperCase()}] to ${activeUsers.length} DMs + ${groupChats.length} groups...`
    ).catch(() => {});

    const broadcastId = `bc_${Date.now()}`;

    let userSuccess = 0;
    let userBlocked = 0;
    let userFail = 0;
    let groupSuccess = 0;
    let groupFail = 0;

    // ── Broadcast to user DMs ──
    if (activeUsers.length > 0) {
      for (const u of activeUsers) {
        const targetChatId = Number(u.telegram_id);
        if (targetChatId === OWNER_ID) continue;

        try {
          await sendSafeBroadcastMessage(ctx, targetChatId, reply, broadcastText);
          userSuccess++;
          saveBroadcastLog(broadcastId, targetChatId, u.first_name || null, u.username || null, 'delivered').catch(() => {});
        } catch (err: any) {
          const errorMsg = String(err).toLowerCase();
          if (errorMsg.includes("blocked") || errorMsg.includes("deactivated")) {
            userBlocked++;
            saveBroadcastLog(broadcastId, targetChatId, u.first_name || null, u.username || null, 'blocked', errorMsg.substring(0, 200)).catch(() => {});
            try { await setActive(targetChatId, false); } catch {}
          } else {
            userFail++;
            saveBroadcastLog(broadcastId, targetChatId, u.first_name || null, u.username || null, 'failed', errorMsg.substring(0, 200)).catch(() => {});
          }
        }
        await new Promise((r) => setTimeout(r, 20));
      }
    }

    // ── Broadcast to groups ──
    if (groupChats.length > 0) {
      for (const chatId of groupChats) {
        try {
          await sendSafeBroadcastMessage(ctx, chatId, reply, broadcastText);
          groupSuccess++;
          saveBroadcastLog(broadcastId, chatId, `Group_${chatId}`, null, 'delivered').catch(() => {});
        } catch (err: any) {
          groupFail++;
          const errorMsg = String(err).toLowerCase();
          saveBroadcastLog(broadcastId, chatId, `Group_${chatId}`, null, 'failed', errorMsg.substring(0, 200)).catch(() => {});
        }
        await new Promise((r) => setTimeout(r, 20));
      }
    }

    const reportText =
      `✅ *Broadcast Dispatch Complete!* [Mode: ${targetMode.toUpperCase()}]\n\n` +
      `👤 *Users (DMs):*\n` +
      `• Sent: *${userSuccess}*\n` +
      `• Blocked: *${userBlocked}*\n` +
      `• Failed: *${userFail}*\n\n` +
      `👥 *Groups:*\n` +
      `• Sent: *${groupSuccess}*\n` +
      `• Failed: *${groupFail}*`;

    try {
      await ctx.api.editMessageText(ctx.chat!.id, statusMsg.message_id, reportText, { parse_mode: "Markdown" });
    } catch {
      await ctx.api.editMessageText(ctx.chat!.id, statusMsg.message_id, reportText);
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
        if (targetChatId === OWNER_ID) continue;
        try {
          await sendSafeBroadcastMessage(ctx, targetChatId, null, BROADCAST_MESSAGE);
          userSuccess++;
          saveBroadcastLog(broadcastId, targetChatId, u.first_name || null, u.username || null, 'delivered').catch(() => {});
        } catch (err) {
          const errorMsg = String(err).toLowerCase();
          if (errorMsg.includes("blocked") || errorMsg.includes("deactivated")) {
            userBlocked++;
            saveBroadcastLog(broadcastId, targetChatId, u.first_name || null, u.username || null, 'blocked', errorMsg.substring(0, 200)).catch(() => {});
            try { await setActive(targetChatId, false); } catch {}
          } else {
            userFail++;
            saveBroadcastLog(broadcastId, targetChatId, u.first_name || null, u.username || null, 'failed', errorMsg.substring(0, 200)).catch(() => {});
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }

      // Groups
      for (const chatId of groupChats) {
        try {
          await sendSafeBroadcastMessage(ctx, chatId, null, BROADCAST_MESSAGE);
          groupSuccess++;
          saveBroadcastLog(broadcastId, chatId, `Group_${chatId}`, null, 'delivered').catch(() => {});
        } catch {
          groupFail++;
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }

      const reportMsg =
        `✅ **Broadcast to All Completed!** 🐱🐾\n\n` +
        `👤 **Users (DMs):**\n` +
        `• Sent: **${userSuccess}**\n` +
        `• Blocked: **${userBlocked}**\n` +
        `• Failed: **${userFail}**\n\n` +
        `👥 **Groups:**\n` +
        `• Sent: **${groupSuccess}**\n` +
        `• Failed: **${groupFail}**`;

      try {
        await ctx.editMessageText(reportMsg, { parse_mode: "Markdown" });
      } catch {
        await ctx.editMessageText(reportMsg);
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
        if (targetChatId === OWNER_ID) continue;

        try {
          await sendSafeBroadcastMessage(ctx, targetChatId, null, BROADCAST_MESSAGE);
          successCount++;
          saveBroadcastLog(broadcastId, targetChatId, u.first_name || null, u.username || null, 'delivered').catch(() => {});
        } catch (err) {
          const errorMsg = String(err).toLowerCase();
          if (errorMsg.includes("blocked") || errorMsg.includes("deactivated")) {
            blockedCount++;
            saveBroadcastLog(broadcastId, targetChatId, u.first_name || null, u.username || null, 'blocked', errorMsg.substring(0, 200)).catch(() => {});
            try { await setActive(targetChatId, false); } catch {}
          } else {
            failCount++;
            saveBroadcastLog(broadcastId, targetChatId, u.first_name || null, u.username || null, 'failed', errorMsg.substring(0, 200)).catch(() => {});
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }

      const introMsg =
        `✅ **Introduction Broadcast Completed!**\n\n` +
        `• Sent successfully: **${successCount}**\n` +
        `• Blocked/Deleted accounts: **${blockedCount}** (marked inactive)\n` +
        `• Other transmission failures: **${failCount}**`;

      try {
        await ctx.editMessageText(introMsg, { parse_mode: "Markdown" });
      } catch {
        await ctx.editMessageText(introMsg);
      }
      await ctx.answerCallbackQuery({ text: "Broadcast Completed!" });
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

  const OWNER_IDS = [8703900525];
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
