import { createHash } from "crypto";
import { sql } from "../db/index.js";
import { AnimSpec } from "./anim-ir.js";

/**
 * Result cache and a daily quota.
 *
 * The cache is the reason advanced rendering is affordable: an identical
 * (image, spec) pair becomes a single `sendSticker` by file_id instead of ~20 s
 * of frame rendering and VP9 encoding. In a group where people spam the same
 * effect this is the difference between viable and not.
 *
 * Tables are created lazily so this needs no migration step on deploy.
 */

const MEM_CACHE = new Map<string, string>();
const MEM_CACHE_MAX = 200;

/** Per-user renders allowed per day. Owner bypasses via `ownerId`. */
export const DAILY_QUOTA = 40;

let tablesReady: Promise<void> | null = null;

function ensureTables(): Promise<void> {
  if (!tablesReady) {
    tablesReady = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS ani_cache (
          key TEXT PRIMARY KEY,
          file_id TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT now()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS ani_usage (
          user_id BIGINT NOT NULL,
          day DATE NOT NULL,
          count INTEGER DEFAULT 0,
          PRIMARY KEY (user_id, day)
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS ani_spec_cache (
          file_id   TEXT PRIMARY KEY,
          spec_json JSONB NOT NULL,
          source_id TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ DEFAULT now()
        )
      `;
    })().catch((err) => {
      console.warn("[AniCache] table setup failed:", err?.message || err);
      tablesReady = null;
      throw err;
    });
  }
  return tablesReady;
}

/** Stable key for a render: the source image identity plus the full spec. */
export function cacheKey(sourceId: string, spec: AnimSpec): string {
  return createHash("sha1").update(`${sourceId}|${JSON.stringify(spec)}`).digest("hex");
}

export async function getCached(key: string): Promise<string | null> {
  const mem = MEM_CACHE.get(key);
  if (mem) return mem;

  try {
    await ensureTables();
    const rows = await sql<{ file_id: string }[]>`
      SELECT file_id FROM ani_cache WHERE key = ${key} LIMIT 1
    `;
    if (rows.length > 0) {
      MEM_CACHE.set(key, rows[0].file_id);
      return rows[0].file_id;
    }
  } catch (err: any) {
    console.warn("[AniCache] lookup failed:", err?.message || err);
  }
  return null;
}

export async function setCached(key: string, fileId: string): Promise<void> {
  if (MEM_CACHE.size >= MEM_CACHE_MAX) {
    const first = MEM_CACHE.keys().next().value;
    if (first) MEM_CACHE.delete(first);
  }
  MEM_CACHE.set(key, fileId);

  try {
    await ensureTables();
    await sql`
      INSERT INTO ani_cache (key, file_id) VALUES (${key}, ${fileId})
      ON CONFLICT (key) DO UPDATE SET file_id = ${fileId}
    `;
  } catch (err: any) {
    console.warn("[AniCache] store failed:", err?.message || err);
  }
}

/** A cached file_id can go stale; drop it so the next call re-renders. */
export async function dropCached(key: string): Promise<void> {
  MEM_CACHE.delete(key);
  try {
    await ensureTables();
    await sql`DELETE FROM ani_cache WHERE key = ${key}`;
  } catch {}
}

// ═══════════════════════════════════════
//  Spec cache (for remix)
// ═══════════════════════════════════════

// AnimSpec is already imported at the top of this file.

const SPEC_MEM_CACHE = new Map<string, AnimSpec>();
const SPEC_MEM_MAX = 100;

/** Store an AnimSpec keyed by file_id so remix can retrieve it later. */
export async function setSpecCached(fileId: string, spec: AnimSpec, sourceId = ""): Promise<void> {
  if (SPEC_MEM_CACHE.size >= SPEC_MEM_MAX) {
    const first = SPEC_MEM_CACHE.keys().next().value;
    if (first) SPEC_MEM_CACHE.delete(first);
  }
  SPEC_MEM_CACHE.set(fileId, spec);
  try {
    await ensureTables();
    await sql`
      INSERT INTO ani_spec_cache (file_id, spec_json, source_id)
      VALUES (${fileId}, ${JSON.stringify(spec)}::jsonb, ${sourceId})
      ON CONFLICT (file_id) DO UPDATE SET spec_json = ${JSON.stringify(spec)}::jsonb
    `;
  } catch (err: any) {
    console.warn("[AniCache] setSpecCached failed:", err?.message || err);
  }
}

/** Retrieve an AnimSpec by file_id (for remix). Returns null if not found. */
export async function getSpecCached(fileId: string): Promise<AnimSpec | null> {
  const mem = SPEC_MEM_CACHE.get(fileId);
  if (mem) return mem;
  try {
    await ensureTables();
    const rows = await sql<{ spec_json: AnimSpec }[]>`
      SELECT spec_json FROM ani_spec_cache WHERE file_id = ${fileId} LIMIT 1
    `;
    if (rows.length > 0) {
      SPEC_MEM_CACHE.set(fileId, rows[0].spec_json);
      return rows[0].spec_json;
    }
  } catch (err: any) {
    console.warn("[AniCache] getSpecCached failed:", err?.message || err);
  }
  return null;
}

// ═══════════════════════════════════════
//  Quota
// ═══════════════════════════════════════

export interface QuotaResult {
  allowed: boolean;
  used: number;
  limit: number;
}

/**
 * Counts one render against the user's day. Fails open — a DB hiccup should
 * never block the command, since the 8 s cooldown still limits the damage.
 */
export async function consumeQuota(userId: number, isOwner: boolean): Promise<QuotaResult> {
  if (isOwner) return { allowed: true, used: 0, limit: Infinity };

  try {
    await ensureTables();
    const rows = await sql<{ count: number }[]>`
      INSERT INTO ani_usage (user_id, day, count)
      VALUES (${userId}, CURRENT_DATE, 1)
      ON CONFLICT (user_id, day) DO UPDATE SET count = ani_usage.count + 1
      RETURNING count
    `;
    const used = rows.length > 0 ? Number(rows[0].count) : 1;
    return { allowed: used <= DAILY_QUOTA, used, limit: DAILY_QUOTA };
  } catch (err: any) {
    console.warn("[AniCache] quota check failed, allowing:", err?.message || err);
    return { allowed: true, used: 0, limit: DAILY_QUOTA };
  }
}

/** Gives a quota slot back when a render never happened (cache hit, early error). */
export async function refundQuota(userId: number, isOwner: boolean): Promise<void> {
  if (isOwner) return;
  try {
    await ensureTables();
    await sql`
      UPDATE ani_usage SET count = GREATEST(0, count - 1)
      WHERE user_id = ${userId} AND day = CURRENT_DATE
    `;
  } catch {}
}
