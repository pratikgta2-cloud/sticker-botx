import { Context } from "grammy";
import { sql } from "../db/index.js";
import { generateEchoRewrite } from "../services/echo-engine.js";
import { getLangForContext } from "../utils/i18n.js";
import { isOwner } from "../config.js";

const echoCooldowns = new Map<number, number>();

function escapeHtml(text: string): string {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function isEchoOnCooldown(userId: number): boolean {
  const lastTime = echoCooldowns.get(userId) || 0;
  return Date.now() - lastTime < 2 * 60 * 1000;
}

function setEchoCooldown(userId: number): void {
  echoCooldowns.set(userId, Date.now());
}

/**
 * /echo_optout & /echo_optin — Toggles user's style clone optout status.
 */
export async function echoOptoutHandler(ctx: Context) {
  if (!ctx.from) return;
  const userId = ctx.from.id;
  const rawText = ctx.message?.text || "";
  const isOptoutCmd = rawText.startsWith("/echo_optout") || rawText.startsWith("/echooptout");
  const lang = await getLangForContext(ctx);

  try {
    const newStatus = !!isOptoutCmd;
    await sql`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS style_clone_optout BOOLEAN DEFAULT FALSE
    `.catch(() => {});

    await sql`
      UPDATE users SET style_clone_optout = ${newStatus} WHERE telegram_id = ${userId}
    `.catch(() => {});

    if (newStatus) {
      await ctx.reply(
        lang === "en"
          ? "🙅 <b>Style Clone Opted Out!</b>\n\nNo one can clone your writing style with <code>/echo</code> anymore. ✨"
          : "🙅 <b>Style Clone Opted Out!</b>\n\nAb koi bhi <code>/echo</code> se tumhari writing style clone nahi kar sakta. ✨",
        {
          parse_mode: "HTML",
          reply_to_message_id: ctx.message?.message_id,
        }
      );
    } else {
      await ctx.reply(
        lang === "en"
          ? "✅ <b>Style Clone Opted In!</b>\n\nOthers can now use <code>/echo</code> to mimic your writing style again! 🗣️"
          : "✅ <b>Style Clone Opted In!</b>\n\nLog dobara <code>/echo</code> se tumhari writing style use kar sakte hain! 🗣️",
        {
          parse_mode: "HTML",
          reply_to_message_id: ctx.message?.message_id,
        }
      );
    }
  } catch (err: any) {
    console.error("[EchoOptout] Error:", err?.message || err);
    await ctx.reply(lang === "en" ? "❌ Failed to update opt-out status!" : "❌ Opt-out status update karne mein error aaya!", {
      reply_to_message_id: ctx.message?.message_id,
    });
  }
}

/**
 * /echo command handler.
 * Super-smart target resolution & fail-safe execution.
 */
export async function echoHandler(ctx: Context) {
  if (!ctx.from || !ctx.chat) return;

  const replyToId = ctx.message?.message_id;
  const requesterId = ctx.from.id;
  const chatId = ctx.chat.id;
  const rawText = (ctx.message?.text || "").trim();
  const replyMsg = ctx.message?.reply_to_message;
  const lang = await getLangForContext(ctx);

  // 1. Cooldown check (Owner bypass)
  const isOwnerUser = isOwner(requesterId);
  if (!isOwnerUser && isEchoOnCooldown(requesterId)) {
    const remainingSecs = Math.ceil((2 * 60 * 1000 - (Date.now() - (echoCooldowns.get(requesterId) || 0))) / 1000);
    await ctx.reply(
      lang === "en"
        ? `⏳ Slow down! Try <code>/echo</code> again in ${remainingSecs}s. 😌`
        : `⏳ Thoda ruk bhai! <code>/echo</code> dobara try kar ${remainingSecs}s baad. 😌`,
      {
        parse_mode: "HTML",
        reply_to_message_id: replyToId,
      }
    );
    return;
  }

  let targetUserId: number = requesterId;
  let targetName: string = ctx.from.first_name || ctx.from.username || "User";
  let inputText: string = "";

  try {
    // Check Telegram entities for text_mention (user without username)
    const entities = ctx.message?.entities || [];
    const textMentionEntity = entities.find((e: any) => e.type === "text_mention" && e.user);
    if (textMentionEntity && (textMentionEntity as any).user) {
      const u = (textMentionEntity as any).user;
      targetUserId = u.id;
      targetName = u.first_name || u.username || "User";
    }

    // Command text without /echo or /echo@botname
    let cleanArgs = rawText.replace(/^\/echo(?:@\w+)?\s*/i, "").trim();

    // Check if args start with @username mention
    if (cleanArgs.startsWith("@")) {
      const mentionMatch = cleanArgs.match(/^@([a-zA-Z0-9_]+)\s*(.*)/s);
      if (mentionMatch) {
        const username = mentionMatch[1];
        const textAfterTag = mentionMatch[2].trim();

        const uRows = await sql`
          SELECT telegram_id, first_name, username FROM users
          WHERE LOWER(username) = LOWER(${username})
          LIMIT 1
        `.catch(() => []);

        if (uRows.length > 0) {
          targetUserId = Number(uRows[0].telegram_id);
          targetName = uRows[0].first_name || uRows[0].username || username;
          cleanArgs = textAfterTag;
        } else {
          // Check by first_name fallback
          const nRows = await sql`
            SELECT telegram_id, first_name, username FROM users
            WHERE LOWER(first_name) LIKE LOWER(${'%' + username + '%'})
            LIMIT 1
          `.catch(() => []);

          if (nRows.length > 0) {
            targetUserId = Number(nRows[0].telegram_id);
            targetName = nRows[0].first_name || nRows[0].username || username;
            cleanArgs = textAfterTag;
          }
        }
      }
    }

    // If replied to a message and target wasn't explicitly overridden via @tag
    if (replyMsg && replyMsg.from && targetUserId === requesterId) {
      targetUserId = replyMsg.from.id;
      targetName = replyMsg.from.first_name || replyMsg.from.username || "User";
    }

    // Resolve input text:
    if (cleanArgs) {
      inputText = cleanArgs;
    } else if (replyMsg) {
      inputText = replyMsg.text || replyMsg.caption || (lang === "en" ? "Everything is good, what's up!" : "Sahi chal raha hai bhai, bata kya haal hai!");
    }

    // If still no input text provided, send clean usage guide
    if (!inputText) {
      await ctx.reply(
        lang === "en"
          ? `🗣️ <b>AI Style Clone — /echo</b>\n━━━━━━━━━━━━━━━━━━━━━\n\nRewrite text in a target user's exact writing style and tone!\n\n<b>Examples:</b>\n• <code>/echo @username what are the plans for today</code>\n• Reply to someone's message: <code>/echo let's party tomorrow</code>\n• Reply to any message: <code>/echo @username</code>\n\n💡 <i>Use <code>/echo_optout</code> to prevent others from cloning your style.</i>`
          : `🗣️ <b>AI Style Clone — /echo</b>\n━━━━━━━━━━━━━━━━━━━━━\n\nTarget user ke exact andaaz aur slang mein text rewrite karo!\n\n<b>Examples:</b>\n• <code>/echo @username bhai aaj kya plan hai</code>\n• Reply to someone's message: <code>/echo kal party chalenge</code>\n• Reply to any message: <code>/echo @username</code>\n\n💡 <i>Use <code>/echo_optout</code> to prevent others from cloning your style.</i>`,
        { parse_mode: "HTML", reply_to_message_id: replyToId }
      );
      return;
    }

    // Opt-out check (safe query)
    const optRows = await sql`SELECT style_clone_optout FROM users WHERE telegram_id = ${targetUserId}`.catch(() => []);
    if (optRows.length > 0 && optRows[0].style_clone_optout) {
      await ctx.reply(
        lang === "en"
          ? `🙅 <b>${escapeHtml(targetName)}</b> has opted out from writing style mimicry!`
          : `🙅 <b>${escapeHtml(targetName)}</b> ne apni writing style clone karne se opt-out kar rakha hai!`,
        {
          parse_mode: "HTML",
          reply_to_message_id: replyToId,
        }
      );
      return;
    }

    const statusMsg = await ctx.reply(
      lang === "en"
        ? `🗣️ <i>Studying <b>${escapeHtml(targetName)}</b>'s writing style...</i> ⏳`
        : `🗣️ <i><b>${escapeHtml(targetName)}</b> ki writing style study kar rahi hu...</i> ⏳`,
      {
        parse_mode: "HTML",
        reply_to_message_id: replyToId,
      }
    );

    setEchoCooldown(requesterId);

    const rewritten = await generateEchoRewrite(chatId, targetUserId, targetName, inputText, lang);

    // Log in DB
    await sql`
      INSERT INTO echo_logs (requester_id, target_id, group_id, input_text, output_text)
      VALUES (${requesterId}, ${targetUserId}, ${chatId}, ${inputText}, ${rewritten})
    `.catch(() => {});

    await ctx.api.editMessageText(
      chatId,
      statusMsg.message_id,
      lang === "en"
        ? `🗣️ In <b>${escapeHtml(targetName)}</b>'s voice:\n\n<i>"${escapeHtml(rewritten)}"</i>`
        : `🗣️ <b>${escapeHtml(targetName)}</b> ke andaaz mein:\n\n<i>"${escapeHtml(rewritten)}"</i>`,
      { parse_mode: "HTML" }
    ).catch(async () => {
      await ctx.reply(
        lang === "en"
          ? `🗣️ In ${targetName}'s voice:\n\n"${rewritten}"`
          : `🗣️ ${targetName} ke andaaz mein:\n\n"${rewritten}"`,
        {
          reply_to_message_id: replyToId,
        }
      ).catch(() => {});
    });

  } catch (err: any) {
    console.error("[Echo] Detailed Handler Error:", err?.stack || err?.message || err);
    await ctx.reply(
      lang === "en"
        ? `❌ Error rewriting in style: ${escapeHtml(err?.message || "Internal error")}`
        : `❌ Style rewrite karne mein error aaya: ${escapeHtml(err?.message || "Internal error")}`,
      {
        reply_to_message_id: replyToId,
      }
    ).catch(() => {});
  }
}
