import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql } from "../../src/db/index.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const warns = await sql`
      SELECT chat_id, user_id, user_name, reason, count, created_at, updated_at
      FROM group_warns
      ORDER BY updated_at DESC
      LIMIT 100
    `;
    return res.status(200).json({ success: true, warns });
  } catch (err: any) {
    console.error("Warns fetch error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
}
