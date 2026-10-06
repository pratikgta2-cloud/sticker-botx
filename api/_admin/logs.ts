import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql, initDB } from "../../src/db/index.js";

let dbReady = false;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const key = req.query.key;
  if (key !== "Pratik8901" && key !== "Pratik6252") {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const userId = req.query.userId;
  if (!userId) {
    return res.status(400).json({ error: "Missing userId parameter" });
  }

  if (!dbReady) {
    await initDB();
    dbReady = true;
  }

  try {
    const logs = await sql`
      SELECT id, chat_id, prompt, image_url, created_at
      FROM generations
      WHERE user_id = ${userId}
      ORDER BY created_at DESC
    `;

    const cmdLogs = await sql`
      SELECT id, chat_id, command, details, created_at
      FROM command_logs
      WHERE user_id = ${userId}
      ORDER BY created_at DESC
      LIMIT 50
    `;

    return res.status(200).json({
      logs,
      cmdLogs
    });
  } catch (err: any) {
    console.error("Logs API error:", err);
    return res.status(500).json({ error: err.message });
  }
}
