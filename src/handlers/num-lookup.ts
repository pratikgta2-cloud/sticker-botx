import { Context, InlineKeyboard } from "grammy";
import {
  extractCleanPhoneNumber,
  validateAccessKey,
  fetchNumberDetails,
  fetchNumberDetailsV2,
  formatNumberDetailsHtml,
  escapeHtml
} from "../services/num-lookup.js";
import { sql, logNumLookup } from "../db/index.js";
import { OWNER_ID, OWNER_IDS } from "../config.js";

// In-memory store for pending key entries: userId -> { number, chatId, promptMsgId, timestamp, isV2 }
interface PendingLookup {
  number: string;
  chatId: number;
  promptMsgId?: number;
  timestamp: number;
  isV2?: boolean;
}

const pendingLookups = new Map<number, PendingLookup>();
const PENDING_TTL_MS = 5 * 60 * 1000; // 5 minutes

function cleanupExpiredPending() {
  const now = Date.now();
  for (const [userId, item] of pendingLookups.entries()) {
    if (now - item.timestamp > PENDING_TTL_MS) {
      pendingLookups.delete(userId);
    }
  }
}

export const NUM_LOOKUP_DISABLED = false;

/**
 * Main /num and /num2 command handler
 */
export async function numHandler(ctx: Context) {
  const userId = ctx.from?.id;
  const username = ctx.from?.username || ctx.from?.first_name || "User";
  const replyToId = ctx.message?.message_id;

  const rawText = ctx.message?.text || "";
  const isV2 = /^\/num2\b/i.test(rawText);
  const match = rawText.replace(/^\/(?:num2?|number|lookup|hitek|whois)\s*/i, "").trim();

  // 1. Owner sub-command: /numkey add <key> [days]
  if (rawText.startsWith("/numkey") || rawText.startsWith("/addnumkey")) {
    await handleNumKeyAdmin(ctx);
    return;
  }

  // Temporary disable / maintenance notice
  if (NUM_LOOKUP_DISABLED) {
    const disabledMsg =
      `⚠️ <b>Service Temporarily Disabled</b> ⚠️\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `Number lookup feature (<code>/num</code> & <code>/num2</code>) is temporarily under maintenance.\n\n` +
      `<i>This feature will be back online soon. Please check back later!</i> 🐾`;

    await ctx.reply(disabledMsg, {
      parse_mode: "HTML",
      reply_parameters: replyToId ? { message_id: replyToId } : undefined
    });
    return;
  }

  const cmdName = isV2 ? "/num2" : "/num";
  const title = isV2 ? "PAW PAW NUMBER LOOKUP (ICMR Engine 2)" : "PAW PAW NUMBER LOOKUP";

  // 2. Empty usage help
  if (!match) {
    const helpMsg =
      `📱 <b>${title}</b> 🔍\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `Lookup owner details, address & connected numbers from database.\n\n` +
      `👉 <b>Usage:</b>\n` +
      `• <code>${cmdName} &lt;10-digit number&gt;</code>\n` +
      `• <code>${cmdName} &lt;number&gt; &lt;key&gt;</code> (Direct)\n\n` +
      `<i>Example:</i> <code>${cmdName} 9999999999</code>\n\n` +
      `🔑 <i>Access Key required. Contact @Pepechu839 to get your free key!</i>`;

    const kb = new InlineKeyboard()
      .url("🔑 Get Free Key", "https://t.me/Pepechu839");

    await ctx.reply(helpMsg, {
      parse_mode: "HTML",
      reply_markup: kb,
      reply_parameters: replyToId ? { message_id: replyToId } : undefined
    });
    return;
  }

  // Parse arguments: /num <number> [optional_key]
  const parts = match.split(/\s+/);
  const potentialPhone = parts[0];
  const potentialKey = parts.slice(1).join(" ").trim();

  const cleanNum = extractCleanPhoneNumber(potentialPhone);
  if (!cleanNum) {
    await ctx.reply(
      `❌ <b>Invalid Number Format!</b>\n\nPlease provide a valid 10-digit mobile number.\n<i>Example:</i> <code>${cmdName} 9999999999</code>`,
      {
        parse_mode: "HTML",
        reply_parameters: replyToId ? { message_id: replyToId } : undefined
      }
    );
    return;
  }

  // If key provided inline in the command
  if (potentialKey) {
    const valResult = await validateAccessKey(potentialKey, userId);
    if (!valResult.valid) {
      const kb = new InlineKeyboard().url("🔑 Get Free Key", "https://t.me/Pepechu839");
      await ctx.reply(
        `❌ <b>Invalid Key!</b>\n\n${valResult.reason || "Key is invalid or expired."}\n👉 Please contact @Pepechu839 to get a free key.`,
        {
          parse_mode: "HTML",
          reply_markup: kb,
          reply_parameters: replyToId ? { message_id: replyToId } : undefined
        }
      );
      return;
    }

    // Key is valid -> Execute lookup immediately
    await executeAndSendLookup(ctx, cleanNum, username, replyToId, valResult.key || potentialKey, isV2);
    return;
  }

  // If user is owner, bypass key requirement directly
  if (userId && (userId === OWNER_ID || OWNER_IDS.includes(userId))) {
    await executeAndSendLookup(ctx, cleanNum, username, replyToId, "OWNER_BYPASS", isV2);
    return;
  }

  // Otherwise, prompt user to enter key or contact @Pepechu839
  cleanupExpiredPending();
  if (userId) {
    pendingLookups.set(userId, {
      number: cleanNum,
      chatId: ctx.chat!.id,
      timestamp: Date.now(),
      isV2
    });
  }

  const promptMsg =
    `🔑 <b>Access Key Required</b> 🛡️\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
    `🎯 <b>Target:</b> <code>+91 ${cleanNum}</code>\n\n` +
    `Please <b>enter your access key</b> or reply to this message with your key.\n\n` +
    `👉 Contact <b>@Pepechu839</b> to get your <b>free key</b>!`;

  const kb = new InlineKeyboard()
    .url("🔑 Contact @Pepechu839", "https://t.me/Pepechu839");

  const sent = await ctx.reply(promptMsg, {
    parse_mode: "HTML",
    reply_markup: kb,
    reply_parameters: replyToId ? { message_id: replyToId } : undefined
  });

  if (userId && pendingLookups.has(userId)) {
    const current = pendingLookups.get(userId)!;
    current.promptMsgId = sent.message_id;
  }
}

/**
 * Middleware / Text message interceptor for pending key entries
 */
export async function handleNumKeyReply(ctx: Context): Promise<boolean> {
  if (NUM_LOOKUP_DISABLED) return false;
  const userId = ctx.from?.id;
  if (!userId) return false;

  const text = ctx.message?.text?.trim();
  if (!text || text.startsWith("/")) return false;

  cleanupExpiredPending();
  const pending = pendingLookups.get(userId);
  const isReplyToBot = ctx.message?.reply_to_message?.from?.id === ctx.me?.id;
  const isReplyToPrompt = pending?.promptMsgId && ctx.message?.reply_to_message?.message_id === pending.promptMsgId;

  // Check if we should treat this message as a key
  if (!pending && !isReplyToPrompt) {
    return false;
  }

  // If user has pending lookup in this chat
  if (pending && pending.chatId === ctx.chat?.id) {
    const keyCandidate = text;
    const valResult = await validateAccessKey(keyCandidate, userId);

    if (valResult.valid) {
      const targetNum = pending.number;
      const isV2 = !!pending.isV2;
      pendingLookups.delete(userId);
      const username = ctx.from?.username || ctx.from?.first_name || "User";
      await executeAndSendLookup(ctx, targetNum, username, ctx.message?.message_id, valResult.key || keyCandidate, isV2);
      return true;
    } else {
      // If it looks like a key attempt or user replied to prompt
      if (isReplyToPrompt || isReplyToBot || keyCandidate.length <= 30) {
        const kb = new InlineKeyboard().url("🔑 Get Free Key", "https://t.me/Pepechu839");
        await ctx.reply(
          `❌ <b>Invalid Key!</b>\n\n${valResult.reason || "Key is invalid or expired."}\n👉 Please contact @Pepechu839 to get a free key.`,
          {
            parse_mode: "HTML",
            reply_markup: kb,
            reply_parameters: ctx.message?.message_id ? { message_id: ctx.message.message_id } : undefined
          }
        );
        return true;
      }
    }
  }

  return false;
}

/**
 * Execute lookup API call and send clean formatted report
 */
async function executeAndSendLookup(
  ctx: Context,
  cleanNum: string,
  username: string,
  replyToId?: number,
  keyCode: string = "UNKNOWN",
  isV2: boolean = false
) {
  const serverName = isV2 ? "Server 2 • ICMR Engine" : "Server 1";
  const searchPrompt = isV2
    ? `⚡ <b>Searching ICMR Engine (Server 2) for</b> <code>+91 ${cleanNum}</code>... ⏳`
    : `🔍 <b>Searching records for</b> <code>+91 ${cleanNum}</code>... ⏳`;

  const statusMsg = await ctx.reply(searchPrompt, {
    parse_mode: "HTML",
    reply_parameters: replyToId ? { message_id: replyToId } : undefined
  });

  try {
    const result = isV2
      ? await fetchNumberDetailsV2(cleanNum)
      : await fetchNumberDetails(cleanNum);

    // Format records preview string for admin log
    const previewNames = (result.results || [])
      .map(r => r.name ? `${r.name}${r.state ? ` (${r.state})` : ""}` : null)
      .filter(Boolean)
      .slice(0, 3)
      .join(", ");

    const status = result.success ? (result.results && result.results.length > 0 ? "success" : "no_records") : "failed";

    // Fire-and-forget log entry
    logNumLookup(
      keyCode,
      cleanNum,
      ctx.from?.id || 0,
      ctx.from?.username || null,
      ctx.from?.first_name || null,
      ctx.chat?.id || 0,
      ctx.chat?.type === "private" ? `DM: ${ctx.from?.first_name || "User"}` : (ctx.chat?.title || "Group Chat"),
      result.results?.length || 0,
      `${previewNames || (result.results?.length ? "Found records" : "No records found")} [${isV2 ? "V2" : "V1"}]`,
      status
    ).catch(() => {});

    if (!result.success) {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        `❌ <b>Lookup Failed (${escapeHtml(serverName)})</b>\n\n<i>${result.error || "Unable to fetch details at this moment. Please try again later."}</i>`,
        { parse_mode: "HTML" }
      );
      return;
    }

    const reportHtml = formatNumberDetailsHtml(result, username, serverName);

    await ctx.api.editMessageText(
      ctx.chat!.id,
      statusMsg.message_id,
      reportHtml,
      {
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true }
      }
    );
  } catch (err: any) {
    console.error(`[NumLookup ${isV2 ? "V2" : "V1"}] Execution error:`, err?.message || err);
    await ctx.api.editMessageText(
      ctx.chat!.id,
      statusMsg.message_id,
      `❌ <b>Error (${escapeHtml(serverName)}):</b> ${err?.message || "Failed to process request."}`,
      { parse_mode: "HTML" }
    );
  }
}

/**
 * Owner command to manage keys: /addnumkey <key> [days]
 */
export async function handleNumKeyAdmin(ctx: Context) {
  const userId = ctx.from?.id;
  if (!userId || (userId !== OWNER_ID && !OWNER_IDS.includes(userId))) {
    return;
  }

  const rawText = ctx.message?.text || "";
  const args = rawText.replace(/^\/(?:numkey|addnumkey)\s*/i, "").trim().split(/\s+/);
  const action = args[0]?.toLowerCase();

  if (action === "add" || rawText.startsWith("/addnumkey")) {
    const keyCode = (rawText.startsWith("/addnumkey") ? args[0] : args[1])?.toUpperCase();
    const daysStr = rawText.startsWith("/addnumkey") ? args[1] : args[2];
    const days = daysStr ? parseInt(daysStr, 10) : null;

    if (!keyCode) {
      await ctx.reply("❌ Usage: `/addnumkey <KEY_NAME> [validity_days]`", { parse_mode: "Markdown" });
      return;
    }

    try {
      const expiresAt = days && !isNaN(days) ? new Date(Date.now() + days * 86400 * 1000) : null;
      await sql`
        INSERT INTO num_access_keys (key_code, created_by, is_active, expires_at)
        VALUES (${keyCode}, ${userId}, true, ${expiresAt})
        ON CONFLICT (key_code) DO UPDATE SET is_active = true, expires_at = ${expiresAt}
      `;
      await ctx.reply(`✅ Key \`${keyCode}\` added successfully!${days ? ` (Expires in ${days} days)` : " (Lifetime)"}`, { parse_mode: "Markdown" });
    } catch (err: any) {
      await ctx.reply(`❌ Failed to add key: ${err?.message || err}`);
    }
    return;
  }

  if (action === "list" || action === "keys") {
    try {
      const keys = await sql`
        SELECT key_code, uses_count, is_active, expires_at, created_at
        FROM num_access_keys
        ORDER BY id DESC
        LIMIT 50
      `;

      if (keys.length === 0) {
        await ctx.reply("ℹ️ No custom database keys found. Master keys (PEPECHU839, PAWPAW, etc.) are always active.");
        return;
      }

      let msg = `🔑 <b>ACTIVE ACCESS KEYS</b>\n━━━━━━━━━━━━━━━━━━━━━\n`;
      keys.forEach((k, i) => {
        const exp = k.expires_at ? new Date(k.expires_at).toLocaleDateString() : "Lifetime";
        msg += `${i + 1}. <code>${k.key_code}</code> — Uses: <b>${k.uses_count}</b> | Exp: ${exp} | Status: ${k.is_active ? "🟢" : "🔴"}\n`;
      });

      await ctx.reply(msg, { parse_mode: "HTML" });
    } catch (err: any) {
      await ctx.reply(`❌ Error listing keys: ${err?.message || err}`);
    }
    return;
  }

  await ctx.reply("👑 <b>Num Key Commands</b>:\n• <code>/addnumkey &lt;key&gt; [days]</code>\n• <code>/numkey list</code>", { parse_mode: "HTML" });
}
