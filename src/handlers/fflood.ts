import { Context } from "grammy";
import { isOwner } from "../config.js";
import { resolveUserId, setUserFloodLimit, getUserFloodCooldown } from "../services/flood-control.js";

export async function ffloodHandler(ctx: Context) {
  const userId = ctx.from?.id;
  if (!isOwner(userId)) {
    // Hidden feature: silently ignore unauthorized users
    return;
  }

  const text = ctx.message?.text?.trim() || "";
  const args = text.split(/\s+/).slice(1);
  const replyMsg = ctx.message?.reply_to_message;

  let targetId: number | null = null;
  let targetName = "";
  let targetUsername: string | undefined;
  let seconds: number | null = null;

  // ──────────────────────────────────────────────────────────
  // Case 1: Reply to someone's message
  // Example: /fflood 10  OR  /fflood 0
  // ──────────────────────────────────────────────────────────
  if (replyMsg?.from) {
    targetId = replyMsg.from.id;
    targetUsername = replyMsg.from.username;
    targetName = replyMsg.from.username ? `@${replyMsg.from.username}` : (replyMsg.from.first_name || String(targetId));

    if (args.length >= 1) {
      const parsedSec = parseInt(args[0], 10);
      if (!isNaN(parsedSec)) {
        seconds = parsedSec;
      }
    }
  }

  // ──────────────────────────────────────────────────────────
  // Case 2: Username or User ID specified in arguments
  // Example: /fflood @aniket 10  OR  /fflood 123456789 0
  // ──────────────────────────────────────────────────────────
  if (targetId === null && args.length >= 1) {
    const identifier = args[0];
    const resolved = await resolveUserId(identifier);

    if (resolved) {
      targetId = resolved.userId;
      targetUsername = resolved.username;
      targetName = targetUsername ? `@${targetUsername}` : String(targetId);
    } else {
      await ctx.reply(
        `❌ User <code>${identifier}</code> database me nahi mila!\n` +
        `<i>Tip: Ya toh exact User ID likhein ya uske kisi message par Reply karke <code>/fflood &lt;sec&gt;</code> karein.</i>`,
        { parse_mode: "HTML", reply_parameters: { message_id: ctx.message!.message_id } }
      );
      return;
    }

    if (args.length >= 2) {
      const parsedSec = parseInt(args[1], 10);
      if (!isNaN(parsedSec)) {
        seconds = parsedSec;
      }
    }
  }

  // If no seconds provided or invalid syntax, show owner instruction
  if (targetId === null || seconds === null) {
    await ctx.reply(
      `⚙️ <b>Special Owner Flood Limiter (/fflood)</b> 🛡️\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n` +
      `Kisi bhi user par custom command slowmode lagane ke liye:\n\n` +
      `• <code>/fflood @username 10</code> — User 10s me sirf 1 command chala payega\n` +
      `• <code>/fflood 123456789 30</code> — User ID se 30s limit set karein\n` +
      `• Reply karke: <code>/fflood 15</code> — 15s limit set karein\n` +
      `• Reset / Hataane ke liye: <code>/fflood @username 0</code>\n\n` +
      `🤫 <i>Note: Cooldown ke dauran user ke commands <b>silently drop</b> honge, bot usko koi warning ya message nahi dega!</i>`,
      { parse_mode: "HTML", reply_parameters: { message_id: ctx.message!.message_id } }
    );
    return;
  }

  // Prevent owner from throttling themselves
  if (isOwner(targetId)) {
    await ctx.reply("⚠️ Bot Owner par flood limit nahi lagayi ja sakti!", {
      reply_parameters: { message_id: ctx.message!.message_id },
    });
    return;
  }

  // Execute Limit or Reset
  if (seconds <= 0) {
    await setUserFloodLimit(targetId, 0);
    await ctx.reply(
      `🔄 <b>Flood Limit Reset / Removed</b>\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n` +
      `Target: <b>${targetName}</b> (<code>${targetId}</code>)\n` +
      `Status: Normal speed restored. Ab user par koi custom cooldown nahi hai.`,
      { parse_mode: "HTML", reply_parameters: { message_id: ctx.message!.message_id } }
    );
  } else {
    await setUserFloodLimit(targetId, seconds, targetUsername, userId);
    await ctx.reply(
      `🛑 <b>Special Flood Limit Active!</b>\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n` +
      `Target: <b>${targetName}</b> (<code>${targetId}</code>)\n` +
      `Cooldown: <b>${seconds} seconds</b>\n\n` +
      `🎯 <i>Is user ke commands ab har <b>${seconds}s</b> me sirf 1 baar chalenge. Cooldown ke beech dale gaye sabhi commands bot <b>silently ignore</b> kar dega!</i>`,
      { parse_mode: "HTML", reply_parameters: { message_id: ctx.message!.message_id } }
    );
  }
}
