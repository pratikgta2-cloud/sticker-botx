import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql } from "../../src/db/index.js";
import { BOT_TOKEN } from "../../src/config.js";
import { Bot } from "grammy";

const bot = new Bot(BOT_TOKEN);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { ticket_id, reply_text } = req.body;
  if (!ticket_id || !reply_text) {
    return res.status(400).json({ error: "Missing ticket_id or reply_text" });
  }

  try {
    const [ticket] = await sql`
      SELECT id, chat_id, user_id, status FROM support_tickets WHERE id = ${ticket_id}
    `;

    if (!ticket) {
      return res.status(404).json({ error: "Ticket not found" });
    }

    if (ticket.status === "CLOSED") {
      return res.status(400).json({ error: "Ticket is already closed" });
    }

    // Determine target (prefer chat_id where it was sent from, else user_id)
    const target = ticket.chat_id || ticket.user_id;
    if (!target) {
      return res.status(400).json({ error: "Ticket has no valid target chat/user id" });
    }

    const messageToSend = `🛠️ <b>Support Reply</b>\n\n${reply_text}\n\n<i>This ticket has now been marked as resolved.</i>`;
    
    await bot.api.sendMessage(target, messageToSend, { parse_mode: "HTML" });

    await sql`
      UPDATE support_tickets 
      SET status = 'CLOSED', admin_reply = ${reply_text}
      WHERE id = ${ticket_id}
    `;

    return res.status(200).json({ success: true });
  } catch (err: any) {
    console.error("Ticket reply error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
}
