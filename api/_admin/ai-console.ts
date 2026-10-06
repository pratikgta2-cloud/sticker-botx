import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql, initDB } from "../../src/db/index.js";
import { bot } from "../../src/bot.js";
import { GROQ_API_KEY, GROQ_API_KEY_BACKUP, GROQ_API_KEY_BACKUP2, GROQ_API_KEY_BACKUP3, MISTRAL_API_KEY, CEREBRAS_API_KEY } from "../../src/config.js";

let dbReady = false;

const SYSTEM_PROMPT = `
You are the Paw Paw Bot Admin AI Console — an internal data assistant and active co-pilot for the bot owner/admin.
Your job is to help the admin find information about groups, users, messages, and command usage, AND to execute actions using the Telegram bot.

RULES FOR TOOL SELECTION:
1. When the user asks for aggregate numbers, counts, telemetry, summaries, or charts:
   - "how many total users", "active users count", "user count", "active status summary" -> Use 'get_system_aggregates' with metric='active_users'.
   - "most used command", "command popularity", "which command used most", "top command" -> Use 'get_system_aggregates' with metric='top_commands'.
   - "sabse active group", "active groups list", "most messages group", "top groups" -> Use 'get_system_aggregates' with metric='group_message_activity'.
   - "live feed", "latest messages", "messages from all groups", "recent chat", "live messages feed" -> Use 'get_system_aggregates' with metric='live_feed'.
   - "telemetry", "system summary", "db status", "overview", "quick stats" -> Use 'get_system_aggregates' with metric='telemetry_summary'.
2. Use 'get_command_logs' only when looking for specific, non-aggregated command logs, e.g. "show recent /gen commands", "what did user @abc do", or "today's logs".
3. Use 'get_group_stats' only when looking for specific metadata details of a single group (e.g. member count, invite link).
4. Always prioritize 'get_system_aggregates' for any summary, top lists, or counting metrics.
5. Keep text replies concise and summarize what action you performed or what data you found. Return structured results in the 'data' payload.
`;

const TOOLS = [
  {
    type: "function",
    function: {
      name: "get_group_messages",
      description: "Fetch recent messages from a specific group",
      parameters: {
        type: "object",
        properties: {
          group_id: { type: "number", description: "The Telegram group ID (usually negative, e.g., -100xxx)" },
          limit: { type: "number", description: "Max messages to return (default 50)", default: 50 }
        },
        required: ["group_id"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "search_links",
      description: "Search for messages containing URLs, optionally scoped to a group",
      parameters: {
        type: "object",
        properties: {
          group_id: { type: "number", description: "Optional group ID to filter by" }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "get_command_logs",
      description: "Fetch command usage history, filterable by user, group, or command",
      parameters: {
        type: "object",
        properties: {
          user_id: { type: "number", description: "Optional numeric Telegram user ID" },
          group_id: { type: "number", description: "Optional numeric Telegram group ID" },
          command: { type: "string", description: "Optional command name to filter by, e.g., 'gen', 'roast'" },
          limit: { type: "number", description: "Max logs to return (default 50)", default: 50 }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "get_user_activity",
      description: "Get detail stats for a specific user by username or ID",
      parameters: {
        type: "object",
        properties: {
          user_id: { type: "number", description: "Numeric Telegram user ID" },
          username: { type: "string", description: "Telegram username (without @)" }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "get_group_stats",
      description: "Get aggregated stats for groups, optionally sorted or filtered",
      parameters: {
        type: "object",
        properties: {
          group_id: { type: "number", description: "Optional group ID to show info for" }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "send_bot_message",
      description: "Send a message using the Telegram bot to a user, group, or channel",
      parameters: {
        type: "object",
        properties: {
          chat_id: { type: "number", description: "The Telegram chat ID or user ID" },
          text: { type: "string", description: "The text message content to send" }
        },
        required: ["chat_id", "text"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "restrict_group_member",
      description: "Mute/restrict a user in a specific group chat",
      parameters: {
        type: "object",
        properties: {
          chat_id: { type: "number", description: "The Telegram group chat ID" },
          user_id: { type: "number", description: "The numeric Telegram user ID to mute" }
        },
        required: ["chat_id", "user_id"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "unrestrict_group_member",
      description: "Unmute/unrestrict a user in a specific group chat",
      parameters: {
        type: "object",
        properties: {
          chat_id: { type: "number", description: "The Telegram group chat ID" },
          user_id: { type: "number", description: "The numeric Telegram user ID to unmute" }
        },
        required: ["chat_id", "user_id"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "trigger_global_broadcast",
      description: "Trigger a global broadcast announcement message to all active users and groups",
      parameters: {
        type: "object",
        properties: {
          text: { type: "string", description: "The announcement text content to send globally" }
        },
        required: ["text"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "get_system_aggregates",
      description: "Fetch high-level aggregate analytics: active users, top commands, group message activity, live messages feed, or overall telemetry summary",
      parameters: {
        type: "object",
        properties: {
          metric: { 
            type: "string", 
            description: "The metric to fetch: 'active_users', 'top_commands', 'group_message_activity', 'live_feed', 'telemetry_summary'", 
            enum: ["active_users", "top_commands", "group_message_activity", "live_feed", "telemetry_summary"] 
          },
          limit: { type: "number", description: "Limit number of rows returned", default: 10 }
        },
        required: ["metric"]
      }
    }
  }
];

async function callGroq(messages: any[], useTools = true) {
  const body: any = {
    model: "llama-3.3-70b-versatile",
    messages,
    temperature: 0.2
  };
  if (useTools) {
    body.tools = TOOLS;
    body.tool_choice = "auto";
  }

  // List of all configured Groq API keys to loop and shift through on failure
  const groqKeys = [GROQ_API_KEY, GROQ_API_KEY_BACKUP, GROQ_API_KEY_BACKUP2, GROQ_API_KEY_BACKUP3].filter(Boolean);
  let lastError: any = new Error("No Groq keys configured.");

  for (let i = 0; i < groqKeys.length; i++) {
    const activeKey = groqKeys[i];
    const keyLabel = i === 0 ? "Primary Key" : `Backup Key #${i}`;

    try {
      console.log(`[AI-CONSOLE] Calling Groq using key index ${i} (${keyLabel})...`);
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${activeKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(body)
      });

      if (res.ok) {
        const data = await res.json();
        console.log(`[AI-CONSOLE] Success using ${keyLabel}.`);
        return data.choices?.[0]?.message;
      }

      const txt = await res.text();
      throw new Error(`${keyLabel} Failed: Status ${res.status} - ${txt}`);
    } catch (err: any) {
      lastError = err;
      console.warn(`[AI-CONSOLE] ${keyLabel} failed: ${err.message}. Retrying next key if available.`);
    }
  }

  // If all Groq keys fail, try falling back to Cerebras (Gemma-4) first
  try {
    console.warn("[AI-CONSOLE] All Groq keys failed. Attempting Cerebras API fallback...");
    const cerebrasBody: any = {
      model: "gemma-4-31b",
      messages,
      temperature: 0.2
    };
    if (useTools) {
      cerebrasBody.tools = TOOLS;
      cerebrasBody.tool_choice = "auto";
    }

    const res = await fetch("https://api.cerebras.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${CEREBRAS_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(cerebrasBody)
    });

    if (res.ok) {
      const data = await res.json();
      console.log("[AI-CONSOLE] Succeeded using Cerebras API fallback.");
      return data.choices?.[0]?.message;
    }
    const txt = await res.text();
    throw new Error(`Cerebras API status ${res.status} - ${txt}`);
  } catch (cerebrasErr: any) {
    console.error("[AI-CONSOLE] Cerebras fallback failed:", cerebrasErr.message);

    // If Cerebras fails too, try falling back to Mistral API
    try {
      console.warn("[AI-CONSOLE] Attempting Mistral API fallback...");
      const mistralBody: any = {
        model: "mistral-small-latest",
        messages,
        temperature: 0.2
      };
      if (useTools) {
        mistralBody.tools = TOOLS;
        mistralBody.tool_choice = "auto";
      }

      const res = await fetch("https://api.mistral.ai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${MISTRAL_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(mistralBody)
      });

      if (res.ok) {
        const data = await res.json();
        console.log("[AI-CONSOLE] Succeeded using Mistral API fallback.");
        return data.choices?.[0]?.message;
      }
      const txt = await res.text();
      throw new Error(`Mistral API status ${res.status} - ${txt}`);
    } catch (mistralErr: any) {
      console.error("[AI-CONSOLE] Mistral fallback failed:", mistralErr.message);
      throw new Error(`All LLM engines exhausted. Groq, Cerebras, and Mistral failed: ${mistralErr.message}`);
    }
  }
}

async function executeTool(name: string, args: any): Promise<any> {
  switch (name) {
    case "get_group_messages": {
      const limit = parseInt(String(args.limit || 50), 10);
      return await sql`
        SELECT username, message, created_at
        FROM chat_messages
        WHERE group_id = ${args.group_id}::bigint
        ORDER BY created_at DESC
        LIMIT ${limit}::int
      `;
    }
    case "search_links": {
      if (args.group_id) {
        return await sql`
          SELECT username, message, created_at
          FROM chat_messages
          WHERE group_id = ${args.group_id} AND message LIKE '%http%'
          ORDER BY created_at DESC
          LIMIT 50;
        `;
      }
      return await sql`
        SELECT username, group_id, message, created_at
        FROM chat_messages
        WHERE message LIKE '%http%'
        ORDER BY created_at DESC
        LIMIT 50;
      `;
    }
    case "get_command_logs": {
      const limit = parseInt(String(args.limit || 50), 10);
      const userId = args.user_id ? Number(args.user_id) : null;
      const groupId = args.group_id ? Number(args.group_id) : null;
      const cmd = args.command ? args.command.trim().replace(/^\//, "") : null;

      return await sql`
        SELECT c.command, c.details, c.created_at, u.username, u.first_name
        FROM command_logs c
        LEFT JOIN users u ON c.user_id = u.id
        WHERE 
          (${userId}::bigint IS NULL OR u.telegram_id = ${userId}::bigint) AND
          (${groupId}::bigint IS NULL OR c.chat_id = ${groupId}::bigint) AND
          (${cmd}::text IS NULL OR c.command = ${cmd}::text)
        ORDER BY c.created_at DESC
        LIMIT ${limit}::int
      `;
    }
    case "get_user_activity": {
      const userId = args.user_id ? Number(args.user_id) : null;
      const username = args.username ? args.username.trim().toLowerCase() : null;

      const rows = await sql`
        SELECT id, telegram_id, username, first_name, is_active, created_at
        FROM users
        WHERE 
          (${userId}::bigint IS NULL OR telegram_id = ${userId}::bigint) OR
          (${username}::text IS NULL OR LOWER(username) = ${username}::text)
        LIMIT 1
      `;
      if (rows.length === 0) return { error: "User not found" };

      const user = rows[0];
      const stats = await sql`
        SELECT 
          (SELECT COUNT(*)::integer FROM command_logs c WHERE c.user_id = ${user.id}) as total_commands,
          (SELECT COUNT(*)::integer FROM generations g WHERE g.user_id = ${user.id}) as total_generations
      `;
      return {
        profile: user,
        activity: stats[0]
      };
    }
    case "get_group_stats": {
      const groupId = args.group_id ? Number(args.group_id) : null;
      if (groupId) {
        return await sql`
          SELECT chat_id, title, members_count, admin_name, admin_username, invite_link, last_updated
          FROM group_metadata
          WHERE chat_id = ${groupId}::bigint
        `;
      }
      return await sql`
        SELECT chat_id, title, members_count, admin_username, last_updated
        FROM group_metadata
        ORDER BY members_count DESC
        LIMIT 20
      `;
    }

    // ── Telegram Bot Actions ──
    case "send_bot_message": {
      const chatId = Number(args.chat_id);
      await bot.api.sendMessage(chatId, args.text, { parse_mode: "Markdown" });
      return { success: true, chat_id: chatId, message_sent: args.text };
    }
    case "restrict_group_member": {
      const chatId = Number(args.chat_id);
      const userId = Number(args.user_id);
      await bot.api.restrictChatMember(chatId, userId, {
        can_send_messages: false
      });
      return { success: true, action: "mute", chat_id: chatId, user_id: userId };
    }
    case "unrestrict_group_member": {
      const chatId = Number(args.chat_id);
      const userId = Number(args.user_id);
      await bot.api.restrictChatMember(chatId, userId, {
        can_send_messages: true
      });
      return { success: true, action: "unmute", chat_id: chatId, user_id: userId };
    }
    case "trigger_global_broadcast": {
      const users = await sql`SELECT telegram_id FROM users WHERE is_active = true`;
      const groupsResult = await sql`
        SELECT DISTINCT chat_id FROM (
          SELECT chat_id FROM user_chats WHERE chat_id < 0
          UNION
          SELECT chat_id FROM command_logs WHERE chat_id < 0
        ) AS all_chats
      `;
      let successCount = 0;
      for (const u of users) {
        try {
          await bot.api.sendMessage(Number(u.telegram_id), args.text, { parse_mode: "Markdown" });
          successCount++;
        } catch {}
      }
      for (const g of groupsResult) {
        try {
          await bot.api.sendMessage(Number(g.chat_id), args.text, { parse_mode: "Markdown" });
          successCount++;
        } catch {}
      }
      return { success: true, delivered_to: successCount, broadcast_content: args.text };
    }
    case "get_system_aggregates": {
      const metric = args.metric;
      const limit = parseInt(String(args.limit || 10), 10);

      if (metric === "active_users") {
        const rows = await sql`
          SELECT 
            (SELECT COUNT(*)::integer FROM users) as total_users,
            (SELECT COUNT(*)::integer FROM users WHERE is_active = true) as active_users
        `;
        return rows[0];
      }
      if (metric === "top_commands") {
        return await sql`
          SELECT command, COUNT(*)::integer as total_uses
          FROM command_logs
          GROUP BY command
          ORDER BY total_uses DESC
          LIMIT ${limit}::int
        `;
      }
      if (metric === "group_message_activity") {
        return await sql`
          SELECT 
            m.group_id as chat_id, 
            COALESCE(g.title, 'Group ' || m.group_id) as group_title, 
            COUNT(*)::integer as total_messages,
            MAX(m.created_at) as last_activity
          FROM chat_messages m
          LEFT JOIN group_metadata g ON m.group_id = g.chat_id
          GROUP BY m.group_id, g.title
          ORDER BY total_messages DESC
          LIMIT ${limit}::int
        `;
      }
      if (metric === "live_feed") {
        return await sql`
          SELECT 
            m.group_id as chat_id,
            COALESCE(g.title, 'Group ' || m.group_id) as group_title,
            m.username,
            m.message,
            m.created_at
          FROM chat_messages m
          LEFT JOIN group_metadata g ON m.group_id = g.chat_id
          ORDER BY m.created_at DESC
          LIMIT ${limit}::int
        `;
      }
      if (metric === "telemetry_summary") {
        const summary = await sql`
          SELECT
            (SELECT COUNT(*)::integer FROM users) as total_users,
            (SELECT COUNT(*)::integer FROM users WHERE is_active = true) as active_users,
            (SELECT COUNT(*)::integer FROM command_logs) as total_commands,
            (SELECT COUNT(*)::integer FROM generations) as total_generations,
            (SELECT COUNT(DISTINCT group_id)::integer FROM chat_messages) as spied_groups
        `;
        return summary[0];
      }
      return { error: `Metric type ${metric} not supported.` };
    }
    default:
      return { error: `Tool ${name} not found.` };
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const key = req.query.key || req.headers["x-security-key"] || req.body?.key;
  if (key !== "Pratik8901" && key !== "Pratik6252") {
    return res.status(401).json({ error: "Unauthorized" });
  }

  if (req.method !== "POST") {
    return res.status(400).json({ error: "Only POST method allowed" });
  }

  const { query } = req.body;
  if (!query) {
    return res.status(400).json({ error: "Query parameter is required" });
  }

  if (!dbReady) {
    await initDB();
    dbReady = true;
  }

  try {
    // 🕵️ Query Pre-processing & Forced Routing for Suggestion Chips
    const lowerQuery = query.toLowerCase().trim();
    let forcedTool: { name: string; args: any } | null = null;

    if (lowerQuery.includes("active groups") || lowerQuery.includes("top groups") || lowerQuery.includes("active group")) {
      forcedTool = { name: "get_system_aggregates", args: { metric: "group_message_activity", limit: 15 } };
    } else if (lowerQuery.includes("today's logs") || lowerQuery.includes("today logs") || lowerQuery.includes("aaj ke command")) {
      forcedTool = { name: "get_command_logs", args: { limit: 100 } };
    } else if (lowerQuery.includes("active users") || lowerQuery.includes("user count") || lowerQuery.includes("active users count") || lowerQuery.includes("active status summary")) {
      forcedTool = { name: "get_system_aggregates", args: { metric: "active_users" } };
    } else if (lowerQuery.includes("top command") || lowerQuery.includes("used command") || lowerQuery.includes("command used most")) {
      forcedTool = { name: "get_system_aggregates", args: { metric: "top_commands", limit: 10 } };
    } else if (lowerQuery.includes("shared links") || lowerQuery.includes("links spy") || lowerQuery.includes("shared link")) {
      forcedTool = { name: "search_links", args: {} };
    } else if (lowerQuery.includes("gen command") || lowerQuery.includes("gen usage") || lowerQuery.includes("recent /gen")) {
      forcedTool = { name: "get_command_logs", args: { command: "gen", limit: 50 } };
    } else if (lowerQuery.includes("live feed") || lowerQuery.includes("latest 10 messages") || lowerQuery.includes("all groups messages")) {
      forcedTool = { name: "get_system_aggregates", args: { metric: "live_feed", limit: 15 } };
    } else if (lowerQuery.includes("telemetry") || lowerQuery.includes("telemetry summary") || lowerQuery.includes("system summary")) {
      forcedTool = { name: "get_system_aggregates", args: { metric: "telemetry_summary" } };
    }

    if (forcedTool) {
      console.log(`[AI-CONSOLE] Forced routing matched query "${query}" -> executing ${forcedTool.name}`);
      const dataResult = await executeTool(forcedTool.name, forcedTool.args);

      const followUpMessages = [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: query },
        {
          role: "assistant",
          content: "Let me fetch this telemetry metric from the database.",
          tool_calls: [
            {
              id: "forced_tool_call",
              type: "function",
              function: {
                name: forcedTool.name,
                arguments: JSON.stringify(forcedTool.args)
              }
            }
          ]
        },
        {
          role: "tool",
          tool_call_id: "forced_tool_call",
          name: forcedTool.name,
          content: JSON.stringify(dataResult)
        }
      ];

      const finalAiRes = await callGroq(followUpMessages, false);
      return res.status(200).json({
        reply: finalAiRes.content,
        data: dataResult,
        tool: forcedTool.name
      });
    }

    // Default LLM tool-calling flow for custom natural language queries
    const messages = [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: query }
    ];

    const aiRes = await callGroq(messages, true);

    if (aiRes.tool_calls && aiRes.tool_calls.length > 0) {
      const toolCall = aiRes.tool_calls[0];
      const name = toolCall.function.name;
      const args = JSON.parse(toolCall.function.arguments);

      console.log(`[AI-CONSOLE] Executing LLM selected tool ${name} with args:`, args);
      const dataResult = await executeTool(name, args);

      const followUpMessages = [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: query },
        aiRes,
        {
          role: "tool",
          tool_call_id: toolCall.id,
          name: name,
          content: JSON.stringify(dataResult)
        }
      ];

      const finalAiRes = await callGroq(followUpMessages, false);
      return res.status(200).json({
        reply: finalAiRes.content,
        data: dataResult,
        tool: name
      });
    }

    return res.status(200).json({
      reply: aiRes.content,
      data: null,
      tool: null
    });

  } catch (err: any) {
    console.error("[AI-CONSOLE] Server error:", err);
    // Graceful rate limit/Groq failure response instead of throwing a 500 error page
    if (err.message.includes("Groq") || err.message.includes("rate") || err.message.includes("Limit") || err.message.includes("exceeded")) {
      return res.status(200).json({
        reply: `⚠️ **Rate Limit Alert:** All Groq API keys are currently exhausted/rate-limited.\n\nPlease try again in a few minutes! In the meantime, spied messages and direct commands are still fully active.`,
        data: null,
        tool: null
      });
    }
    return res.status(500).json({ error: err.message || "Internal Server Error" });
  }
}
