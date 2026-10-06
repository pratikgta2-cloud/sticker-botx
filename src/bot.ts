import { Bot, InputFile, GrammyError, HttpError, InlineKeyboard, Context } from "grammy";
import { AsyncLocalStorage } from "async_hooks";
import sharp from "sharp";
import { BOT_TOKEN, OWNER_ID, isOwner, BOT_ID } from "./config.js";

// Global Sharp performance & memory optimizations for serverless
sharp.cache(false);
sharp.concurrency(1);
sharp.simd(true);

export const currentContextStore = new AsyncLocalStorage<Context>();
import { initDB, getUser, setLastImage, upsertUser, setActive, saveCommandLog, getBotState, setBotState, resetDailyCounts, logBotSentMessage, getBotSentMessages, removeBotSentMessagesFromDb, getBotMessageIdsFromChatMessages, removeBotMessagesFromChatMessages, logChatMessage, logGroupEvent, getGroupSettings, setGroupSetting, pendingDbWrites, trackDbWrite } from "./db/index.js";
export { pendingDbWrites, trackDbWrite };
import { chatHistoryMiddleware } from "./services/chat-history.js";
import { rememberMessage } from "./utils/reply-cache.js";
import { getCachedImage, setCachedImage } from "./services/image-cache.js";
import { startHandler, menuHandler, getLatestUpdatesMessage } from "./handlers/start.js";
import { genHandler } from "./handlers/gen.js";
import { gen1Handler } from "./handlers/gen1.js";
import { commentaryHandler } from "./handlers/commentary.js";
import { judgeHandler } from "./handlers/judge.js";

import { memeHandler } from "./handlers/meme.js";
import { mmgHandler, mmsHandler, mmgsHandler, mmfHandler, mmfsHandler, memeWizardCallbackHandler, handleMemeTextReply } from "./handlers/meme-maker.js";
import { gptHandler, gptCallbackHandler } from "./handlers/gpt.js";
import { roastHandler } from "./handlers/roast.js";
import { clearHandler } from "./handlers/clear.js";
import { txtHandler, txtsHandler } from "./handlers/txt.js";

import { aniHandler, aniStylesHandler, aniHelpCallbackHandler } from "./handlers/ani.js";
import { emojiHandler, emojiCallbackHandler } from "./handlers/emoji.js";
import { dubuHandler } from "./handlers/dudu-bubu.js";
import { waifuHandler, reactionHandler, waifuCallbackHandler } from "./handlers/waifu.js";
import { REACTION_CATEGORIES, REACTION_TITLES } from "./services/waifu.js";
import { handleInlineQuery } from "./handlers/inline-query.js";
import { addStickerHandler } from "./handlers/addsticker.js";

import { tnrHandler } from "./handlers/tnr.js";
import { kangHandler, kangSettingsCommandHandler, kangCallbackHandler } from "./handlers/kang.js";

import { rmbgHandler } from "./handlers/rmbg.js";
import { upscaleHandler } from "./handlers/upscale.js";
import { editHandler, editCallbackHandler } from "./handlers/edit.js";


import { adminHandler, broadcastHandler, writeHandler, adminCallbackHandler, recallBroadcastHandler, isAdmin } from "./handlers/admin.js";
import { quotaHandler, quotaCallbackHandler } from "./handlers/quota.js";
import { checkHandler } from "./handlers/check.js";
import { psychoHandler } from "./handlers/psycho.js";
import { exposeHandler } from "./handlers/expose.js";
import { fakechatHandler } from "./handlers/fakechat.js";
import { randomHandler } from "./handlers/random.js";
import { quoteHandler } from "./handlers/quote.js";
import { qHandler, qrHandler, qfHandler, qfrHandler, qtrfHandler, qtopHandler, qrandHandler, qcolorHandler } from "./handlers/quotly.js";
import { shrinkHandler, shrinkPackHandler } from "./handlers/shrink.js";
import { emojiKangHandler, emojiPackHandler } from "./handlers/emoji-kang.js";
import {
  rizzHandler,
  shayariHandler,
  dareHandler,
  rapHandler,
  vibeHandler,
} from "./handlers/fun.js";
import { voiceHandler, voicesHandler } from "./handlers/voice.js";
import { transcribeHandler } from "./handlers/transcribe.js";
import { afkHandler, handleAfkReturn, handleAfkMention, afkRefreshCallbackHandler } from "./handlers/afk.js";
import { sendHandler } from "./handlers/send.js";
import { ffloodHandler } from "./handlers/fflood.js";
import { isUserFloodThrottled } from "./services/flood-control.js";

import { screenshotHandler, screenshotCallbackHandler } from "./handlers/screenshot.js";

import { gifHandler } from "./handlers/gif.js";
import { wrapHandler, wrapCallbackHandler } from "./handlers/wrap.js";
import { statsHandler } from "./handlers/stats.js";
import { supportTicketHandler, supportCallbackHandler } from "./handlers/support.js";
import {
  banHandler,
  unbanHandler,
  muteHandler,
  unmuteHandler,
  kickHandler,
  warnHandler,
  warnsHandler,
  resetWarnsHandler,
  pinHandler,
  unpinHandler,
  purgeHandler,
  delHandler,
  saveNoteHandler,
  getNoteHandler,
  notesListHandler,
  clearNoteHandler,
  rulesHandler,
  setRulesHandler,
  clearRulesHandler,
} from "./handlers/group-admin.js";
import { modPanelHandler, modPanelCallbackHandler } from "./handlers/mod-panel.js";
import { shieldMiddleware } from "./services/anti-nuke.js";
import { handwritingHandler, writeRegenerate, writeNewInk } from "./handlers/write.js";
import { shipHandler } from "./handlers/ship.js";
import { crushHandler } from "./handlers/crush.js";
import { mkkHandler } from "./handlers/mkk.js";
import { coupleHandler, checkAndSendDailyCouple } from "./handlers/couple.js";
import { lovequoteHandler } from "./handlers/lovequote.js";
import { flirtHandler } from "./handlers/flirt.js";
import { loveadviceHandler } from "./handlers/loveadvice.js";
import { valentineHandler } from "./handlers/valentine.js";
import { messageCounterMiddleware, leaderboardHandler, mycountHandler } from "./handlers/leaderboard.js";
import { welcomeHandler, goodbyeHandler, chatMemberJoinHandler } from "./handlers/welcome.js";
import { rouletteHandler, autoReactMiddleware } from "./handlers/roulette.js";
import { tagAllHandler, unregHandler, regHandler, tagOptCallbackHandler, qallHandler } from "./handlers/tagall.js";
import { chatbotMiddleware } from "./handlers/chatbot.js";
import { chatmodeHandler, genremodeHandler, forgetgroupHandler, groupMemoryHandler } from "./handlers/memory-admin.js";
import { rememberHandler, forgetHandler, memoriesHandler, clearMemoryHandler } from "./handlers/memory-commands.js";

import { groupBrainHandler } from "./handlers/groupbrain.js";
import { historyHandler } from "./handlers/history.js";
import { defaultCommands, ownerCommands } from "./utils/commands-list.js";
import { generateImage, downloadImage } from "./services/image-gen.js";
import { imageToSticker } from "./services/sticker.js";
import {
  mainMenuKeyboard,
  afterGenKeyboard,
  afterStickerKeyboard,
  backToMenuKeyboard,
} from "./utils/keyboard.js";
import { scheduleAutoDelete } from "./utils/auto-delete.js";
import { cooldownMiddleware } from "./utils/cooldown.js";
import { runMemoryExtraction } from "./services/memory-engine.js";
import { downloadReel, extractInstagramUrl } from "./services/insta-reel.js";
import { downloadYoutubeShort, extractYoutubeUrl } from "./services/yt-downloader.js";
import { handleGameCommentary } from "./services/game-commentary.js";
import { isGameMessage } from "./utils/game-filter.js";


export const bot = new Bot(BOT_TOKEN, {
  botInfo: {
    id: BOT_ID || 8758582365,
    is_bot: true,
    first_name: "Paw Paw Bot 😺 🐾",
    username: "PawPawKitten_bot",
    can_join_groups: true,
    can_read_all_group_messages: true,
    supports_inline_queries: false,
    supports_guest_queries: false,
    can_connect_to_business: false,
    has_main_web_app: false,
    has_topics_enabled: false,
    allows_users_to_create_topics: false,
    can_manage_bots: false,
    supports_join_request_queries: false
  }
});

// Track message IDs sent by the bot per chat to support safe /rem
const botSentMessages = new Map<number, number[]>();
const MAX_TRACKED_MESSAGES = 1000;

// Register global API transformer to track bot's sent messages
bot.api.config.use((prev, method, payload, signal) => {
  const result = prev(method, payload, signal);
  if (result instanceof Promise) {
    return result
      .then((data: any) => {
        if (data) {
          // grammY API responses wrap results in { ok: true, result: ... }
          const rawResult = data.result !== undefined ? data.result : data;
          if (rawResult) {
            const items = Array.isArray(rawResult) ? rawResult : [rawResult];
            for (const item of items) {
              if (item && item.message_id && item.chat?.id) {
                const chatId = item.chat.id;
                const msgId = item.message_id;

                // Save to database for serverless persistence (awaited by webhook)
                trackDbWrite(logBotSentMessage(chatId, msgId));

                const sentText = item.text || item.caption
                  || (item.sticker ? `[Sticker ${item.sticker.emoji || ""} ${item.sticker.set_name || ""}]`.trim() : null)
                  || (item.photo ? "[Photo]" : null)
                  || (item.animation ? "[GIF / Animation]" : null)
                  || (item.video ? `[Video ${item.video.duration ? `(${item.video.duration}s)` : ""}]`.trim() : null)
                  || (item.video_note ? `[Video Message ${item.video_note.duration ? `(${item.video_note.duration}s)` : ""}]`.trim() : null)
                  || (item.voice ? `[Voice Note ${item.voice.duration ? `(${item.voice.duration}s)` : ""}]`.trim() : null)
                  || (item.audio ? `[Audio: ${item.audio.title || item.audio.file_name || "Music"}]` : null)
                  || (item.document ? `[Document: ${item.document.file_name || "file"}]` : null)
                  || null;
                const stickerFid = item.sticker?.file_id || null;
                const photoFid = item.photo?.length ? item.photo[item.photo.length - 1].file_id
                  : (item.animation?.file_id || item.video?.file_id || item.voice?.file_id || item.audio?.file_id || item.video_note?.file_id || item.document?.file_id || null);
                if (sentText) {
                  trackDbWrite(logChatMessage(
                    chatId,
                    BOT_ID,
                    bot.botInfo?.username || "bot",
                    sentText,
                    null,
                    null,
                    "Paw Paw Bot 😺🐾",
                    item.chat?.title || (item.chat?.type === "private" ? "DM Chat" : "Group Chat"),
                    true,
                    stickerFid,
                    photoFid,
                    null,
                    msgId
                  ));
                }

                const list = botSentMessages.get(chatId) || [];
                list.push(msgId);
                if (list.length > MAX_TRACKED_MESSAGES) {
                  list.shift();
                }
                botSentMessages.set(chatId, list);
              }
            }
          }
        }
        return data;
      })
      .catch((err: any) => {
        throw err;
      });
  }
  return result;
});

console.log(`[TRACKER-SETUP] installed=${bot.api.config.installedTransformers().length}`);

// ── PERF FIX: single global per-update transformer ──
// Previously two middlewares installed a NEW transformer on the shared bot.api
// for every update, so transformers accumulated forever on warm instances —
// every Telegram API call got progressively slower (memory leak + stale
// reply targets). Now: one global transformer + per-update state via ALS.
const SEND_METHODS = new Set([
  "sendMessage", "sendPhoto", "sendSticker", "sendVideo",
  "sendAnimation", "sendDocument", "sendAudio", "sendVoice",
  "sendVideoNote", "sendMediaGroup", "sendChatAction",
]);

interface UpdateApiState {
  replyToMsgId?: number;
  sentMessageIds: number[];
  trackSent: boolean;
}

const updateApiState = new WeakMap<Context, UpdateApiState>();

function getApiState(ctx: Context): UpdateApiState {
  let s = updateApiState.get(ctx);
  if (!s) {
    s = { sentMessageIds: [], trackSent: false };
    updateApiState.set(ctx, s);
  }
  return s;
}

bot.api.config.use((prev, method, payload, signal) => {
  const ctx = currentContextStore.getStore();
  const state = ctx ? updateApiState.get(ctx) : undefined;

  // Inject reply-to for the auto-reply-forwarding middleware
  if (state?.replyToMsgId && payload && typeof payload === "object" && !Array.isArray(payload)) {
    const p = payload as any;
    if (SEND_METHODS.has(method) && !p.reply_parameters && !p.reply_to_message_id) {
      p.reply_to_message_id = state.replyToMsgId;
    }
  }

  const result = prev(method, payload, signal);
  if (result instanceof Promise && state?.trackSent) {
    return result.then((data: any) => {
      const raw = data?.result !== undefined ? data.result : data;
      if (raw && typeof raw === "object" && raw.message_id && raw.chat?.id) {
        state.sentMessageIds.push(raw.message_id);
      }
      return data;
    });
  }
  return result;
});
bot.catch((err) => {
  const ctx = err.ctx;
  console.error(`[BOT-ERROR] Update ${ctx.update.update_id}:`, JSON.stringify(ctx.update).slice(0, 200));
  const e = err.error;
  if (e instanceof GrammyError) {
    if (e.description.includes("message is not modified")) {
      return;
    }
    console.error("[BOT-ERROR] GrammyError:", e.description);
  } else if (e instanceof HttpError) {
    console.error("[BOT-ERROR] HttpError:", e.message || e);
  } else {
    const unknown = e as any;
    console.error("[BOT-ERROR] Unknown:", unknown?.message || unknown);
    if (unknown?.stack) console.error("[BOT-ERROR] Stack:", unknown.stack.split("\n").slice(0, 5).join("\n"));
  }
});

// ═══════════════════════════════════════
//  MIDDLEWARE
// ═══════════════════════════════════════
// 1. Root AsyncLocalStorage context runner (must run first)
bot.use(async (ctx, next) => {
  return currentContextStore.run(ctx, () => next());
});

// Middleware to log all message senders to db for username lookup cache & SangMata tracking
bot.use(async (ctx, next) => {
  if (ctx.from) {
    upsertUser(ctx.from.id, ctx.from.username, ctx.from.first_name, ctx.from.last_name).catch(() => { });
    if (ctx.chat?.type === "private") {
      setActive(ctx.from.id, true).catch(() => { });
    }
  }
  await next();
});

// Intercept Admin broadcast & recall commands (.broadcast, .brodcast, /brodcast, !broadcast, etc.)
bot.use(async (ctx, next) => {
  const text = ctx.message?.text || ctx.message?.caption;
  const userId = ctx.from?.id;
  if (text && userId && isAdmin(userId)) {
    const trimmed = text.trim();
    if (/^[./!](?:broadcast|brodcast|bc|broadcast_ai|aibc)\b/i.test(trimmed)) {
      await broadcastHandler(ctx);
      return;
    }
    if (/^[./!](?:recall|broadcast_delete|brodcast_delete|deletebroadcast)\b/i.test(trimmed)) {
      await recallBroadcastHandler(ctx);
      return;
    }
  }
  await next();
});

// Special Owner Flood Limiter Middleware (/fflood)
// Silently drops commands from throttled users without responding
bot.use(async (ctx, next) => {
  const text = ctx.message?.text || ctx.message?.caption;
  if (text && text.startsWith("/")) {
    const userId = ctx.from?.id;
    if (userId && !isOwner(userId)) {
      const throttled = await isUserFloodThrottled(userId);
      if (throttled) {
        // Silently drop command!
        return;
      }
    }
  }
  await next();
});

// Middleware to log all incoming user messages (DMs & Groups) for Admin Live Chat
bot.use(async (ctx, next) => {
  const msg = ctx.message || ctx.editedMessage || ctx.channelPost;
  if (msg) {
    const chatId = ctx.chat?.id || (ctx.from ? ctx.from.id : 0);
    const userId = ctx.from ? ctx.from.id : (msg.sender_chat?.id || chatId);
    const username = ctx.from?.username || msg.sender_chat?.username || null;
    const firstName = ctx.from?.first_name || msg.sender_chat?.title || "Member";
    const chatTitle = ctx.chat?.type === "private"
      ? `DM: ${firstName}`
      : (ctx.chat?.title || "Group Chat");

    if (chatId) {
      rememberMessage(chatId, msg);
    }

    let text = msg.text || msg.caption || "";
    if (!text) {
      if (msg.sticker) {
        const emoji = msg.sticker.emoji ? `${msg.sticker.emoji} ` : "";
        text = `[Sticker ${emoji}${msg.sticker.set_name || ""}]`.trim();
      } else if (msg.photo) {
        text = "[Photo]";
      } else if (msg.animation) {
        text = "[GIF / Animation]";
      } else if (msg.video) {
        text = `[Video ${msg.video.duration ? `(${msg.video.duration}s)` : ""}]`.trim();
      } else if (msg.video_note) {
        text = `[Video Message ${msg.video_note.duration ? `(${msg.video_note.duration}s)` : ""}]`.trim();
      } else if (msg.voice) {
        text = `[Voice Note ${msg.voice.duration ? `(${msg.voice.duration}s)` : ""}]`.trim();
      } else if (msg.audio) {
        text = `[Audio: ${msg.audio.title || msg.audio.file_name || 'Music'}]`;
      } else if (msg.document) {
        text = `[Document: ${msg.document.file_name || 'file'}]`;
      } else if (msg.location) {
        text = `[Location: ${msg.location.latitude}, ${msg.location.longitude}]`;
      } else if (msg.contact) {
        text = `[Contact: ${msg.contact.first_name} ${msg.contact.phone_number}]`;
      } else if (msg.poll) {
        text = `[Poll: ${msg.poll.question}]`;
      } else if (msg.dice) {
        text = `[Dice: ${msg.dice.emoji} ${msg.dice.value}]`;
      } else {
        text = "[Media]";
      }
    }

    const replyToMsg = msg.reply_to_message;
    let replyTo = replyToMsg?.text
      ? replyToMsg.text.slice(0, 100)
      : (replyToMsg?.caption ? replyToMsg.caption.slice(0, 100) : null);
    if (!replyTo && replyToMsg) {
      if (replyToMsg.photo) replyTo = "📷 Photo";
      else if (replyToMsg.sticker) replyTo = `🎭 Sticker ${replyToMsg.sticker.emoji || ""}`.trim();
      else if (replyToMsg.video || replyToMsg.animation) replyTo = "📹 Video";
      else if (replyToMsg.voice) replyTo = "🎤 Voice Note";
      else if (replyToMsg.audio) replyTo = `🎵 ${replyToMsg.audio.title || "Audio"}`;
      else if (replyToMsg.document) replyTo = `📄 ${replyToMsg.document.file_name || "Document"}`;
      else replyTo = "💬 Message";
    }

    const replyToSenderName = replyToMsg?.from?.first_name
      || (replyToMsg?.from?.username ? `@${replyToMsg.from.username}` : null)
      || replyToMsg?.sender_chat?.title
      || null;

    const stickerFileId = msg.sticker ? msg.sticker.file_id : null;
    const photoFileId = (msg.photo && msg.photo.length > 0)
      ? msg.photo[msg.photo.length - 1].file_id
      : (msg.animation?.file_id || msg.video?.file_id || msg.voice?.file_id || msg.audio?.file_id || msg.video_note?.file_id || msg.document?.file_id || null);

    const isGame = isGameMessage(ctx, text);
    if (!isGame) {
      trackDbWrite(
        logChatMessage(
          chatId,
          userId,
          username,
          text,
          replyTo,
          null,
          firstName,
          chatTitle,
          false,
          stickerFileId,
          photoFileId,
          null,
          msg.message_id,
          msg.reply_to_message?.message_id ?? null,
          replyToSenderName
        ).catch(err => console.error("[MIDDLEWARE-LOG-ERR]:", JSON.stringify({
          chatId, userId, textPreview: text.slice(0, 50), error: err?.message || err
        })))
      );
    }

    const isCommand = Boolean(msg.text?.startsWith("/") || msg.caption?.startsWith("/"));
    if (!isCommand && !isGame) {
      // AI Game Winner Congratulation & Loser Roast Commentary
      void handleGameCommentary(ctx).catch(() => { });

      // Throttled self-learning: run memory extraction only 1-in-5 messages per group for non-game messages
      const memoryKey = `mem_${chatId}`;
      const memCount = ((globalThis as any).__memCount ||= new Map<string, number>());
      const count = (memCount.get(memoryKey) || 0) + 1;
      memCount.set(memoryKey, count);
      if (count % 5 === 0) {
        void runMemoryExtraction(chatId).catch(() => { });
      }
    }
  }
  await next();
});

// Middleware to check global bot on/off state (owner-only /off and /on)
bot.use(async (ctx, next) => {
  const userId = ctx.from?.id;

  // Owner bypass — bot owners can always use all commands even if bot is globally off
  if (isOwner(userId)) {
    await next();
    return;
  }

  // /on should always pass through
  const text = ctx.message?.text || "";
  const cmdMatch = text.match(/^\/([a-zA-Z0-9_]+)/);
  const command = cmdMatch?.[1]?.toLowerCase();

  if (command === "on") {
    await next();
    return;
  }

  const isBotActive = await getBotState();
  if (!isBotActive) {
    if (command) {
      console.log(`[BOT-OFF] Blocked /${command} from ${userId}`);
      if (ctx.chat?.type === "private") {
        await ctx.reply("😴 Bot currently maintenance / OFF mode me hai! Thodi der baad try karein.");
      }
    }
    return;
  }

  await next();
});

// Middleware to automatically log all commands to the database command_logs table
// OPTIMIZED: Fully non-blocking — fire-and-forget DB writes, never delays command execution
bot.use(async (ctx, next) => {
  if (ctx.message?.text?.startsWith("/") && ctx.from) {
    const commandMatch = ctx.message.text.match(/^\/([a-zA-Z0-9_]+)/);
    if (commandMatch) {
      const command = commandMatch[1].toLowerCase();
      const userId = ctx.from.id;
      const chatId = ctx.chat!.id;
      const fullText = ctx.message.text;
      // Fire-and-forget: don't await DB queries — let command execute instantly
      trackDbWrite(
        getUser(userId).then(dbUser => {
          if (dbUser) return saveCommandLog(dbUser.id, chatId, command, fullText);
        }).catch(() => { })
      );
    }
  }
  await next();
});

// Cooldown + Concurrency guard — blocks spammed commands, limits concurrent heavy commands per chat
bot.use(cooldownMiddleware);

bot.use(chatHistoryMiddleware);

// Middleware to auto-remove AFK when user sends any message AND notify when someone mentions/replies to AFK user
// OPTIMIZED: Both run fire-and-forget in parallel — never blocks command execution
bot.use(async (ctx, next) => {
  if (ctx.message && ctx.from && ctx.chat) {
    void handleAfkReturn(ctx).catch((err) => { console.error("[AFK-Return] Error:", err?.message); });
    void handleAfkMention(ctx).catch((err) => { console.error("[AFK-Mention] Error:", err?.message); });
  }
  await next();
});

// Middleware to check & send daily couple (9 PM - midnight)
bot.use(async (ctx, next) => {
  if (ctx.message && ctx.from && ctx.chat) {
    void checkAndSendDailyCouple(ctx).catch(() => { });
  }
  await next();
});

// ═══════════════════════════════════════
//  GROUP ENGAGEMENT MIDDLEWARE
// ═══════════════════════════════════════

// Daily message count reset — check once per day (non-blocking)
let lastResetDate = "";
bot.use(async (ctx, next) => {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== lastResetDate) {
    lastResetDate = today;
    void resetDailyCounts().catch(() => { });
  }
  await next();
});

// Message counter — track all non-command group messages
bot.use(messageCounterMiddleware);

// Welcome / Goodbye — dynamic AI-generated messages
bot.on("message:new_chat_members", welcomeHandler);
bot.on("message:left_chat_member", goodbyeHandler);
bot.on("chat_member", chatMemberJoinHandler);

// ═══════════════════════════════════════
//  Group Bot Admin Cache & Verification
// ═══════════════════════════════════════
interface AdminStatusCache {
  isAdmin: boolean;
  cachedAt: number;
}

export const groupBotAdminCache = new Map<number, AdminStatusCache>();
const lastAdminWarningTimestamp = new Map<number, number>();

export async function isBotAdminInGroup(ctx: Context): Promise<boolean> {
  const chatId = ctx.chat?.id;
  if (!chatId) return false;

  const now = Date.now();
  if (groupBotAdminCache.size > 500) {
    for (const [cid, entry] of groupBotAdminCache.entries()) {
      if (now - entry.cachedAt > 300_000) groupBotAdminCache.delete(cid);
    }
  }
  const cached = groupBotAdminCache.get(chatId);

  // If cached and valid (5 min for true, 30s for false so promotion is quickly recognized)
  const ttl = cached?.isAdmin ? 300_000 : 30_000;
  if (cached && now - cached.cachedAt < ttl) {
    return cached.isAdmin;
  }

  try {
    const botId = ctx.me?.id || BOT_ID;
    const member = await ctx.api.getChatMember(chatId, botId);
    const isAdmin = member.status === "administrator" || member.status === "creator";
    groupBotAdminCache.set(chatId, { isAdmin, cachedAt: now });
    return isAdmin;
  } catch (err: any) {
    console.error(`[AdminCheck] Failed to check admin status in ${chatId}:`, err?.message);
    // FAIL-OPEN: If Telegram API check fails (rate limit, chat not found, etc.),
    // NEVER falsely claim the bot is not admin. Return true or cached status to avoid spamming the group!
    return cached?.isAdmin ?? true;
  }
}

async function sendMakeBotAdminAlert(ctx: Context) {
  const chatId = ctx.chat?.id;
  if (!chatId) return;

  const now = Date.now();
  if (lastAdminWarningTimestamp.size > 500) {
    for (const [cid, ts] of lastAdminWarningTimestamp.entries()) {
      if (now - ts > 300_000) lastAdminWarningTimestamp.delete(cid);
    }
  }
  const lastSent = lastAdminWarningTimestamp.get(chatId) || 0;
  // Anti-spam warning cooldown: at most once every 5 minutes per group
  if (now - lastSent < 300_000) return;
  lastAdminWarningTimestamp.set(chatId, now);

  const botUsername = ctx.me?.username || "PawPawKitten_bot";
  const promoteUrl = `https://t.me/${botUsername}?startgroup=true&admin=post_messages+edit_messages`;

  const warningText =
    `⚠️ <b>Make Bot Admin to use!</b> 🐱🐾\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n` +
    `Is group mein Paw Paw Bot ke <b>Commands, Stickers, Downloader & AI Chat</b> use karne ke liye bot ko <b>Admin</b> banana zaroori hai.\n\n` +
    `💡 <i>(Note: Ban, Delete messages ya kisi special permission ki zaroorat nahi hai, normal Admin rights are enough!)</i>\n\n` +
    `Admin bante hi bot turant active ho jayega! 🚀`;

  const kb = new InlineKeyboard()
    .url("➕ Make Bot Admin", promoteUrl)
    .url("🆘 Live Support", "https://t.me/Pratik6252");

  try {
    await ctx.reply(warningText, {
      parse_mode: "HTML",
      reply_markup: kb,
      reply_parameters: ctx.message?.message_id ? { message_id: ctx.message.message_id } : undefined,
    });
  } catch (err: any) {
    console.error("[sendMakeBotAdminAlert] Error:", err?.message);
  }
}

// Notify owner and track admin status when bot status changes in a group
bot.on("my_chat_member", async (ctx) => {
  const chatType = ctx.chat?.type;
  if (chatType === "group" || chatType === "supergroup") {
    const oldStatus = ctx.myChatMember.old_chat_member.status;
    const newStatus = ctx.myChatMember.new_chat_member.status;
    const groupId = ctx.chat.id;
    const groupName = ctx.chat.title || "Unknown Group";
    const actionBy = ctx.from?.first_name
      ? `${ctx.from.first_name} ${ctx.from.last_name || ""}`.trim()
      : "Someone";
    const actionByUsername = ctx.from?.username ? `(@${ctx.from.username})` : "";
    const actionById = ctx.from?.id || "N/A";
    const nowTimeStr = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });

    // Update group bot admin cache
    if (newStatus === "administrator") {
      groupBotAdminCache.set(groupId, { isAdmin: true, cachedAt: Date.now() });

      // If promoted from member to admin, send celebration activation message in group!
      if (oldStatus !== "administrator") {
        const welcomeAdminMsg =
          `🎉 <b>Thank you for making Paw Paw Bot Admin!</b> 🐱🐾\n` +
          `━━━━━━━━━━━━━━━━━━━━━\n` +
          `Paw Paw Bot is now <b>FULLY ACTIVATED</b> in this group! 🚀\n\n` +
          `✨ All 60+ commands, AI chat, stickers, video downloaders, and games are ready to use.\n\n` +
          `👉 Type /help to explore all features!`;

        const kb = new InlineKeyboard()
          .text("❓ View Commands (/help)", "cat:settings")
          .url("🆘 Support", "https://t.me/Pratik6252");

        await ctx.reply(welcomeAdminMsg, {
          parse_mode: "HTML",
          reply_markup: kb,
        }).catch(() => { });

        // Also notify owner in DM
        const adminPromoMsg =
          `👑 <b>Bot Promoted to Admin!</b> 🎉\n` +
          `━━━━━━━━━━━━━━━━━━━━━\n` +
          `👥 <b>Group:</b> ${groupName}\n` +
          `🆔 <b>Group ID:</b> <code>${groupId}</code>\n` +
          `👤 <b>Promoted By:</b> ${actionBy} ${actionByUsername} (ID: <code>${actionById}</code>)\n` +
          `🕒 <b>Time:</b> ${nowTimeStr}`;

        await ctx.api.sendMessage(OWNER_ID, adminPromoMsg, { parse_mode: "HTML" }).catch(() => { });
      }
    } else {
      groupBotAdminCache.set(groupId, { isAdmin: false, cachedAt: Date.now() });
    }

    // 1. Check if the bot was ADDED to group
    if (
      (oldStatus === "left" || oldStatus === "kicked" || oldStatus === "restricted") &&
      (newStatus === "member" || newStatus === "administrator")
    ) {
      const addedMsg =
        `🤖 <b>Bot Added to a New Group!</b> 🚀\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n` +
        `👥 <b>Group Name:</b> ${groupName}\n` +
        `🆔 <b>Group ID:</b> <code>${groupId}</code>\n` +
        `👤 <b>Added By:</b> ${actionBy} ${actionByUsername} (ID: <code>${actionById}</code>)\n` +
        `👑 <b>Status:</b> ${newStatus === "administrator" ? "Admin ✅" : "Member (Not Admin) ⚠️"}\n` +
        `🕒 <b>Time:</b> ${nowTimeStr}`;

      await ctx.api.sendMessage(OWNER_ID, addedMsg, { parse_mode: "HTML" }).catch((err) => {
        console.error("[my_chat_member] Failed to send added alert to owner:", err?.message);
      });

      logGroupEvent({
        chatId: groupId,
        chatTitle: groupName,
        eventType: "bot_added",
        actorName: `${actionBy} ${actionByUsername}`.trim(),
      });
    }

    // 2. Check if the bot was KICKED / BANNED / REMOVED from group
    if (
      (oldStatus === "member" || oldStatus === "administrator" || oldStatus === "restricted") &&
      (newStatus === "kicked" || newStatus === "left")
    ) {
      const isBanned = newStatus === "kicked";
      const kickMsg =
        `🚨 <b>Bot Removed from Group!</b> ⚠️\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n` +
        `👥 <b>Group:</b> ${groupName}\n` +
        `🆔 <b>Group ID:</b> <code>${groupId}</code>\n` +
        `👤 <b>Action By:</b> ${actionBy} ${actionByUsername} (ID: <code>${actionById}</code>)\n` +
        `⚡ <b>Action:</b> ${isBanned ? "🚫 KICKED / BANNED" : "🚪 REMOVED / LEFT"}\n` +
        `🕒 <b>Time:</b> ${nowTimeStr}`;

      await ctx.api.sendMessage(OWNER_ID, kickMsg, { parse_mode: "HTML" }).catch((err) => {
        console.error("[my_chat_member] Failed to send kick/ban alert to owner:", err?.message);
      });

      logGroupEvent({
        chatId: groupId,
        chatTitle: groupName,
        eventType: isBanned ? "bot_kicked" : "bot_left",
        actorName: `${actionBy} ${actionByUsername}`.trim(),
      });
    }

    // 3. Check if bot was DEMOTED from admin to regular member
    if (oldStatus === "administrator" && newStatus === "member") {
      const demotedMsg =
        `⚠️ <b>Bot Admin Rights Revoked!</b>\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n` +
        `👥 <b>Group:</b> ${groupName}\n` +
        `🆔 <b>Group ID:</b> <code>${groupId}</code>\n` +
        `👤 <b>Demoted By:</b> ${actionBy} ${actionByUsername} (ID: <code>${actionById}</code>)\n` +
        `⚡ <b>Status:</b> Administrator ➡️ Member (Non-Admin)\n` +
        `🕒 <b>Time:</b> ${nowTimeStr}`;

      await ctx.api.sendMessage(OWNER_ID, demotedMsg, { parse_mode: "HTML" }).catch(() => { });
    }
  }
});

// Auto-react — emoji roulette on messages
bot.use(autoReactMiddleware);



// Middleware to automatically forward bot replies to the tagged/replied-to message of the sender
// PERF FIX: sets per-update state instead of installing a transformer per update (leak)
bot.use(async (ctx, next) => {
  const replyTo = ctx.message?.reply_to_message?.message_id;
  if (replyTo) {
    getApiState(ctx).replyToMsgId = replyTo;
  }
  await next();
});

// ═══════════════════════════════════════
//  Auto-Delete Bot Messages in Groups
// ═══════════════════════════════════════
const ADMIN_COMMANDS = ["admin", "broadcast", "recall", "broadcast_delete", "deletebroadcast", "write", "check", "mmgs", "mmfs", "mmg"];

bot.use(async (ctx, next) => {
  const isGroup = ctx.chat?.type === "group" || ctx.chat?.type === "supergroup";
  if (!isGroup) { await next(); return; }

  const cmdMatch = ctx.message?.text?.match(/^\/([a-zA-Z0-9_]+)/);
  const command = cmdMatch?.[1]?.toLowerCase();
  if (command && ADMIN_COMMANDS.includes(command)) { await next(); return; }

  const chatId = ctx.chat!.id;

  // PERF FIX: reuse the single global transformer via per-update state
  const state = getApiState(ctx);
  state.trackSent = true;

  await next();

  for (const msgId of state.sentMessageIds) {
    scheduleAutoDelete(ctx.api, chatId, msgId);
  }
});

// ═══════════════════════════════════════
//  Instagram Reel Downloader & Group Commands
// ═══════════════════════════════════════
const instaCooldowns = new Map<number, number>();
const INSTA_COOLDOWN_MS = 5000; // 5 seconds per user
const disabledInstaChats = new Set<number>();

function pruneInstaCooldowns(now: number) {
  for (const [userId, nextAllowed] of instaCooldowns.entries()) {
    if (nextAllowed <= now) instaCooldowns.delete(userId);
  }
}

function markInstaDisabled(chatId: number) {
  // Bound warm-instance memory: group_settings DB is the source of truth, so
  // clearing the negative cache only costs one extra DB read per chat.
  if (disabledInstaChats.size >= 1000) disabledInstaChats.clear();
  disabledInstaChats.add(chatId);
}

async function isInstaEnabled(chatId: number): Promise<boolean> {
  if (!chatId) return true;
  if (disabledInstaChats.has(chatId)) return false;
  try {
    const settings = await getGroupSettings(chatId);
    if (settings && settings.insta_enabled === false) {
      markInstaDisabled(chatId);
      return false;
    }
  } catch (e) { }
  return true;
}

async function setInstaEnabled(chatId: number, enabled: boolean): Promise<void> {
  if (!chatId) return;
  if (enabled) {
    disabledInstaChats.delete(chatId);
  } else {
    markInstaDisabled(chatId);
  }
  try {
    await setGroupSetting(chatId, "insta_enabled", enabled);
  } catch (e) {
    console.error("[InstaSetting] Save error:", e);
  }
}

async function isGroupAdmin(ctx: any): Promise<boolean> {
  if (!ctx.chat || ctx.chat.type === "private") return true;
  if (!ctx.from) return false;
  if (ctx.from.id === OWNER_ID) return true;

  try {
    const member = await ctx.api.getChatMember(ctx.chat.id, ctx.from.id);
    return ["administrator", "creator"].includes(member.status);
  } catch (err) {
    return false;
  }
}

async function handleInstaDownload(ctx: any, targetUrl?: string) {
  const userId = ctx.from?.id;
  if (userId && userId !== OWNER_ID) {
    const now = Date.now();
    pruneInstaCooldowns(now);
    const nextAllowed = instaCooldowns.get(userId) || 0;
    if (now < nextAllowed) {
      await ctx.reply("⏱️ Thoda ruko! Instagram reel downloading cooldown active hai.");
      return;
    }
    instaCooldowns.set(userId, now + INSTA_COOLDOWN_MS);
  }

  let url = targetUrl;

  if (!url) {
    const text = ctx.message?.text || ctx.message?.caption || "";
    url = extractInstagramUrl(text) || undefined;
  }

  if (!url && ctx.message?.reply_to_message) {
    const replyMsg = ctx.message.reply_to_message;
    const replyText = replyMsg.text || replyMsg.caption || "";
    url = extractInstagramUrl(replyText) || undefined;
  }

  if (!url) {
    await ctx.reply("❌ Operational Instagram reel/post link missing!\nUsage: `/reel <link>` or reply to a reel message with `/reel`", {
      parse_mode: "Markdown",
      reply_parameters: ctx.message?.message_id ? { message_id: ctx.message.message_id } : undefined,
    });
    return;
  }

  const statusMsg = await ctx.reply(`⬇️ @${ctx.from?.username || ctx.from?.first_name || "User"} ka reel full-speed me download ho raha hai... 🚀`, {
    reply_parameters: ctx.message?.message_id ? { message_id: ctx.message.message_id } : undefined,
  });

  try {
    const videoBuf = await downloadReel(url);
    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
    await ctx.replyWithVideo(new InputFile(videoBuf, "reel.mp4"), {
      caption: `🎥 *Instagram Reel*\n👤 _Requested by @${ctx.from?.username || ctx.from?.first_name || "User"}_`,
      parse_mode: "Markdown",
      reply_parameters: ctx.message?.message_id ? { message_id: ctx.message.message_id } : undefined,
    });
  } catch (err: any) {
    console.error("[Insta] Error:", err.message);
    try {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        `❌ Reel download nahi ho paya!\n\n_Reason: ${err.message || "Link invalid or private reel"}_`,
        { parse_mode: "Markdown" }
      );
    } catch { }
  }
}

bot.command(["reel", "insta", "ig", "r"], async (ctx) => {
  const match = ctx.match ? ctx.match.trim() : "";
  const matchLower = match.toLowerCase();
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;

  if (matchLower === "off" || matchLower === "disable") {
    const isAdmin = await isGroupAdmin(ctx);
    if (!isAdmin) {
      await ctx.reply("❌ Sirf group admins hi Instagram auto-downloader toggle kar sakte hain! 🛡️", {
        reply_parameters: replyToId ? { message_id: replyToId } : undefined,
      });
      return;
    }
    await setInstaEnabled(ctx.chat!.id, false);
    await ctx.reply("🚫 *Instagram Downloader OFF!*\n\nIss group me ab Instagram reels automatic download nahi hongi.", {
      parse_mode: "Markdown",
      reply_parameters: replyToId ? { message_id: replyToId } : undefined,
    });
    return;
  }

  if (matchLower === "on" || matchLower === "enable") {
    const isAdmin = await isGroupAdmin(ctx);
    if (!isAdmin) {
      await ctx.reply("❌ Sirf group admins hi Instagram auto-downloader toggle kar sakte hain! 🛡️", {
        reply_parameters: replyToId ? { message_id: replyToId } : undefined,
      });
      return;
    }
    await setInstaEnabled(ctx.chat!.id, true);
    await ctx.reply("✅ *Instagram Downloader ON!*\n\nIss group me ab Instagram links se reels automatic download hongi. 🚀", {
      parse_mode: "Markdown",
      reply_parameters: replyToId ? { message_id: replyToId } : undefined,
    });
    return;
  }

  if (matchLower === "status") {
    const enabled = await isInstaEnabled(ctx.chat!.id);
    await ctx.reply(
      `🎥 *Instagram Downloader Status*\n\n` +
      `Status: *${enabled ? "ON ✅" : "OFF ❌"}*\n\n` +
      `• Turn ON: \`/insta on\`\n` +
      `• Turn OFF: \`/insta off\`\n` +
      `• Download: Send Instagram link or \`/insta <link>\``,
      {
        parse_mode: "Markdown",
        reply_parameters: replyToId ? { message_id: replyToId } : undefined,
      }
    );
    return;
  }

  if (ctx.chat) {
    const enabled = await isInstaEnabled(ctx.chat.id);
    if (!enabled) {
      await ctx.reply("⚠️ Instagram downloader iss group me OFF hai!\nEnable karne ke liye group admin `/insta on` likhe.", {
        parse_mode: "Markdown",
        reply_parameters: replyToId ? { message_id: replyToId } : undefined,
      });
      return;
    }
  }

  await handleInstaDownload(ctx, match ? match : undefined);
});

async function handleYoutubeDownload(ctx: any, targetUrl?: string) {
  let url = targetUrl;
  if (!url && ctx.message?.text) {
    const text = ctx.message.text.replace(/^\/(?:yt|shorts|ytdl|ytshorts)\s*/i, "").trim();
    url = extractYoutubeUrl(text) || undefined;
  }

  if (!url && ctx.message?.reply_to_message) {
    const replyMsg = ctx.message.reply_to_message;
    const replyText = replyMsg.text || replyMsg.caption || "";
    url = extractYoutubeUrl(replyText) || undefined;
  }

  if (!url) {
    await ctx.reply("❌ Operational YouTube Short / Video link missing!\nUsage: `/yt <link>` or reply to a YouTube link message with `/yt`", {
      parse_mode: "Markdown",
      reply_parameters: ctx.message?.message_id ? { message_id: ctx.message.message_id } : undefined,
    });
    return;
  }

  const statusMsg = await ctx.reply(`⬇️ @${ctx.from?.username || ctx.from?.first_name || "User"} ka YouTube Short full-speed me download ho raha hai... 🚀`, {
    reply_parameters: ctx.message?.message_id ? { message_id: ctx.message.message_id } : undefined,
  });

  try {
    const result = await downloadYoutubeShort(url);
    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);

    const titleStr = result.title ? `📌 _${result.title}_\n` : "";
    const authorStr = result.author ? `👤 _Author: ${result.author}_\n` : "";

    await ctx.replyWithVideo(new InputFile(result.buffer, "short.mp4"), {
      caption: `🎥 *YouTube Short*\n${titleStr}${authorStr}⚡ _Requested by @${ctx.from?.username || ctx.from?.first_name || "User"}_`,
      parse_mode: "Markdown",
      reply_parameters: ctx.message?.message_id ? { message_id: ctx.message.message_id } : undefined,
    });
  } catch (err: any) {
    console.error("[Youtube] Error:", err.message);
    try {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        `❌ YouTube Short download nahi ho paya!\n\n_Reason: ${err.message || "Link invalid or restricted"}_`,
        { parse_mode: "Markdown" }
      );
    } catch { }
  }
}

// ═══════════════════════════════════════
//  Group Admin Verification Middleware
// ═══════════════════════════════════════
// Blocks commands, chatbot tags, replies, and auto-downloaders in groups where bot is not an admin
bot.use(async (ctx, next) => {
  const chatType = ctx.chat?.type;
  const isGroup = chatType === "group" || chatType === "supergroup";

  // Private DMs always work without admin checks
  if (!isGroup) {
    await next();
    return;
  }

  // Owner bypass for testing
  if (isOwner(ctx.from?.id)) {
    await next();
    return;
  }

  const text = ctx.message?.text || ctx.message?.caption || "";
  const botUsername = ctx.me?.username || "PawPawKitten_bot";
  const botId = ctx.me?.id || BOT_ID;

  const isCommand = text.startsWith("/");
  const isMentioned = text.toLowerCase().includes(`@${botUsername.toLowerCase()}`);
  const isReplyToBot = ctx.message?.reply_to_message?.from?.id === botId;
  const isInsta = Boolean(extractInstagramUrl(text));
  const isYoutube = Boolean(extractYoutubeUrl(text));
  const isNote = text.startsWith("#");

  // If user invokes a bot command or tool in a group
  if (isCommand || isInsta || isYoutube || isNote) {
    // Exempt /rem command from admin checks (bot can always delete its own messages)
    if (isCommand && text.toLowerCase().startsWith("/rem")) {
      await next();
      return;
    }

    const isAdmin = await isBotAdminInGroup(ctx);
    if (!isAdmin) {
      await sendMakeBotAdminAlert(ctx);
      return; // Stop processing command / tag / downloader
    }
  }

  await next();
});

// Group Shield Security Engine (Anti-Flood, Link Scanner & Mass Invites)
bot.use(shieldMiddleware);

bot.command(["yt", "shorts", "ytdl", "ytshorts"], async (ctx) => {
  const match = ctx.match ? ctx.match.trim() : undefined;
  await handleYoutubeDownload(ctx, match);
});

bot.use(async (ctx, next) => {
  const text = ctx.message?.text || ctx.message?.caption;
  if (!text) { await next(); return; }
  if (text.startsWith("/")) { await next(); return; }

  const url = extractInstagramUrl(text);
  if (url) {
    if (ctx.chat) {
      const enabled = await isInstaEnabled(ctx.chat.id);
      if (!enabled) {
        // Disabled in this group — silently ignore auto-download
        await next();
        return;
      }
    }
    await handleInstaDownload(ctx, url);
    return;
  }

  const ytUrl = extractYoutubeUrl(text);
  if (ytUrl) {
    await handleYoutubeDownload(ctx, ytUrl);
    return;
  }

  if (text.startsWith("#")) {
    await getNoteHandler(ctx);
    return;
  }

  await next();
});

// ═══════════════════════════════════════
//  COMMANDS — Core
// ═══════════════════════════════════════
bot.command("start", startHandler);
bot.command("help", async (ctx) => {
  console.log(`[HELP] entered, ctxApiTransformers=${(ctx.api as any).config?.installedTransformers?.().length ?? "none"}`);
  const helpPart1 =
    `🐱 <b>PAW PAW BOT — MASTER COMMAND MANUAL</b> 🐾\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `🎨 <b>IMAGE & STICKER SUITE</b>\n` +
    `  • <code>/gen &lt;prompt&gt;</code> — AI image generation (Flux / Pollinations)\n` +
    `  • <code>/gen1</code> — Convert last generated image into sticker\n` +
    `  • <code>/txt &lt;text&gt;</code> — Text sticker (random gradients, fonts & sparkles)\n` +
    `  • <code>/txts</code> or <code>/styles</code> — Catalog of 40+ typography design styles\n` +
    `  • <code>/ani &lt;prompt&gt;</code> — Animate photo/sticker/GIF into video sticker (mirror &amp; 360° rotate too)\n` +
    `  • <code>/anistyles</code> — Catalog of 25+ director animation presets\n` +
    `  • <code>/upscale [2x|4x|8x]</code> — ✨ AI Image Upscaler (Real-ESRGAN GPU HD)\n` +
    `  • <code>/rmbg [model]</code> — ✂️ Remove background from photo/sticker (AI)\n` +
    `  • <code>/emoji &lt;word&gt;</code> — Large vector emoji sticker\n` +
    `  • <code>/dubu &lt;emoji&gt;</code> — Cartoon character Dubu sticker\n` +
    `  • <code>/gif &lt;query&gt;</code> — WebM animated GIF sticker loops\n` +
    `  • <code>/tnr &lt;query&gt;</code> — Tenor animated sticker search\n` +
    `  • <code>/write &lt;text&gt;</code> — Handwritten realistic notebook photo\n` +
    `  • <code>/reel &lt;url&gt;</code> — Instagram Reel & video downloader\n` +
    `  • <code>/yt &lt;url&gt;</code> — YouTube Shorts & video downloader\n` +
    `  • <code>/kang [emoji]</code> — Steal photo/video/GIF into personal pack\n` +
    `  • <code>/clonekang</code> — Clone entire replied sticker pack into your pack\n` +
    `  • <code>/shrink [percent]</code> — Resize sticker to mini size (/shrink 50)\n` +
    `  • <code>/shrinkpack [percent]</code> — Resize entire pack to mini pack\n` +
    `  • <code>/emojikang [emoji]</code> — Kang custom Telegram emoji as sticker (/ek)\n` +
    `  • <code>/emojipack</code> — Clone entire custom emoji pack (/ep)\n` +
    `  • <code>/ss &lt;url&gt;</code> — Live website screenshot & preview\n\n` +
    `🎭 <b>MEME MAKER STUDIO 2.0</b>\n` +
    `  • <code>/mmfs &lt;text&gt;</code> — Interactive Meme Studio 2.0 (layouts, styles, fonts, buttons)\n` +
    `  • <code>/mmf &lt;text&gt;</code> — Top & bottom meme text on photo/sticker\n` +
    `  • <code>/mms &lt;text&gt;</code> — Bottom caption meme text on photo\n` +
    `  • <code>/meme</code> — AI generated meme punchlines from chat\n\n` +
    `🗣️ <b>AI CHAT & NEURAL BRAIN</b>\n` +
    `  • <code>/gpt &lt;msg&gt;</code> — Highly Capable Unrestricted AI Assistant (GPT-6 Luna)\n` +
    `  • <code>/solve [question]</code> — 🧩 Game & puzzle solver from photo or text\n` +
    `  • <code>/chatmode [mode]</code> — Switch among 21 AI personas\n` +
    `  • <code>/chatmode on|off</code> — Toggle automatic group reply (Admin)\n` +
    `  • <code>/genremode on|off</code> — Rotating dynamic genre chat mode\n` +
    `  • <code>/groupbrain</code> — Group collective personality report (Owner)\n` +
    `  • <code>/remember &lt;fact&gt;</code> — Teach Paw Paw a memory about you (Owner)\n` +
    `  • <code>/forget &lt;fact&gt;</code> — Delete a learned memory (Owner)\n` +
    `  • <code>/memories</code> — View active learned memories (Owner)\n` +
    `  • <code>/clear_memory</code> — Delete all memories (Owner)\n` +
    `  • <code>/groupmemory</code> — View group learned memory profile (Owner)\n` +
    `  • <code>/forgetgroup</code> — Reset group collective memory profile (Owner)\n` +

    `  • <code>/roast [@user]</code> — Savage personalized roast\n` +
    `  • <code>/clear</code> / <code>/reset</code> — Clear conversation context\n\n`;

  const helpPart2 =
    `🎮 <b>FUN ZONE</b>\n` +
    `  • <code>/rizz [@user]</code> — Smooth pickup lines\n` +
    `  • <code>/shayari [type]</code> — AI Hindi/Urdu Shayari\n` +
    `  • <code>/quote [text]</code> — Elegant glassmorphic quote card\n` +
    `  • <code>/q [color]</code> — Quotly quote sticker\n` +
    `  • <code>/qr [color]</code> — Quotly reply-chain quote\n` +
    `  • <code>/qf [color] &lt;text&gt;</code> — Quotly fake quote on user\n` +
    `  • <code>/qtrf [color] &lt;text&gt;</code> — Quotly fake quote + reply chain (-r -f)\n` +
    `  • <code>/qtop</code> / <code>/qrand</code> / <code>/qcolor</code> — Quotly rankings & colors\n` +
    `  • <code>/dare</code> — Spicy group member dares\n` +
    `  • <code>/rap</code> — Group rap battle & diss track\n` +
    `  • <code>/vibe</code> — Group vibe check & mood meter\n` +
    `  • <code>/waifu</code> — 🌸 Anime reactions & GIFs (/hug, /pat, /slap, /bonk...)\n` +
    `  • <code>/random</code> — Surprise random sticker card\n\n` +
    `💕 <b>RELATIONSHIPS & MATCHES</b>\n` +
    `  • <code>/ship @u1 @u2</code> — Compatibility score & ship report\n` +
    `  • <code>/crush</code> — Secret crush of the day\n` +
    `  • <code>/mkk</code> — Marry, Kiss, Kill game\n` +
    `  • <code>/couple</code> — 20-hour best couple with countdown timer\n` +
    `  • <code>/lovequote</code> — Romantic AI love quotes\n` +
    `  • <code>/flirt</code> — Flirty pickup lines\n` +
    `  • <code>/loveadvice</code> — AI relationship advice\n` +
    `  • <code>/valentine</code> — Valentine message generator\n\n` +
    `🛡️ <b>MODERATION & GROUP SHIELD</b>\n` +
    `  • <code>/mod</code> — Interactive Admin Moderation panel\n` +
    `  • <code>/ban</code> / <code>/dban</code> / <code>/tban</code> — Ban member (temporary/delete)\n` +
    `  • <code>/unban</code> — Unban member\n` +
    `  • <code>/mute</code> / <code>/dmute</code> / <code>/tmute</code> — Mute member (temporary/delete)\n` +
    `  • <code>/unmute</code> — Unmute member\n` +
    `  • <code>/kick</code> / <code>/dkick</code> — Kick member from group\n` +
    `  • <code>/warn</code> / <code>/dwarn</code> / <code>/warns</code> — Warning system\n` +
    `  • <code>/resetwarns</code> — Clear member warnings\n` +
    `  • <code>/pin</code> / <code>/unpin</code> / <code>/unpinall</code> — Pin management\n` +
    `  • <code>/purge</code> / <code>/del</code> — Delete messages\n` +
    `  • <code>/rem &lt;n&gt;</code> — Clean last N bot messages (No admin needed!)\n` +
    `  • <code>/save #name &lt;text&gt;</code> — Save group note\n` +
    `  • <code>#name</code> / <code>/notes</code> / <code>/clearnote</code> — Notes system\n` +
    `  • <code>/rules</code> / <code>/setrules</code> / <code>/clearrules</code> — Rules system\n\n`;

  const helpPart3 =
    `📢 <b>ENGAGEMENT & GROUP TOOLS</b>\n` +
    `  • <code>/leaderboard</code> — Daily top 10 active chatters\n` +
    `  • <code>/mycount</code> — Your daily + lifetime message count\n` +
    `  • <code>/roulette on|off|smart</code> — Emoji reaction roulette\n` +
    `  • <code>/all</code> / <code>/everyone [msg]</code> — Tag all members (Admin)\n` +
    `  • <code>/qall</code> — Toggle / Disable / Enable /all mentions in group (Admin)\n` +
    `  • <code>/unreg</code> / <code>/reg</code> — Opt-out / Opt-in to tagall mentions\n` +
    `  • <code>/afk [reason]</code> — AFK status with auto-replies\n` +
    `  • <code>/commentary</code> — Cricket/IPL style group commentary\n` +
    `  • <code>/judge</code> — Kalesh dispute arbitrator\n` +
    `  • <code>/wrap</code> — Spotify-style Group Wrapped card\n` +
    `  • <code>/stats</code> — Group activity dashboard & mood telemetry\n` +
    `  • <code>/support &lt;issue&gt;</code> — Open live support ticket\n\n` +
    `🧠 <b>PSYCHO MODE</b>\n` +
    `  • <code>/psycho @user</code> — AI psychological breakdown (no limits)\n` +
    `  • <code>/expose @user</code> — Dark investigative expose\n` +
    `  • <code>/fakechat @u1: msg | @u2: msg</code> — Fake chat bubble sticker\n\n` +
    `🎵 <b>VOICE & AUDIO</b>\n` +
    `  • <code>/say &lt;text&gt;</code> — Speak text or replied message into voice note\n` +
    `  • <code>/voice &lt;text&gt;</code> — TTS voice note (28+ voices)\n` +
    `  • <code>/voices</code> — List all 28+ TTS voices\n` +
    `  • <code>/tr [lang]</code> — Transcribe voice note to text (Whisper AI)\n\n` +
    `💻 <b>DEV TOOLS & UTILITIES</b>\n` +
    `  • <code>/ss &lt;url&gt;</code> — Live website screenshot & preview (mobile, fullpage, dark)\n\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
    `💡 <i>Tip: Tap the button below to search & use commands inline!</i>`;

  const isGroup = ctx.chat && ctx.chat.type !== "private";

  const sendHelpMsg = async (text: string, keyboard?: InlineKeyboard) => {
    const sent = await ctx.reply(text, {
      parse_mode: "HTML",
      reply_markup: keyboard,
    });
    if (isGroup && ctx.chat && sent?.message_id) {
      setTimeout(() => {
        ctx.api.deleteMessage(ctx.chat!.id, sent.message_id).catch(() => { });
      }, 45000);
    }
  };

  const inlineBrowseKb = new InlineKeyboard()
    .switchInlineCurrent("🔍 Search & Use Commands Inline", "")
    .row()
    .url("🆘 Live Support", "https://t.me/Pratik6252");

  await sendHelpMsg(helpPart1);
  await sendHelpMsg(helpPart2);
  await sendHelpMsg(helpPart3, inlineBrowseKb);
});

// ═══════════════════════════════════════
//  COMMANDS — Image & Sticker
// ═══════════════════════════════════════
bot.command("gen", genHandler);
bot.command("gen1", gen1Handler);
bot.command("txt", txtHandler);
bot.command(["txts", "styles", "textstyles"], txtsHandler);

bot.command(["ani", "animate", "anim"], aniHandler);
bot.command(["anistyles", "anis"], aniStylesHandler);
bot.command("emoji", emojiHandler);
bot.command("dubu", dubuHandler);
bot.command("addsticker", addStickerHandler);
bot.command("tnr", tnrHandler);
bot.command(["rmbg", "removebg", "bgremove", "nobg"], rmbgHandler);
bot.command(["edit", "filter", "effects"], editHandler);
bot.command(["upscale", "upscayl", "clarity", "remacri", "ultrasharp", "anime", "enhance", "hd", "upsc", "remaster"], upscaleHandler);

bot.command("kang", kangHandler);
bot.command(["kangset", "kangpacks", "kangsettings", "kangs"], kangSettingsCommandHandler);


bot.command("random", randomHandler);
bot.command("waifu", waifuHandler);
bot.command(
  [
    "hug", "pat", "kiss", "cuddle", "handhold", "feed",
    "tickle", "poke", "bite", "wink", "smug", "pout",
    "smile", "wave", "dance", "laugh", "highfive", "cheers",
    "slap", "bonk", "punch", "yeet", "stare",
    "blush", "cry", "sleep", "think", "shrug", "nom", "run",
  ],
  (ctx) => reactionHandler(ctx)
);

bot.command("gif", gifHandler);
bot.command("wrap", wrapHandler);
bot.command("stats", statsHandler);
bot.command("support", supportTicketHandler);
bot.command(["sg", "history", "namehistory", "names"], historyHandler);

bot.command(["mod", "shield", "sheild", "moderation", "adminpanel", "modpanel"], modPanelHandler);

// ═══════════════════════════════════════
//  COMMANDS — Rose Bot Admin Suite
// ═══════════════════════════════════════
bot.command(["ban", "dban", "tban"], banHandler);
bot.command("unban", unbanHandler);
bot.command(["mute", "dmute", "tmute"], muteHandler);
bot.command("unmute", unmuteHandler);
bot.command(["kick", "dkick"], kickHandler);
bot.command(["warn", "dwarn"], warnHandler);
bot.command("warns", warnsHandler);
bot.command(["resetwarns", "rmwarn"], resetWarnsHandler);
bot.command("pin", pinHandler);
bot.command(["unpin", "unpinall"], unpinHandler);
bot.command("purge", purgeHandler);
bot.command("del", delHandler);
bot.command("save", saveNoteHandler);
bot.command("get", getNoteHandler);
bot.command("notes", notesListHandler);
bot.command("clearnote", clearNoteHandler);
bot.command("rules", rulesHandler);
bot.command("setrules", setRulesHandler);
bot.command("clearrules", clearRulesHandler);

// ═══════════════════════════════════════
//  COMMANDS — Meme
// ═══════════════════════════════════════
bot.command(["mmg", "mmf"], mmgHandler);
bot.command("mms", mmsHandler);
bot.command(["mmgs", "mmfs"], mmgsHandler);
bot.command("meme", memeHandler);

// ═══════════════════════════════════════
//  COMMANDS — AI Chat
// ═══════════════════════════════════════
bot.command(["gpt", "ask", "ai", "solve", "answer"], gptHandler);
bot.command("roast", roastHandler);
bot.command("clear", clearHandler);
bot.command("reset", clearHandler);
bot.command(["updatestatus", "status"], async (ctx) => {
  const text = getLatestUpdatesMessage();
  await ctx.reply(text, {
    parse_mode: "Markdown",
    reply_markup: backToMenuKeyboard()
  });
});

// ═══════════════════════════════════════
//  COMMANDS — Fun Zone
// ═══════════════════════════════════════
bot.command("rizz", rizzHandler);
bot.command("shayari", shayariHandler);

bot.command(["quote", "qote", "qoute"], quoteHandler);
bot.command(["q", "qt"], qHandler);
bot.command(["qr", "qtr"], qrHandler);
bot.command(["qf", "qtf"], qfHandler);
bot.command(["qtrf", "qtfr", "qfr", "qrf"], qtrfHandler);
bot.command("qtop", qtopHandler);
bot.command("qrand", qrandHandler);
bot.command("qcolor", qcolorHandler);
bot.command(["shrink", "mini", "small"], shrinkHandler);
bot.command(["shrinkpack", "minipack", "smallpack"], shrinkPackHandler);
bot.command(["emojikang", "ek", "emojisticker", "es"], emojiKangHandler);
bot.command(["emojipack", "ep"], emojiPackHandler);
bot.command("dare", dareHandler);

bot.command("rap", rapHandler);
bot.command("vibe", vibeHandler);


// ═══════════════════════════════════════
//  COMMANDS — Relationship / Match
// ═══════════════════════════════════════
bot.command("ship", shipHandler);
bot.command("crush", crushHandler);
bot.command("mkk", mkkHandler);
bot.command("couple", coupleHandler);
bot.command("lovequote", lovequoteHandler);
bot.command("flirt", flirtHandler);
bot.command("loveadvice", loveadviceHandler);
bot.command("valentine", valentineHandler);

// ═══════════════════════════════════════
//  COMMANDS — Group Fun
// ═══════════════════════════════════════
bot.command("commentary", commentaryHandler);
bot.command("judge", judgeHandler);

bot.command("psycho", psychoHandler);
bot.command("expose", exposeHandler);
bot.command("fakechat", fakechatHandler);
bot.command("admin", adminHandler);
bot.command("quota", quotaHandler);
bot.command("vercel", quotaHandler);
bot.command(["broadcast", "brodcast", "bc", "broadcast_ai", "aibc"], broadcastHandler);
bot.command(["recall", "broadcast_delete", "brodcast_delete", "deletebroadcast"], recallBroadcastHandler);
bot.command("sen", sendHandler);
bot.command(["fflood", "flood", "userflood", "slowuser"], ffloodHandler);
bot.command("wri", writeHandler);
bot.command("check", checkHandler);

bot.command("afk", afkHandler);

bot.command(["voice", "say", "speak", "tts"], voiceHandler);
bot.command("voices", voicesHandler);
bot.command(["tr", "v2t", "transcribe", "stt", "voicetotext"], transcribeHandler);

bot.command(["ss", "screenshot", "webshot", "preview", "capture"], screenshotHandler);
bot.command("write", handwritingHandler);

// ═══════════════════════════════════════
//  COMMANDS — Group Engagement
// ═══════════════════════════════════════
bot.command("leaderboard", leaderboardHandler);
bot.command("mycount", mycountHandler);
bot.command("roulette", rouletteHandler);
bot.command("all", tagAllHandler);
bot.command("everyone", tagAllHandler);
bot.command("tagall", tagAllHandler);
bot.command(["qall", "quietall", "muteall", "disableall", "offall", "tagoff"], qallHandler);
bot.command(["unreg", "tagout", "optout", "unregistered"], unregHandler);
bot.command(["reg", "register", "tagin", "optin"], regHandler);
bot.command("chatmode", chatmodeHandler);
bot.command("genremode", genremodeHandler);
bot.command("forgetgroup", forgetgroupHandler);
bot.command(["groupmemory", "groupmemories"], groupMemoryHandler);

bot.command("remember", rememberHandler);
bot.command("forget", forgetHandler);
bot.command("memories", memoriesHandler);
bot.command(["clear_memory", "clearmemory"], clearMemoryHandler);

bot.command(["groupbrain", "gbrain"], groupBrainHandler);


bot.command("rem", async (ctx) => {
  const userId = ctx.from?.id;
  if (!userId || !ctx.chat) return;

  const replyTo = ctx.message?.reply_to_message;
  const args = ctx.message?.text?.split(/\s+/);
  const count = args?.[1] ? parseInt(args[1], 10) : NaN;

  // Option B: /rem (reply to a message) — Bypasses admin checks for bot's own messages!
  if (replyTo) {
    try {
      // Delete the replied-to message
      await ctx.api.deleteMessage(ctx.chat.id, replyTo.message_id);

      // Try to delete the user's /rem command message (ignores failure if bot is not admin)
      await ctx.api.deleteMessage(ctx.chat.id, ctx.message!.message_id).catch(() => { });
    } catch (err: any) {
      console.error("[Rem-Handler] Failed to delete message:", err.message);
      if (replyTo.from?.id !== ctx.me.id) {
        await ctx.reply("❌ Yeh message delete nahi ho paya! Agar dusre user ka message hai, toh bot ko admin permissions (delete messages) chahiye.");
      } else {
        await ctx.reply(`❌ Delete failed: ${err.message}`);
      }
    }
    return;
  }

  // Option A: /rem <number> (Bulk delete) — only deletes bot's own messages, so no admin needed
  if (!isNaN(count) && count > 0) {
    const maxCount = Math.min(count, 100);
    const chatId = ctx.chat.id;

    // 1. Get bot sent messages from in-memory cache, database table, and chat_messages history
    const memList = botSentMessages.get(chatId) || [];
    const tracked = await getBotSentMessages(chatId, Math.max(100, maxCount * 2));
    const logged = await getBotMessageIdsFromChatMessages(chatId, Math.max(100, maxCount * 2));
    const all = Array.from(new Set([...memList, ...tracked, ...logged])).sort((a, b) => b - a);
    const candidates = all.filter(id => id < ctx.message!.message_id);

    if (candidates.length === 0) {
      const warning = await ctx.reply("⚠️ Koi bot ke recent messages delete karne ke liye nahi mile.");
      setTimeout(() => {
        ctx.api.deleteMessage(chatId, warning.message_id).catch(() => { });
        ctx.api.deleteMessage(chatId, ctx.message!.message_id).catch(() => { });
      }, 4000);
      return;
    }

    const targets = candidates.slice(0, maxCount);
    const statusMsg = await ctx.reply(`🗑️ Bot ke ${targets.length} messages delete ho rahe hain...`);

    // Delete in parallel
    const deleteResults = await Promise.allSettled(
      targets.map(msgId => ctx.api.deleteMessage(chatId, msgId))
    );
    const deletedCount = deleteResults.filter(r => r.status === "fulfilled").length;

    // Clean up from database and in-memory list
    await removeBotSentMessagesFromDb(chatId, targets);
    await removeBotMessagesFromChatMessages(chatId, targets);
    const updatedMem = (botSentMessages.get(chatId) || []).filter(id => !targets.includes(id));
    botSentMessages.set(chatId, updatedMem);

    try {
      await ctx.api.editMessageText(chatId, statusMsg.message_id, `✅ Bot ke ${deletedCount} messages delete ho gaye.`);
      await ctx.api.deleteMessage(chatId, ctx.message!.message_id).catch(() => { });
      setTimeout(() => {
        ctx.api.deleteMessage(chatId, statusMsg.message_id).catch(() => { });
      }, 3000);
    } catch { }
    return;
  }

  // Fallback: Usage warning
  await ctx.reply("Usage: `/rem <number>` (e.g. `/rem 20`) ya kisi message ko reply karke `/rem` use karein.", { parse_mode: "Markdown" });
});

bot.command("sync", async (ctx) => {
  if (ctx.from?.id !== OWNER_ID) return;
  const status = await ctx.reply("🔄 Syncing commands with Telegram...");
  try {
    await bot.api.setMyCommands(defaultCommands);
    await bot.api.setMyCommands(ownerCommands, {
      scope: { type: "chat", chat_id: OWNER_ID }
    });
    await ctx.api.editMessageText(ctx.chat!.id, status.message_id, "✅ Bot commands menu synced successfully with Telegram!");
  } catch (err: any) {
    await ctx.api.editMessageText(ctx.chat!.id, status.message_id, `❌ Sync failed: ${err.message}`);
  }
});

bot.command(["sendmanual", "ownerhelp", "cmdmanual"], async (ctx) => {
  if (ctx.from?.id !== OWNER_ID) return;
  const status = await ctx.reply("📩 Sending full commands & presets manual to your DM...");
  try {
    const res = await fetch("https://sticker-bot-nu.vercel.app/api/_admin/send-owner-manual?key=Pratik8901");
    const data = (await res.json()) as any;
    if (data.success) {
      await ctx.api.editMessageText(ctx.chat!.id, status.message_id, "✅ All bot commands & presets sent to your DM!");
    } else {
      await ctx.api.editMessageText(ctx.chat!.id, status.message_id, `❌ Failed: ${data.error}`);
    }
  } catch (err: any) {
    await ctx.api.editMessageText(ctx.chat!.id, status.message_id, `❌ Error: ${err.message}`);
  }
});

// ═══════════════════════════════════════
//  OWNER COMMANDS — Global Bot Toggle
// ═══════════════════════════════════════
bot.command("off", async (ctx) => {
  const userId = ctx.from?.id;
  if (!isOwner(userId)) {
    const isGroup = ctx.chat?.type === "group" || ctx.chat?.type === "supergroup";
    if (isGroup) {
      await ctx.reply("ℹ️ Global bot ON/OFF sirf bot owner ke liye hai.\n👉 Group me chatbot band karne ke liye `/chatmode off` use karein!", { parse_mode: "Markdown" });
    } else {
      await ctx.reply("❌ Ye command sirf Bot Owner ke liye hai.");
    }
    return;
  }
  await setBotState(false);
  await ctx.reply("🔴 Bot globally **OFF** kar diya gaya hai.\nAb bot kisi bhi normal command ka reply nahi karega. Only `/on` will work.", { parse_mode: "Markdown" });
});

bot.command("on", async (ctx) => {
  const userId = ctx.from?.id;
  if (!isOwner(userId)) {
    const isGroup = ctx.chat?.type === "group" || ctx.chat?.type === "supergroup";
    if (isGroup) {
      await ctx.reply("ℹ️ Global bot ON/OFF sirf bot owner ke liye hai.\n👉 Group me chatbot chalu karne ke liye `/chatmode on` use karein!", { parse_mode: "Markdown" });
    } else {
      await ctx.reply("❌ Ye command sirf Bot Owner ke liye hai.");
    }
    return;
  }
  await setBotState(true);
  await ctx.reply("🟢 Bot globally **ON** ho gaya hai! Sab groups aur DMs mein features activate ho gaye hain. 🐱🐾", { parse_mode: "Markdown" });
});

// ═══════════════════════════════════════
//  CALLBACK QUERY ROUTER
// ═══════════════════════════════════════
bot.on("callback_query:data", async (ctx) => {
  const data = ctx.callbackQuery.data;

  // ── Ani 2.0 Help Menu callback router ──
  if (data.startsWith("ani_help:")) {
    await aniHelpCallbackHandler(ctx);
    return;
  }

  // ── Edit Image callback router ──
  if (data.startsWith("edit_") || data.startsWith("editcat_")) {
    await editCallbackHandler(ctx);
    return;
  }

  // ── GPT Multi-Model & Visualizer callback router ──
  if (data.startsWith("gpt:")) {
    await gptCallbackHandler(ctx);
    return;
  }

  // ── Website Screenshot callback router ──
  if (data.startsWith("ss:")) {
    await screenshotCallbackHandler(ctx);
    return;
  }

  // ── Meme Editor Wizard callback router ──
  if (data.startsWith("memew:")) {
    await memeWizardCallbackHandler(ctx);
    return;
  }

  // ── Emoji Studio 2.0 callback router ──
  if (data.startsWith("emojw:")) {
    await emojiCallbackHandler(ctx);
    return;
  }

  // ── Waifu & Anime Reactions callback router ──
  if (data.startsWith("waifu:")) {
    await waifuCallbackHandler(ctx);
    return;
  }

  // ── Group Wrapped callback router ──
  if (data.startsWith("cat:wrap") || data.startsWith("wrap:") || data.startsWith("wrap_page:")) {
    await wrapCallbackHandler(ctx);
    return;
  }

  // ── Tag Opt-Out / Opt-In callback router ──
  if (data.startsWith("tag_opt:")) {
    await tagOptCallbackHandler(ctx);
    return;
  }

  // ── Kang Sticker Manager & Settings callback router ──
  if (data.startsWith("kang_") || data.startsWith("kang:")) {
    await kangCallbackHandler(ctx);
    return;
  }

  // ── Menu, Category & Toggle (handled by menuHandler) ──
  if (data.startsWith("menu:") || data.startsWith("cat:") || data.startsWith("toggle:") || data.startsWith("toggle_") || data.startsWith("upd:")) {
    await menuHandler(ctx);
    return;
  }

  // ── AFK Refresh Live Timer callback router ──
  if (data.startsWith("afk_rf:")) {
    await afkRefreshCallbackHandler(ctx);
    return;
  }

  // ── Quota callback query router ──
  if (data === "quota_refresh") {
    await quotaCallbackHandler(ctx);
    return;
  }

  // ── Admin callback query router ──
  if (data.startsWith("admin_")) {
    await adminCallbackHandler(ctx);
    return;
  }

  // ── Support callback query router ──
  if (data.startsWith("support_")) {
    await supportCallbackHandler(ctx);
    return;
  }

  // ── Mod Panel callback router ──
  if (data.startsWith("mod")) {
    await modPanelCallbackHandler(ctx);
    return;
  }

  // ── Action callbacks ──
  if (data.startsWith("action:")) {
    const action = data.split(":")[1];
    await ctx.answerCallbackQuery();

    if (action === "inline_admin_norm") {
      await ctx.editMessageText(
        `🌹 *NORMAL ROSE ADMIN SUITE*\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n` +
        `• \`/ban\`, \`/dban\`, \`/tban\`, \`/unban\` — Ban Management\n` +
        `• \`/mute\`, \`/dmute\`, \`/tmute\`, \`/unmute\` — Mute Management\n` +
        `• \`/kick\`, \`/dkick\` — Kick Member\n` +
        `• \`/warn\`, \`/warns\`, \`/resetwarns\` — Warning System\n` +
        `• \`/pin\`, \`/unpin\`, \`/unpinall\` — Pin Controls\n` +
        `• \`/purge\` — Delete Message Range\n` +
        `• \`/save #note text\`, \`/notes\` — Group Notes\n` +
        `• \`/rules\`, \`/setrules\` — Group Rules\n` +
        `━━━━━━━━━━━━━━━━━━━━━`,
        { parse_mode: "Markdown" }
      ).catch(() => { });
      return;
    }

    if (action === "run_wrap") {
      await wrapHandler(ctx);
      return;
    }

    if (action === "run_stats") {
      await statsHandler(ctx);
      return;
    }

    if (action === "qcolors_info") {
      await qcolorHandler(ctx);
      return;
    }

    // Make Sticker
    if (action === "sticker") {
      const user = ctx.from!;
      const dbUser = await getUser(user.id);

      if (!dbUser?.last_image_url) {
        await ctx.reply("❌ Koi image nahi mili! Pehle /gen se banao.");
        return;
      }

      const msg = await ctx.reply("🖼️ Sticker ban raha hai...");
      try {
        // Try cached image first (instant), then fallback to download
        let imageBuffer = getCachedImage(user.id);

        if (!imageBuffer) {
          imageBuffer = await downloadImage(dbUser.last_image_url);
        }

        const stickerBuffer = await imageToSticker(imageBuffer);
        await ctx.replyWithSticker(new InputFile(stickerBuffer, "sticker.webp"));
        await ctx.reply("✅ Sticker Ready!", {
          reply_markup: afterStickerKeyboard(),
        });
        await ctx.api.deleteMessage(ctx.chat!.id, msg.message_id);
      } catch (err) {
        console.error("Sticker action error:", err);
        await ctx.api.editMessageText(ctx.chat!.id, msg.message_id, "❌ Sticker nahi ban paya!");
      }
      return;
    }

    // Regenerate image
    if (action === "regenerate") {
      const user = ctx.from!;
      const dbUser = await getUser(user.id);

      if (!dbUser?.last_enhanced_prompt) {
        await ctx.reply("❌ Koi prompt nahi mila! /gen se image banao.");
        return;
      }

      const msg = await ctx.reply("🔄 Regenerate ho raha hai...");
      try {
        const imageUrl = generateImage(dbUser.last_enhanced_prompt);

        // Pre-download image in backend to avoid Telegram client URL-fetch timeouts
        const buffer = await downloadImage(imageUrl);
        setCachedImage(user.id, buffer); // Pre-cache for sticker conversion

        // Parallel: save to DB + reply to user
        await Promise.all([
          setLastImage(user.id, imageUrl),
          ctx.replyWithPhoto(new InputFile(buffer), {
            caption: `✅ Regenerated!`,
            reply_markup: afterGenKeyboard(),
          }),
        ]);
        await ctx.api.deleteMessage(ctx.chat!.id, msg.message_id);
      } catch (err) {
        console.error("Regenerate error:", err);
        await ctx.api.editMessageText(ctx.chat!.id, msg.message_id, "❌ Regenerate fail!");
      }
      return;
    }

    // Show enhanced prompt
    if (action === "showprompt") {
      const user = ctx.from!;
      const dbUser = await getUser(user.id);

      if (!dbUser?.last_enhanced_prompt) {
        await ctx.reply("❌ Koi prompt nahi mila!");
        return;
      }

      await ctx.reply(
        `📝 ENHANCED PROMPT\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `${dbUser.last_enhanced_prompt}\n\n` +
        `━━━━━━━━━━━━━━━━━━━━━`
      );
      return;
    }

    // New image prompt
    if (action === "newimage") {
      await ctx.reply(
        `🎨 Naya image:\n/gen <prompt>\n\nExample: /gen cyberpunk city`
      );
      return;
    }

    // Group command re-triggers
    if (action === "commentary") { await commentaryHandler(ctx); return; }
    if (action === "judge") { await judgeHandler(ctx); return; }
    if (action === "meme") { await memeHandler(ctx); return; }

    // Write command actions
    if (action === "write") {
      const subAction = data.split(":")[2];
      if (subAction === "regenerate") { await writeRegenerate(ctx); return; }
      if (subAction === "ink") { await writeNewInk(ctx); return; }
    }
  }
});

// ═══════════════════════════════════════
//  INLINE QUERY HANDLER — Multi-Command Actions
// ═══════════════════════════════════════
bot.on("inline_query", handleInlineQuery);

// ═══════════════════════════════════════
//  MEME TEXT REPLY INTERCEPTOR
// ═══════════════════════════════════════
bot.use(async (ctx, next) => {
  if (ctx.message?.text) {
    const memeHandled = await handleMemeTextReply(ctx);
    if (memeHandled) return;
  }
  await next();
});

// ═══════════════════════════════════════
//  CHATBOT MIDDLEWARE — Last in chain
// ═══════════════════════════════════════
// This runs AFTER all commands so it only triggers on non-command messages
// that mention the bot or contain "paw paw bot"
bot.use(chatbotMiddleware);

// ═══════════════════════════════════════
//  STARTUP
// ═══════════════════════════════════════
async function main() {
  await initDB();

  console.log("Starting bot...");
  try {
    console.log("Syncing commands with Telegram...");
    await bot.api.setMyCommands(defaultCommands);
    await bot.api.setMyCommands(ownerCommands, {
      scope: { type: "chat", chat_id: OWNER_ID }
    });
    console.log("✅ Auto-sync completed.");
  } catch (err: any) {
    console.error("Auto-sync failed on startup:", err.message);
  }

  bot.start({
    onStart: (info) => {
      console.log(`🐱 @${info.username} is running! 🐾`);
      console.log(`✅ 30+ commands loaded`);
    },
    allowed_updates: ["message", "callback_query", "chat_member", "my_chat_member", "inline_query"]
  });
}

// Only start polling when START_POLLING is explicitly set to "true" (avoids breaking webhook on script imports)
if (process.env.START_POLLING === "true") {
  main().catch(console.error);
}
