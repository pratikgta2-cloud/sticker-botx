import { Context, InlineKeyboard } from "grammy";
import { sql } from "../db/index.js";
import { OWNER_IDS } from "../config.js";
import { getLangForContext } from "../utils/i18n.js";

export async function supportTicketHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const issueText = ctx.message?.text?.replace(/^\/support\s*/i, "").trim();
  const lang = await getLangForContext(ctx);

  if (!issueText) {
    const kb = new InlineKeyboard().url("💬 Chat with Owner @Pratik6252", "https://t.me/Pratik6252");
    if (lang === "en") {
      await ctx.reply(
        `🆘 *ADMIN SUPPORT & LIVE TICKET* 🐾\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `Usage: \`/support <your query / problem>\`\n\n` +
        `Examples:\n` +
        `• \`/support Sticker is not generating\`\n` +
        `• \`/support Need help configuring group AI\`\n\n` +
        `💬 Or click the button below to message owner @Pratik6252 directly!`,
        { parse_mode: "Markdown", reply_markup: kb, reply_to_message_id: replyToId }
      );
    } else {
      await ctx.reply(
        `🆘 *ADMIN SUPPORT & LIVE TICKET* 🐾\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `Usage: \`/support <your query / problem>\`\n\n` +
        `Examples:\n` +
        `• \`/support Sticker generate nahi ho raha\`\n` +
        `• \`/support Group me AI settings set up karna hai\`\n\n` +
        `💬 Or click the button below to message owner @Pratik6252 directly!`,
        { parse_mode: "Markdown", reply_markup: kb, reply_to_message_id: replyToId }
      );
    }
    return;
  }

  try {
    const user = ctx.from!;
    const ticketCode = `TK-${Math.floor(1000 + Math.random() * 9000)}`;
    const chatTitle = ctx.chat?.title || "Private DM";
    const chatId = ctx.chat?.id || 0;

    // 1. Insert Support Ticket into DB
    const [ticketRow] = await sql`
      INSERT INTO support_tickets (ticket_code, user_id, user_name, username, chat_id, chat_title, issue_text)
      VALUES (
        ${ticketCode},
        ${user.id},
        ${user.first_name || "User"},
        ${user.username || null},
        ${chatId},
        ${chatTitle},
        ${issueText}
      )
      RETURNING id, ticket_code
    `;

    const ticketId = ticketRow.id;

    // 2. Confirm to User
    await ctx.reply(
      `✅ *Support Ticket Created!* 🆘\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n` +
      `Ticket ID: \`${ticketCode}\`\n` +
      `Status: 🟢 OPEN\n\n` +
      `Owner & Admins have been notified! They will reply to you shortly.`,
      { parse_mode: "Markdown", reply_to_message_id: replyToId }
    );

    // 3. Dispatch Ticket Alert to Owners
    const userMention = user.username ? `@${user.username}` : `[${user.first_name}](tg://user?id=${user.id})`;
    const alertText =
      `🆘 *NEW SUPPORT TICKET #${ticketCode}*\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n` +
      `👤 *User:* ${userMention} (\`ID: ${user.id}\`)\n` +
      `💬 *Group:* ${chatTitle} (\`ID: ${chatId}\`)\n` +
      `❓ *Issue:* "${issueText}"\n` +
      `⏰ *Time:* ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}\n` +
      `━━━━━━━━━━━━━━━━━━━━━`;

    const adminKeyboard = new InlineKeyboard()
      .text("💬 Reply", `support_reply:${ticketId}`)
      .text("❌ Close", `support_close:${ticketId}`);

    for (const ownerId of OWNER_IDS) {
      await ctx.api.sendMessage(ownerId, alertText, {
        parse_mode: "Markdown",
        reply_markup: adminKeyboard,
      }).catch((err) => {
        console.error(`[Support] Failed to send ticket alert to owner ${ownerId}:`, err.message);
      });
    }
  } catch (err: any) {
    console.error("[Support] Error creating ticket:", err.message);
    await ctx.reply(
      lang === "en"
        ? "❌ Ticket submission failed! Try again in a moment."
        : "❌ Ticket submission fail ho gaya! Thodi der baad try karo.",
      {
        reply_to_message_id: replyToId,
      }
    );
  }
}

export async function supportCallbackHandler(ctx: Context) {
  const data = ctx.callbackQuery?.data;
  if (!data || !data.startsWith("support_")) return;

  const [action, ticketIdStr] = data.split(":");
  const ticketId = parseInt(ticketIdStr, 10);
  if (!ticketId) return;

  try {
    const [ticket] = await sql`SELECT * FROM support_tickets WHERE id = ${ticketId}`;
    if (!ticket) {
      await ctx.answerCallbackQuery("❌ Ticket record nahi mila!");
      return;
    }

    if (action === "support_close") {
      await sql`UPDATE support_tickets SET status = 'CLOSED' WHERE id = ${ticketId}`;
      await ctx.answerCallbackQuery("✅ Ticket closed!");
      await ctx.editMessageText(
        ctx.callbackQuery?.message?.text + "\n\n❌ *STATUS: TICKET CLOSED*",
        { parse_mode: "Markdown" }
      );
      return;
    }

    if (action === "support_reply") {
      await ctx.answerCallbackQuery();
      await ctx.reply(
        `💬 Reply to ticket #${ticket.ticket_code} (User ID: ${ticket.user_id}):\n\n` +
        `To send reply, use command:\n` +
        `/wri ${ticket.user_id} Hello! Your support query resolved.`
      );
    }
  } catch (err: any) {
    console.error("[Support Callback] Error:", err.message);
    await ctx.answerCallbackQuery("❌ Error processing request");
  }
}
