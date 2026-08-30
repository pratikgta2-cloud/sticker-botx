import { sql, getGroupSettings } from "../db/index.js";
import { callAIRace, PROVIDERS } from "./ai-client.js";

export interface GroupBrainData {
  memberCount: number;
  topChatter: string;
  totalMessages: number;
  groupMemories: string[];
  userTraits: string[];
}

/**
 * Aggregates group culture, member insights, and activity statistics.
 */
export async function aggregateGroupData(chatId: number): Promise<GroupBrainData | null> {
  try {
    // 1. Fetch group memories (culture, slang, memes)
    const gMem = await sql`
      SELECT fact_text FROM group_memory
      WHERE chat_id = ${chatId} AND is_active = TRUE
      ORDER BY confidence DESC LIMIT 30
    `;
    const groupMemories = gMem.map((r: any) => r.fact_text);

    // 2. Aggregate active members count & stats from chat_messages (last 30 days)
    const stats = await sql`
      SELECT 
        COUNT(DISTINCT user_id) as member_count,
        COUNT(id) as total_messages
      FROM chat_messages
      WHERE chat_id = ${chatId} 
        AND created_at >= NOW() - INTERVAL '30 days'
        AND is_from_bot = FALSE
    `;
    const memberCount = Number(stats[0]?.member_count || 0);
    const totalMessages = Number(stats[0]?.total_messages || 0);

    // 3. Top chatter
    const top = await sql`
      SELECT first_name, username, COUNT(id) as count
      FROM chat_messages
      WHERE chat_id = ${chatId}
        AND created_at >= NOW() - INTERVAL '30 days'
        AND is_from_bot = FALSE
      GROUP BY user_id, first_name, username
      ORDER BY count DESC LIMIT 1
    `;
    const topChatter = top[0]?.first_name || (top[0]?.username ? `@${top[0].username}` : "Active Squad");

    // 4. Fetch top user traits for active members
    const topUsers = await sql`
      SELECT DISTINCT user_id FROM chat_messages
      WHERE chat_id = ${chatId} AND is_from_bot = FALSE
      LIMIT 20
    `;
    const userIds = topUsers.map((r: any) => r.user_id);
    if (userIds.length === 0) {
      return { memberCount, topChatter, totalMessages, groupMemories, userTraits: [] };
    }

    const userInsights = await sql`
      SELECT user_name, insight_text FROM user_insights
      WHERE chat_id = ${chatId} AND user_id = ANY(${userIds}) AND is_active = TRUE
      ORDER BY confidence DESC LIMIT 35
    `;

    const userTraits = userInsights.map((r: any) => `${r.user_name || "Member"}: ${r.insight_text}`);

    return {
      memberCount,
      topChatter,
      totalMessages,
      groupMemories,
      userTraits,
    };
  } catch (err) {
    console.error("[GroupBrain-Engine] Data aggregation error:", err);
    return null;
  }
}

/**
 * Generates the Group Brain Report using Groq LLaMA 3.3 70B (or Cerebras Gemma 2-stage pipeline).
 */
export async function generateGroupBrainReport(chatId: number): Promise<{ reportText: string; vibeScore: number } | null> {
  const data = await aggregateGroupData(chatId);
  if (!data || data.memberCount < 1) {
    return null;
  }

  const settings = await getGroupSettings(chatId);
  let digestText = "";
  
  // Large group: 2-stage pipeline (Stage 1 Cerebras Gemma condensation)
  if (data.memberCount > 40) {
    const stage1Prompt = `You are a data condenser. Below is raw learned data for multiple users in a Telegram group chat. Condense this into a SHORT bullet digest (max 250 words) capturing: dominant slang/phrases, common topics, overall tone patterns, notable recurring jokes/culture, and any standout personality trends. Do not analyze or conclude anything yet — just condense.

RAW GROUP DATA:
- Group Culture & Jokes: ${data.groupMemories.join("; ")}
- Member Insights: ${data.userTraits.join("; ")}`;

    try {
      digestText = await callAIRace(
        [PROVIDERS.cerebras(), PROVIDERS.mistral()],
        [{ role: "system", content: stage1Prompt }, { role: "user", content: "Condense this group data." }],
        { temperature: 0.2, maxTokens: 400 },
        "GroupBrain-Stage1"
      );
    } catch {
      digestText = `${data.groupMemories.join("; ")}\n${data.userTraits.join("; ")}`;
    }
  } else {
    digestText = `Known Culture: ${data.groupMemories.slice(0, 10).join("; ") || "Active friendly banter"}\nMember Traits: ${data.userTraits.slice(0, 20).join("; ") || "High energy chatters"}`;
  }

  const isEnglish = settings?.lang === "en";
  const verdictRule = isEnglish
    ? `💬 **Paw Paw's Verdict**: [1-2 line funny, warm, English closing remark in Paw Paw's female voice]

RULES:
1. Keep total output concise under 160 words.
2. Be funny, warm, and playful about the GROUP as a whole. Do NOT be mean or roast single individuals by name.
3. Language: Strictly English only. Do NOT use any Hindi or Hinglish words.`
    : `💬 **Paw Paw's Verdict**: [1-2 line funny, warm, Hinglish closing remark in Paw Paw's voice using female Hindi grammar: karungi/karti/rahi/bataungi style]

RULES:
1. Keep total output concise under 160 words.
2. Be funny, warm, and playful about the GROUP as a whole. Do NOT be mean or roast single individuals by name.
3. Enforce female Hindi grammar endings in Paw Paw's verdict (karungi, dungi, dekha, bataungi).`;

  const systemPrompt = `You are "Paw Paw AI", a witty female-persona Telegram bot (Srijana's best friend). Your job right now: analyze the personality of an ENTIRE GROUP CHAT based on aggregated learned data, and write a fun, punchy "Group Brain Report."

GROUP DATA DIGEST:
${digestText}

GROUP STATS:
- Total active members analyzed: ${data.memberCount}
- Most active member: ${data.topChatter}
- Total message volume: ${data.totalMessages} messages
- Known group culture/jokes: ${data.groupMemories.join("; ") || "High energy daily chatter"}

OUTPUT FORMAT (strict Markdown):
🧠 **PAW PAW GROUP BRAIN REPORT** 🧠
━━━━━━━━━━━━━━━━━━━━━
🎭 **Group Personality Type**: [One punchy label, e.g. "Chaotic Wholesome" / "Late Night Memers" / "Sarcastic Squad"]
⚡ **Group Vibe Score**: [0-100]/100

📌 **Key Group Traits**:
• [Trait 1]
• [Trait 2]
• [Trait 3]

✨ **Signature Group Habit**: [One sentence about what makes THIS group unique, referencing actual inside jokes/slang]

${verdictRule}`;

  const messages = [
    { role: "system", content: systemPrompt },
    { role: "user", content: "Generate the Group Brain Report for this group chat." },
  ];

  try {
    const reportText = await callAIRace(
      [PROVIDERS.groq(), PROVIDERS.cerebras(), PROVIDERS.mistral()],
      messages,
      { temperature: 0.7, maxTokens: 500 },
      "GroupBrain-Stage2"
    );

    // Extract Vibe Score integer
    const vibeMatch = reportText.match(/Vibe Score\*?\*?:\s*(\d{1,3})/i);
    const vibeScore = vibeMatch ? Math.min(100, parseInt(vibeMatch[1], 10)) : 88;

    return { reportText, vibeScore };
  } catch (err: any) {
    console.error("[GroupBrain-Engine] Error generating report:", err);
    throw new Error("GroupBrain report generation failed. Try again!");
  }
}
