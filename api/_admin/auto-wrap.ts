import { VercelRequest, VercelResponse } from "@vercel/node";
import { bot } from "../../src/bot.js";
import { initDB } from "../../src/db/index.js";
import { sendAutoWrapToAllGroups } from "../../src/handlers/wrap.js";

export default async function autoWrapHandler(_req: VercelRequest, res: VercelResponse) {
  console.log("[AUTO-WRAP] Auto-wrap endpoint triggered, but automatic wrap delivery is disabled.");
  return res.status(200).json({ success: true, message: "Auto-wrap has been disabled by user request." });
}
