import http from "http";
import fs from "fs";
import path from "path";
import { bot, currentContextStore } from "./bot.js";
import { initDB } from "./db/index.js";
import { BOT_TOKEN, OWNER_ID } from "./config.js";
import { callAIRace, PROVIDERS } from "./services/ai-client.js";
import { runProactiveChecks } from "./services/proactive.js";
import adminHandler from "../api/admin.js";

const PORT = Number(process.env.PORT) || 7860;
const MODE = process.env.BOT_MODE || "polling"; // "polling" or "webhook"
const KEEP_ALIVE_URL = process.env.RENDER_EXTERNAL_URL || process.env.SPACE_HOST || process.env.APP_URL;

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

const PUBLIC_DIR = path.resolve(process.cwd(), "public");

function serveStaticFile(filePath: string, res: http.ServerResponse): boolean {
  try {
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || "application/octet-stream";
      res.writeHead(200, {
        "Content-Type": contentType,
        "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=86400",
      });
      fs.createReadStream(filePath).pipe(res);
      return true;
    }
  } catch {}
  return false;
}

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

  try {
    await bot.init();
    console.log(`✅ Bot initialized: @${bot.botInfo?.username}`);
  } catch (err) {
    console.error("⚠️ Bot init warning:", err);
  }

  // 2. HTTP Server for Website, Live Chat Feed, Web APIs & Health Checks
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
    if (url.pathname === "/health" || url.pathname === "/ping") {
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

    // Interactive Web Chat API for the Website Live Playground
    if (url.pathname === "/api/chat" && req.method === "POST") {
      let body = "";
      req.on("data", (chunk) => { body += chunk; });
      req.on("end", async () => {
        try {
          const data = JSON.parse(body || "{}");
          const userMsg = (data.message || "").trim();
          if (!userMsg) {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ ok: false, error: "Message is required" }));
            return;
          }
          const mode = data.mode || "savage";
          const systemInstruction = `You are Paw Paw (also known as Kitten), a sassy, witty, feisty, and emotionally intelligent female AI companion texting on Telegram.
Personality:
- Natural Gen-Z Hinglish (1-3 short lines max, 15-40 words). Punchy, hilarious, and authentic.
- STRICT FEMALE HINDI GRAMMAR: Always 'bol rahi hoon', 'dekh lungi', 'mujhe pata hai'. Never male verbs.
- Mode Vibe: ${mode === "kaleshi" ? "Full Kaleshi & Savage Banter — lethal roasts, desi burns, sharp humor" : (mode === "chill" ? "Chill, cozy, empathetic, and sweet companion" : "Sharp, playful, witty, and observant")}.
- Zero robotic pleasantries ("Sure!", "As an AI..."). Drop straight into the banter!`;

          const chatProviders = [
            PROVIDERS.groq("llama-3.3-70b-versatile"),
            PROVIDERS.groq("openai/gpt-oss-20b"),
            PROVIDERS.mistral("open-mistral-nemo"),
            PROVIDERS.gemini("gemini-2.5-flash"),
          ];

          const reply = await callAIRace(
            chatProviders,
            [
              { role: "system", content: systemInstruction },
              { role: "user", content: userMsg },
            ],
            { temperature: 0.85, maxTokens: 250 },
            "WebPlayground"
          );

          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: true, reply: reply.trim() }));
        } catch (e: any) {
          res.writeHead(500, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: e.message || "Failed to generate AI response" }));
        }
      });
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

    // Admin & Live Chat API endpoints (Works seamlessly on Render & local dev)
    if (url.pathname.startsWith("/api/admin")) {
      let bodyStr = "";
      req.on("data", (chunk) => { bodyStr += chunk; });
      req.on("end", async () => {
        try {
          let parsedBody = {};
          if (bodyStr) {
            try { parsedBody = JSON.parse(bodyStr); } catch { parsedBody = {}; }
          }
          const queryObj: Record<string, string> = {};
          url.searchParams.forEach((val, key) => { queryObj[key] = val; });

          const vReq: any = {
            url: req.url,
            method: req.method,
            headers: req.headers,
            query: queryObj,
            body: parsedBody
          };

          const vRes: any = {
            statusCode: 200,
            status(code: number) {
              this.statusCode = code;
              return this;
            },
            json(data: any) {
              res.writeHead(this.statusCode, { "Content-Type": "application/json" });
              res.end(JSON.stringify(data));
              return this;
            },
            send(data: any) {
              res.writeHead(this.statusCode);
              res.end(data);
              return this;
            },
            setHeader(name: string, value: any) {
              res.setHeader(name, value);
              return this;
            }
          };

          await adminHandler(vReq, vRes);
        } catch (adminErr: any) {
          console.error("Admin API routing error:", adminErr);
          if (!res.headersSent) {
            res.writeHead(500, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: adminErr.message || "Internal Server Error" }));
          }
        }
      });
      return;
    }

    // Serve HTML Pages
    if (url.pathname === "/" || url.pathname === "/index.html") {
      if (serveStaticFile(path.join(PUBLIC_DIR, "index.html"), res)) return;
    }
    if (url.pathname === "/live-chat" || url.pathname === "/live-chat.html") {
      if (serveStaticFile(path.join(PUBLIC_DIR, "live-chat.html"), res)) return;
    }
    if (url.pathname === "/admin" || url.pathname === "/admin.html") {
      if (serveStaticFile(path.join(PUBLIC_DIR, "admin.html"), res)) return;
    }

    // Serve Static Assets from public directory (images, fonts, scripts)
    const sanitizedPath = path.normalize(url.pathname).replace(/^(\.\.[/\\])+/, "");
    const candidatePath = path.join(PUBLIC_DIR, sanitizedPath);
    if (serveStaticFile(candidatePath, res)) return;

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
        
        // Run proactive AI checks every 10 minutes
        runProactiveChecks(bot).catch(console.error);
        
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
