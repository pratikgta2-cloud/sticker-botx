import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql } from "../../src/db/index.js";
import { BOT_TOKEN, DATABASE_URL } from "../../src/config.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const results: any = { timestamp: new Date().toISOString() };

  // 1. DB connection test
  try {
    const test = await sql`SELECT 1 as ok`;
    results.db_connected = true;
    results.db_message = test[0]?.ok === 1 ? "healthy" : "unexpected";
  } catch (e: any) {
    results.db_connected = false;
    results.db_error = e?.message || String(e);
  }

  // 2. Bot token & getMe
  try {
    const meRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getMe`);
    const me = await meRes.json();
    results.bot_token_valid = me.ok === true;
    results.bot_info = me.ok ? me.result : null;
  } catch (e: any) {
    results.bot_token_valid = false;
    results.bot_error = e?.message || String(e);
  }

  // 3. Webhook info
  try {
    const whRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getWebhookInfo`);
    const wh = await whRes.json();
    results.webhook = wh.ok ? wh.result : wh;
  } catch (e: any) {
    results.webhook_error = e?.message || String(e);
  }

  // 4. Chat messages count
  try {
    const cnt = await sql`SELECT COUNT(*)::integer as total FROM chat_messages`;
    results.chat_messages_count = cnt[0]?.total || 0;
  } catch (e: any) {
    results.chat_messages_error = e?.message || String(e);
  }

  // 5. Latest message
  try {
    const latest = await sql`
      SELECT id, group_id, user_id, message, created_at, is_from_bot
      FROM chat_messages ORDER BY id DESC LIMIT 1
    `;
    results.latest_message = latest[0] || null;
  } catch (e: any) {
    results.latest_message_error = e?.message || String(e);
  }

  // 6. Groups in DB
  try {
    const grp = await sql`SELECT COUNT(DISTINCT group_id)::integer as total FROM chat_messages`;
    results.groups_with_messages = grp[0]?.total || 0;
  } catch (e: any) {
    results.groups_error = e?.message || String(e);
  }

  // 7. Users count
  try {
    const usr = await sql`SELECT COUNT(*)::integer as total FROM users`;
    results.users_count = usr[0]?.total || 0;
  } catch (e: any) {
    results.users_error = e?.message || String(e);
  }

  // 8. Bot state
  try {
    const state = await sql`SELECT is_active FROM bot_state WHERE id = 1`;
    results.bot_active = state[0]?.is_active === true;
  } catch (e: any) {
    results.bot_state_error = e?.message || String(e);
  }

  results.databases = {
    primary: !!DATABASE_URL,
  };

  return res.status(200).json(results);
}
