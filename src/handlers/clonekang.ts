import { Context } from "grammy";
import { packQueue, formatPackTitle } from "../services/pack-queue.js";
import { replyEphemeral } from "../utils/ephemeral.js";

const PACK_NAME_MAX = 64;
const BATCH_SIZE = 50;

function isInvalidPackNameError(err: any): boolean {
  const msg = (err.message || "").toLowerCase();
  const desc = (err.description || "").toLowerCase();
  return (
    msg.includes("stickerset_invalid") ||
    desc.includes("stickerset_invalid") ||
    msg.includes("sticker set name") ||
    desc.includes("sticker set name")
  );
}

function isAlreadyExistsError(err: any): boolean {
  const msg = (err.message || "").toLowerCase();
  const desc = (err.description || "").toLowerCase();
  return (
    msg.includes("sticker_set_not_modified") ||
    desc.includes("sticker_set_not_modified") ||
    msg.includes("sticker set not modified") ||
    desc.includes("sticker set not modified")
  );
}

function isNotWhitelistedError(err: any): boolean {
  const msg = (err.message || "").toLowerCase();
  const desc = (err.description || "").toLowerCase();
  return (
    msg.includes("not_whitelisted") ||
    desc.includes("not_whitelisted") ||
    msg.includes("not allowed") ||
    desc.includes("not allowed")
  );
}

function isFloodError(err: any): boolean {
  const msg = (err.message || "").toLowerCase();
  const desc = (err.description || "").toLowerCase();
  return msg.includes("too many") || desc.includes("too many") || msg.includes("flood") || desc.includes("flood");
}

function isPeerIdError(err: any): boolean {
  const msg = (err.message || "").toLowerCase();
  const desc = (err.description || "").toLowerCase();
  return msg.includes("peer id") || desc.includes("peer id") || msg.includes("invalid user id") || desc.includes("invalid user id");
}

function getErrorMessage(err: any): string {
  if (isNotWhitelistedError(err)) {
    return "Bot ko sticker set banane ka permission nahi hai!\nOwner ko contact karo: @Pratik6252";
  }
  if (isPeerIdError(err)) {
    return "Pehle bot ko private chat me /start karo, phir group me /clonekang use karo!\n\n👉 /start in private chat with bot";
  }
  if (isAlreadyExistsError(err)) {
    return "Ye pack pehle se clone ho chuka hai! 🤔";
  }
  if (isFloodError(err)) {
    return "Bahut zyada requests ho gayi! Thodi der baad try karo. ⏳";
  }
  const raw = err.description || err.message || String(err);
  return `Pack clone nahi ho paya: ${raw}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function editLoading(ctx: Context, msgId: number, text: string) {
  try {
    await ctx.api.editMessageText(ctx.chat!.id, msgId, text);
  } catch {}
}

export async function cloneKangHandler(ctx: Context) {
  const reply = ctx.message?.reply_to_message;
  const replyToId = ctx.message?.reply_to_message?.message_id;

  if (!reply || !reply.sticker) {
    await replyEphemeral(ctx, "❌ Reply to a sticker from a pack with /clonekang to clone it!", {
      reply_to_message_id: replyToId,
    });
    return;
  }

  const targetSticker = reply.sticker;
  const originalSetName = targetSticker.set_name;

  if (!originalSetName) {
    await replyEphemeral(ctx, "❌ This sticker does not belong to a pack and cannot be cloned!", {
      reply_to_message_id: replyToId,
    });
    return;
  }

  const userId = ctx.from?.id;
  if (!userId) return;

  let loadingMsg = await ctx.reply("⏳ Initializing pack clone request...", {
    reply_to_message_id: replyToId,
  });

  await packQueue.enqueue({
    id: `clonekang_${userId}_${Date.now()}`,
    userId,
    userName: ctx.from?.first_name || "User",
    commandName: "clonekang",
    onQueued: async (pos: number) => {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        loadingMsg.message_id,
        `⏳ **Sticker Pack Queue**\n\n📌 **Your Position:** #${pos}\nPehle se ek sticker pack process ho raha hai. Aapka turn aate hi pack start ho jayega! 🚀`,
        { parse_mode: "Markdown" }
      ).catch(() => {});
    },
    run: async () => {
      try {
        await editLoading(ctx, loadingMsg.message_id, "⏳ Fetching sticker pack info from Telegram...");

        const originalSet = await ctx.api.getStickerSet(originalSetName);
        if (!originalSet.stickers || originalSet.stickers.length === 0) {
          throw new Error("Original sticker set contains no stickers");
        }

        let format: "static" | "animated" | "video" = "static";
        if (originalSet.stickers[0].is_animated) {
          format = "animated";
        } else if (originalSet.stickers[0].is_video) {
          format = "video";
        }

        const botInfo = ctx.me || (await ctx.api.getMe());
        const botUsername = (botInfo.username || "").replace(/[^a-zA-Z0-9_]/g, "");

        if (!botUsername) {
          throw new Error("Bot username resolve nahi ho paya!");
        }

        const namePart = (ctx.from?.first_name || "User").replace(/[^a-zA-Z0-9]/g, "").substring(0, 20) || "User";
        let clonedPackName = `${namePart}_by_${botUsername}`;
        if (clonedPackName.length > PACK_NAME_MAX) {
          clonedPackName = clonedPackName.slice(0, PACK_NAME_MAX);
        }

        const clonedTitle = formatPackTitle(originalSet.title || ctx.from?.first_name || "User", botUsername);

        let packExists = false;
        try {
          await ctx.api.getStickerSet(clonedPackName);
          packExists = true;
        } catch (err: any) {
          if (!isInvalidPackNameError(err)) {
            throw err;
          }
        }

        const packUrl = `https://t.me/addstickers/${clonedPackName}`;

        if (packExists) {
          await ctx.api.deleteMessage(ctx.chat!.id, loadingMsg.message_id).catch(() => {});
          await ctx.reply(
            `ℹ️ **You have already cloned this pack!**\n\n` +
            `📥 [Add Cloned Pack](${packUrl})`,
            {
              parse_mode: "Markdown",
              reply_to_message_id: replyToId,
            }
          );
          return;
        }

        const limit = format === "static" ? 120 : 50;
        const stickersToClone = originalSet.stickers.slice(0, limit);

        const inputStickers = stickersToClone.map((s) => ({
          sticker: s.file_id,
          emoji_list: s.emoji ? [s.emoji] : ["🤔"],
          format: format,
        }));

        await editLoading(ctx, loadingMsg.message_id, `📦 Creating pack with ${stickersToClone.length} stickers...`);

        const firstBatch = inputStickers.slice(0, BATCH_SIZE);
        let lastErr: any = null;
        let created = false;

        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            await ctx.api.createNewStickerSet(
              userId,
              clonedPackName,
              clonedTitle,
              firstBatch
            );
            created = true;
            break;
          } catch (err: any) {
            lastErr = err;
            if (isFloodError(err)) {
              const waitSec = (attempt + 1) * 5;
              await editLoading(ctx, loadingMsg.message_id, `⏳ Rate limit hit! ${waitSec}s me retry...`);
              await sleep(waitSec * 1000);
            } else {
              throw err;
            }
          }
        }

        if (!created) {
          throw lastErr;
        }

        const remaining = inputStickers.slice(BATCH_SIZE);
        let added = firstBatch.length;
        let i = 0;

        while (i < remaining.length) {
          const sticker = remaining[i];
          const progress = `${added}/${stickersToClone.length}`;

          try {
            await ctx.api.addStickerToSet(userId, clonedPackName, sticker);
            added++;
            i++;
            if (added % 10 === 0) {
              await editLoading(ctx, loadingMsg.message_id, `⏳ Adding stickers... ${progress}`);
            }
            await sleep(500 + Math.floor(Math.random() * 300));
          } catch (err: any) {
            if (isFloodError(err)) {
              const waitSec = 10 + Math.floor(Math.random() * 5);
              await editLoading(ctx, loadingMsg.message_id, `⏳ Rate limit! Waiting ${waitSec}s... (${progress})`);
              await sleep(waitSec * 1000);
            } else {
              throw err;
            }
          }
        }

        await ctx.api.deleteMessage(ctx.chat!.id, loadingMsg.message_id).catch(() => {});

        await ctx.reply(
          `🎉 **Sticker pack cloned successfully!**\n` +
          `Cloned **${stickersToClone.length}** stickers in **${format.toUpperCase()}** format.\n` +
          `👑 **Created by:** @${botUsername} (by @Pratik6252)\n\n` +
          `📥 [Add Cloned Pack](${packUrl})`,
          {
            parse_mode: "Markdown",
            reply_to_message_id: replyToId,
          }
        );
      } catch (err: any) {
        console.error("[CloneKangHandler] Error:", err);
        const userMsg = getErrorMessage(err);
        await ctx.api.deleteMessage(ctx.chat!.id, loadingMsg.message_id).catch(() => {});
        await ctx.reply(`❌ ${userMsg}`, {
          reply_to_message_id: replyToId,
        });
      }
    }
  });
}

