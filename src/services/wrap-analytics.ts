import { sql } from "../db/index.js";

export interface TopChatter {
  userId: number;
  firstName: string;
  username: string | null;
  msgCount: number;
  percentage: number;
}

export interface AwardWinner {
  awardKey: string;
  title: string;
  icon: string;
  userId: number;
  firstName: string;
  username: string | null;
  detail: string;
}

export interface EmojiCount {
  emoji: string;
  name: string;
  count: number;
  percentage: number;
}

export interface TimeSlotDistribution {
  morning: number;    // 06:00 - 11:59
  afternoon: number;  // 12:00 - 17:59
  evening: number;    // 18:00 - 23:59
  midnight: number;   // 00:00 - 05:59
  peakPeriodName: string;
}

export interface GroupWrappedData {
  groupId: number;
  groupTitle: string;
  period: "daily" | "weekly" | "monthly" | "all";
  totalMsgs: number;
  totalChatters: number;
  topChatters: TopChatter[];
  awards: AwardWinner[];
  topEmojis: EmojiCount[];
  timeDistribution: TimeSlotDistribution;
  groupVibe: string;
  vibeTagline: string;
  peakHourStr: string;
}

const EMOJI_NAME_MAP: Record<string, string> = {
  "🔥": "FIRE",
  "💀": "SKULL",
  "😂": "JOY",
  "🤣": "ROFL",
  "❤️": "HEART",
  "💖": "SPARKLE",
  "🥰": "LOVE",
  "😍": "HEART EYES",
  "😭": "SOB",
  "👍": "LIKE",
  "✨": "SPARKLES",
  "💯": "100",
  "⚡": "ZAP",
  "🐱": "CAT",
  "🚀": "ROCKET",
  "🗿": "MOAI",
  "👑": "CROWN",
  "💩": "POOP",
  "🤡": "CLOWN",
  "👀": "EYES",
  "🥺": "PLEADING",
  "😎": "COOL",
  "🤝": "HANDSHAKE",
  "🎉": "PARTY",
  "🌟": "STAR",
  "😔": "SAD",
};

/**
 * Accurately fetches group wrapped statistics from PostgreSQL database
 * strictly isolated to the specified group chat ID.
 */
export async function fetchGroupWrappedData(
  groupId: number,
  groupTitle: string,
  period: "daily" | "weekly" | "monthly" | "all" = "all"
): Promise<GroupWrappedData> {
  // Strict check: Group ID must be numeric
  const cleanGroupId = Math.floor(Number(groupId));

  let intervalClause = sql``;
  if (period === "daily") {
    intervalClause = sql` AND cm.created_at >= now() - INTERVAL '24 hours'`;
  } else if (period === "weekly") {
    intervalClause = sql` AND cm.created_at >= now() - INTERVAL '7 days'`;
  } else if (period === "monthly") {
    intervalClause = sql` AND cm.created_at >= now() - INTERVAL '30 days'`;
  }

  // Filter out pure number spam (cricket score noise) and bot messages
  const baseFilter = sql`cm.group_id = ${cleanGroupId} AND cm.is_from_bot = FALSE AND cm.user_id > 0 AND (cm.message IS NULL OR cm.message !~ '^[0-9 ,./+_#!%*()=\\-]+$') ${intervalClause}`;

  // 1. Group Totals (Excludes bot & system messages & number spam)
  const [totalStats] = await sql`
    SELECT 
      COUNT(*)::integer as total_msgs, 
      COUNT(DISTINCT cm.user_id)::integer as total_chatters
    FROM chat_messages cm
    WHERE ${baseFilter}
  `;

  const totalMsgs = Number(totalStats?.total_msgs || 0);
  const totalChatters = Number(totalStats?.total_chatters || 0);

  // 2. Top 5 MVP Chatters (Grouped strictly by user_id within THIS group)
  const topChatterRows = await sql`
    SELECT 
      cm.user_id,
      COALESCE(MAX(NULLIF(u.first_name, '')), MAX(NULLIF(cm.first_name, '')), 'Member') as first_name,
      COALESCE(MAX(NULLIF(u.username, '')), MAX(NULLIF(cm.username, '')), '') as username,
      COUNT(*)::integer as msg_count
    FROM chat_messages cm
    LEFT JOIN users u ON cm.user_id = u.telegram_id
    WHERE ${baseFilter}
    GROUP BY cm.user_id
    ORDER BY msg_count DESC
    LIMIT 5
  `;

  const topChatters: TopChatter[] = topChatterRows.map((r: any) => {
    const count = Number(r.msg_count || 0);
    const pct = totalMsgs > 0 ? Math.round((count / totalMsgs) * 100) : 0;
    return {
      userId: Number(r.user_id),
      firstName: r.first_name || "Member",
      username: r.username || null,
      msgCount: count,
      percentage: pct,
    };
  });

  // 3. Superlative Awards (Calculated strictly per user_id in this group)
  const awards: AwardWinner[] = [];

  // A. Night Owl (1 AM - 5 AM IST)
  const nightOwlRows = await sql`
    SELECT 
      cm.user_id,
      COALESCE(MAX(NULLIF(u.first_name, '')), MAX(NULLIF(cm.first_name, '')), 'Night Rider') as first_name,
      COALESCE(MAX(NULLIF(u.username, '')), MAX(NULLIF(cm.username, '')), '') as username,
      COUNT(*)::integer as night_count
    FROM chat_messages cm
    LEFT JOIN users u ON cm.user_id = u.telegram_id
    WHERE ${baseFilter}
      AND EXTRACT(HOUR FROM cm.created_at AT TIME ZONE 'Asia/Kolkata') BETWEEN 1 AND 5
    GROUP BY cm.user_id
    ORDER BY night_count DESC
    LIMIT 1
  `;
  if (nightOwlRows.length > 0 && Number(nightOwlRows[0].night_count) > 0) {
    const r = nightOwlRows[0];
    awards.push({
      awardKey: "night_owl",
      title: "Night Owl",
      icon: "🦉",
      userId: Number(r.user_id),
      firstName: r.first_name,
      username: r.username || null,
      detail: `${r.night_count} late-night msgs`,
    });
  }

  // B. Yap Master (Total words spoken)
  const yapMasterRows = await sql`
    SELECT 
      cm.user_id,
      COALESCE(MAX(NULLIF(u.first_name, '')), MAX(NULLIF(cm.first_name, '')), 'Yap Master') as first_name,
      COALESCE(MAX(NULLIF(u.username, '')), MAX(NULLIF(cm.username, '')), '') as username,
      SUM(
        CASE 
          WHEN TRIM(cm.message) = '' OR cm.message IS NULL THEN 0
          ELSE ARRAY_LENGTH(REGEXP_SPLIT_TO_ARRAY(TRIM(cm.message), '\\s+'), 1)
        END
      )::integer as total_words
    FROM chat_messages cm
    LEFT JOIN users u ON cm.user_id = u.telegram_id
    WHERE ${baseFilter}
    GROUP BY cm.user_id
    HAVING SUM(CASE WHEN TRIM(cm.message) = '' OR cm.message IS NULL THEN 0 ELSE ARRAY_LENGTH(REGEXP_SPLIT_TO_ARRAY(TRIM(cm.message), '\\s+'), 1) END) > 0
    ORDER BY total_words DESC
    LIMIT 1
  `;
  if (yapMasterRows.length > 0 && Number(yapMasterRows[0].total_words) > 0) {
    const r = yapMasterRows[0];
    awards.push({
      awardKey: "yap_master",
      title: "Yap Master",
      icon: "🗣️",
      userId: Number(r.user_id),
      firstName: r.first_name,
      username: r.username || null,
      detail: `${r.total_words} words spoken`,
    });
  }

  // C. Hype Champion (High intensity & emoji count)
  const hypeManRows = await sql`
    SELECT 
      cm.user_id,
      COALESCE(MAX(NULLIF(u.first_name, '')), MAX(NULLIF(cm.first_name, '')), 'Hype Champion') as first_name,
      COALESCE(MAX(NULLIF(u.username, '')), MAX(NULLIF(cm.username, '')), '') as username,
      COUNT(*)::integer as hype_count
    FROM chat_messages cm
    LEFT JOIN users u ON cm.user_id = u.telegram_id
    WHERE ${baseFilter}
      AND cm.message ~* '[!🔥😍❤️🎉🚀✨🤣💯⚡]'
    GROUP BY cm.user_id
    ORDER BY hype_count DESC
    LIMIT 1
  `;
  if (hypeManRows.length > 0 && Number(hypeManRows[0].hype_count) > 0) {
    const r = hypeManRows[0];
    awards.push({
      awardKey: "hype_man",
      title: "Hype Champion",
      icon: "🔥",
      userId: Number(r.user_id),
      firstName: r.first_name,
      username: r.username || null,
      detail: `${r.hype_count} hype messages`,
    });
  }

  // D. Media & Sticker Addict
  const mediaKingRows = await sql`
    SELECT 
      cm.user_id,
      COALESCE(MAX(NULLIF(u.first_name, '')), MAX(NULLIF(cm.first_name, '')), 'Media Addict') as first_name,
      COALESCE(MAX(NULLIF(u.username, '')), MAX(NULLIF(cm.username, '')), '') as username,
      COUNT(*)::integer as media_count
    FROM chat_messages cm
    LEFT JOIN users u ON cm.user_id = u.telegram_id
    WHERE ${baseFilter}
      AND (cm.sticker_file_id IS NOT NULL OR cm.photo_file_id IS NOT NULL OR cm.media_url IS NOT NULL OR cm.message ~* 'sticker|photo|video|gif')
    GROUP BY cm.user_id
    ORDER BY media_count DESC
    LIMIT 1
  `;
  if (mediaKingRows.length > 0 && Number(mediaKingRows[0].media_count) > 0) {
    const r = mediaKingRows[0];
    awards.push({
      awardKey: "media_king",
      title: "Media King",
      icon: "🎨",
      userId: Number(r.user_id),
      firstName: r.first_name,
      username: r.username || null,
      detail: `${r.media_count} media shared`,
    });
  }

  // E. Simp & Romantic Award
  const simpRows = await sql`
    SELECT 
      cm.user_id,
      COALESCE(MAX(NULLIF(u.first_name, '')), MAX(NULLIF(cm.first_name, '')), 'Romantic Soul') as first_name,
      COALESCE(MAX(NULLIF(u.username, '')), MAX(NULLIF(cm.username, '')), '') as username,
      COUNT(*)::integer as simp_count
    FROM chat_messages cm
    LEFT JOIN users u ON cm.user_id = u.telegram_id
    WHERE ${baseFilter}
      AND cm.message ~* '[❤️💖💕😍😘🥰💘💝🌸]'
    GROUP BY cm.user_id
    ORDER BY simp_count DESC
    LIMIT 1
  `;
  if (simpRows.length > 0 && Number(simpRows[0].simp_count) > 0) {
    const r = simpRows[0];
    awards.push({
      awardKey: "simp_award",
      title: "Certified Simp",
      icon: "💖",
      userId: Number(r.user_id),
      firstName: r.first_name,
      username: r.username || null,
      detail: `${r.simp_count} love messages`,
    });
  }

  // F. Chat Catalyst / Reply King
  const catalystRows = await sql`
    SELECT 
      cm.user_id,
      COALESCE(MAX(NULLIF(u.first_name, '')), MAX(NULLIF(cm.first_name, '')), 'Chat Catalyst') as first_name,
      COALESCE(MAX(NULLIF(u.username, '')), MAX(NULLIF(cm.username, '')), '') as username,
      COUNT(*)::integer as reply_count
    FROM chat_messages cm
    LEFT JOIN users u ON cm.user_id = u.telegram_id
    WHERE ${baseFilter}
      AND (cm.reply_to IS NOT NULL OR cm.reply_to_msg_id IS NOT NULL)
    GROUP BY cm.user_id
    ORDER BY reply_count DESC
    LIMIT 1
  `;
  if (catalystRows.length > 0 && Number(catalystRows[0].reply_count) > 0) {
    const r = catalystRows[0];
    awards.push({
      awardKey: "chat_catalyst",
      title: "Chat Catalyst",
      icon: "⚡",
      userId: Number(r.user_id),
      firstName: r.first_name,
      username: r.username || null,
      detail: `${r.reply_count} active replies`,
    });
  }

  // Fallback awards if less than 6 to ensure grid is always full and balanced
  if (awards.length < 6 && topChatters.length > 0) {
    const backupTitles = [
      { key: "squad_mvp", title: "Squad MVP", icon: "👑", detail: "Top contributor" },
      { key: "loyal_member", title: "Loyal Pillar", icon: "🛡️", detail: "Constant presence" },
      { key: "vibe_keeper", title: "Vibe Keeper", icon: "✨", detail: "Positive energy" },
      { key: "quick_draw", title: "Quick Responder", icon: "⚡", detail: "Fast active replies" },
    ];
    let bIdx = 0;
    while (awards.length < 6 && bIdx < backupTitles.length) {
      const b = backupTitles[bIdx++];
      const chatter = topChatters[awards.length % topChatters.length];
      if (chatter && !awards.some(a => a.awardKey === b.key)) {
        awards.push({
          awardKey: b.key,
          title: b.title,
          icon: b.icon,
          userId: chatter.userId,
          firstName: chatter.firstName,
          username: chatter.username,
          detail: `${chatter.msgCount} msgs • ${b.detail}`,
        });
      }
    }
  }

  // 4. Accurate Emoji Analytics
  const emojiRows = await sql`
    SELECT cm.message
    FROM chat_messages cm
    WHERE ${baseFilter} AND cm.message IS NOT NULL
    ORDER BY cm.id DESC
    LIMIT 1500
  `;

  const emojiCountsMap = new Map<string, number>();
  const emojiRegex = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}]/gu;

  for (const row of emojiRows) {
    if (!row.message) continue;
    const matches = row.message.match(emojiRegex);
    if (matches) {
      for (const emoji of matches) {
        emojiCountsMap.set(emoji, (emojiCountsMap.get(emoji) || 0) + 1);
      }
    }
  }

  const sortedEmojis = Array.from(emojiCountsMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const totalEmojiMatches = sortedEmojis.reduce((acc, curr) => acc + curr[1], 0);

  const topEmojis: EmojiCount[] = sortedEmojis.map(([emoji, count]) => ({
    emoji,
    name: EMOJI_NAME_MAP[emoji] || "EMOJI",
    count,
    percentage: totalEmojiMatches > 0 ? Math.round((count / totalEmojiMatches) * 100) : 0,
  }));

  // Fallback emojis if group has no emojis logged
  if (topEmojis.length === 0) {
    topEmojis.push(
      { emoji: "🔥", name: "FIRE", count: 1, percentage: 40 },
      { emoji: "😂", name: "JOY", count: 1, percentage: 30 },
      { emoji: "✨", name: "SPARKLE", count: 1, percentage: 20 },
      { emoji: "💬", name: "CHAT", count: 1, percentage: 10 }
    );
  }

  // 5. Accurate Time Distribution & Peak Hour (Asia/Kolkata timezone)
  const timeSlots = await sql`
    SELECT 
      SUM(CASE WHEN EXTRACT(HOUR FROM cm.created_at AT TIME ZONE 'Asia/Kolkata') BETWEEN 6 AND 11 THEN 1 ELSE 0 END)::integer as morning,
      SUM(CASE WHEN EXTRACT(HOUR FROM cm.created_at AT TIME ZONE 'Asia/Kolkata') BETWEEN 12 AND 17 THEN 1 ELSE 0 END)::integer as afternoon,
      SUM(CASE WHEN EXTRACT(HOUR FROM cm.created_at AT TIME ZONE 'Asia/Kolkata') BETWEEN 18 AND 23 THEN 1 ELSE 0 END)::integer as evening,
      SUM(CASE WHEN EXTRACT(HOUR FROM cm.created_at AT TIME ZONE 'Asia/Kolkata') BETWEEN 0 AND 5 THEN 1 ELSE 0 END)::integer as midnight
    FROM chat_messages cm
    WHERE ${baseFilter}
  `;

  const morning = Number(timeSlots[0]?.morning || 0);
  const afternoon = Number(timeSlots[0]?.afternoon || 0);
  const evening = Number(timeSlots[0]?.evening || 0);
  const midnight = Number(timeSlots[0]?.midnight || 0);

  let peakPeriodName = "Night Owls";
  let maxVal = midnight;
  if (evening > maxVal) { maxVal = evening; peakPeriodName = "Evening Rush"; }
  if (afternoon > maxVal) { maxVal = afternoon; peakPeriodName = "Afternoon Peak"; }
  if (morning > maxVal) { maxVal = morning; peakPeriodName = "Early Birds"; }

  const timeDistribution: TimeSlotDistribution = {
    morning,
    afternoon,
    evening,
    midnight,
    peakPeriodName,
  };

  const peakHourRows = await sql`
    SELECT EXTRACT(HOUR FROM cm.created_at AT TIME ZONE 'Asia/Kolkata')::integer as hr, COUNT(*)::integer as cnt
    FROM chat_messages cm
    WHERE ${baseFilter}
    GROUP BY hr
    ORDER BY cnt DESC
    LIMIT 1
  `;

  let peakHourStr = "11 PM IST";
  if (peakHourRows.length > 0) {
    const hr = Number(peakHourRows[0].hr);
    const ampm = hr >= 12 ? "PM" : "AM";
    const displayHr = hr % 12 === 0 ? 12 : hr % 12;
    peakHourStr = `${displayHr} ${ampm} IST`;
  }

  // 6. Dynamic Group Vibe Diagnosis
  let groupVibe = "99% Unfiltered Chaos";
  let vibeTagline = "Unstoppable yapping & non-stop energy ⚡";

  if (totalMsgs < 20) {
    groupVibe = "Fresh Rising Squad 🚀";
    vibeTagline = "Building the foundation for legendary yaps!";
  } else if (midnight > morning && midnight > afternoon && midnight > evening) {
    groupVibe = "Midnight Philosophical Society 🌙";
    vibeTagline = "Deep 3 AM thoughts & late night conversations.";
  } else if (topEmojis.some((e) => e.emoji === "💀" || e.emoji === "🤣" || e.emoji === "😂")) {
    groupVibe = "Savage Comedy Central 💀";
    vibeTagline = "High-voltage laughs, jokes & non-stop banter.";
  } else if (topEmojis.some((e) => e.emoji === "❤️" || e.emoji === "💖" || e.emoji === "🥰")) {
    groupVibe = "Wholesome Heart Lounge 💖";
    vibeTagline = "Warm vibes, supportive energy & great friends.";
  }

  return {
    groupId: cleanGroupId,
    groupTitle,
    period,
    totalMsgs,
    totalChatters,
    topChatters,
    awards,
    topEmojis,
    timeDistribution,
    groupVibe,
    vibeTagline,
    peakHourStr,
  };
}

