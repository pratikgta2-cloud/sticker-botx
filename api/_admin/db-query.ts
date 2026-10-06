import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql, getSql2, getSqlArchive } from "../../src/db/index.js";

const BLOCKED_DDL = /\b(DROP DATABASE|DROP TABLE|TRUNCATE TABLE|ALTER TABLE|GRANT|REVOKE)\b/i;

async function getTables(source: any) {
  const tableRows = await source`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name
  `;
  const tables = await Promise.all(tableRows.map(async (t: any) => {
    const safe = t.table_name;
    const cnt = await source`SELECT COUNT(*)::integer as count FROM ${source(safe)}`;

    // Fetch primary key column
    const pkRows = await source`
      SELECT a.attname
      FROM pg_index i
      JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
      WHERE i.indrelid = ${safe}::regclass AND i.indisprimary
    `.catch(() => []);

    const pkColumn = pkRows[0]?.attname || 'id';

    // Fetch columns and data types
    const cols = await source`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_name = ${safe}
      ORDER BY ordinal_position
    `;

    return { name: safe, count: cnt[0]?.count || 0, primaryKey: pkColumn, columns: cols };
  }));
  return tables;
}

async function viewTable(source: any, table: string, limit: number, offset: number) {
  const safe = table.replace(/[^a-zA-Z0-9_]/g, "");
  if (safe !== table) return { error: "Invalid table name" };
  const totalArr = await source`SELECT COUNT(*)::integer as total FROM ${source(safe)}`;
  
  let rows;
  if (safe === "user_memory") {
    rows = await source`
      SELECT
        um.id,
        um.user_id,
        COALESCE(u.first_name, um.user_name, 'User') as name,
        COALESCE(u.username, '') as username,
        um.fact_type,
        um.fact_text,
        um.confidence,
        um.reinforce_count,
        um.last_reinforced,
        um.chat_id,
        um.is_active
      FROM user_memory um
      LEFT JOIN users u ON um.user_id = u.telegram_id
      ORDER BY um.id DESC LIMIT ${limit} OFFSET ${offset}
    `.catch(async () => await source`SELECT * FROM ${source(safe)} ORDER BY 1 DESC LIMIT ${limit} OFFSET ${offset}`);
  } else if (safe === "user_learning_insights") {
    rows = await source`
      SELECT
        uli.id,
        uli.user_id,
        COALESCE(u.first_name, uli.user_name, 'User') as name,
        COALESCE(u.username, '') as username,
        uli.insight_category,
        uli.insight_text,
        uli.applied_status,
        uli.confidence,
        uli.last_updated,
        uli.chat_id
      FROM user_learning_insights uli
      LEFT JOIN users u ON uli.user_id = u.telegram_id
      ORDER BY uli.id DESC LIMIT ${limit} OFFSET ${offset}
    `.catch(async () => await source`SELECT * FROM ${source(safe)} ORDER BY 1 DESC LIMIT ${limit} OFFSET ${offset}`);
  } else if (safe === "sticker_packs") {
    rows = await source`
      SELECT
        sp.id,
        sp.user_id,
        COALESCE(u.first_name, 'User') as user_name,
        COALESCE(u.username, '') as username,
        sp.pack_name,
        ('https://t.me/addstickers/' || sp.pack_name) as pack_link,
        sp.sticker_count,
        sp.is_standard,
        sp.created_at,
        sp.is_active
      FROM sticker_packs sp
      LEFT JOIN users u ON sp.user_id = u.telegram_id
      ORDER BY sp.id DESC LIMIT ${limit} OFFSET ${offset}
    `.catch(async () => await source`SELECT * FROM ${source(safe)} ORDER BY 1 DESC LIMIT ${limit} OFFSET ${offset}`);
  } else {
    rows = await source`SELECT * FROM ${source(safe)} ORDER BY 1 DESC LIMIT ${limit} OFFSET ${offset}`;
  }

  // Fetch column info
  const cols = await source`
    SELECT column_name, data_type, is_nullable
    FROM information_schema.columns
    WHERE table_name = ${safe}
    ORDER BY ordinal_position
  `;

  // Fetch primary key
  const pkRows = await source`
    SELECT a.attname
    FROM pg_index i
    JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
    WHERE i.indrelid = ${safe}::regclass AND i.indisprimary
  `.catch(() => []);

  const primaryKey = pkRows[0]?.attname || (cols.find((c: any) => c.column_name === 'id' || c.column_name === 'chat_id')?.column_name || cols[0]?.column_name || 'id');

  return { rows, total: totalArr[0]?.total || 0, columns: cols, primaryKey };
}

async function execQuery(source: any, rawSql: string) {
  if (BLOCKED_DDL.test(rawSql)) return { error: "DDL operations (DROP/TRUNCATE) are restricted" };
  const rows = await source.unsafe(rawSql);
  return { rows: Array.isArray(rows) ? rows : [{ affectedRows: rows.count || 0 }], count: Array.isArray(rows) ? rows.length : (rows.count || 0) };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const key = req.query.key || req.body?.key;
  if (key !== "Pratik8901" && key !== "Pratik6252") return res.status(401).json({ error: "Unauthorized" });

  const rawDb = String(req.query.db || req.body?.db || "1");
  let source: any = sql;
  let isReadOnly = false;
  if (rawDb === "2" || rawDb === "supabase") {
    source = getSql2();
  } else if (rawDb === "3" || rawDb === "archive" || rawDb === "neon") {
    source = getSqlArchive();
    isReadOnly = true;
  }
  if (!source) return res.status(400).json({ error: `Database ${rawDb} not available` });

  try {
    const action = req.query.action || req.body?.action || "";

    if (isReadOnly && (action === "insert" || action === "update" || action === "delete")) {
      return res.status(403).json({ error: "Archive database is Read-Only. Modifications are disabled." });
    }

    if (action === "tables") {
      const tables = await getTables(source);
      return res.status(200).json({ tables, db: rawDb });
    }

    if (req.method === "GET" && action === "view") {
      const table = String(req.query.table || "");
      const limit = Math.min(parseInt(String(req.query.limit || 100), 10), 500);
      const offset = Math.max(parseInt(String(req.query.offset || 0), 10), 0);
      const result = await viewTable(source, table, limit, offset);
      return res.status(200).json({ ...result, db: rawDb });
    }

    if (action === "insert") {
      const { table, data } = req.body || {};
      const safeTable = String(table || "").replace(/[^a-zA-Z0-9_]/g, "");
      if (!safeTable || !data || typeof data !== "object") return res.status(400).json({ error: "Invalid data or table" });

      const cols = Object.keys(data);
      if (cols.length === 0) return res.status(400).json({ error: "No columns provided" });

      const result = await source`
        INSERT INTO ${source(safeTable)} ${source(data)}
        RETURNING *
      `;
      return res.status(200).json({ success: true, inserted: result[0] });
    }

    if (action === "update") {
      const { table, primaryKey, primaryValue, data } = req.body || {};
      const safeTable = String(table || "").replace(/[^a-zA-Z0-9_]/g, "");
      const safePk = String(primaryKey || "id").replace(/[^a-zA-Z0-9_]/g, "");

      if (!safeTable || !data || primaryValue === undefined) return res.status(400).json({ error: "Invalid update payload" });

      const result = await source`
        UPDATE ${source(safeTable)}
        SET ${source(data)}
        WHERE ${source(safePk)} = ${primaryValue}
        RETURNING *
      `;
      return res.status(200).json({ success: true, updated: result[0] });
    }

    if (action === "delete") {
      const { table, primaryKey, primaryValue } = req.body || {};
      const safeTable = String(table || "").replace(/[^a-zA-Z0-9_]/g, "");
      const safePk = String(primaryKey || "id").replace(/[^a-zA-Z0-9_]/g, "");

      if (!safeTable || primaryValue === undefined) return res.status(400).json({ error: "Invalid delete payload" });

      const result = await source`
        DELETE FROM ${source(safeTable)}
        WHERE ${source(safePk)} = ${primaryValue}
        RETURNING *
      `;
      return res.status(200).json({ success: true, deletedCount: result.length });
    }

    if (req.method === "POST" || action === "query") {
      const body = req.body || {};
      const rawSql = String(body.sql || req.query.sql || "").trim();
      if (!rawSql) return res.status(400).json({ error: "SQL query required" });
      const result = await execQuery(source, rawSql);
      return res.status(200).json({ ...result, db: rawDb });
    }

    return res.status(400).json({ error: "Invalid action" });
  } catch (err: any) {
    console.error("[DB-QUERY-ERR]:", err?.message || err);
    return res.status(500).json({ error: err?.message || "Operation failed" });
  }
}
