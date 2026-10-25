import dotenv from "dotenv";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, "..", "..", ".env.production") });
dotenv.config({ path: join(__dirname, "..", "..", ".env.local") });

const BOT_TOKEN = process.env.BOT_TOKEN!;
import { OWNER_IDS } from "../config.js";

const UPDATE_SUMMARY = `🌟 <b>STICKER BOT MAJOR SYSTEM UPDATE RELEASE</b> 🚀
━━━━━━━━━━━━━━━━━━━━━
✨ <b>1. 20 Premium Chat Modes (Live):</b>
• <code>/chatmode list</code> — 20 unique personalities (Cat 🐱, Chaos 🌀, Savage 😈, Cinematic 🎬, Detective 🕵, Mafia 👑, NPC 🤖, Gamer 🎮, Genius 🧠, Rizz 💘, Wizard 🧙, Sci-Fi 🚀, Grandma 👵, Debate 🥊, Villain 🎭, Sports 📺, News 📰, Dark Humor 💀, Random 🎲, Alien 👽).
• Commands: <code>/chatmode set &lt;id&gt;</code>, <code>/chatmode vote &lt;id&gt;</code>, <code>/chatmode custom &lt;prompt&gt;</code>, <code>/chatmode automatic</code>.

⚡ <b>2. Ultra-Fast Hinglish Engine:</b>
• Primary AI: <b>Groq Llama 3.3 70B Versatile</b> & <b>Gemini 2.0 Flash</b> (&lt; 0.5s response, fluent Hinglish).
• Native Role-Based Multi-Turn Context format so AI never forgets recent conversation thread.

🧠 <b>3. AI Memory System & Group Learning Mode:</b>
• User Commands: <code>/remember</code>, <code>/forget</code>, <code>/memories</code>, <code>/clear_memory</code>.
• Admin Command: <code>/groupmemory</code> to inspect learned group knowledge.
• Fast 15-msg background learning (topics, jokes, slang, FAQs, projects).
• <b>Game Filter:</b> UNO, Werewolf, Mafia & Game Bots chatter filtered out from memory!

🖼️ <b>4. Instant Vision AI for Photos & Stickers:</b>
• Instant photo & sticker context analysis (direct & replied) using Pixtral, Gemini Vision & Groq Vision.

🔄 <b>5. Seamless Fallback Continuation Context:</b>
• Fallback models receive exact prior turn context and seamlessly continue where previous model left off.

👑 <b>6. Owner Update:</b>
• Owner set to @botxdsx (ID: <code>7482066292</code>) with full admin privileges and AI protection rules!

🚀 Live & Deployed on Vercel Production!`;

async function send() {
  const token = BOT_TOKEN?.replace(/["']/g, "").trim();
  if (!token) {
    console.error("BOT_TOKEN is missing!");
    return;
  }
  const url = `https://api.telegram.org/bot${token}/sendMessage`;

  for (const ownerId of OWNER_IDS) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: ownerId,
          text: UPDATE_SUMMARY,
          parse_mode: "HTML"
        })
      });
      const data = await res.json();
      console.log(`Telegram Owner Notification Result (${ownerId}):`, data);
    } catch (err) {
      console.error(`Error sending owner update message to ${ownerId}:`, err);
    }
  }
}

send();
