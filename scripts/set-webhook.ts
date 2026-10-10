import dotenv from "dotenv";
dotenv.config();

const BOT_TOKEN = process.env.BOT_TOKEN!;
const WEBHOOK_URL = process.env.WEBHOOK_URL || "https://getvoroa.com/docs/api/webhook";
const secret = BOT_TOKEN.replace(":", "_");

async function main() {
  const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setWebhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: WEBHOOK_URL,
      secret_token: secret,
      allowed_updates: ["message", "callback_query", "inline_query", "chosen_inline_result", "my_chat_member"],
      max_connections: 100,
      drop_pending_updates: false,
    }),
  });
  const data = await res.json();
  console.log("setWebhook:", JSON.stringify(data, null, 2));

  const info = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getWebhookInfo`);
  const infoData = await info.json();
  console.log("getWebhookInfo:", JSON.stringify(infoData, null, 2));

  // Quick health check on webhook endpoint
  const health = await fetch(WEBHOOK_URL);
  const healthData = await health.json();
  console.log("Health check:", JSON.stringify(healthData, null, 2));
}

main().catch(console.error);
