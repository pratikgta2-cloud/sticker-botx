import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql } from "../../src/db/index.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const tickets = await sql`
      SELECT id, ticket_code, user_id, user_name, username, chat_id, chat_title, issue_text, status, admin_reply, created_at
      FROM support_tickets
      ORDER BY id DESC
      LIMIT 100
    `;
    return res.status(200).json({ success: true, tickets });
  } catch (err: any) {
    console.error("Tickets fetch error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

