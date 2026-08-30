import { VercelRequest, VercelResponse } from "@vercel/node";
import { bot } from "../../src/bot.js";
import { initDB } from "../../src/db/index.js";
import { sendAutoWrapToAllGroups } from "../../src/handlers/wrap.js";

export default async function autoWrapHandler(req: VercelRequest, res: VercelResponse) {
  try {
    await initDB();
    const period = (req.query.period as string) || "daily";

    console.log(`[VERCEL-CRON] Triggering automated 11:59 PM IST ${period} wrap...`);
    await sendAutoWrapToAllGroups(bot, period as "daily" | "weekly");

    // On Sundays, also trigger weekly wrap
    const nowIST = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
    if (nowIST.getDay() === 0 && period === "daily") {
      await sendAutoWrapToAllGroups(bot, "weekly");
    }

    return res.status(200).json({ success: true, message: `Auto wrap executed for period ${period}` });
  } catch (err: any) {
    console.error("[VERCEL-CRON-WRAP-ERR]:", err?.message || err);
    return res.status(500).json({ success: false, error: err?.message || err });
  }
}
