import { Bot } from "grammy";
import { sql, initDB } from "../src/db/index.js";
import { BOT_TOKEN } from "../src/config.js";

const messageText = `⚡ *BOT v2.0 UPGRADE ALERT* ⚡
Huge thanks to all *53 Groups* for having our bot in your GCs! 🚀
Bot is now upgraded to *Version 2.0* loaded with:
• *Hi-Tech Group Database + Vehicle No.* 🗄️🚗
• *Special Access Engine* ⚙️
• *AI Trained* 🧠📊
  _(Bot AI ne 2.7 Lakh+ messages se patterns learn & adapt kiye hain — Implementing soon after reviewing & filtering!)_
*(Those who know this faaaah... 💀🔥)*
Enjoy the new features! 🥂`;

async function run() {
  console.log("Initializing DB and Bot...");
  await initDB();
  const bot = new Bot(BOT_TOKEN);

  const groupRows = await sql`
    SELECT DISTINCT all_chats.chat_id, COALESCE(gm.title, 'Group Chat') as title
    FROM (
      SELECT chat_id FROM group_metadata WHERE chat_id < 0
      UNION
      SELECT chat_id FROM user_chats WHERE chat_id < 0
      UNION
      SELECT chat_id FROM command_logs WHERE chat_id < 0
      UNION
      SELECT chat_id FROM generations WHERE chat_id < 0
      UNION
      SELECT group_id as chat_id FROM chat_messages WHERE group_id < 0
    ) AS all_chats
    LEFT JOIN group_metadata gm ON all_chats.chat_id = gm.chat_id
  `;

  const userRows = await sql`
    SELECT telegram_id, first_name, username FROM users WHERE is_active = true AND telegram_id > 0
  `;

  const groupTargets = groupRows.map(g => ({
    telegram_id: g.chat_id.toString(),
    first_name: g.title,
    username: null,
    isGroup: true
  }));

  const userTargets = userRows.map(u => ({
    telegram_id: u.telegram_id.toString(),
    first_name: u.first_name,
    username: u.username,
    isGroup: false
  }));

  const allTargets = [...groupTargets, ...userTargets];

  console.log(`Found ${groupTargets.length} groups and ${userTargets.length} users. Total: ${allTargets.length}`);

  const broadcastId = `bc_v2_${Date.now()}`;
  let successCount = 0;
  let failCount = 0;
  let blockedCount = 0;
  const deliveredGroups: { id: string; title: string }[] = [];

  for (let i = 0; i < allTargets.length; i++) {
    const t = allTargets[i];
    const targetId = Number(t.telegram_id);
    let sent = false;
    let lastError = "";

    try {
      await bot.api.sendMessage(targetId, messageText, { parse_mode: "Markdown" });
      sent = true;
    } catch (e1: any) {
      lastError = e1.message || String(e1);
      try {
        await bot.api.sendMessage(targetId, messageText);
        sent = true;
      } catch (e2: any) {
        lastError = e2.message || String(e2);
      }
    }

    if (sent) {
      successCount++;
      if (t.isGroup) {
        deliveredGroups.push({ id: t.telegram_id, title: t.first_name || "Group Chat" });
      }
      sql`
        INSERT INTO broadcast_logs (broadcast_id, telegram_id, first_name, username, status, error_reason)
        VALUES (${broadcastId}, ${targetId}, ${t.first_name}, ${t.username}, 'delivered', null)
      `.catch(() => {});
      console.log(`[${i + 1}/${allTargets.length}] Sent to ${t.isGroup ? 'Group' : 'User'} (${t.telegram_id}) - ${t.first_name}`);
    } else {
      const errorMsg = lastError || "Unknown error";
      if (errorMsg.includes("bot was blocked") || errorMsg.includes("user is deactivated") || errorMsg.includes("chat not found") || errorMsg.includes("bot was kicked")) {
        blockedCount++;
        sql`
          INSERT INTO broadcast_logs (broadcast_id, telegram_id, first_name, username, status, error_reason)
          VALUES (${broadcastId}, ${targetId}, ${t.first_name}, ${t.username}, 'blocked', ${errorMsg.substring(0, 200)})
        `.catch(() => {});
        if (!t.isGroup) {
          sql`UPDATE users SET is_active = false WHERE telegram_id = ${t.telegram_id}`.catch(() => {});
        }
      } else {
        failCount++;
        sql`
          INSERT INTO broadcast_logs (broadcast_id, telegram_id, first_name, username, status, error_reason)
          VALUES (${broadcastId}, ${targetId}, ${t.first_name}, ${t.username}, 'failed', ${errorMsg.substring(0, 200)})
        `.catch(() => {});
      }
      console.warn(`[${i + 1}/${allTargets.length}] Failed to send to ${t.isGroup ? 'Group' : 'User'} (${t.telegram_id}): ${errorMsg}`);

      if (errorMsg.includes("FLOOD_WAIT") || errorMsg.includes("Too Many Requests")) {
        const match = errorMsg.match(/retry after (\d+)/i) || errorMsg.match(/(\d+)\s*seconds/i);
        const waitSecs = match ? parseInt(match[1], 10) : 5;
        console.warn(`FloodWait hit. Sleeping for ${waitSecs + 1}s...`);
        await new Promise(r => setTimeout(r, (waitSecs + 1) * 1000));
      }
    }

    // Small delay between sends to respect Telegram rate limits
    await new Promise(r => setTimeout(r, 60));
  }

  console.log("\n================ BROADCAST SUMMARY ================");
  console.log(`Broadcast ID: ${broadcastId}`);
  console.log(`Total Targets: ${allTargets.length}`);
  console.log(`Successfully Sent: ${successCount}`);
  console.log(`Blocked / Kicked / Deactivated: ${blockedCount}`);
  console.log(`Failed: ${failCount}`);
  console.log(`Groups Delivered (${deliveredGroups.length}):`);
  deliveredGroups.forEach(g => console.log(` - ${g.title} (${g.id})`));
  console.log("===================================================");

  process.exit(0);
}

run().catch(err => {
  console.error("Fatal error during broadcast:", err);
  process.exit(1);
});
