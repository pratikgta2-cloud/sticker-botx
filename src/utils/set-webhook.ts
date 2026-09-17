import { BOT_TOKEN, OWNER_IDS } from "../config.js";
import { defaultCommands, ownerCommands } from "./commands-list.js";

async function run() {
  const url = process.argv[2];
  if (!url) {
    console.error("Error: Please provide your Vercel deployment URL.");
    console.error("Example: npm run set-webhook https://sticker-bot.vercel.app");
    process.exit(1);
  }

  const cleanUrl = url.trim().replace(/\/$/, "");
  const webhookUrl = `${cleanUrl}/api/webhook`;

  console.log(`Setting Telegram Webhook to: ${webhookUrl}...`);

  try {
    const secretToken = BOT_TOKEN.replace(":", "_");
    const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setWebhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ 
        url: webhookUrl,
        allowed_updates: ["message", "callback_query", "chat_member", "my_chat_member", "inline_query"],
        secret_token: secretToken
      }),
    });

    const data = (await res.json()) as any;
    if (data.ok) {
      console.log("✅ Webhook set successfully!");
      console.log(data);
    } else {
      console.error("❌ Failed to set webhook:", data.description);
    }

    console.log("Setting default command list for all users...");
    const cmdRes1 = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setMyCommands`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        commands: defaultCommands,
        scope: { type: "default" }
      }),
    });
    const cmdData1 = await cmdRes1.json() as any;
    console.log("Default commands status:", cmdData1.ok ? "SUCCESS" : `FAILED: ${cmdData1.description}`);

    console.log("Setting owner-specific admin command list for all owners...");
    for (const ownerId of OWNER_IDS) {
      const cmdRes2 = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setMyCommands`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          commands: ownerCommands,
          scope: { type: "chat", chat_id: ownerId }
        }),
      });
      const cmdData2 = await cmdRes2.json() as any;
      console.log(`Owner (${ownerId}) commands status:`, cmdData2.ok ? "SUCCESS" : `FAILED: ${cmdData2.description}`);
    }

    console.log("Setting bot description...");
    const descText =
      "🐱 Paw Paw Bot 🐾 — AI Meme, Sticker & Group Shield!\n\n" +
      "🎨 CREATIVE SUITE:\n" +
      "• /gen — AI Images & stickers (/gen1)\n" +
      "• /txt — Text stickers (75+ styles, 190+ fonts)\n" +
      "• /faceswap — Swap face into meme templates\n" +
      "• /gif — Animated WebM sticker loops\n" +
      "• /kang — Steal media to pack\n\n" +
      "📊 ANALYTICS & ADMIN:\n" +
      "• /wrap & /stats — Spotify Wrapped & mood chart\n" +
      "• Rose Bot Admin — Ban, Mute, Kick, Warn, Pin, Purge\n\n" +
      "💬 Live Support: /support\n" +
      "Press START to explore! 🐱⚡";

    const descRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setMyDescription`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description: descText }),
    });
    const descData = await descRes.json() as any;
    console.log("Description status:", descData.ok ? "SUCCESS" : `FAILED: ${descData.description}`);

    console.log("Setting bot bio (short description)...");
    const bioText = "Paw Paw Bot 🐱 — SOTA AI Meme & Sticker Engine, Group Wrapped Analytics, Rose Bot Administration & Next-Gen AI Shield! 🐾";
    const bioRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setMyShortDescription`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ short_description: bioText }),
    });
    const bioData = await bioRes.json() as any;
    console.log("Bio status:", bioData.ok ? "SUCCESS" : `FAILED: ${bioData.description}`);

  } catch (err) {
    console.error("Error setting webhook or commands:", err);
  }
}

run();
