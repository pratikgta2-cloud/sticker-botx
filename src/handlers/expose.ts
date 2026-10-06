import { Context } from "grammy";
import { generateExpose } from "../services/fun-ai.js";
import { getChatHistoryAsync } from "../services/chat-history.js";
import { getUserByUsername, getUserMessagesFromDb, sql } from "../db/index.js";
import { assembleContext } from "../services/context-builder.js";
import { runMemoryExtraction, getUserMemoriesForPrompt } from "../services/memory-engine.js";
import { filterProfanityAndToxicity, stripToolCallsAndReasoning } from "../utils/text-sanitizer.js";
import { isOwner } from "../config.js";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function formatExposeForTelegram(raw: string, targetUserId?: number, targetName?: string): string {
  if (!raw) return "";

  // 1. Remove reasoning / thought blocks and leaked tool calls
  let text = stripToolCallsAndReasoning(raw);

  // 2. Decode any pre-escaped entities first
  text = text
    .replace(/&amp;lt;/gi, "<")
    .replace(/&amp;gt;/gi, ">")
    .replace(/&amp;quot;/gi, '"')
    .replace(/&amp;amp;/gi, "&");

  // 3. Convert markdown syntax to Telegram HTML tags
  text = text.replace(/^###?\s*(.+)$/gm, "<b>$1</b>");
  text = text.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  text = text.replace(/__([^_]+)__/g, "<i>$1</i>");
  text = text.replace(/(^|[^\w*])\*([^*\n]+)\*([^\w*]|$)/g, "$1<i>$2</i>$3");
  text = text.replace(/(^|[^\w_])_([^_\n]+)_([^\w_]|$)/g, "$1<i>$2</i>$3");
  text = text.replace(/`([^`\n]+)`/g, "<code>$1</code>");

  // 4. Protect valid allowed telegram HTML tags
  const allowedTags = ["b", "i", "u", "s", "code", "pre", "a"];
  const placeholders: string[] = [];
  text = text.replace(/<\/?(?:b|i|u|s|code|pre)\b[^>]*>|<a\s+href="[^"]*">|<\/a>/gi, (match) => {
    const idx = placeholders.length;
    placeholders.push(match);
    return `___TG_TAG_${idx}___`;
  });

  // 5. Escape all raw <, >, & in the remaining content
  text = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  // 6. Restore the protected tags
  text = text.replace(/___TG_TAG_(\d+)___/g, (_, idx) => {
    return placeholders[Number(idx)] || "";
  });

  // 7. Balance unclosed tags
  const openTags: string[] = [];
  const tagRegex = /<\/?([a-zA-Z]+)(?:\s+[^>]*)?>/g;
  let match;
  while ((match = tagRegex.exec(text)) !== null) {
    const fullTag = match[0];
    const tagName = match[1].toLowerCase();
    if (!allowedTags.includes(tagName)) continue;
    if (fullTag.startsWith("</")) {
      const lastIndex = openTags.lastIndexOf(tagName);
      if (lastIndex !== -1) {
        openTags.splice(lastIndex, 1);
      }
    } else {
      openTags.push(tagName);
    }
  }

  while (openTags.length > 0) {
    const unclosed = openTags.pop();
    text += `</${unclosed}>`;
  }

  // 8. If targetUserId is available, make the target mention clickable
  if (targetUserId && targetName) {
    const safeName = escapeHtml(targetName);
    const mentionLink = `<a href="tg://user?id=${targetUserId}">${safeName}</a>`;
    const escapedTarget = targetName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    text = text.replace(new RegExp(`\\[Target Name\\]|${escapedTarget}`, "i"), mentionLink);
  }

  return filterProfanityAndToxicity(text.trim());
}

async function sendExposeReport(
  ctx: Context,
  chatId: number,
  targetReplyId: number | undefined,
  formattedHtml: string
) {
  if (!formattedHtml) return;

  // Split large reports (> 3900 chars) into complete sections so Telegram never drops them
  const chunks: string[] = [];
  if (formattedHtml.length <= 3900) {
    chunks.push(formattedHtml);
  } else {
    let cur = formattedHtml;
    while (cur.length > 0) {
      if (cur.length <= 3800) {
        chunks.push(cur);
        break;
      }
      let idx = cur.lastIndexOf("\n\n", 3800);
      if (idx < 500) idx = cur.lastIndexOf("\n", 3800);
      if (idx < 500) idx = 3800;
      chunks.push(cur.slice(0, idx).trim());
      cur = cur.slice(idx).trim();
    }
  }

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const rId = i === 0 ? targetReplyId : undefined;
    let sent = false;

    // Attempt 1: HTML with reply_to
    try {
      await ctx.reply(chunk, {
        parse_mode: "HTML",
        reply_parameters: rId ? { message_id: rId, allow_sending_without_reply: true } : undefined,
      });
      sent = true;
    } catch (err1: any) {
      console.warn("[Expose] Attempt 1 (HTML) failed:", err1.message);
    }

    // Attempt 2: HTML without reply_to
    if (!sent) {
      try {
        await ctx.reply(chunk, { parse_mode: "HTML" });
        sent = true;
      } catch (err2: any) {
        console.warn("[Expose] Attempt 2 (HTML without reply) failed:", err2.message);
      }
    }

    // Attempt 3: Plain text fallback
    if (!sent) {
      const plainText = chunk
        .replace(/<[^>]+>/g, "")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&");

      try {
        await ctx.reply(plainText, {
          reply_parameters: rId ? { message_id: rId, allow_sending_without_reply: true } : undefined,
        });
      } catch (err3: any) {
        await ctx.reply(plainText).catch(() => {});
      }
    }
  }
}

export async function exposeHandler(ctx: Context) {
  const msg = ctx.message;
  const chatId = ctx.chat?.id;
  const isPrivate = ctx.chat?.type === "private";

  if (!chatId) return;

  let targetUserId: number | undefined;
  let targetName = "Unknown";
  let targetReplyId = msg?.reply_to_message?.message_id || msg?.message_id;
  const taggedMessage = msg?.reply_to_message?.text || msg?.reply_to_message?.caption || "";

  // 1. Reply to another message
  if (msg?.reply_to_message?.from) {
    if (msg.reply_to_message.from.id === ctx.me?.id || msg.reply_to_message.from.is_bot) {
      await ctx.reply(
        "🚨 *Mujhe expose karoge?!* Mera record 100% clean hai! Kisi aur ko expose karo 🐱🔍",
        {
          parse_mode: "Markdown",
          reply_parameters: targetReplyId ? { message_id: targetReplyId, allow_sending_without_reply: true } : undefined,
        }
      );
      return;
    }
    targetUserId = msg.reply_to_message.from.id;
    targetName = msg.reply_to_message.from.first_name || msg.reply_to_message.from.username || "User";
  }

  // 2. Mention @user in command text
  if (!targetUserId && msg?.text) {
    const mentionMatch = msg.text.match(/@([a-zA-Z0-9_]{4,32})/);
    if (mentionMatch) {
      const username = mentionMatch[1].toLowerCase();
      const dbUser = await getUserByUsername(username);
      if (dbUser) {
        targetUserId = Number(dbUser.telegram_id);
        targetName = dbUser.first_name || dbUser.username || username;
      } else {
        const history = await getChatHistoryAsync(chatId, 150);
        const matched = history.find((m) => m.username?.toLowerCase() === username);
        if (matched) {
          targetUserId = matched.userId;
          targetName = matched.name;
        }
      }
    }
  }

  // 3. Fallbacks: Private chat vs Group chat
  if (!targetUserId) {
    if (isPrivate) {
      // In private chat without mention/reply, expose the user themselves
      targetUserId = ctx.from?.id;
      targetName = ctx.from?.first_name || ctx.from?.username || "Aap";
    } else {
      // In group, pick the latest active chat participant
      const history = await getChatHistoryAsync(chatId, 150);
      const filteredHistory = history.filter((m) => !isOwner(m.userId) && m.userId !== ctx.me?.id);

      if (filteredHistory.length === 0) {
        await ctx.reply(
          "Kisi ke message pe reply karke /expose lagao, ya /expose @username likho! 🔍",
          {
            reply_parameters: msg?.message_id ? { message_id: msg.message_id, allow_sending_without_reply: true } : undefined,
          }
        );
        return;
      }

      const randomMsg = filteredHistory[Math.floor(Math.random() * filteredHistory.length)];
      targetUserId = randomMsg.userId;
      targetName = randomMsg.name;
      targetReplyId = randomMsg.messageId || msg?.message_id;
    }
  }

  // Owner is off-limits unless the owner exposes themselves
  if (isOwner(targetUserId) && !isOwner(ctx.from?.id)) {
    await ctx.reply(
      "🚨 *Malik ko expose karoge?!* Unka record toh platinum certified hai — investigator bhi salute karta hai! 🐱🫡",
      {
        parse_mode: "Markdown",
        reply_parameters: targetReplyId ? { message_id: targetReplyId, allow_sending_without_reply: true } : undefined,
      }
    );
    return;
  }

  // Fetch persistent messages from DB for inspection evidence
  const dbArchive = targetUserId ? await getUserMessagesFromDb(chatId, targetUserId, 150) : [];
  const memHistory = await getChatHistoryAsync(chatId, 300);
  const liveMsgs = targetUserId
    ? memHistory.filter((m) => m.userId === targetUserId).map((m) => m.text)
    : [];

  let userMessages = Array.from(new Set([...dbArchive, ...liveMsgs]));

  // Cross-group history lookup if messages are scarce
  if (userMessages.length < 5 && targetUserId) {
    try {
      const crossRows = await sql`
        SELECT message FROM chat_messages
        WHERE user_id = ${targetUserId} AND is_from_bot = FALSE
          AND message IS NOT NULL AND message != ''
          AND message NOT LIKE '/%' AND message NOT LIKE '[%'
        ORDER BY id DESC
        LIMIT 80
      `;
      if (crossRows && crossRows.length > 0) {
        userMessages.push(...crossRows.map((r: any) => r.message as string));
        userMessages = Array.from(new Set(userMessages));
      }
    } catch {}
  }

  // Fetch long-term memories for rich context
  let targetMemories: string[] = [];
  if (targetUserId) {
    try {
      targetMemories = await getUserMemoriesForPrompt(chatId, targetUserId, 5);
    } catch {}
  }

  const messagesForAI = userMessages
    .filter((m) => m !== taggedMessage && m.trim().length > 0)
    .slice(-80);

  const statusMsg = await ctx.reply(`🚨 <b>${escapeHtml(targetName)}</b> ka criminal dossier khol rahe hain... 🔍`, {
    parse_mode: "HTML",
    reply_parameters: targetReplyId ? { message_id: targetReplyId, allow_sending_without_reply: true } : undefined,
  });

  try {
    const { systemPrompt: contextBlock } = await assembleContext(chatId, targetUserId || 0, "");
    const combinedContext = contextBlock + (targetMemories.length > 0 ? `\nKNOWN DOSSIER TRAITS:\n${targetMemories.map(m => `- ${m}`).join("\n")}\n` : "");

    const exposeText = await generateExpose(
      targetName,
      messagesForAI,
      {
        taggedMessage: taggedMessage || undefined,
        contextBlock: combinedContext,
      },
      "hi",
      chatId
    );

    const formattedReport = formatExposeForTelegram(exposeText, targetUserId, targetName);

    await sendExposeReport(ctx, chatId, targetReplyId, formattedReport);

    try {
      await ctx.api.deleteMessage(chatId, statusMsg.message_id);
    } catch {}

    runMemoryExtraction(chatId).catch(() => {});
  } catch (err: any) {
    console.error("[Expose] Error during execution:", err);
    try {
      await ctx.api.deleteMessage(chatId, statusMsg.message_id);
    } catch {}
    await ctx.reply("🚨 Exposé investigation mein thodi dikkat aayi! Dubara try karo.", {
      reply_parameters: targetReplyId ? { message_id: targetReplyId, allow_sending_without_reply: true } : undefined,
    });
  }
}
