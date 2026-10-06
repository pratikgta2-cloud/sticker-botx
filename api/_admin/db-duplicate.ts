import { VercelRequest, VercelResponse } from "@vercel/node";
import { sql } from "../../src/db/index.js";
import { DATABASE_URL_2 } from "../../src/config.js";
import postgres from "postgres";

let sql2: any = null;
function getSql2() {
  if (!sql2 && DATABASE_URL_2) {
    sql2 = postgres(DATABASE_URL_2, { ssl: "require", max: 2, idle_timeout: 15, connect_timeout: 15 });
  }
  return sql2;
}

const EXCLUDE_TABLES = new Set(["sticker_packs"]);

async function getColumns(source: any, table: string) {
  return source`
    SELECT column_name, data_type, character_maximum_length, is_nullable,
           column_default, ordinal_position
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = ${table}
    ORDER BY ordinal_position
  `;
}

function mapDataType(dt: string, maxLen: number | null): string {
  const map: Record<string, string> = {
    "bigint": "BIGINT",
    "integer": "INTEGER",
    "smallint": "SMALLINT",
    "boolean": "BOOLEAN",
    "text": "TEXT",
    "character varying": maxLen ? `VARCHAR(${maxLen})` : "TEXT",
    "character": maxLen ? `CHAR(${maxLen})` : "CHAR(1)",
    "real": "REAL",
    "double precision": "DOUBLE PRECISION",
    "numeric": "NUMERIC",
    "timestamp with time zone": "TIMESTAMPTZ",
    "timestamp without time zone": "TIMESTAMP",
    "date": "DATE",
    "json": "JSON",
    "jsonb": "JSONB",
    "bytea": "BYTEA",
    "uuid": "UUID",
    "oid": "OID",
    "bigserial": "BIGSERIAL",
    "serial": "SERIAL",
    "ARRAY": "TEXT[]",
    "real[]": "REAL[]",
    "double precision[]": "FLOAT8[]",
    "text[]": "TEXT[]",
  };
  return map[dt] || "TEXT";
}

async function getPrimaryKey(source: any, table: string) {
  const rows = await source`
    SELECT kcu.column_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
    WHERE tc.table_schema = 'public' AND tc.table_name = ${table} AND tc.constraint_type = 'PRIMARY KEY'
    ORDER BY kcu.ordinal_position
  `;
  return rows.map((r: any) => r.column_name);
}

async function getConstraints(source: any, table: string) {
  return source`
    SELECT con.conname, pg_get_constraintdef(con.oid) as condef
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    WHERE rel.relname = ${table} AND con.contype IN ('u', 'f')
  `;
}

async function getIndexes(source: any, table: string) {
  return source`
    SELECT indexdef FROM pg_indexes
    WHERE tablename = ${table} AND indexname NOT LIKE '%_pkey'
  `;
}

function buildCreateTable(name: string, cols: any[], pkeys: string[], _constraints: any[], indexes: any[]): string {
  let sql = `CREATE TABLE IF NOT EXISTS ${name} (\n`;
  const parts: string[] = [];
  for (const c of cols) {
    const isSerial = c.column_default?.startsWith("nextval");
    let line: string;
    if (isSerial && c.data_type === "integer") {
      line = `  ${c.column_name} SERIAL`;
    } else if (isSerial && c.data_type === "bigint") {
      line = `  ${c.column_name} BIGSERIAL`;
    } else {
      line = `  ${c.column_name} ${mapDataType(c.data_type, c.character_maximum_length)}`;
      if (c.is_nullable === "NO" && !c.column_default?.startsWith("nextval")) line += " NOT NULL";
      if (c.column_default) {
        let def = c.column_default;
        if (def.startsWith("nextval")) def = def.replace(/::regclass\)/, ")");
        line += ` DEFAULT ${def}`;
      }
    }
    parts.push(line);
  }
  if (pkeys.length > 0) {
    parts.push(`  PRIMARY KEY (${pkeys.join(", ")})`);
  }
  sql += parts.join(",\n");
  sql += "\n)";
  return sql;
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) chunks.push(arr.slice(i, i + size));
  return chunks;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const key = req.query.key || req.body?.key;
  if (key !== "Pratik8901" && key !== "Pratik6252") return res.status(401).json({ error: "Unauthorized" });

  const action = String(req.query.action || "");
  const target = getSql2();
  if (!target) return res.status(400).json({ error: "DB2 not configured" });

  try {
    if (action === "status") {
      const tables1 = await sql`SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'`;
      const tables2 = await target`SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'`;
      const names1 = tables1.map((t: any) => t.table_name).sort();
      const names2 = tables2.map((t: any) => t.table_name).sort();
      const common = names1.filter((n: string) => names2.includes(n));
      return res.json({ db1: names1.length, db2: names2.length, common: common.length, missing: names1.filter((n: string) => !names2.includes(n)) });
    }

    if (action === "full-duplicate" || action === "duplicate") {
      const tables = await sql`SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name`;
      const results: any[] = [];

      for (const t of tables) {
        const name = t.table_name;
        if (EXCLUDE_TABLES.has(name)) {
          results.push({ table: name, status: "skipped" });
          continue;
        }

        try {
          const cols = await getColumns(sql, name);
          const pkeys = await getPrimaryKey(sql, name);
          const constraints = await getConstraints(sql, name);
          const indexes = await getIndexes(sql, name);
          const createSql = buildCreateTable(name, cols, pkeys, constraints, indexes);

          await target.unsafe(createSql);

          await target.unsafe(`DELETE FROM ${name}`);

          const data = await sql.unsafe(`SELECT * FROM ${name}`);
          if (data.length > 0) {
            const colNames = cols.map((c: any) => c.column_name);
            const chunks = chunkArray(data, 100);
            for (const chunk of chunks) {
              const rowsPlaceholder = chunk.map((_: any, ri: number) => `(${colNames.map((__: any, ci: number) => `$${ri * colNames.length + ci + 1}`).join(", ")})`).join(", ");
              const insertSql = `INSERT INTO ${name} (${colNames.join(", ")}) VALUES ${rowsPlaceholder}`;
              const flatValues = chunk.flatMap((row: any) => colNames.map((c: string) => {
                const v = row[c];
                return v instanceof Date ? v.toISOString() : v;
              }));
              await target.unsafe(insertSql, flatValues);
            }
          }

          if (indexes.length > 0) {
            for (const idx of indexes) {
              try { await target.unsafe(idx.indexdef); } catch (e) {}
            }
          }

          results.push({ table: name, status: "ok", rows: data.length });
        } catch (err: any) {
          results.push({ table: name, status: "error", error: err?.message || String(err).slice(0, 200) });
        }
      }

      return res.json({ success: true, results, db: "DB1 → DB2" });
    }

    if (action === "sync-messages") {
      const lastIdRow = await target`SELECT COALESCE(MAX(id), 0)::integer as max_id FROM chat_messages`;
      const sinceId = lastIdRow[0]?.max_id || 0;
      const newMsgs = await sql`SELECT * FROM chat_messages WHERE id > ${sinceId} ORDER BY id ASC LIMIT 500`;
      if (newMsgs.length === 0) return res.json({ synced: 0, since_id: sinceId });

      const cols = ["id","group_id","user_id","username","first_name","message","chat_title","reply_to","is_from_bot","lang_detected","sticker_file_id","photo_file_id","media_url","telegram_msg_id","reply_to_msg_id","reply_to_name","created_at"];
      const chunks = chunkArray(newMsgs, 50);
      for (const chunk of chunks) {
        const rowsPlaceholder = chunk.map((_, ri) => `(${cols.map((__, ci) => `$${ri * cols.length + ci + 1}`).join(", ")})`).join(", ");
        const insertSql = `INSERT INTO chat_messages (${cols.join(", ")}) VALUES ${rowsPlaceholder} ON CONFLICT (id) DO NOTHING`;
        const flatValues = chunk.flatMap((row: any) => cols.map((c: string) => {
          const v = row[c];
          return v instanceof Date ? v.toISOString() : v;
        }));
        try { await target.unsafe(insertSql, flatValues); } catch (e) {}
      }

      return res.json({ synced: newMsgs.length, since_id: sinceId });
    }

    return res.status(400).json({ error: "Invalid action. Use ?action=status, full-duplicate, or sync-messages" });
  } catch (err: any) {
    console.error("[DB-DUPLICATE-ERR]:", err?.message || err);
    return res.status(500).json({ error: err?.message || "Duplicate failed" });
  }
}
