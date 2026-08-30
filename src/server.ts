import http from "http";
import { bot, currentContextStore } from "./bot.js";
import { initDB } from "./db/index.js";
import { BOT_TOKEN, OWNER_ID } from "./config.js";
import { startWrapCronScheduler } from "./handlers/wrap.js";

const PORT = Number(process.env.PORT) || 7860;
const MODE = process.env.BOT_MODE || "polling"; // "polling" or "webhook"
const KEEP_ALIVE_URL = process.env.RENDER_EXTERNAL_URL || process.env.SPACE_HOST || process.env.APP_URL;

async function startServer() {
  console.log("=========================================");
  console.log("🚀 STARTING PAW PAW BOT SERVER (RENDER/CLOUD)");
  console.log(`📌 Port: ${PORT} | Mode: ${MODE}`);
  console.log("=========================================\n");

  // 1. Initialize Database
  console.log("1. Connecting to Database...");
  try {
    await initDB();
    console.log("✅ Database initialized successfully.");
  } catch (dbErr: any) {
    console.error("⚠️ Database connection warning:", dbErr.message);
  }

  // 2. HTTP Server for Health Checks & Web Service Port Binding
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    
    // Set CORS headers
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Telegram-Bot-Api-Secret-Token");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    // Health check endpoints (used by Render & Uptime monitors)
    if (url.pathname === "/" || url.pathname === "/health" || url.pathname === "/ping") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        status: "ok",
        bot: "Paw Paw Bot 😺 🐾",
        mode: MODE,
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString()
      }, null, 2));
      return;
    }

    // Webhook receiver endpoint (if running in webhook mode)
    if (url.pathname === "/api/webhook" && req.method === "POST") {
      let body = "";
      req.on("data", (chunk) => { body += chunk; });
      req.on("end", async () => {
        try {
          const update = JSON.parse(body);
          await bot.handleUpdate(update);
          res.writeHead(200, { "Content-Type": "text/plain" });
          res.end("OK");
        } catch (err: any) {
          console.error("Webhook processing error:", err.message);
          res.writeHead(200, { "Content-Type": "text/plain" });
          res.end("OK");
        }
      });
      return;
    }

    // 404 for other routes
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not Found" }));
  });

  server.listen(PORT, () => {
    console.log(`✅ HTTP Health Server listening on port ${PORT}`);
  });

  // 3. Start Bot in Polling Mode or Webhook Mode
  if (MODE === "polling") {
    console.log("\n2. Resetting webhook and starting Telegram Polling...");
    try {
      // Remove any webhook to allow polling without 409 Conflict
      await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/deleteWebhook`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ drop_pending_updates: false }),
      });
      console.log("✅ Webhook cleared for Polling mode.");
    } catch (e: any) {
      console.warn("⚠️ Failed to delete webhook:", e.message);
    }

    startWrapCronScheduler(bot);

    bot.start({
      onStart: (info) => {
        console.log(`\n🎉 🐱 @${info.username} is RUNNING 24/7 on Render/Cloud! 🐾`);
      },
      allowed_updates: ["message", "callback_query", "chat_member", "my_chat_member", "inline_query"]
    });
  } else {
    console.log(`\n2. Running in Webhook mode. Set Telegram Webhook to: ${KEEP_ALIVE_URL}/api/webhook`);
  }

  // 4. Built-in Keep-Alive Ping (prevents Render free tier from sleeping)
  if (KEEP_ALIVE_URL) {
    console.log(`\n3. Keep-Alive ping active for: ${KEEP_ALIVE_URL}`);
    setInterval(async () => {
      try {
        await fetch(`${KEEP_ALIVE_URL}/health`);
        console.log(`[KEEP-ALIVE] Ping sent at ${new Date().toLocaleTimeString()}`);
      } catch (err: any) {
        console.warn(`[KEEP-ALIVE] Ping failed:`, err.message);
      }
    }, 10 * 60 * 1000); // Ping every 10 minutes (Render sleeps after 15 mins)
  }
}

startServer().catch((err) => {
  console.error("❌ Fatal startup error:", err);
  process.exit(1);
});
