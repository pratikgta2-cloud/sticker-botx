import { BOT_TOKEN } from "../src/config.js";

async function setPrimaryWebhook() {
  const primaryDomain = "https://sticker-bot-coral.vercel.app";
  const webhookUrl = `${primaryDomain}/api/webhook`;
  const secretToken = BOT_TOKEN.replace(":", "_");

  console.log("Setting Telegram Webhook to primary domain:", webhookUrl);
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
  console.log("Set Webhook Response:", await setRes.json());

  console.log("\nVerifying Webhook Info from Telegram:");
  const infoRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getWebhookInfo`);
  const info = await infoRes.json() as any;
  console.log("Webhook Info:", info.result);

  console.log("\nVerifying Endpoint HTTP Status:");
  const epRes = await fetch(webhookUrl);
  console.log(`Endpoint returned: ${epRes.status} ${epRes.statusText}`);
}

setPrimaryWebhook();
