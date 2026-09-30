const fs = require("fs");

async function check() {
  const envContent = fs.readFileSync(".env", "utf-8");
  const line = envContent.split("\n").find((l) => l.startsWith("BOT_TOKEN="));
  const botToken = line.split("=")[1].replace(/['"\r]/g, "").trim();

  const primaryDomain = "https://sticker-bot-rose.vercel.app";
  const webhookUrl = `${primaryDomain}/api/webhook`;
  const secretToken = botToken.replace(":", "_");

  // Set to clean primary domain
  const setRes = await fetch(`https://api.telegram.org/bot${botToken}/setWebhook`, {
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

  // Check Telegram Webhook Info
  const res = await fetch(`https://api.telegram.org/bot${botToken}/getWebhookInfo`);
  const data = await res.json();
  console.log("Current Telegram Webhook Info:", data.result);

  // Ping endpoint
  const testRes = await fetch(webhookUrl);
  console.log("Ping webhook status:", testRes.status, testRes.statusText);
}

check().catch(console.error);
