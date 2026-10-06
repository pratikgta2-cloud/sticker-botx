import { sql } from "../db/index.js";
import { AnimSpec } from "./anim-ir.js";

/**
 * Ani Favorites & Recents
 *
 * Users can save their favourite AnimSpec combos by name and replay them
 * on any image later. Recents are auto-saved per-user (last 5).
 *
 * DB tables (created lazily):
 *   ani_favorites(user_id, name, spec_json, created_at)
 *   ani_recents(user_id, spec_json, source_label, created_at)
 */

const MAX_FAVORITES = 10;
const MAX_RECENTS   = 5;

let ready: Promise<void> | null = null;

function ensureTables(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS ani_favorites (
          user_id   BIGINT  NOT NULL,
          name      TEXT    NOT NULL,
          spec_json JSONB   NOT NULL,
          created_at TIMESTAMPTZ DEFAULT now(),
          PRIMARY KEY (user_id, name)
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS ani_recents (
          id         SERIAL  PRIMARY KEY,
          user_id    BIGINT  NOT NULL,
          spec_json  JSONB   NOT NULL,
          label      TEXT    NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ DEFAULT now()
        )
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS ani_recents_uid ON ani_recents (user_id, created_at DESC)
      `;
    })().catch((err) => {
      console.warn("[AniFavorites] table setup failed:", err?.message || err);
      ready = null;
    });
  }
  return ready!;
}

// ─── Favorites ──────────────────────────────────────────────────

export async function saveFavorite(userId: number, name: string, spec: AnimSpec): Promise<void> {
  try {
    await ensureTables();
    // Count existing favorites
    const rows = await sql<{ count: number }[]>`
      SELECT COUNT(*)::int AS count FROM ani_favorites WHERE user_id = ${userId}
    `;
    const count = rows[0]?.count ?? 0;
    if (count >= MAX_FAVORITES) {
      throw new Error(`MAX_FAVORITES:${MAX_FAVORITES}`);
    }
    await sql`
      INSERT INTO ani_favorites (user_id, name, spec_json)
      VALUES (${userId}, ${name.slice(0, 30)}, ${JSON.stringify(spec)}::jsonb)
      ON CONFLICT (user_id, name) DO UPDATE SET spec_json = ${JSON.stringify(spec)}::jsonb, created_at = now()
    `;
  } catch (err: any) {
    if (err?.message?.startsWith("MAX_FAVORITES")) throw err;
    console.warn("[AniFavorites] saveFavorite failed:", err?.message || err);
  }
}

export async function getFavorite(userId: number, name: string): Promise<AnimSpec | null> {
  try {
    await ensureTables();
    const rows = await sql<{ spec_json: AnimSpec }[]>`
      SELECT spec_json FROM ani_favorites WHERE user_id = ${userId} AND name = ${name} LIMIT 1
    `;
    return rows[0]?.spec_json ?? null;
  } catch {
    return null;
  }
}

export async function listFavorites(userId: number): Promise<Array<{ name: string; label: string }>> {
  try {
    await ensureTables();
    const rows = await sql<{ name: string; spec_json: AnimSpec }[]>`
      SELECT name, spec_json FROM ani_favorites WHERE user_id = ${userId} ORDER BY created_at DESC
    `;
    return rows.map((r) => ({
      name: r.name,
      label: specLabel(r.spec_json),
    }));
  } catch {
    return [];
  }
}

export async function deleteFavorite(userId: number, name: string): Promise<void> {
  try {
    await ensureTables();
    await sql`DELETE FROM ani_favorites WHERE user_id = ${userId} AND name = ${name}`;
  } catch {}
}

// ─── Recents ─────────────────────────────────────────────────────

export async function pushRecent(userId: number, spec: AnimSpec, label: string): Promise<void> {
  try {
    await ensureTables();
    await sql`
      INSERT INTO ani_recents (user_id, spec_json, label) VALUES (${userId}, ${JSON.stringify(spec)}::jsonb, ${label.slice(0, 80)})
    `;
    // Trim to last MAX_RECENTS
    await sql`
      DELETE FROM ani_recents WHERE id IN (
        SELECT id FROM ani_recents WHERE user_id = ${userId}
        ORDER BY created_at DESC
        OFFSET ${MAX_RECENTS}
      )
    `;
  } catch (err: any) {
    console.warn("[AniFavorites] pushRecent failed:", err?.message || err);
  }
}

export async function listRecents(userId: number): Promise<Array<{ label: string; spec: AnimSpec }>> {
  try {
    await ensureTables();
    const rows = await sql<{ label: string; spec_json: AnimSpec }[]>`
      SELECT label, spec_json FROM ani_recents
      WHERE user_id = ${userId}
      ORDER BY created_at DESC
      LIMIT ${MAX_RECENTS}
    `;
    return rows.map((r) => ({ label: r.label, spec: r.spec_json }));
  } catch {
    return [];
  }
}

// ─── Helpers ──────────────────────────────────────────────────────

function specLabel(spec: AnimSpec): string {
  const parts: string[] = [];
  if (spec.style) parts.push(spec.style);
  else if (spec.motion.length) parts.push(spec.motion.map((m) => m.type).join("+"));
  if (spec.color.type !== "none") parts.push(spec.color.type);
  if (spec.particles.type !== "none") parts.push(spec.particles.type);
  return parts.join(" · ") || "animation";
}
