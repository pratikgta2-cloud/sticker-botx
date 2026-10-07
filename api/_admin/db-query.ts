import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql, getSql2, getSqlArchive, getAllReadDbs } from "../../src/db/index.js";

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

function guessPrimaryKey(tableName: string): string {
  if (tableName === "group_settings" || tableName === "group_metadata" || tableName === "group_moods" || tableName === "group_rules" || tableName === "group_locks") {
    return "chat_id";
  }
  if (tableName === "bot_sent_messages") return "chat_id";
  return "id";
}

let cachedUnifiedTables: any = null;
let lastUnifiedFetchTime = 0;

async function getUnifiedTables() {
  if (cachedUnifiedTables && (Date.now() - lastUnifiedFetchTime < 30000)) {
    return cachedUnifiedTables;
  }

  // 1. Get primary tables and counts from New CockroachDB
  const primaryTables = await sql`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name
  `;

  const tableMap = new Map<string, { name: string; count: number; primaryKey: string; columns: any[] }>();

  await Promise.all(
    primaryTables.map(async (t: any) => {
      const safe = t.table_name;
      const [cnt] = await sql`SELECT COUNT(*)::integer as count FROM ${sql(safe)}`.catch(() => [{ count: 0 }]);
      tableMap.set(safe, {
        name: safe,
        count: Number(cnt?.count || 0),
        primaryKey: guessPrimaryKey(safe),
        columns: []
      });
    })
  );

  // 2. Multi-DB tables that hold data in secondary (Supabase) / archive (Neon) clusters
  const multiDbTables = [
    "chat_messages", "user_memory", "user_learning_insights", "group_memory",
    "command_logs", "bot_sent_messages", "user_name_history", "message_counts",
    "generations", "user_chats", "daily_couple_log", "processed_updates",
    "broadcast_logs", "extracted_links", "user_threads", "bot_response_log",
    "group_settings", "group_metadata"
  ];

  const s2 = getSql2();
  const arc = getSqlArchive();

  const addSecondaryCounts = async (db: any) => {
    if (!db) return;
    for (const t of multiDbTables) {
      try {
        const [cnt] = await db`SELECT COUNT(*)::integer as count FROM ${db(t)}`.catch(() => [{ count: 0 }]);
        const num = Number(cnt?.count || 0);
        if (num > 0) {
          const item = tableMap.get(t);
          if (item) {
            item.count += num;
          } else {
            tableMap.set(t, { name: t, count: num, primaryKey: guessPrimaryKey(t), columns: [] });
          }
        }
      } catch { }
    }
  };

  await Promise.allSettled([addSecondaryCounts(s2), addSecondaryCounts(arc)]);

  const result = Array.from(tableMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  cachedUnifiedTables = result;
  lastUnifiedFetchTime = Date.now();
  return result;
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

async function viewUnifiedTable(table: string, limit: number, offset: number) {
  const safe = table.replace(/[^a-zA-Z0-9_]/g, "");
  if (safe !== table) return { error: "Invalid table name" };

  const dbs = getAllReadDbs();
  let totalCount = 0;
  const allRows: any[] = [];
  const seenPks = new Set<string>();
  let columns: any[] = [];
  let primaryKey = 'id';

  for (const db of dbs) {
    try {
      const res = await viewTable(db, safe, limit, 0);
      if (res && !res.error) {
        totalCount += (res.total || 0);
        if (columns.length === 0 && res.columns) {
          columns = res.columns;
          primaryKey = res.primaryKey || 'id';
        }
        if (res.rows && Array.isArray(res.rows)) {
          for (const row of res.rows) {
            const pkVal = String(row[primaryKey] !== undefined ? row[primaryKey] : JSON.stringify(row));
            if (!seenPks.has(pkVal)) {
              seenPks.add(pkVal);
              allRows.push(row);
            }
          }
        }
      }
    } catch { }
  }

  return {
    rows: allRows.slice(offset, offset + limit),
    total: totalCount,
    columns,
    primaryKey
  };
}

async function execQuery(source: any, rawSql: string) {
  if (BLOCKED_DDL.test(rawSql)) return { error: "DDL operations (DROP/TRUNCATE) are restricted" };
  const rows = await source.unsafe(rawSql);
  return { rows: Array.isArray(rows) ? rows : [{ affectedRows: rows.count || 0 }], count: Array.isArray(rows) ? rows.length : (rows.count || 0) };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const key = req.query.key || req.body?.key;
  if (key !== "Pratik8901" && key !== "Pratik6252") return res.status(401).json({ error: "Unauthorized" });

  const rawDb = String(req.query.db || req.body?.db || "all");
  const isUnified = (rawDb === "all" || rawDb === "master");

  let source: any = sql;
  let isReadOnly = false;
  if (!isUnified) {
    if (rawDb === "2" || rawDb === "supabase") {
      source = getSql2();
    } else if (rawDb === "3" || rawDb === "archive" || rawDb === "neon") {
      source = getSqlArchive();
      isReadOnly = true;
    }
    if (!source) return res.status(400).json({ error: `Database ${rawDb} not available` });
  }

  try {
    const action = req.query.action || req.body?.action || "";

    if (isReadOnly && (action === "insert" || action === "update" || action === "delete")) {
      return res.status(403).json({ error: "Archive database is Read-Only. Modifications are disabled." });
    }

    if (action === "tables") {
      if (isUnified) {
        const tables = await getUnifiedTables();
        const totalRows = tables.reduce((acc: number, t: any) => acc + (Number(t.count) || 0), 0);
        return res.status(200).json({ tables, db: "all", totalRows, dbName: "Master Database (All Clusters Unified)" });
      }
      const tables = await getTables(source);
      return res.status(200).json({ tables, db: rawDb });
    }

    if (req.method === "GET" && action === "view") {
      const table = String(req.query.table || "");
      const limit = Math.min(parseInt(String(req.query.limit || 100), 10), 500);
      const offset = Math.max(parseInt(String(req.query.offset || 0), 10), 0);
      if (isUnified) {
        const result = await viewUnifiedTable(table, limit, offset);
        return res.status(200).json({ ...result, db: "all" });
      }
      const result = await viewTable(source, table, limit, offset);
      return res.status(200).json({ ...result, db: rawDb });
    }

    if (action === "insert") {
      const { table, data } = req.body || {};
      const safeTable = String(table || "").replace(/[^a-zA-Z0-9_]/g, "");
      if (!safeTable || !data || typeof data !== "object") return res.status(400).json({ error: "Invalid data or table" });

      const cols = Object.keys(data);
      if (cols.length === 0) return res.status(400).json({ error: "No columns provided" });

      // Inserts always go strictly to the new primary database
      const targetDb = sql;
      const result = await targetDb`
        INSERT INTO ${targetDb(safeTable)} ${targetDb(data)}
        RETURNING *
      `;
      return res.status(200).json({ success: true, inserted: result[0] });
    }

    if (action === "update") {
      const { table, primaryKey, primaryValue, data } = req.body || {};
      const safeTable = String(table || "").replace(/[^a-zA-Z0-9_]/g, "");
      const safePk = String(primaryKey || "id").replace(/[^a-zA-Z0-9_]/g, "");

      if (!safeTable || !data || primaryValue === undefined) return res.status(400).json({ error: "Invalid update payload" });

      let result = await source`
        UPDATE ${source(safeTable)}
        SET ${source(data)}
        WHERE ${source(safePk)} = ${primaryValue}
        RETURNING *
      `;
      if (result.length === 0 && isUnified) {
        const s2 = getSql2();
        if (s2) {
          result = await s2`
            UPDATE ${s2(safeTable)}
            SET ${s2(data)}
            WHERE ${s2(safePk)} = ${primaryValue}
            RETURNING *
          `.catch(() => []);
        }
      }
      return res.status(200).json({ success: true, updated: result[0] });
    }

    if (action === "delete") {
      const { table, primaryKey, primaryValue } = req.body || {};
      const safeTable = String(table || "").replace(/[^a-zA-Z0-9_]/g, "");
      const safePk = String(primaryKey || "id").replace(/[^a-zA-Z0-9_]/g, "");

      if (!safeTable || primaryValue === undefined) return res.status(400).json({ error: "Invalid delete payload" });

      let result = await source`
        DELETE FROM ${source(safeTable)}
        WHERE ${source(safePk)} = ${primaryValue}
        RETURNING *
      `;
      if (result.length === 0 && isUnified) {
        const s2 = getSql2();
        if (s2) {
          result = await s2`
            DELETE FROM ${s2(safeTable)}
            WHERE ${s2(safePk)} = ${primaryValue}
            RETURNING *
          `.catch(() => []);
        }
      }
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
