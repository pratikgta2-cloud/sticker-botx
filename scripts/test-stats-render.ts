import "dotenv/config";
import fs from "fs";
import { generateGroupStatsImage, GroupStatsPayload } from "../src/services/stats-canvas.js";

async function main() {
  console.log("Rendering sample group stats image...");

  const minDate = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
  const maxDate = new Date();

  const payload: GroupStatsPayload = {
    groupTitle: "🌟 DSL OFFICIAL CHAT 🌟",
    totalMessages: 4211,
    activeChatters: 80,
    minDate,
    maxDate,
    peakHourFormatted: "10:00 PM – 11:00 PM",
    sender: {
      name: "𝐏𝐀𝐑𝐕𝐄𝐒𝐇",
      messageCount: 418,
      percent: 9.9,
      rank: 1,
    },
    topChatters: [
      { name: "ᴀʟᴏᴋ", count: 418, percent: 9.9 },
      { name: "insane.", count: 388, percent: 9.2 },
      { name: "Barish", count: 309, percent: 7.3 },
      { name: "𝗣𝗔𝗥𝗩𝗘𝗦𝗛", count: 273, percent: 6.5 },
      { name: "𝐑𝐀𝐉 𝐌𝐀𝐍𝐃𝐀𝐋", count: 191, percent: 4.5 },
    ],
    distribution: {
      textCount: 4185,
      mediaCount: 26,
      nightPercent: 28,
      dayPercent: 44,
      eveningPercent: 28,
    },
    generatedAt: new Date(),
  };

  const buf = await generateGroupStatsImage(payload);
  fs.writeFileSync("stats_preview.png", buf);
  console.log(`✅ Rendered stats image: stats_preview.png (${buf.length} bytes)`);
  process.exit(0);
}

main().catch(err => {
  console.error("Test failed:", err);
  process.exit(1);
});
