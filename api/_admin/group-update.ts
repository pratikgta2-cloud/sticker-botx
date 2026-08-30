import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql } from "../../src/db/index.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  
  const { chat_id, chatbot_enabled, flood_protection_enabled, mass_invite_protection } = req.body;
  if (!chat_id) return res.status(400).json({ error: "Missing chat_id" });

  try {
    if (chatbot_enabled !== undefined) {
      await sql`
        INSERT INTO group_settings (chat_id, chatbot_enabled) 
        VALUES (${chat_id}, ${chatbot_enabled})
        ON CONFLICT (chat_id) DO UPDATE SET chatbot_enabled = ${chatbot_enabled}
      `;
    }
    
    if (flood_protection_enabled !== undefined || mass_invite_protection !== undefined) {
      const flood = flood_protection_enabled ?? true;
      const mass = mass_invite_protection ?? true;
      
      await sql`
        INSERT INTO group_ai_moderation (chat_id, flood_protection_enabled, mass_invite_protection)
        VALUES (${chat_id}, ${flood}, ${mass})
        ON CONFLICT (chat_id) DO UPDATE SET 
          flood_protection_enabled = COALESCE(${flood_protection_enabled}, group_ai_moderation.flood_protection_enabled),
          mass_invite_protection = COALESCE(${mass_invite_protection}, group_ai_moderation.mass_invite_protection)
      `;
    }

    return res.status(200).json({ success: true });
  } catch (err: any) {
    console.error("Group update error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
}
