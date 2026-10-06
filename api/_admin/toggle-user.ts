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

  const { userId, isActive } = req.body;
  if (userId === undefined || isActive === undefined) {
    return res.status(400).json({ error: "Missing parameters userId or isActive" });
  }

  if (!dbReady) {
    await initDB();
    dbReady = true;
  }

  try {
    const numId = Number(userId);
    await sql`
      UPDATE users 
      SET is_active = ${isActive} 
      WHERE id = ${numId} OR telegram_id = ${numId}
    `;
    console.log(`[ToggleUser] Updated user ${userId} is_active to ${isActive}`);
    return res.status(200).json({ success: true, userId, isActive });
  } catch (err: any) {
    console.error("Toggle user error:", err);
    return res.status(500).json({ error: err.message });
  }
}
