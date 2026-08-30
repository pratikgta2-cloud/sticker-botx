import { sql } from "../db/index.js";

const floodTracker = new Map<string, number[]>();
const deleteTracker = new Map<string, number[]>();
const FLOOD_CLEANUP_MS = 15000;
const DELETE_CLEANUP_MS = 35000;

setInterval(() => {
  const now = Date.now();
  for (const [key, timestamps] of floodTracker) {
    const fresh = timestamps.filter(t => now - t < 10000);
    if (fresh.length === 0) floodTracker.delete(key);
    else floodTracker.set(key, fresh);
  }
  for (const [key, timestamps] of deleteTracker) {
    const fresh = timestamps.filter(t => now - t < 30000);
    if (fresh.length === 0) deleteTracker.delete(key);
    else deleteTracker.set(key, fresh);
  }
}, FLOOD_CLEANUP_MS);

export interface FloodCheckResult {
  isFlood: boolean;
  messageCount: number;
  threshold: number;
}

export async function trackFlood(chatId: number, userId: number): Promise<FloodCheckResult> {
  const key = `${chatId}:${userId}`;
  const now = Date.now();

  let settings;
  try {
    const [row] = await sql`
      SELECT flood_protection_enabled, flood_threshold
      FROM group_ai_moderation WHERE chat_id = ${chatId}
    `;
    settings = row;
  } catch {
    settings = null;
  }

  const enabled = settings?.flood_protection_enabled !== false;
  const threshold = Number(settings?.flood_threshold || 5);
  if (!enabled) return { isFlood: false, messageCount: 0, threshold };

  const timestamps = floodTracker.get(key) || [];
  timestamps.push(now);
  floodTracker.set(key, timestamps);

  const recentCount = timestamps.filter(t => now - t < 10000).length;
  return { isFlood: recentCount > threshold, messageCount: recentCount, threshold };
}

const SUSPICIOUS_LINK_PATTERNS = [
  /t\.me\/\+/gi,
  /t\.me\/joinchat\//gi,
  /bit\.ly\//gi,
  /tinyurl\.com\//gi,
  /goo\.gl\//gi,
  /短\.ink\//gi,
  /crypto.*double.*money/gi,
  /double.*your.*btc/gi,
  /free.*crypto.*claim/gi,
  /earn.*\$.*per.*day/gi,
  /click.*here.*claim.*reward/gi,
  /wa\.me\/\d{10,}/gi,
  /api\.whatsapp\.com\/send\?phone=\d{10,}/gi,
];

export interface LinkScanResult {
  hasSuspiciousLink: boolean;
  matchedPattern: string;
  url: string;
}

export async function scanLinks(text: string, chatId: number): Promise<LinkScanResult> {
  let whitelist: string[] = [];
  try {
    const [row] = await sql`
      SELECT link_whitelist FROM group_ai_moderation WHERE chat_id = ${chatId}
    `;
    whitelist = row?.link_whitelist || [];
  } catch {}

  for (const pattern of SUSPICIOUS_LINK_PATTERNS) {
    pattern.lastIndex = 0;
    const match = text.match(pattern);
    if (match) {
      const urlMatch = text.match(/https?:\/\/[^\s]+/gi) || [];
      const suspiciousUrl = urlMatch.find(u => {
        const lower = u.toLowerCase();
        return whitelist.every(w => !lower.includes(w.toLowerCase()));
      });
      if (suspiciousUrl) {
        return {
          hasSuspiciousLink: true,
          matchedPattern: pattern.source,
          url: suspiciousUrl,
        };
      }
    }
  }

  return { hasSuspiciousLink: false, matchedPattern: "", url: "" };
}

export interface MassDeleteCheckResult {
  isMassDelete: boolean;
  deleteCount: number;
}

export function trackDelete(chatId: number, userId: number): MassDeleteCheckResult {
  const key = `${chatId}:${userId}`;
  const now = Date.now();

  const timestamps = deleteTracker.get(key) || [];
  timestamps.push(now);
  deleteTracker.set(key, timestamps);

  const recentCount = timestamps.filter(t => now - t < 30000).length;
  return { isMassDelete: recentCount > 3, deleteCount: recentCount };
}

export interface MassInviteCheckResult {
  hasMassInvite: boolean;
  inviteCount: number;
}

const INVITE_LINK_PATTERN = /t\.me\/(?:\+|joinchat\/)[A-Za-z0-9_-]+/gi;

export function checkMassInvite(text: string): MassInviteCheckResult {
  const matches = text.match(INVITE_LINK_PATTERN) || [];
  return {
    hasMassInvite: matches.length >= 2,
    inviteCount: matches.length,
  };
}

export async function getAntiNukeStats(chatId: number) {
  try {
    const [row] = await sql`
      SELECT
        COUNT(*) FILTER (WHERE flagged_type = 'LINK') as link_blocks,
        COUNT(*) FILTER (WHERE flagged_type = 'FLOOD') as flood_mutes,
        COUNT(*) FILTER (WHERE flagged_type = 'MASS_DELETE') as mass_delete_blocks,
        COUNT(*) FILTER (WHERE flagged_type = 'MASS_INVITE') as mass_invite_blocks,
        COUNT(*) FILTER (WHERE flagged_type = 'NSFW') as nsfw_flags
      FROM ai_mod_logs WHERE chat_id = ${chatId}
    `;
    return {
      linkBlocks: Number(row?.link_blocks || 0),
      floodMutes: Number(row?.flood_mutes || 0),
      massDeleteBlocks: Number(row?.mass_delete_blocks || 0),
      massInviteBlocks: Number(row?.mass_invite_blocks || 0),
      nsfwFlags: Number(row?.nsfw_flags || 0),
    };
  } catch {
    return { linkBlocks: 0, floodMutes: 0, massDeleteBlocks: 0, massInviteBlocks: 0, nsfwFlags: 0 };
  }
}
