import { Context } from "grammy";
import { generateNewJudgeVerdict, JudgeCaseInput } from "../services/judge.js";
import { getChatHistoryAsync } from "../services/chat-history.js";
import { afterJudgeKeyboard } from "../utils/keyboard.js";
import { assembleContext } from "../services/context-builder.js";
import { runMemoryExtraction } from "../services/memory-engine.js";
import { isOwner } from "../config.js";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function sanitizeTelegramHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/<(?!(\/?(b|i|code|s|u|a)\b))[^>]*>/gi, (match) => {
      return match.replace(/</g, "&lt;").replace(/>/g, "&gt;");
    });
}

export async function judgeHandler(ctx: Context) {
  const msg = ctx.message;
  if (!msg || !ctx.chat) return;

  const replyToId = msg.reply_to_message?.message_id || msg.message_id;

  if (ctx.chat.type === "private") {
    await ctx.reply("⚖️ <b>Ye command sirf groups mein kaam karta hai!</b>\nGroup kalesh aur arguments par faisla lene ke liye use karein.", {
      parse_mode: "HTML",
      reply_parameters: { message_id: replyToId },
    });
    return;
  }

  const statusMsg = await ctx.reply("⚖️ <i>Supreme Kalesh Adalat baith rahi hai... Saboot aur gawaah pesh kiye ja rahe hain...</i>", {
    parse_mode: "HTML",
    reply_parameters: { message_id: replyToId },
  });

  try {
    const chatId = ctx.chat.id;
    const rawText = msg.text?.replace(/^\/judge(?:@\w+)?\s*/i, "").trim() || "";

    // Fetch extensive recent chat messages
    const rawHistory = await getChatHistoryAsync(chatId, 50);
    const validHistory = rawHistory
      .filter((m) => {
        if (!m.text || isOwner(m.userId) || m.userId === ctx.me?.id) return false;
        // Ignore commands and cricket number spam
        if (m.text.startsWith("/") || /^\d{1,3}$/.test(m.text.trim())) return false;
        return true;
      })
      .map((m) => ({
        name: m.name || "Member",
        username: m.username,
        userId: m.userId,
        text: m.text,
      }));

    let caseInput: JudgeCaseInput;

    if (msg.reply_to_message && msg.reply_to_message.from) {
      // Scenario 1: Reply to someone
      const defendant = msg.reply_to_message.from;
      const complainant = msg.from;

      const defendantStatement = msg.reply_to_message.text || msg.reply_to_message.caption || "Statement on record";
      const complainantStatement = rawText || "Is bande ke khilaf mukadma darj kiya jaye!";

      caseInput = {
        topic: rawText || `Argument between ${complainant?.first_name || "Complainant"} and ${defendant.first_name || "Defendant"}`,
        partyA: {
          name: complainant?.first_name || "Complainant",
          username: complainant?.username,
          userId: complainant?.id,
          statement: complainantStatement,
        },
        partyB: {
          name: defendant.first_name || "Defendant",
          username: defendant.username,
          userId: defendant.id,
          statement: defendantStatement,
        },
        recentContext: validHistory,
      };
    } else if (rawText) {
      // Scenario 2: Specific topic provided in /judge <topic>
      const sender = msg.from;
      caseInput = {
        topic: rawText,
        partyA: {
          name: sender?.first_name || "Complainant",
          username: sender?.username,
          userId: sender?.id,
          statement: rawText,
        },
        recentContext: validHistory,
      };
    } else {
      // Scenario 3: General group fight detection from recent messages
      const userMessageCounts = new Map<number, { count: number; name: string; username?: string; lastText: string }>();
      for (const m of validHistory) {
        if (!m.userId) continue;
        const current = userMessageCounts.get(m.userId) || { count: 0, name: m.name, username: m.username, lastText: m.text };
        current.count += 1;
        current.lastText = m.text;
        userMessageCounts.set(m.userId, current);
      }

      const sortedUsers = Array.from(userMessageCounts.entries())
        .sort((a, b) => b[1].count - a[1].count);

      if (sortedUsers.length >= 2) {
        const u1 = sortedUsers[0][1];
        const u2 = sortedUsers[1][1];
        caseInput = {
          topic: "Ongoing group debate & banter",
          partyA: {
            name: u1.name,
            username: u1.username,
            userId: sortedUsers[0][0],
            statement: u1.lastText,
          },
          partyB: {
            name: u2.name,
            username: u2.username,
            userId: sortedUsers[1][0],
            statement: u2.lastText,
          },
          recentContext: validHistory,
        };
      } else {
        const sender = msg.from;
        caseInput = {
          topic: "General Group Conduct & Attitude",
          partyA: {
            name: sender?.first_name || "Group Member",
            username: sender?.username,
            userId: sender?.id,
            statement: "Kalesh court me faisla sunao",
          },
          partyB: {
            name: "The Group Society",
            statement: "Inki baatein suni jayein",
          },
          recentContext: validHistory,
        };
      }
    }

    const { systemPrompt: contextBlock } = await assembleContext(chatId, undefined, "").catch(() => ({ systemPrompt: "" }));
    const verdict = await generateNewJudgeVerdict(caseInput, contextBlock);

    const safeVerdict = sanitizeTelegramHtml(verdict);

    await ctx.reply(safeVerdict, {
      parse_mode: "HTML",
      reply_markup: afterJudgeKeyboard(),
      reply_parameters: { message_id: replyToId, allow_sending_without_reply: true },
    }).catch(async () => {
      const plainVerdict = verdict.replace(/<[^>]+>/g, "");
      await ctx.reply(plainVerdict, {
        reply_markup: afterJudgeKeyboard(),
        reply_parameters: { message_id: replyToId, allow_sending_without_reply: true },
      });
    });

    try {
      await ctx.api.deleteMessage(chatId, statusMsg.message_id);
    } catch {}

    runMemoryExtraction(chatId).catch(() => {});
  } catch (err: any) {
    console.error("[Judge] Error:", err?.message || err);
    try {
      await ctx.api.editMessageText(
        ctx.chat.id,
        statusMsg.message_id,
        "⚠️ <i>Adalat me saboot adhure hain... Dobara debate karke /judge try karein!</i>",
        { parse_mode: "HTML" }
      );
    } catch {}
  }
}
