import { VercelRequest, VercelResponse } from "@vercel/node";
import { waitUntil } from "@vercel/functions";
import { bot, pendingDbWrites } from "../src/bot.js";
import { initDB, sql } from "../src/db/index.js";
import { BOT_TOKEN } from "../src/config.js";

// ═══════════════════════════════════════
//  EAGER WARMUP — start DB init at module load time
//  Neon DB wakes up in parallel with Vercel's cold start setup
//  This saves 2-5 seconds on cold starts
// ═══════════════════════════════════════
const coldStartTime = Date.now();

async function initialize() {
  await Promise.allSettled([
    initDB(),
    bot.init().catch(() => {}),
  ]);
  // Non-blocking cleanup of old processed updates (fire-and-forget, never blocks cold start)
  sql`DELETE FROM processed_updates WHERE created_at < now() - INTERVAL '1 day'`.catch(() => {});
}

// Start initialization immediately — don't wait for the first request
let initPromise: Promise<void> | null = initialize().catch((err) => {
  console.error("[WEBHOOK] Eager init failed, will retry on first request:", err?.message || err);
  initPromise = null;
});

// In-memory dedup set for rapid retries within the same function instance
const recentUpdateIds = new Set<number>();
const MAX_RECENT_IDS = 500;

/**
 * Add update_id to in-memory dedup set. Returns false if already seen (duplicate).
 */
function checkInMemoryDedup(updateId: number): boolean {
  if (recentUpdateIds.has(updateId)) return false;
  recentUpdateIds.add(updateId);
  if (recentUpdateIds.size > MAX_RECENT_IDS) {
    const first = recentUpdateIds.values().next().value;
    if (first !== undefined) recentUpdateIds.delete(first);
  }
  return true;
}

/**
 * Split a message containing multiple /commands into separate command strings.
 * Supports both newline-separated and inline /command boundaries.
 * 
 * Examples:
 *   "/txt hello\n/q" → ["/txt hello", "/q"]
 *   "/txt hello /q" → ["/txt hello", "/q"]
 *   "/gen cat" → ["/gen cat"] (single command, no split)
 */
function splitMultiCommands(text: string): string[] {
  if (!text || !text.startsWith("/")) return [text];

  // Split on newlines first, then handle inline /command boundaries
  const lines = text.split(/\n/);
  const commands: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith("/")) {
      // Check if this line has multiple /commands inline
      // Match: space followed by / and a command name (letters/digits/underscore)
      // But NOT inside URLs like https://...
      const inlineSplit = trimmed.split(/\s+(?=\/[a-zA-Z])/);
      for (const part of inlineSplit) {
        const p = part.trim();
        if (p) commands.push(p);
      }
    } else {
      // Non-command line after a command? Append to the last command if exists
      if (commands.length > 0) {
        commands[commands.length - 1] += "\n" + trimmed;
      }
    }
  }

  return commands.length > 0 ? commands : [text];
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === "GET") {
    let dbConnected = false;
    let dbError = null;
    let totalMessages = 0;
    try {
      await initDB();
      const test = await sql`SELECT COUNT(*)::integer as total FROM chat_messages`;
      dbConnected = true;
      totalMessages = test[0]?.total || 0;
    } catch (e: any) {
      dbError = e?.message || String(e);
    }

    let webhookInfo = null;
    try {
      const tgRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getWebhookInfo`);
      webhookInfo = await tgRes.json();
    } catch (e) {}

    return res.status(200).json({
      status: "ok",
      db_connected: dbConnected,
      db_error: dbError,
      total_messages: totalMessages,
      webhook_info: webhookInfo?.result || webhookInfo,
      timestamp: new Date().toISOString()
    });
  }

  if (req.method !== "POST") {
    return res.status(200).send("OK");
  }

  // Validate secret token ONLY IF header is provided by Telegram
  const secretHeader = req.headers["x-telegram-bot-api-secret-token"];
  const expectedSecret = (BOT_TOKEN || "").replace(":", "_");
  if (secretHeader && expectedSecret && secretHeader !== expectedSecret) {
    console.warn(`[WEBHOOK] Mismatched bot update secret token ignored.`);
    return res.status(200).send("OK");
  }

  const start = Date.now();

  // Deduplicate updates — in-memory check first (instant), DB check in background
  const updateId = req.body?.update_id;
  if (updateId) {
    // Fast in-memory check for rapid retries within same instance
    if (!checkInMemoryDedup(updateId)) {
      console.log(`[WEBHOOK] In-memory duplicate ignored: ${updateId}`);
      return res.status(200).send("OK");
    }
  }

  const update = req.body;
  if (req.headers.host) {
    (globalThis as any).__CURRENT_HOST = req.headers.host;
  }

  // ═══════════════════════════════════════
  //  PROCESS UPDATE WITH FULL CPU POWER
  //  Vercel throttles CPU severely if we send the response early.
  //  We must await bot.handleUpdate BEFORE sending res.status(200)
  //  so that image editing and AI commands run at maximum speed.
  // ═══════════════════════════════════════


  waitUntil((async () => {
    try {
      // Fire-and-forget DB dedup insert
      if (updateId) {
        sql`
          INSERT INTO processed_updates (update_id)
          VALUES (${updateId})
          ON CONFLICT (update_id) DO NOTHING
        `.catch(() => {});
      }

      const isColdStart = Date.now() - coldStartTime < 10_000;
      const updateType = update?.message ? `msg: ${(update.message.text || "").slice(0, 50)}`
        : update?.callback_query ? `cb: ${(update.callback_query.data || "").slice(0, 50)}`
        : Object.keys(update || {}).join(",");
      console.log(`[WEBHOOK] Processing update${isColdStart ? " (COLD START)" : ""}: ${updateType}`);

      // ═══════════════════════════════════════
      //  MULTI-COMMAND SUPPORT
      //  If a single message contains multiple /commands,
      //  split and process each command in parallel
      // ═══════════════════════════════════════
      const messageText = update?.message?.text || "";
      const commands = splitMultiCommands(messageText);

      if (commands.length > 1) {
        console.log(`[WEBHOOK] Multi-command detected: ${commands.length} commands → ${commands.map(c => c.slice(0, 30)).join(" | ")}`);

        // Process all commands in parallel
        const promises = commands.map((cmdText, index) => {
          const syntheticUpdate = JSON.parse(JSON.stringify(update));
          syntheticUpdate.message.text = cmdText;
          syntheticUpdate.update_id = updateId + index;
          if (index > 0) checkInMemoryDedup(syntheticUpdate.update_id);
          return bot.handleUpdate(syntheticUpdate).catch((err: any) => {
            console.error(`[WEBHOOK] Multi-cmd error (${cmdText.slice(0, 30)}):`, err?.message || err);
          });
        });

        await Promise.allSettled(promises);
      } else {
        // Single command / callback — normal processing
        await bot.handleUpdate(update);
      }

      // Flush pending DB writes (e.g. logChatMessage). We're already in the
      // background, so give them up to 5s to commit instead of blocking the
      // response for 1.5s on every request.
      if (pendingDbWrites.size > 0) {
        await Promise.race([
          Promise.allSettled(Array.from(pendingDbWrites)),
          new Promise((resolve) => setTimeout(resolve, 5000))
        ]);
      }

      console.log(`[WEBHOOK] OK (${Date.now() - start}ms)`);
      if (!res.headersSent) res.status(200).send("OK");
    } catch (err) {
      console.error(`[WEBHOOK] Error (${Date.now() - start}ms):`, err instanceof Error ? err.message : err);
      if (err instanceof Error && err.stack) console.error(err.stack);
      if (!res.headersSent) res.status(500).send("Error");
    }
  })());
  
  // If the background execution takes too long, send 200 OK after 8 seconds
  // so Telegram doesn't retry, but we still gave it 8s of full CPU power.
  setTimeout(() => {
    if (!res.headersSent) {
      console.log(`[WEBHOOK] Sending fallback 200 OK after 8s to prevent Telegram retry`);
      res.status(200).send("OK");
    }
  }, 8000);
}
