import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql, initDB } from "../../src/db/index.js";

let dbReady = false;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const key = req.query.key;
  if (key !== "Pratik8901" && key !== "Pratik6252") {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { enabled } = req.body;
  if (enabled === undefined) {
    return res.status(400).json({ error: "Missing parameters" });
  }

  if (!dbReady) {
    await initDB();
    dbReady = true;
  }

  try {
    await sql`
      UPDATE bot_state 
      SET is_active = ${enabled}, updated_at = now() 
      WHERE id = 1
    `;
    console.log(`[ToggleBot] Updated bot active state to ${enabled}`);
    return res.status(200).json({ success: true, enabled });
  } catch (err: any) {
    console.error("Toggle bot error:", err);
    return res.status(500).json({ error: err.message });
  }
}
