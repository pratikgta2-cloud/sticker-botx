import { Context, NextFunction } from "grammy";
import { sql } from "../db/index.js";
import { isGroupAdmin } from "../handlers/group-admin.js";
import { isOwner } from "../config.js";

const floodTracker = new Map<string, number[]>();
const deleteTracker = new Map<string, number[]>();
const floodMuteCooldown = new Map<string, number>();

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
  for (const [key, muteTime] of floodMuteCooldown) {
    if (now - muteTime > 60000) floodMuteCooldown.delete(key);
  }
}, FLOOD_CLEANUP_MS);

export interface GroupShieldSettings {
  slowModeSeconds: number;
  floodProtectionEnabled: boolean;
  floodThreshold: number;
  massDeleteProtection: boolean;
  massInviteProtection: boolean;
  linkScannerEnabled: boolean;
  linkWhitelist: string[];
}

const groupSettingsCache = new Map<number, { settings: GroupShieldSettings; cachedAt: number }>();
const SETTINGS_CACHE_TTL = 30000;

export function invalidateGroupSettingsCache(chatId: number) {
  groupSettingsCache.delete(chatId);
}

export async function getCachedGroupSettings(chatId: number): Promise<GroupShieldSettings> {
  const now = Date.now();
  const cached = groupSettingsCache.get(chatId);
  if (cached && now - cached.cachedAt < SETTINGS_CACHE_TTL) {
    return cached.settings;
  }

  try {
    const [row] = await sql`
      SELECT slow_mode_seconds, flood_protection_enabled, flood_threshold,
             mass_delete_protection, mass_invite_protection, link_scanner_enabled, link_whitelist
      FROM group_ai_moderation WHERE chat_id = ${chatId}
    `;

    const settings: GroupShieldSettings = {
      slowModeSeconds: Number(row?.slow_mode_seconds || 0),
      floodProtectionEnabled: Boolean(row?.flood_protection_enabled === true),
      floodThreshold: Number(row?.flood_threshold || 5),
      massDeleteProtection: Boolean(row?.mass_delete_protection === true),
      massInviteProtection: Boolean(row?.mass_invite_protection === true),
      linkScannerEnabled: Boolean(row?.link_scanner_enabled === true),
      linkWhitelist: row?.link_whitelist || [],
    };

    groupSettingsCache.set(chatId, { settings, cachedAt: now });
    return settings;
  } catch {
    const defaultSettings: GroupShieldSettings = {
      slowModeSeconds: 0,
      floodProtectionEnabled: false,
      floodThreshold: 5,
      massDeleteProtection: false,
      massInviteProtection: false,
      linkScannerEnabled: false,
      linkWhitelist: [],
    };
    groupSettingsCache.set(chatId, { settings: defaultSettings, cachedAt: now });
    return defaultSettings;
  }
}

export interface FloodCheckResult {
  isFlood: boolean;
  messageCount: number;
  threshold: number;
}

export async function trackFlood(chatId: number, userId: number): Promise<FloodCheckResult> {
  const key = `${chatId}:${userId}`;
  const now = Date.now();

  const settings = await getCachedGroupSettings(chatId);
  const enabled = settings.floodProtectionEnabled;
  const threshold = settings.floodThreshold;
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
  const settings = await getCachedGroupSettings(chatId);
  const whitelist = settings.linkWhitelist;

  for (const pattern of SUSPICIOUS_LINK_PATTERNS) {
    pattern.lastIndex = 0;
    const match = text.match(pattern);
    if (match) {
      const urlMatch = text.match(/https?:\/\/[^\s]+|t\.me\/[^\s]+|wa\.me\/[^\s]+/gi) || [];
      const suspiciousUrl = urlMatch.find(u => {
        const lower = u.toLowerCase();
        return whitelist.every(w => !lower.includes(w.toLowerCase()));
      });
      if (suspiciousUrl || match) {
        return {
          hasSuspiciousLink: true,
          matchedPattern: pattern.source,
          url: suspiciousUrl || match[0],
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

/**
 * Enterprise Group Shield Middleware:
 * Inspects all non-admin incoming messages in groups for flood, spam links, and mass invites.
 */
export async function shieldMiddleware(ctx: Context, next: NextFunction): Promise<void> {
  const chatType = ctx.chat?.type;
  if (!chatType || chatType === "private") {
    await next();
    return;
  }

  const user = ctx.from;
  if (!user || user.is_bot) {
    await next();
    return;
  }

  const chatId = ctx.chat.id;

  // Group Admins & Bot Owner are exempt from Shield restrictions
  if (isOwner(user.id) || (await isGroupAdmin(ctx))) {
    await next();
    return;
  }

  const settings = await getCachedGroupSettings(chatId);
  const text = ctx.message?.text || ctx.message?.caption || "";
  const now = Date.now();
  const userName = user.first_name || user.username || `User ${user.id}`;
  const userMention = `[${userName}](tg://user?id=${user.id})`;

  // 1. Link Scanner Protection
  if (settings.linkScannerEnabled && text) {
    const linkRes = await scanLinks(text, chatId);
    if (linkRes.hasSuspiciousLink) {
      await ctx.deleteMessage().catch(() => {});
      const warnMsg = await ctx.reply(
        `🛡️ *SHIELD ALERT: Suspicious Link Blocked!*\n` +
        `👤 User: ${userMention} (\`${user.id}\`)\n` +
        `🔗 Phishing/scam pattern detect hone par message delete kar diya gaya!`,
        { parse_mode: "Markdown" }
      ).catch(() => null);

      if (warnMsg) {
        setTimeout(() => {
          ctx.api.deleteMessage(chatId, warnMsg.message_id).catch(() => {});
        }, 10000);
      }

      await sql`
        INSERT INTO ai_mod_logs (chat_id, user_id, user_name, flagged_type, action_taken, reason)
        VALUES (${chatId}, ${user.id}, ${userName}, 'LINK', 'DELETED', ${linkRes.matchedPattern || 'Suspicious Link'})
      `.catch(() => {});

      return;
    }
  }

  // 2. Mass Invite Links Protection
  if (settings.massInviteProtection && text) {
    const inviteRes = checkMassInvite(text);
    if (inviteRes.hasMassInvite) {
      await ctx.deleteMessage().catch(() => {});
      const warnMsg = await ctx.reply(
        `🛡️ *SHIELD ALERT: Mass Invites Blocked!*\n` +
        `👤 User: ${userMention} (\`${user.id}\`)\n` +
        `📨 Multiple Telegram invite links share karna mana hai. Message delete kar diya gaya!`,
        { parse_mode: "Markdown" }
      ).catch(() => null);

      if (warnMsg) {
        setTimeout(() => {
          ctx.api.deleteMessage(chatId, warnMsg.message_id).catch(() => {});
        }, 10000);
      }

      await sql`
        INSERT INTO ai_mod_logs (chat_id, user_id, user_name, flagged_type, action_taken, reason)
        VALUES (${chatId}, ${user.id}, ${userName}, 'MASS_INVITE', 'DELETED', 'Multiple Telegram invite links')
      `.catch(() => {});

      return;
    }
  }

  // 3. Anti-Flood Protection
  if (settings.floodProtectionEnabled) {
    const floodRes = await trackFlood(chatId, user.id);
    if (floodRes.isFlood) {
      await ctx.deleteMessage().catch(() => {});

      const floodKey = `${chatId}:${user.id}`;
      const lastMute = floodMuteCooldown.get(floodKey) || 0;
      if (now - lastMute > 30000) {
        floodMuteCooldown.set(floodKey, now);

        const muteUntil = Math.floor(now / 1000) + 300; // 5 minute mute
        await ctx.restrictChatMember(user.id, { can_send_messages: false }, { until_date: muteUntil }).catch(() => {});

        const muteMsg = await ctx.reply(
          `🌊 *ANTI-FLOOD TRIGGERED!*\n` +
          `👤 User: ${userMention} (\`${user.id}\`)\n` +
          `⚡ Message spam limit exceed karne ki wajah se user ko *5 minute* ke liye mute kar diya gaya!`,
          { parse_mode: "Markdown" }
        ).catch(() => null);

        if (muteMsg) {
          setTimeout(() => {
            ctx.api.deleteMessage(chatId, muteMsg.message_id).catch(() => {});
          }, 15000);
        }

        await sql`
          INSERT INTO ai_mod_logs (chat_id, user_id, user_name, flagged_type, action_taken, reason)
          VALUES (${chatId}, ${user.id}, ${userName}, 'FLOOD', 'MUTED_5M', 'Message flooding detected')
        `.catch(() => {});
      }
      return;
    }
  }

  await next();
}

