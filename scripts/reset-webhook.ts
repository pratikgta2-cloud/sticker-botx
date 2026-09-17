import { BOT_TOKEN } from "../src/config.js";

async function resetWebhook() {
  const webhookUrl = "https://sticker-bot-coral.vercel.app/api/webhook";
  const secretToken = BOT_TOKEN.replace(":", "_");

  console.log("Step 1: Deleting old webhook (flushes all pending updates)...");
  const delRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/deleteWebhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ drop_pending_updates: true }),
  });
  console.log("Delete result:", await delRes.json());

  console.log("\nStep 2: Re-setting webhook to:", webhookUrl);
  const setRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setWebhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: webhookUrl,
      allowed_updates: ["message", "callback_query", "chat_member", "my_chat_member", "inline_query"],
      secret_token: secretToken,
      max_connections: 40,
    }),
  });
  console.log("Set result:", await setRes.json());

  console.log("\nStep 3: Verifying webhook...");
  const infoRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getWebhookInfo`);
  const info = await infoRes.json() as any;
  console.log("Webhook URL:", info.result?.url);
  console.log("Pending updates:", info.result?.pending_update_count);
  console.log("Last error:", info.result?.last_error_message || "None");
  console.log("Allowed updates:", info.result?.allowed_updates);
  console.log("\n✅ Webhook reset complete!");
}

resetWebhook().then(() => process.exit(0)).catch((e) => {
  console.error(e);
  process.exit(1);
});
