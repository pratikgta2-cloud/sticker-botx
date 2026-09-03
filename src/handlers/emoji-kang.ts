import { Context, InputFile } from "grammy";
import { BOT_TOKEN } from "../config.js";
import { convertToVideoSticker } from "../services/video-sticker.js";
import { packQueue, formatPackTitle, uploadStickerWithRetry } from "../services/pack-queue.js";
import { replyEphemeral } from "../utils/ephemeral.js";
import sharp from "sharp";
import zlib from "zlib";

const PACK_NAME_MAX = 64;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function downloadFileById(ctx: Context, fileId: string): Promise<Buffer> {
  const file = await ctx.api.getFile(fileId);
  const fileUrl = `https://api.telegram.org/file/bot${BOT_TOKEN}/${file.file_path}`;
  const res = await fetch(fileUrl);
  if (!res.ok) throw new Error(`Failed to download file: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

function extractCustomEmojiIds(msg: any): string[] {
  const ids: string[] = [];
  const entities = msg.entities || msg.caption_entities || [];
  for (const e of entities) {
    if (e.type === "custom_emoji" && e.custom_emoji_id) {
      if (!ids.includes(e.custom_emoji_id)) {
        ids.push(e.custom_emoji_id);
      }
    }
  }
  return ids;
}

function getStickerFormat(sticker: any): "static" | "animated" | "video" {
  if (sticker.is_animated) return "animated";
  if (sticker.is_video) return "video";
  return "static";
}

function getFilename(format: "static" | "animated" | "video", index: number): string {
  if (format === "animated") return `e_${index}.tgs`;
  if (format === "video") return `e_${index}.webm`;
  return `e_${index}.webp`;
}

function normalizeTgsBuffer(buf: Buffer): Buffer {
  try {
    const jsonStr = zlib.gunzipSync(buf).toString("utf-8");
    const lottie = JSON.parse(jsonStr);
    lottie.w = 512;
    lottie.h = 512;
    const modified = JSON.stringify(lottie);
    return zlib.gzipSync(Buffer.from(modified, "utf-8"), { level: 9 });
  } catch {
    return buf;
  }
}

async function convertToStickerBuffer(buf: Buffer, format: "static" | "animated" | "video"): Promise<Buffer> {
  if (format === "video") {
    return await convertToVideoSticker(buf);
  }
  if (format === "animated") {
    return normalizeTgsBuffer(buf);
  }
  return await sharp(buf, { animated: true })
    .ensureAlpha()
    .resize(512, 512, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
      kernel: sharp.kernel.lanczos3
    })
    .sharpen({ sigma: 1.0, m1: 0.8, m2: 1.5 })
    .webp({ quality: 98, alphaQuality: 100, effort: 6 })
    .toBuffer();
}

/**
 * Extracts emoji pack name from a t.me/addemoji link or raw pack name
 */
function extractEmojiPackName(input: string): string | null {
  const trimmed = input.trim();
  const linkMatch = trimmed.match(/(?:https?:\/\/)?t\.me\/addemoji\/([a-zA-Z0-9_]+)/);
  if (linkMatch) return linkMatch[1];
  if (/^[a-zA-Z][a-zA-Z0-9_]*$/.test(trimmed)) return trimmed;
  return null;
}

async function updateStatusMessage(ctx: Context, msgId: number, text: string, replyToId?: number) {
  try {
    await ctx.api.editMessageText(ctx.chat!.id, msgId, text, { parse_mode: "Markdown" });
  } catch {
    try {
      await ctx.api.editMessageText(ctx.chat!.id, msgId, text);
    } catch {
      await ctx.reply(text, { parse_mode: "Markdown", reply_to_message_id: replyToId }).catch(() => {});
    }
  }
}

/**
 * /emojikang (/ek) — Kang premium/custom emojis from replied message as regular stickers
 */
export async function emojiKangHandler(ctx: Context) {
  const reply = ctx.message?.reply_to_message;
  const replyToId = reply?.message_id || ctx.message?.message_id;

  if (!reply) {
    return replyEphemeral(ctx, "❌ Reply to a message containing premium/custom emojis with `/emojikang` to kang them as stickers!", {
      parse_mode: "Markdown",
      reply_to_message_id: replyToId
    });
  }

  const emojiIds = extractCustomEmojiIds(reply);
  if (emojiIds.length === 0) {
    return ctx.reply("❌ No premium/custom emojis found in the replied message!", {
      reply_to_message_id: replyToId
    });
  }

  const userId = ctx.from?.id;
  if (!userId) return;

  const statusMsg = await ctx.reply(`⏳ Initializing emoji kang request...`, {
    reply_to_message_id: replyToId
  });

  await packQueue.enqueue({
    id: `ek_${userId}_${Date.now()}`,
    userId,
    userName: ctx.from?.first_name || "User",
    commandName: "emojikang",
    onQueued: async (pos: number) => {
      await updateStatusMessage(
        ctx,
        statusMsg.message_id,
        `⏳ **Sticker Queue**\n\n📌 **Your Position:** #${pos}\nPehle se ek task run ho raha hai. Thoda intezaar karein, aapka number aate hi start ho jayega! 🚀`,
        replyToId
      );
    },
    run: async () => {
      try {
        await updateStatusMessage(
          ctx,
          statusMsg.message_id,
          `⏳ Fetching ${emojiIds.length} premium emoji(s)...`,
          replyToId
        );

        const stickers = await ctx.api.getCustomEmojiStickers(emojiIds);
        if (stickers.length === 0) {
          throw new Error("Could not fetch custom emoji stickers");
        }

        const botInfo = ctx.me || (await ctx.api.getMe());
        const botUsername = (botInfo.username || "").replace(/[^a-zA-Z0-9_]/g, "");
        if (!botUsername) throw new Error("Bot username could not be resolved");

        const suffix = `_by_${botUsername}`;
        const maxPrefixLen = PACK_NAME_MAX - suffix.length;

        let added = 0;
        let lastPackUrl = "";

        for (let i = 0; i < stickers.length; i++) {
          const s = stickers[i];
          try {
            const format = getStickerFormat(s);
            const emoji = s.emoji || "✨";

            const prefixTag = format === "video" ? `ek_v_${userId}` : format === "animated" ? `ek_a_${userId}` : `ek_${userId}`;
            const prefix = prefixTag.slice(0, maxPrefixLen);
            const packName = `${prefix}${suffix}`;
            const formatLabel = format === "video" ? " Video" : format === "animated" ? " Animated" : "";
            const rawTitle = `${ctx.from?.first_name || "User"}${formatLabel} Emojis`;
            const title = formatPackTitle(rawTitle, botUsername);
            lastPackUrl = `https://t.me/addstickers/${packName}`;

            let packExists = false;
            try {
              await ctx.api.getStickerSet(packName);
              packExists = true;
            } catch {}

            const fileBuf = await downloadFileById(ctx, s.file_id);
            const converted = await convertToStickerBuffer(fileBuf, format);
            const filename = getFilename(format, i);

            const uploadedFileId = await uploadStickerWithRetry(ctx, userId, format, new InputFile(converted, filename));

            const inputSticker = {
              sticker: uploadedFileId,
              emoji_list: [emoji],
              format: format
            };

            if (!packExists && added === 0) {
              await ctx.api.createNewStickerSet(userId, packName, title, [inputSticker]);
            } else {
              await ctx.api.addStickerToSet(userId, packName, inputSticker);
            }
            added++;

            if ((i + 1) % 2 === 0 || i === stickers.length - 1) {
              await updateStatusMessage(
                ctx,
                statusMsg.message_id,
                `⏳ Added ${added}/${stickers.length} emoji(s)...`,
                replyToId
              );
            }
          } catch (err) {
            console.error(`[EmojiKang] Failed emoji ${i}:`, err);
          }
          if (i < stickers.length - 1) await sleep(300);
        }

        if (added === 0) {
          throw new Error("No emojis could be added to the pack");
        }

        await updateStatusMessage(
          ctx,
          statusMsg.message_id,
          `✅ **${added} Premium Emoji(s) Kanged!**\n\n` +
          `👑 **Pack by:** @${botUsername} (by @Pratik8901)\n` +
          `📥 [Add Sticker Pack](${lastPackUrl})`,
          replyToId
        );
      } catch (err: any) {
        console.error("[EmojiKang] Error:", err);
        await updateStatusMessage(
          ctx,
          statusMsg.message_id,
          "❌ Failed to kang emoji: " + (err.message || String(err)),
          replyToId
        );
      }
    }
  });
}

/**
 * /emojipack (/ep) — Clone entire premium emoji pack as a regular sticker pack
 * Usage: /emojipack <link or pack_name> OR reply to a message with custom emojis
 */
export async function emojiPackHandler(ctx: Context) {
  const reply = ctx.message?.reply_to_message;
  const replyToId = reply?.message_id || ctx.message?.message_id;

  const args = ctx.match ? (ctx.match as string).trim() : "";

  const userId = ctx.from?.id;
  if (!userId) return;

  let setName: string | null = null;

  if (args) {
    setName = extractEmojiPackName(args);
    if (!setName) {
      return replyEphemeral(ctx, "❌ Invalid emoji pack link or name!\n\nUsage:\n`/emojipack https://t.me/addemoji/pack_name`\n`/emojipack pack_name`\nOr reply to a message with premium emojis.", {
        parse_mode: "Markdown",
        reply_to_message_id: replyToId
      });
    }
  } else if (reply) {
    const emojiIds = extractCustomEmojiIds(reply);
    if (emojiIds.length === 0) {
      return replyEphemeral(ctx, "❌ No premium/custom emojis found in the replied message!\n\nYou can also use: `/emojipack https://t.me/addemoji/pack_name`", {
        parse_mode: "Markdown",
        reply_to_message_id: replyToId
      });
    }

    const stickers = await ctx.api.getCustomEmojiStickers([emojiIds[0]]);
    if (stickers.length === 0 || !stickers[0].set_name) {
      return replyEphemeral(ctx, "❌ Could not find emoji pack from this emoji!", {
        reply_to_message_id: replyToId
      });
    }
    setName = stickers[0].set_name;
  } else {
    return replyEphemeral(ctx, "❌ Reply to a premium emoji or provide a link!\n\nUsage:\n`/emojipack https://t.me/addemoji/pack_name`\n`/emojipack pack_name`\nOr reply to a message with premium emojis.", {
      parse_mode: "Markdown",
      reply_to_message_id: replyToId
    });
  }

  const statusMsg = await ctx.reply("⏳ Initializing emoji pack clone...", {
    reply_to_message_id: replyToId
  });

  await packQueue.enqueue({
    id: `ep_${userId}_${Date.now()}`,
    userId,
    userName: ctx.from?.first_name || "User",
    commandName: "emojipack",
    onQueued: async (pos: number) => {
      await updateStatusMessage(
        ctx,
        statusMsg.message_id,
        `⏳ **Sticker Pack Queue**\n\n📌 **Your Position:** #${pos}\nPehle se ek sticker pack process ho raha hai. Jaise hi wo finish hoga, aapka pack start ho jayega! 🚀`,
        replyToId
      );
    },
    run: async () => {
      try {
        await updateStatusMessage(
          ctx,
          statusMsg.message_id,
          `⏳ Fetching emoji pack info from Telegram...`,
          replyToId
        );

        const originalSet = await ctx.api.getStickerSet(setName!);
        if (!originalSet.stickers || originalSet.stickers.length === 0) {
          throw new Error("Emoji pack has no stickers");
        }

        const botInfo = ctx.me || (await ctx.api.getMe());
        const botUsername = (botInfo.username || "").replace(/[^a-zA-Z0-9_]/g, "");
        if (!botUsername) throw new Error("Bot username could not be resolved");

        const suffix = `_by_${botUsername}`;
        const maxPrefixLen = PACK_NAME_MAX - suffix.length;
        const cleanSetName = setName!.replace(/[^a-zA-Z0-9]/g, "").slice(0, 10);
        let prefix = `ep_${userId}_${cleanSetName}`;
        if (prefix.length > maxPrefixLen) {
          prefix = prefix.slice(0, maxPrefixLen);
        }
        const newPackName = `${prefix}${suffix}`;
        const title = formatPackTitle(originalSet.title, botUsername);
        const packUrl = `https://t.me/addstickers/${newPackName}`;

        let packExists = false;
        try {
          const existingSet = await ctx.api.getStickerSet(newPackName);
          if (existingSet && existingSet.stickers.length > 0) {
            packExists = true;
          }
        } catch {}

        if (packExists) {
          return await updateStatusMessage(
            ctx,
            statusMsg.message_id,
            `ℹ️ **This emoji pack is already cloned!**\n\n📥 [Add Sticker Pack](${packUrl})`,
            replyToId
          );
        }

        const limit = originalSet.stickers[0].is_video || originalSet.stickers[0].is_animated ? 30 : 50;
        const stickersToProcess = originalSet.stickers.slice(0, limit);

        await updateStatusMessage(
          ctx,
          statusMsg.message_id,
          `📦 Processing & scaling ${stickersToProcess.length} emojis from "${originalSet.title}"...`,
          replyToId
        );

        const CHUNK_SIZE = 4;
        const processedStickers: any[] = [];
        let completedCount = 0;

        for (let i = 0; i < stickersToProcess.length; i += CHUNK_SIZE) {
          const chunk = stickersToProcess.slice(i, i + CHUNK_SIZE);
          const results = await Promise.all(
            chunk.map(async (s, idx) => {
              const globalIdx = i + idx;
              try {
                const format = getStickerFormat(s);
                const emoji = s.emoji || "✨";

                const fileBuf = await downloadFileById(ctx, s.file_id);
                const converted = await convertToStickerBuffer(fileBuf, format);
                const filename = getFilename(format, globalIdx);

                const uploadedFileId = await uploadStickerWithRetry(ctx, userId, format, new InputFile(converted, filename));
                return {
                  sticker: uploadedFileId,
                  emoji_list: [emoji],
                  format: format
                };
              } catch (err) {
                console.error(`[EmojiPack] Failed emoji ${globalIdx}:`, err);
                return null;
              }
            })
          );

          for (const res of results) {
            if (res) processedStickers.push(res);
          }

          completedCount += chunk.length;
          await updateStatusMessage(
            ctx,
            statusMsg.message_id,
            `⏳ Converted ${Math.min(completedCount, stickersToProcess.length)}/${stickersToProcess.length} emojis to 512px stickers...`,
            replyToId
          );
        }

        if (processedStickers.length === 0) {
          throw new Error("No emojis could be converted into stickers. Ensure bot is started in private chat.");
        }

        await updateStatusMessage(
          ctx,
          statusMsg.message_id,
          "🎨 Creating sticker pack on Telegram...",
          replyToId
        );

        const firstBatch = processedStickers.slice(0, 10);
        await ctx.api.createNewStickerSet(userId, newPackName, title, firstBatch);

        for (let i = 10; i < processedStickers.length; i++) {
          try {
            await ctx.api.addStickerToSet(userId, newPackName, processedStickers[i]);
          } catch (err) {
            console.error(`[EmojiPack] Failed to add sticker ${i}:`, err);
          }
          await sleep(150);

          if ((i + 1) % 5 === 0 || i === processedStickers.length - 1) {
            await updateStatusMessage(
              ctx,
              statusMsg.message_id,
              `⏳ Adding stickers to set... ${i + 1}/${processedStickers.length}`,
              replyToId
            );
          }
        }

        await updateStatusMessage(
          ctx,
          statusMsg.message_id,
          `🎉 **Emoji Pack Cloned as Stickers!**\n\n` +
          `📦 **Pack:** ${title}\n` +
          `✨ **Stickers:** ${processedStickers.length}\n` +
          `👑 **Created by:** @${botUsername} (by @Pratik8901)\n\n` +
          `📥 [Add Sticker Pack](${packUrl})`,
          replyToId
        );
      } catch (err: any) {
        console.error("[EmojiPack] Error:", err);
        const errMsg = err.message || String(err);
        if (errMsg.includes("PEER_ID_INVALID") || errMsg.includes("user not found")) {
          await updateStatusMessage(
            ctx,
            statusMsg.message_id,
            "❌ **Pehle bot ko private chat me /start karo!**\nTelegram rule hai ki bot sirf un users ke liye sticker pack bana sakta hai jinhone bot ko DM me start kiya ho.\n👉 Bot ko private chat me /start karke wapas try karo.",
            replyToId
          );
        } else {
          await updateStatusMessage(
            ctx,
            statusMsg.message_id,
            "❌ Failed to clone emoji pack: " + errMsg,
            replyToId
          );
        }
      }
    }
  });
}
