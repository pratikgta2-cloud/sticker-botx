import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql, initDB } from "../../src/db/index.js";

let dbReady = false;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const key = req.query.key || req.body?.key;
  if (key !== "Pratik8901") {
    return res.status(401).json({ error: "Unauthorized" });
  }

  if (!dbReady) {
    await initDB().catch(() => {});
    // Ensure note column exists
    await sql`ALTER TABLE num_access_keys ADD COLUMN IF NOT EXISTS note TEXT`.catch(() => {});
    dbReady = true;
  }

  res.setHeader("Cache-Control", "private, no-cache, no-transform");

  if (req.method === "GET") {
    try {
      // If requesting logs for a specific key
      const filterKey = req.query.keyCode ? String(req.query.keyCode).toUpperCase().trim() : null;
      if (req.query.type === "logs" || filterKey) {
        const logs = await sql`
          SELECT id, key_code, searched_number, user_id, username, first_name, chat_id, chat_title, results_count, records_preview, status, created_at
          FROM num_lookup_logs
          ${filterKey ? sql`WHERE UPPER(key_code) = ${filterKey}` : sql``}
          ORDER BY id DESC
          LIMIT 100
        `;
        return res.status(200).json({ success: true, logs });
      }

      // Default: fetch keys and recent global lookup logs
      const [keys, logs] = await Promise.all([
        sql`
          SELECT id, key_code, created_by, max_uses, uses_count, is_active, note, expires_at, created_at
          FROM num_access_keys
          ORDER BY id DESC
          LIMIT 200
        `,
        sql`
          SELECT id, key_code, searched_number, user_id, username, first_name, chat_id, chat_title, results_count, records_preview, status, created_at
          FROM num_lookup_logs
          ORDER BY id DESC
          LIMIT 50
        `.catch(() => [])
      ]);

      const now = Date.now();
      let activeCount = 0;
      let expiredCount = 0;
      let totalUses = 0;

      const formattedKeys = keys.map(k => {
        const isExpired = k.expires_at ? new Date(k.expires_at).getTime() < now : false;
        const isLimitReached = k.max_uses > 0 && k.uses_count >= k.max_uses;
        const effectiveActive = k.is_active && !isExpired && !isLimitReached;

        if (effectiveActive) activeCount++;
        if (isExpired) expiredCount++;
        totalUses += Number(k.uses_count || 0);

        return {
          id: k.id,
          key_code: k.key_code,
          created_by: k.created_by,
          max_uses: k.max_uses || 0,
          uses_count: k.uses_count || 0,
          is_active: k.is_active,
          note: k.note || "",
          expires_at: k.expires_at,
          created_at: k.created_at,
          is_expired: isExpired,
          is_limit_reached: isLimitReached,
          status: !k.is_active ? "disabled" : isExpired ? "expired" : isLimitReached ? "limit_reached" : "active"
        };
      });

      return res.status(200).json({
        success: true,
        keys: formattedKeys,
        logs: logs,
        stats: {
          total: keys.length,
          active: activeCount,
          expired: expiredCount,
          totalUses
        }
      });
    } catch (err: any) {
      console.error("[AccessKeys API] GET error:", err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  if (req.method === "POST") {
    try {
      const { action = "create" } = req.body;

      if (action === "create") {
        let { key_code, duration_value, duration_unit, max_uses = 0, note = "" } = req.body;

        // Auto generate random key if not provided
        if (!key_code || !key_code.trim()) {
          const randHex = Math.random().toString(36).substring(2, 8).toUpperCase();
          key_code = `PAW-${randHex}`;
        } else {
          key_code = key_code.trim().toUpperCase();
        }

        // Calculate expiration date
        let expiresAt: Date | null = null;
        const val = parseInt(duration_value, 10);

        if (!isNaN(val) && val > 0 && duration_unit !== "lifetime") {
          const now = Date.now();
          if (duration_unit === "hours") {
            expiresAt = new Date(now + val * 3600 * 1000);
          } else if (duration_unit === "days") {
            expiresAt = new Date(now + val * 86400 * 1000);
          } else if (duration_unit === "weeks") {
            expiresAt = new Date(now + val * 7 * 86400 * 1000);
          } else if (duration_unit === "months") {
            expiresAt = new Date(now + val * 30 * 86400 * 1000);
          }
        }

        const maxUsesNum = Math.max(0, parseInt(max_uses, 10) || 0);

        const [inserted] = await sql`
          INSERT INTO num_access_keys (key_code, created_by, max_uses, uses_count, is_active, note, expires_at)
          VALUES (${key_code}, 8703900525, ${maxUsesNum}, 0, true, ${note.trim()}, ${expiresAt})
          ON CONFLICT (key_code) DO UPDATE 
          SET max_uses = ${maxUsesNum}, is_active = true, note = ${note.trim()}, expires_at = ${expiresAt}
          RETURNING id, key_code, max_uses, uses_count, is_active, note, expires_at, created_at
        `;

        return res.status(200).json({
          success: true,
          key: inserted,
          message: `Access key ${key_code} created successfully!`
        });
      }

      if (action === "toggle") {
        const { id, is_active } = req.body;
        if (!id) return res.status(400).json({ error: "Missing key id" });

        await sql`UPDATE num_access_keys SET is_active = ${Boolean(is_active)} WHERE id = ${Number(id)}`;
        return res.status(200).json({ success: true, id, is_active: Boolean(is_active) });
      }

      if (action === "delete") {
        const { id } = req.body;
        if (!id) return res.status(400).json({ error: "Missing key id" });

        await sql`DELETE FROM num_access_keys WHERE id = ${Number(id)}`;
        return res.status(200).json({ success: true, id, message: "Key deleted" });
      }

      if (action === "reset_uses") {
        const { id } = req.body;
        if (!id) return res.status(400).json({ error: "Missing key id" });

        await sql`UPDATE num_access_keys SET uses_count = 0 WHERE id = ${Number(id)}`;
        return res.status(200).json({ success: true, id, message: "Uses reset to 0" });
      }

      if (action === "delete_log") {
        const { log_id } = req.body;
        if (!log_id) return res.status(400).json({ error: "Missing log id" });

        await sql`DELETE FROM num_lookup_logs WHERE id = ${Number(log_id)}`;
        return res.status(200).json({ success: true, message: "Log deleted" });
      }

      if (action === "clear_logs") {
        await sql`DELETE FROM num_lookup_logs`;
        return res.status(200).json({ success: true, message: "All lookup logs cleared" });
      }

      return res.status(400).json({ error: `Unknown action: ${action}` });

    } catch (err: any) {
      console.error("[AccessKeys API] POST error:", err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  return res.status(405).json({ error: "Method not allowed" });
}
