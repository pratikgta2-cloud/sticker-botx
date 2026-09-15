import { Bot } from "grammy";
import dotenv from "dotenv";
import { readFileSync } from "fs";

// Load env
dotenv.config();
if (!process.env.BOT_TOKEN) {
  dotenv.config({ path: "ALL_ENV_VARS_BACKUP.env" });
}

const token = process.env.BOT_TOKEN;
if (!token) {
  console.error("BOT_TOKEN is missing!");
  process.exit(1);
}

const bot = new Bot(token);
const OWNER_ID = 8247812602;

const broadcastText = `🎉 <b>MEME MAKER STUDIO 2.0 IS LIVE!</b> 🎭✨
━━━━━━━━━━━━━━━━━━━━━
Create next-level memes & stickers directly with live interactive button controls! 🔥

✨ <b>Highlights:</b>
• 🎛️ <b>Live Studio Buttons:</b> In-chat real-time visual controls
• 📐 <b>5 Dynamic Layouts:</b> Header Box, Subtitle, Speech Bubble, Tweet Card
• 🎨 <b>21 FX Filters & 13 Styles:</b> Glitch, Neon, Matrix, Cyberpunk, etc.
• 🌈 <b>24 Vibrant Colors & 🔤 36 Pro Fonts:</b> Multi-page selectors
• 🎲 <b>AI Captions & ➕ 1-Click Pack Kang</b>

━━━━━━━━━━━━━━━━━━━━━
📌 <b>How to Use:</b>
Reply to any photo or sticker with:
👉 <code>/mmfs Your Text Here</code> — <i>(Interactive Studio)</i>
👉 <code>/mmf Top | Bottom</code> — <i>(Instant Meme)</i>

Try it out now! 🐱🐾`;

async function main() {
  console.log(`Sending preview message to owner: ${OWNER_ID}...`);
  try {
    const res = await bot.api.sendMessage(OWNER_ID, broadcastText, {
      parse_mode: "HTML",
    });
    console.log(`✅ Message sent successfully! Message ID: ${res.message_id}`);
  } catch (err: any) {
    console.error("❌ Failed to send message:", err.message);
  }
}

main();
