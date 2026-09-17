import { Bot } from "grammy";
import { sql, getAllReadDbs } from "../db/index.js";
import { generateGptResponse } from "./fun-ai.js";
import { getChatHistoryAsync } from "./chat-history.js";
import { aiProviders } from "../handlers/chatbot.js";
import { callAIPrioritized } from "./ai-client.js";

const PROACTIVE_INTERVAL_HOURS = 12;

export async function runProactiveChecks(bot: Bot) {
  try {
    const db = getAllReadDbs()[0];
    if (!db) return;

    // 1. Find groups where chatbot is enabled, and no proactive message was sent in the last 12 hours
    const candidateGroups = await db`
      SELECT gs.chat_id, gs.lang
      FROM group_settings gs
      WHERE gs.chatbot_enabled = TRUE
        AND (gs.last_proactive_at IS NULL OR gs.last_proactive_at < NOW() - INTERVAL '12 hours')
    `;

    for (const group of candidateGroups) {
      const chatId = Number(group.chat_id);
      
      // 2. Check if the chat itself has been dead for 12 hours
      const [lastMsg] = await db`
        SELECT created_at 
        FROM chat_messages 
        WHERE group_id = ${chatId} 
        ORDER BY created_at DESC 
        LIMIT 1
      `;

      if (lastMsg) {
        const lastMsgTime = new Date(lastMsg.created_at).getTime();
        const hoursSinceLastMsg = (Date.now() - lastMsgTime) / (1000 * 60 * 60);

        if (hoursSinceLastMsg > 12) {
          console.log(`[Proactive] Triggering for dead chat: ${chatId}`);
          
          const history = await getChatHistoryAsync(chatId, 10);
          const historyText = history.map(m => `${m.name}: ${m.text}`).join("\n");

          const prompt = `The group chat has been completely dead for over 12 hours.
Recent context:\n${historyText}

Drop a very short (1-2 lines), funny, savage, or engaging conversation starter to wake everyone up.
Keep it casual. Use pure Hinglish. DO NOT say "hello everyone". Say something like "bhai sab zinda ho ya nikal liye?" or comment on how dead the chat is.`;

          const messages = [
            { role: "system", content: "You are a savage Telegram AI assistant." },
            { role: "user", content: prompt }
          ];

          const replyText = await callAIPrioritized(
            aiProviders[0],
            aiProviders.slice(1),
            messages,
            { temperature: 0.9, maxTokens: 100 },
            "Proactive",
            15000
          );

          if (replyText) {
            await bot.api.sendMessage(chatId, replyText, { parse_mode: "HTML" });
            await db`UPDATE group_settings SET last_proactive_at = NOW() WHERE chat_id = ${chatId}`;
          }
        } else if (hoursSinceLastMsg < 1) {
          // 3. Chat is active. Let's check for heated arguments (Tension Monitoring)
          const recentHistory = await getChatHistoryAsync(chatId, 15);
          const historyText = recentHistory.map(m => `${m.name}: ${m.text}`).join("\n");
          
          // Fast keyword heuristic to avoid calling LLM if chat is just normal
          const tensionKeywords = /pagal|chutiya|gali|marunga|aukat|baap|gandu|nalla|bhosdi|behes|ladai|shut up|stfu|fuck|shit|hate/i;
          if (tensionKeywords.test(historyText)) {
            console.log(`[Proactive] Tension detected in chat: ${chatId}, running AI analysis...`);
            
            const tensionPrompt = `Analyze this recent group chat:\n${historyText}\n\nAre the members in a heated argument or getting overly toxic/angry with each other? If YES, write a funny, sarcastic 1-2 line message to defuse the tension and mock them for fighting. If NO (just friendly banter), output exactly "NO_ACTION".`;
            
            const messages = [
              { role: "system", content: "You are a savage, witty AI moderator. Pure Hinglish." },
              { role: "user", content: tensionPrompt }
            ];
            
            const replyText = await callAIPrioritized(
              aiProviders[0],
              aiProviders.slice(1),
              messages,
              { temperature: 0.8, maxTokens: 120 },
              "TensionMonitor",
              15000
            );

            if (replyText && !replyText.includes("NO_ACTION") && replyText.trim().length > 5) {
              console.log(`[Proactive] Intervening in argument in chat: ${chatId}`);
              await bot.api.sendMessage(chatId, `🚨 <b>Vibe Check Failed</b> 🚨\n\n${replyText}`, { parse_mode: "HTML" });
              await db`UPDATE group_settings SET last_proactive_at = NOW() WHERE chat_id = ${chatId}`;
            }
          }
        }
      }
    }
  } catch (err) {
    console.error("[Proactive] Error running proactive checks:", err);
  }
}
