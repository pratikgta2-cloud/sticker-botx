import { BOT_TOKEN, OWNER_IDS } from "../src/config.js";

const promoMessageHtml = `✨ <b>Paw Paw Bot</b> • @PawPawKitten_bot 🐾
━━━━━━━━━━━━━━━━━━━━━━━━━━
<i>Level up your group chat with Telegram's smartest AI companion!</i>

🌟 <b>Key Highlights:</b>
• 🤖 <b>AI Chatbot:</b> <i>20+ real personas, natural chat & group memory</i>
• 🎨 <b>Sticker Studio:</b> <i>Sticker stealer (<code>/kang</code>) & text stickers (<code>/txt</code>)</i>
• 🖼 <b>AI Studio:</b> <i>Flux HD images (<code>/gen</code>), face swap & 4X upscale</i>
• ⚖️ <b>Drama & Fun:</b> <i>Kalesh Judge (<code>/judge</code>), savage roasts (<code>/roast</code>) & fake chats</i>
• 💑 <b>Couples:</b> <i>Daily Group Couple (<code>/couple</code>) & ship compatibility</i>
• 📥 <b>Media Hub:</b> <i>Insta Reels & YouTube Shorts downloader (<code>/reel</code>)</i>
• 🛡️ <b>Group Tools:</b> <i>Smart tag-all (<code>/tagall</code>), AFK alerts & Quotly cards</i>

━━━━━━━━━━━━━━━━━━━━━━━━━━
⚡️ <b>100% Free</b> • <b>Lag-Free</b> • <b>24/7 Online</b>
👑 <b>Owner:</b> @Pratik6252

👉 <b>Add to Group:</b> <a href="https://t.me/PawPawKitten_bot?startgroup=true">@PawPawKitten_bot</a>`;

async function sendToOwner() {
  console.log("Sending promo message with Owner details to owner(s):", OWNER_IDS);

  for (const ownerId of OWNER_IDS) {
    try {
      const response = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: ownerId,
          text: promoMessageHtml,
          parse_mode: "HTML",
          disable_web_page_preview: true,
          reply_markup: {
            inline_keyboard: [
              [
                {
                  text: "➕ Add Paw Paw Bot 🐾",
                  url: "https://t.me/PawPawKitten_bot?startgroup=true",
                },
                {
                  text: "👑 Owner",
                  url: "https://t.me/Pratik6252",
                },
              ],
            ],
          },
        }),
      });

      const result = await response.json();
      console.log(`Result for ${ownerId}:`, result);
    } catch (err: any) {
      console.error(`Failed to send to ${ownerId}:`, err.message);
    }
  }
}

sendToOwner()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
