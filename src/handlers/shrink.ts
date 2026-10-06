import { Context, InputFile } from "grammy";
import { scaleStickerBuffer } from "../services/sticker-scaler.js";
import { packQueue, formatPackTitle, uploadStickerWithRetry } from "../services/pack-queue.js";
import { upsertPackInDb } from "./kang.js";
import { replyEphemeral } from "../utils/ephemeral.js";

const PACK_NAME_MAX = 64;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function parseShrink(arg?: string): { displayPercent: number; factor: number } {
  if (!arg) return { displayPercent: 50, factor: 0.5 };
  const num = parseInt(arg.replace(/[^0-9]/g, ""), 10);
  if (isNaN(num)) return { displayPercent: 50, factor: 0.5 };
  const clamped = Math.min(Math.max(num, 10), 90);
  return { displayPercent: clamped, factor: (100 - clamped) / 100 };
}

/**
 * Parses /shrinkpack arguments supporting:
 * - /shrinkpack 50 My Custom Name
 * - /shrinkpack My Custom Name
 * - /shrinkpack 40%
 * - /shrinkpack
 */
function parseShrinkPackArgs(rawMatch?: string): { displayPercent: number; factor: number; customTitle: string } {
  if (!rawMatch || !rawMatch.trim()) {
    return { displayPercent: 50, factor: 0.5, customTitle: "" };
  }
  const matchStr = rawMatch.trim();
  const parts = matchStr.split(/\s+/);
  const first = parts[0];

  // If first token is a percentage number e.g. "40", "50", "60%"
  if (/^\d{1,2}%?$/.test(first)) {
    const num = parseInt(first.replace(/[^0-9]/g, ""), 10);
    if (!isNaN(num) && num >= 10 && num <= 90) {
      const clamped = Math.min(Math.max(num, 10), 90);
      const customTitle = parts.slice(1).join(" ").trim();
      return { displayPercent: clamped, factor: (100 - clamped) / 100, customTitle };
    }
  }

  // If first token wasn't a percentage number, entire string is the custom title
  return { displayPercent: 50, factor: 0.5, customTitle: matchStr };
}

/**
 * Generates a Telegram-compliant sticker pack short name:
 * Must start with a letter, contain only a-z, 0-9, and single underscores, end with _by_<botUsername>, max 64 chars.
 */
function generateMiniPackName(userId: number, seed: string, botUsername: string, seq = 1): string {
  const suffix = `_by_${botUsername}`;
  const maxPrefixLen = PACK_NAME_MAX - suffix.length;
  const safeSeed = seed.replace(/[^a-zA-Z0-9]/g, "").slice(0, 10) || "mini";
  const seqStr = seq > 1 ? `_v${seq}` : "";
  let prefix = `s_${userId}_${safeSeed}${seqStr}`;

  // Clean consecutive underscores or trailing underscores before suffix
  prefix = prefix.replace(/_+/g, "_").replace(/_$/, "");
  if (prefix.length > maxPrefixLen) {
    prefix = prefix.slice(0, maxPrefixLen).replace(/_$/, "");
  }
  return `${prefix}${suffix}`;
}

/**
 * Extracts Telegram file_id from replied message (sticker, photo, animation, document, video)
 */
function getRepliedFileId(reply: any): { fileId: string; hintFormat: "static" | "animated" | "video"; setName?: string; emoji?: string } | null {
  if (reply.sticker) {
    let hintFormat: "static" | "animated" | "video" = "static";
    if (reply.sticker.is_animated) hintFormat = "animated";
    else if (reply.sticker.is_video) hintFormat = "video";
    return {
      fileId: reply.sticker.file_id,
      hintFormat,
      setName: reply.sticker.set_name,
      emoji: reply.sticker.emoji
    };
  }

  if (reply.photo && reply.photo.length > 0) {
    const largest = reply.photo[reply.photo.length - 1];
    return { fileId: largest.file_id, hintFormat: "static" };
  }

  if (reply.animation) {
    return { fileId: reply.animation.file_id, hintFormat: "video" };
  }

  if (reply.video) {
    return { fileId: reply.video.file_id, hintFormat: "video" };
  }

  if (reply.document) {
    return { fileId: reply.document.file_id, hintFormat: "static" };
  }

  return null;
}

/**
 * /shrink [percent] — Resizes any replied sticker, photo, GIF, or document
 */
export async function shrinkHandler(ctx: Context) {
  const reply = ctx.message?.reply_to_message;
  const replyToId = reply?.message_id;

  if (!reply) {
    return replyEphemeral(ctx, "❌ Reply to any sticker, photo, GIF, or video with `/shrink [percent]` (e.g. `/shrink 50`) to resize it!", {
      parse_mode: "Markdown",
      reply_to_message_id: replyToId
    });
  }

  const mediaInfo = getRepliedFileId(reply);
  if (!mediaInfo) {
    return ctx.reply("❌ Replied message contains no supported sticker, photo, or animation!", {
      reply_to_message_id: replyToId
    });
  }

  const args = ctx.match ? (ctx.match as string).trim().split(/\s+/) : [];
  const { displayPercent, factor } = parseShrink(args[0]);

  const statusMsg = await ctx.reply(`⏳ Shrinking media by ${displayPercent}%...`, {
    reply_to_message_id: replyToId
  });

  try {
    const file = await ctx.api.getFile(mediaInfo.fileId);
    const fileUrl = `https://api.telegram.org/file/bot${ctx.api.token}/${file.file_path}`;
    const res = await fetch(fileUrl);
    const origBuffer = Buffer.from(await res.arrayBuffer());

    const { buffer: scaledBuffer, isAnimated, mime } = await scaleStickerBuffer(origBuffer, mediaInfo.hintFormat, factor);

    const filename = isAnimated ? "sticker.tgs" : mime === "video/webm" ? "sticker.webm" : "sticker.webp";

    await ctx.replyWithSticker(new InputFile(scaledBuffer, filename), {
      reply_to_message_id: replyToId
    });

    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});
  } catch (err: any) {
    console.error("[Shrink] Error:", err);
    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});
    await ctx.reply("❌ Failed to shrink: " + (err.message || String(err)), {
      reply_to_message_id: replyToId
    });
  }
}

/**
 * /shrinkpack [percent] [custom name] — Clones an entire sticker pack & resizes all stickers into a new mini pack
 */
export async function shrinkPackHandler(ctx: Context) {
  const reply = ctx.message?.reply_to_message;
  const replyToId = reply?.message_id;

  if (!reply || !reply.sticker) {
    return replyEphemeral(ctx, "❌ Reply to any sticker from a pack with `/shrinkpack [percent] [custom name]`\n\n<b>Examples:</b>\n• <code>/shrinkpack 50 My Cool Pack</code>\n• <code>/shrinkpack 40</code>\n• <code>/shrinkpack Cute Kittens</code>", {
      parse_mode: "HTML",
      reply_to_message_id: replyToId
    });
  }

  const targetSticker = reply.sticker;
  const setName = targetSticker.set_name;
  if (!setName) {
    return ctx.reply("❌ This sticker does not belong to a sticker set!", { reply_to_message_id: replyToId });
  }

  const userId = ctx.from?.id;
  if (!userId) return;

  const rawMatch = ctx.match ? (ctx.match as string).trim() : "";
  const { displayPercent, factor, customTitle } = parseShrinkPackArgs(rawMatch);
  const percentNum = displayPercent;

  const statusMsg = await ctx.reply(`⏳ Initializing ${percentNum}% mini pack request...`, {
    reply_to_message_id: replyToId
  });

  await packQueue.enqueue({
    id: `shrinkpack_${userId}_${Date.now()}`,
    userId,
    userName: ctx.from?.first_name || "User",
    commandName: "shrinkpack",
    onQueued: async (pos: number) => {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        `⏳ **Sticker Pack Queue**\n\n📌 **Your Position:** #${pos}\nPehle se ek sticker pack process ho raha hai. Aapka turn aate hi pack start ho jayega! 🚀`,
        { parse_mode: "Markdown" }
      ).catch(() => {});
    },
    run: async () => {
      try {
        await ctx.api.editMessageText(
          ctx.chat!.id,
          statusMsg.message_id,
          `⏳ Fetching sticker pack info for ${percentNum}% mini pack...`
        ).catch(() => {});

        const originalSet = await ctx.api.getStickerSet(setName);
        if (!originalSet.stickers || originalSet.stickers.length === 0) {
          throw new Error("Sticker set has no stickers");
        }

        let format: "static" | "animated" | "video" = "static";
        if (originalSet.stickers[0].is_animated) format = "animated";
        else if (originalSet.stickers[0].is_video) format = "video";

        const botInfo = ctx.me || (await ctx.api.getMe());
        const botUsername = (botInfo.username || "").replace(/[^a-zA-Z0-9_]/g, "");
        if (!botUsername) {
          throw new Error("Bot username could not be resolved");
        }

        // Set title: use customTitle if provided, else "Mini X% OriginalTitle"
        const rawTitle = customTitle || `Mini ${percentNum}% ${originalSet.title || "Pack"}`;
        const title = formatPackTitle(rawTitle, botUsername);

        // Determine unique available pack short_name
        const seed = (customTitle || setName).replace(/[^a-zA-Z0-9]/g, "").slice(0, 10) || "mini";
        let seq = 1;
        let miniPackName = generateMiniPackName(userId, seed, botUsername, seq);

        // Find available sequence name
        while (seq <= 50) {
          try {
            const existing = await ctx.api.getStickerSet(miniPackName);
            if (existing && existing.stickers && existing.stickers.length > 0) {
              seq++;
              miniPackName = generateMiniPackName(userId, seed, botUsername, seq);
            } else {
              break;
            }
          } catch (e) {
            break;
          }
        }

        const packUrl = `https://t.me/addstickers/${miniPackName}`;
        const limit = format === "static" ? 50 : 30;
        const stickersToProcess = originalSet.stickers.slice(0, limit);

        await ctx.api.editMessageText(
          ctx.chat!.id,
          statusMsg.message_id,
          `📦 Processing ${stickersToProcess.length} stickers (${percentNum}% scale) for "<b>${escapeHtml(title)}</b>"...`,
          { parse_mode: "HTML" }
        );

        const processedStickers: any[] = [];
        const TOTAL_TIME_BUDGET_MS = 240_000; // 240s budget (Vercel maxDuration is 300s)
        const PER_STICKER_TIMEOUT_MS = 20_000; // 20s max per sticker
        const BATCH_SIZE_PARALLEL = 3; // Process 3 stickers concurrently
        const startTime = Date.now();
        let skippedCount = 0;

        /**
         * Process a single sticker with timeout protection
         */
        async function processSingleSticker(s: any, idx: number): Promise<any | null> {
          return Promise.race([
            (async () => {
              const file = await ctx.api.getFile(s.file_id);
              const fileUrl = `https://api.telegram.org/file/bot${ctx.api.token}/${file.file_path}`;
              const res = await fetch(fileUrl);
              const origBuf = Buffer.from(await res.arrayBuffer());

              const { buffer: scaledBuf, isAnimated: isAnimResult, mime: stickerMime } = await scaleStickerBuffer(origBuf, format, factor);
              const filename = isAnimResult ? `s_${idx}.tgs` : stickerMime === "video/webm" ? `s_${idx}.webm` : `s_${idx}.webp`;
              const stickerFormat: "static" | "animated" | "video" = isAnimResult ? "animated" : stickerMime === "video/webm" ? "video" : "static";

              const uploadedFileId = await uploadStickerWithRetry(ctx, userId!, stickerFormat, new InputFile(scaledBuf, filename));

              return {
                sticker: uploadedFileId,
                emoji_list: s.emoji ? [s.emoji] : ["✨"],
                format: stickerFormat
              };
            })(),
            new Promise<null>((resolve) => setTimeout(() => {
              console.warn(`[ShrinkPack] Sticker ${idx} timed out after ${PER_STICKER_TIMEOUT_MS}ms, skipping`);
              resolve(null);
            }, PER_STICKER_TIMEOUT_MS))
          ]);
        }

        // Process stickers in parallel batches with time budget
        for (let batchStart = 0; batchStart < stickersToProcess.length; batchStart += BATCH_SIZE_PARALLEL) {
          // Time budget check — stop before Vercel kills us
          const elapsed = Date.now() - startTime;
          if (elapsed > TOTAL_TIME_BUDGET_MS) {
            console.warn(`[ShrinkPack] Time budget exhausted at sticker ${batchStart}/${stickersToProcess.length} (${elapsed}ms). Creating pack with ${processedStickers.length} stickers.`);
            await ctx.api.editMessageText(
              ctx.chat!.id,
              statusMsg.message_id,
              `⚠️ Time limit reached! Creating pack with ${processedStickers.length}/${stickersToProcess.length} stickers...`
            ).catch(() => {});
            break;
          }

          const batchEnd = Math.min(batchStart + BATCH_SIZE_PARALLEL, stickersToProcess.length);
          const batch = stickersToProcess.slice(batchStart, batchEnd);

          const results = await Promise.allSettled(
            batch.map((s, j) => processSingleSticker(s, batchStart + j))
          );

          for (const result of results) {
            if (result.status === "fulfilled" && result.value) {
              processedStickers.push(result.value);
            } else {
              skippedCount++;
              if (result.status === "rejected") {
                console.error(`[ShrinkPack] Batch sticker failed:`, result.reason);
              }
            }
          }

          // Update progress
          const processed = batchEnd;
          await ctx.api.editMessageText(
            ctx.chat!.id,
            statusMsg.message_id,
            `⏳ Processed ${processed}/${stickersToProcess.length} stickers...` +
            (skippedCount > 0 ? ` (${skippedCount} skipped)` : "")
          ).catch(() => {});

          await sleep(200);
        }

        if (processedStickers.length === 0) {
          throw new Error("No stickers could be scaled successfully. Ensure bot is started in private chat.");
        }

        await ctx.api.editMessageText(ctx.chat!.id, statusMsg.message_id, `🎨 Creating mini sticker set on Telegram...`).catch(() => {});

        const firstBatch = processedStickers.slice(0, 10);
        await Promise.race([
          ctx.api.createNewStickerSet(userId, miniPackName, title, firstBatch),
          new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout creating set")), 15000))
        ]);

        for (let i = 10; i < processedStickers.length; i++) {
          // Time budget check for sticker addition
          const elapsed = Date.now() - startTime;
          if (elapsed > 270_000) { // 270s limit for everything (Vercel max is 300s)
            console.warn(`[ShrinkPack] Time budget exhausted during pack addition (${elapsed}ms). Stopping at ${i} stickers.`);
            await ctx.api.editMessageText(
              ctx.chat!.id,
              statusMsg.message_id,
              `⚠️ Time limit reached! Pack created with ${i} stickers.`
            ).catch(() => {});
            processedStickers.length = i; // Adjust length for the final message
            break;
          }

          try {
            await Promise.race([
              ctx.api.addStickerToSet(userId, miniPackName, processedStickers[i]),
              new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout adding sticker")), 8000))
            ]);
          } catch (err) {
            console.error(`[ShrinkPack] Failed to add sticker ${i}:`, err);
            // If it's a flood wait, we might as well break to save the pack instead of failing entirely
            if (String(err).includes("Too Many Requests") || String(err).includes("Timeout")) {
               console.warn("[ShrinkPack] Hit rate limit or timeout while adding, finalizing pack early.");
               processedStickers.length = i;
               break;
            }
          }
          await sleep(200);

          if ((i + 1) % 5 === 0 || i === processedStickers.length - 1) {
            await ctx.api.editMessageText(
              ctx.chat!.id,
              statusMsg.message_id,
              `⏳ Adding stickers... ${i + 1}/${processedStickers.length}`
            ).catch(() => {});
          }
        }

        // Upsert in database
        upsertPackInDb(userId, miniPackName, title, format, processedStickers.length, false, false).catch(() => {});

        await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});
        await ctx.reply(
          `🎉 <b>Mini Sticker Pack Created!</b> (${percentNum}% Scale)\n\n` +
          `📦 <b>Pack Name:</b> ${escapeHtml(title)}\n` +
          `✨ <b>Stickers:</b> ${processedStickers.length}\n` +
          `👑 <b>Created by:</b> @${botUsername} (by @Pratik6252)\n\n` +
          `📥 <a href="${packUrl}">Add Mini Pack to Telegram</a>`,
          {
            parse_mode: "HTML",
            reply_to_message_id: replyToId
          }
        );

      } catch (err: any) {
        console.error("[ShrinkPack] Error:", err);
        const errMsg = err.message || String(err);
        await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});
        if (errMsg.includes("PEER_ID_INVALID") || errMsg.includes("user not found")) {
          await ctx.reply("❌ <b>Pehle bot ko private chat me /start karo!</b>\nTelegram rule hai ki bot sirf un users ke liye sticker pack bana sakta hai jinhone bot ko DM me start kiya ho.\n👉 Bot ko private chat me /start karke wapas try karo.", {
            parse_mode: "HTML",
            reply_to_message_id: replyToId
          });
        } else {
          await ctx.reply("❌ Failed to create mini pack: " + errMsg, {
            reply_to_message_id: replyToId
          });
        }
      }
    }
  });
}
