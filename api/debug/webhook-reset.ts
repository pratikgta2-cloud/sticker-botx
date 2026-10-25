import { VercelRequest, VercelResponse } from "@vercel/node";
import { BOT_TOKEN, OWNER_ID } from "../../src/config.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const action = req.query.action as string;

  if (action === "reset") {
    const webhookUrl = "https://sticker-bot-coral.vercel.app/api/webhook";

    // Step 1: Delete webhook + drop all pending updates
    const delRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/deleteWebhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ drop_pending_updates: true }),
    });
    const delData = await delRes.json();

    // Step 2: Re-set webhook fresh (NO secret_token to avoid mismatch issues)
    const setRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setWebhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: webhookUrl,
        allowed_updates: ["message", "callback_query", "chat_member", "my_chat_member", "inline_query"],
        max_connections: 40,
      }),
    });
    const setData = await setRes.json();

    // Step 3: Verify
    const infoRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getWebhookInfo`);
    const infoData = await infoRes.json() as any;

    return res.status(200).json({
      action: "reset",
      delete: delData,
      set: setData,
      verify: {
        url: infoData.result?.url,
        pending_update_count: infoData.result?.pending_update_count,
        last_error: infoData.result?.last_error_message || null,
        allowed_updates: infoData.result?.allowed_updates,
      },
    });
  }

  if (action === "test-send") {
    const sendRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: OWNER_ID,
        text: "🐾 <b>Paw Paw Bot Diagnostic Ping!</b>\nTelegram API send test is working! 🚀",
        parse_mode: "HTML",
      }),
    });
    const sendData = await sendRes.json();
    return res.status(200).json({ action: "test-send", result: sendData });
  }

  // Default: just show webhook info and bot identity
  const meRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getMe`);
  const meData = await meRes.json();

  const infoRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getWebhookInfo`);
  const infoData = await infoRes.json() as any;

  return res.status(200).json({
    status: "ok",
    bot_token_present: !!BOT_TOKEN,
    me: meData,
    webhook: infoData.result || infoData,
  });
}
