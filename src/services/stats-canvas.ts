import { createCanvas, CanvasRenderingContext2D } from "canvas";
import { loadAllFonts } from "../utils/font-loader.js";
import { normalizeFancyUnicode } from "./wrap-canvas.js";

let fontsReady: Promise<void> | null = null;
function ensureFonts(): Promise<void> {
  if (!fontsReady) fontsReady = loadAllFonts().catch(() => {});
  return fontsReady;
}

export interface GroupStatsPayload {
  groupTitle: string;
  totalMessages: number;
  activeChatters: number;
  minDate: Date | null;
  maxDate: Date | null;
  peakHourFormatted: string;
  sender: {
    name: string;
    messageCount: number;
    percent: number;
    rank: number;
  };
  topChatters: Array<{
    name: string;
    count: number;
    percent: number;
  }>;
  distribution: {
    textCount: number;
    mediaCount: number;
    nightPercent: number;
    dayPercent: number;
    eveningPercent: number;
  };
  generatedAt: Date;
}

export function formatTimeSpanDuration(minDate: Date | null, maxDate: Date | null): string {
  if (!minDate || !maxDate) return "Lifetime";
  const diffMs = Math.max(0, maxDate.getTime() - minDate.getTime());
  const diffMins = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays >= 365) {
    const years = (diffDays / 365).toFixed(1);
    return `${years} Years`;
  }
  if (diffDays >= 30) {
    const months = Math.floor(diffDays / 30);
    const remDays = diffDays % 30;
    return remDays > 0 ? `${months}mo ${remDays}d` : `${months} Months`;
  }
  if (diffDays >= 1) {
    const remHours = diffHours % 24;
    return remHours > 0 ? `${diffDays}d ${remHours}h` : `${diffDays} Days`;
  }
  if (diffHours >= 1) {
    const remMins = diffMins % 60;
    return remMins > 0 ? `${diffHours}h ${remMins}m` : `${diffHours} Hours`;
  }
  return `${Math.max(1, diffMins)} Mins`;
}

export function formatISTDate(date: Date, includeYear: boolean = false): string {
  const options: Intl.DateTimeFormatOptions = {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    ...(includeYear ? { year: "numeric" } : {}),
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  };
  return date.toLocaleString("en-US", options);
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: string
): string {
  ctx.save();
  ctx.font = font;
  let clean = normalizeFancyUnicode(text || "").trim();
  if (!clean) {
    ctx.restore();
    return "Member";
  }

  if (ctx.measureText(clean).width <= maxWidth) {
    ctx.restore();
    return clean;
  }

  while (clean.length > 0 && ctx.measureText(clean + "...").width > maxWidth) {
    clean = clean.slice(0, -1);
  }
  ctx.restore();
  return clean ? clean + "..." : "...";
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawGlassCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number = 24,
  fillColor: string = "rgba(18, 24, 38, 0.75)",
  borderColor: string = "rgba(255, 255, 255, 0.08)",
  glowColor?: string
) {
  ctx.save();
  if (glowColor) {
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 4;
  } else {
    ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
  }

  ctx.fillStyle = fillColor;
  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.fill();

  ctx.shadowColor = "transparent";
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Top specular highlight rim
  const rimGrad = ctx.createLinearGradient(x, y, x, y + Math.min(40, h * 0.4));
  rimGrad.addColorStop(0, "rgba(255, 255, 255, 0.15)");
  rimGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.restore();
}

function drawProgressBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  percent: number,
  startColor: string,
  endColor: string,
  bgColor: string = "rgba(255, 255, 255, 0.08)"
) {
  ctx.save();
  // Background track
  ctx.fillStyle = bgColor;
  drawRoundedRect(ctx, x, y, w, h, h / 2);
  ctx.fill();

  // Active progress
  const clampedPct = Math.max(0, Math.min(100, percent));
  if (clampedPct > 0) {
    const fillW = Math.max(h, (w * clampedPct) / 100);
    const grad = ctx.createLinearGradient(x, y, x + fillW, y);
    grad.addColorStop(0, startColor);
    grad.addColorStop(1, endColor);
    ctx.fillStyle = grad;
    drawRoundedRect(ctx, x, y, fillW, h, h / 2);
    ctx.fill();
  }
  ctx.restore();
}

export async function generateGroupStatsImage(data: GroupStatsPayload): Promise<Buffer> {
  await ensureFonts();

  const width = 1080;
  const height = 1540;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  // 1. Deep Futuristic Obsidian Background
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, "#080B14");
  bgGrad.addColorStop(0.35, "#0D1322");
  bgGrad.addColorStop(0.7, "#111429");
  bgGrad.addColorStop(1, "#0A0D18");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Atmospheric Light Glow Auras
  ctx.save();
  // Cyan aura top-left
  const cyanAura = ctx.createRadialGradient(160, 140, 10, 160, 140, 480);
  cyanAura.addColorStop(0, "rgba(6, 182, 212, 0.2)");
  cyanAura.addColorStop(0.6, "rgba(6, 182, 212, 0.05)");
  cyanAura.addColorStop(1, "rgba(6, 182, 212, 0)");
  ctx.fillStyle = cyanAura;
  ctx.fillRect(0, 0, width, height);

  // Electric Violet aura middle-right
  const violetAura = ctx.createRadialGradient(940, 680, 20, 940, 680, 520);
  violetAura.addColorStop(0, "rgba(139, 92, 246, 0.18)");
  violetAura.addColorStop(0.6, "rgba(139, 92, 246, 0.04)");
  violetAura.addColorStop(1, "rgba(139, 92, 246, 0)");
  ctx.fillStyle = violetAura;
  ctx.fillRect(0, 0, width, height);

  // Emerald aura bottom-left
  const emeraldAura = ctx.createRadialGradient(200, 1280, 20, 200, 1280, 450);
  emeraldAura.addColorStop(0, "rgba(16, 185, 129, 0.14)");
  emeraldAura.addColorStop(0.6, "rgba(16, 185, 129, 0.03)");
  emeraldAura.addColorStop(1, "rgba(16, 185, 129, 0)");
  ctx.fillStyle = emeraldAura;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  const padX = 52;
  const contentW = width - padX * 2; // 976px

  // ════════════════════════════════════════════════════════════════════════════
  // 2. HEADER HERO CARD: Group Title + Time Range Window
  // ════════════════════════════════════════════════════════════════════════════
  const headerY = 48;
  const headerH = 220;
  drawGlassCard(
    ctx,
    padX,
    headerY,
    contentW,
    headerH,
    28,
    "rgba(17, 24, 39, 0.8)",
    "rgba(99, 102, 241, 0.4)",
    "rgba(99, 102, 241, 0.15)"
  );

  // Top Telemetry Chip
  ctx.save();
  ctx.fillStyle = "rgba(99, 102, 241, 0.25)";
  drawRoundedRect(ctx, padX + 24, headerY + 22, 360, 30, 15);
  ctx.fill();
  ctx.strokeStyle = "rgba(129, 140, 248, 0.5)";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Green Live Pulse Dot
  ctx.fillStyle = "#10B981";
  ctx.beginPath();
  ctx.arc(padX + 38, headerY + 37, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#C7D2FE";
  ctx.font = 'bold 13px "Noto Sans", Arial, sans-serif';
  ctx.fillText("PAW PAW LIVE TELEMETRY • ACTIVITY PULSE", padX + 50, headerY + 41);
  ctx.restore();

  // Group Title with strict length fitting
  const titleFont = 'bold 34px "Outfit", "Noto Sans", Arial, sans-serif';
  const truncatedTitle = truncateText(ctx, data.groupTitle || "Group Chat", contentW - 56, titleFont);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = titleFont;
  ctx.fillText(truncatedTitle, padX + 24, headerY + 92);

  // Time Window Banner inside Header
  const timeBoxY = headerY + 114;
  const timeBoxH = 80;
  const timeBoxW = contentW - 48;
  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.75)";
  drawRoundedRect(ctx, padX + 24, timeBoxY, timeBoxW, timeBoxH, 18);
  ctx.fill();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.3)";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Time Duration Span Pill (e.g. "14 Days Span")
  const durationStr = formatTimeSpanDuration(data.minDate, data.maxDate);
  const spanPillW = 150;
  ctx.fillStyle = "rgba(6, 182, 212, 0.22)";
  drawRoundedRect(ctx, padX + 24 + timeBoxW - spanPillW - 14, timeBoxY + 14, spanPillW, 28, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(6, 182, 212, 0.55)";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = "#38BDF8";
  ctx.font = 'bold 13px "Noto Sans", Arial, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText(`[ ${durationStr} Span ]`, padX + 24 + timeBoxW - spanPillW / 2 - 14, timeBoxY + 33);
  ctx.textAlign = "left";

  // Time Range Label & Detailed Dates
  ctx.fillStyle = "#94A3B8";
  ctx.font = 'bold 12px "Noto Sans", Arial, sans-serif';
  ctx.fillText("DATA TRACKING TIMEFRAME (IST)", padX + 36, timeBoxY + 28);

  const startFormatted = data.minDate ? formatISTDate(data.minDate, true) : "Initial Setup";
  const endFormatted = data.maxDate ? formatISTDate(data.maxDate, true) : "Current Live";
  const rangeFullText = `${startFormatted}   —>   ${endFormatted}`;
  const rangeTextFont = 'bold 16px "Noto Sans", Arial, sans-serif';
  const clampedRange = truncateText(ctx, rangeFullText, timeBoxW - 40, rangeTextFont);

  ctx.fillStyle = "#38BDF8";
  ctx.font = rangeTextFont;
  ctx.fillText(clampedRange, padX + 36, timeBoxY + 58);
  ctx.restore();

  // ════════════════════════════════════════════════════════════════════════════
  // 3. TOP 3 KPI GRID CARDS
  // ════════════════════════════════════════════════════════════════════════════
  const kpiY = 286;
  const kpiGap = 16;
  const kpiW = (contentW - kpiGap * 2) / 3; // 314.66px
  const kpiH = 145;

  // KPI 1: Messages
  drawGlassCard(
    ctx,
    padX,
    kpiY,
    kpiW,
    kpiH,
    22,
    "rgba(14, 165, 233, 0.09)",
    "rgba(56, 189, 248, 0.35)",
    "rgba(56, 189, 248, 0.12)"
  );
  ctx.fillStyle = "#38BDF8";
  ctx.font = 'bold 13px "Noto Sans", Arial, sans-serif';
  ctx.fillText("TOTAL MESSAGES", padX + 22, kpiY + 36);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = 'bold 34px "Outfit", "Noto Sans", Arial, sans-serif';
  ctx.fillText(data.totalMessages.toLocaleString(), padX + 22, kpiY + 84);

  ctx.fillStyle = "#94A3B8";
  ctx.font = '13px "Noto Sans", Arial, sans-serif';
  ctx.fillText("Logged group messages", padX + 22, kpiY + 116);

  // KPI 2: Active Chatters
  const kpi2X = padX + kpiW + kpiGap;
  drawGlassCard(
    ctx,
    kpi2X,
    kpiY,
    kpiW,
    kpiH,
    22,
    "rgba(168, 85, 247, 0.09)",
    "rgba(192, 132, 252, 0.35)",
    "rgba(192, 132, 252, 0.12)"
  );
  ctx.fillStyle = "#C084FC";
  ctx.font = 'bold 13px "Noto Sans", Arial, sans-serif';
  ctx.fillText("ACTIVE MEMBERS", kpi2X + 22, kpiY + 36);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = 'bold 34px "Outfit", "Noto Sans", Arial, sans-serif';
  ctx.fillText(data.activeChatters.toLocaleString(), kpi2X + 22, kpiY + 84);

  ctx.fillStyle = "#94A3B8";
  ctx.font = '13px "Noto Sans", Arial, sans-serif';
  ctx.fillText("Unique active contributors", kpi2X + 22, kpiY + 116);

  // KPI 3: Peak Activity Hour (IST)
  const kpi3X = kpi2X + kpiW + kpiGap;
  drawGlassCard(
    ctx,
    kpi3X,
    kpiY,
    kpiW,
    kpiH,
    22,
    "rgba(245, 158, 11, 0.09)",
    "rgba(251, 191, 36, 0.35)",
    "rgba(251, 191, 36, 0.12)"
  );
  ctx.fillStyle = "#FBBF24";
  ctx.font = 'bold 13px "Noto Sans", Arial, sans-serif';
  ctx.fillText("PEAK ACTIVITY (IST)", kpi3X + 22, kpiY + 36);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = 'bold 21px "Outfit", "Noto Sans", Arial, sans-serif';
  const peakText = truncateText(ctx, data.peakHourFormatted, kpiW - 44, 'bold 21px "Outfit", "Noto Sans", Arial, sans-serif');
  ctx.fillText(peakText, kpi3X + 22, kpiY + 84);

  ctx.fillStyle = "#94A3B8";
  ctx.font = '13px "Noto Sans", Arial, sans-serif';
  ctx.fillText("Highest message volume", kpi3X + 22, kpiY + 116);

  // ════════════════════════════════════════════════════════════════════════════
  // 4. SENDER ACTIVITY SPOTLIGHT CARD
  // ════════════════════════════════════════════════════════════════════════════
  const memberY = 448;
  const memberH = 175;
  drawGlassCard(
    ctx,
    padX,
    memberY,
    contentW,
    memberH,
    24,
    "rgba(15, 23, 42, 0.8)",
    "rgba(56, 189, 248, 0.4)",
    "rgba(56, 189, 248, 0.12)"
  );

  // Rank Badge Pill on Top-Right
  const rankBadgeW = 160;
  const rankBadgeX = padX + contentW - rankBadgeW - 24;
  ctx.save();
  ctx.fillStyle = "rgba(56, 189, 248, 0.22)";
  drawRoundedRect(ctx, rankBadgeX, memberY + 20, rankBadgeW, 30, 15);
  ctx.fill();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = "#38BDF8";
  ctx.font = 'bold 13px "Noto Sans", Arial, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText(`[ RANK #${data.sender.rank || 1} ]`, rankBadgeX + rankBadgeW / 2, memberY + 40);
  ctx.restore();

  // Member Label & Name
  ctx.fillStyle = "#94A3B8";
  ctx.font = 'bold 12px "Noto Sans", Arial, sans-serif';
  ctx.fillText("YOUR PERSONAL CONTRIBUTION", padX + 24, memberY + 34);

  const senderNameFont = 'bold 26px "Outfit", "Noto Sans", Arial, sans-serif';
  const maxSenderNameW = contentW - rankBadgeW - 80;
  const cleanSenderName = truncateText(ctx, data.sender.name || "Member", maxSenderNameW, senderNameFont);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = senderNameFont;
  ctx.fillText(cleanSenderName, padX + 24, memberY + 74);

  // Member Stat Numbers
  ctx.fillStyle = "#E2E8F0";
  ctx.font = '600 17px "Noto Sans", Arial, sans-serif';
  ctx.fillText(
    `${data.sender.messageCount.toLocaleString()} msgs  •  ${data.sender.percent}% of group volume`,
    padX + 24,
    memberY + 106
  );

  // Progress Bar for Sender
  drawProgressBar(
    ctx,
    padX + 24,
    memberY + 128,
    contentW - 48,
    18,
    data.sender.percent,
    "#00E5FF",
    "#3B82F6"
  );

  // ════════════════════════════════════════════════════════════════════════════
  // 5. TOP 5 CHATTERS LEADERBOARD
  // ════════════════════════════════════════════════════════════════════════════
  const leadY = 640;
  const leadH = 460;
  drawGlassCard(
    ctx,
    padX,
    leadY,
    contentW,
    leadH,
    28,
    "rgba(15, 23, 42, 0.75)",
    "rgba(168, 85, 247, 0.35)",
    "rgba(168, 85, 247, 0.1)"
  );

  ctx.fillStyle = "#F1F5F9";
  ctx.font = 'bold 21px "Outfit", "Noto Sans", Arial, sans-serif';
  ctx.fillText("TOP CHATTERS LEADERBOARD", padX + 28, leadY + 44);

  ctx.fillStyle = "#94A3B8";
  ctx.font = '13px "Noto Sans", Arial, sans-serif';
  ctx.textAlign = "right";
  ctx.fillText("Traffic Share", padX + contentW - 28, leadY + 44);
  ctx.textAlign = "left";

  const rowCount = Math.min(5, Math.max(1, data.topChatters.length));
  const rowH = 70;
  const maxTopCount = Math.max(1, data.topChatters[0]?.count || 1);

  const rankThemes = [
    { badgeBg: "rgba(245, 158, 11, 0.25)", border: "rgba(251, 191, 36, 0.6)", text: "#FDE047", icon: "#1 TOP", barStart: "#F59E0B", barEnd: "#FBBF24" },
    { badgeBg: "rgba(6, 182, 212, 0.22)", border: "rgba(56, 189, 248, 0.5)", text: "#38BDF8", icon: "#2", barStart: "#0284C7", barEnd: "#38BDF8" },
    { badgeBg: "rgba(249, 115, 22, 0.22)", border: "rgba(251, 146, 60, 0.5)", text: "#FB923C", icon: "#3", barStart: "#EA580C", barEnd: "#FB923C" },
    { badgeBg: "rgba(168, 85, 247, 0.18)", border: "rgba(192, 132, 252, 0.4)", text: "#C084FC", icon: "#4", barStart: "#7C3AED", barEnd: "#C084FC" },
    { badgeBg: "rgba(100, 116, 139, 0.18)", border: "rgba(148, 163, 184, 0.35)", text: "#CBD5E1", icon: "#5", barStart: "#475569", barEnd: "#94A3B8" },
  ];

  data.topChatters.slice(0, 5).forEach((chatter, idx) => {
    const rowY = leadY + 66 + idx * rowH;
    const theme = rankThemes[idx] || rankThemes[4];

    drawGlassCard(
      ctx,
      padX + 20,
      rowY,
      contentW - 40,
      60,
      16,
      idx === 0 ? "rgba(245, 158, 11, 0.08)" : "rgba(255, 255, 255, 0.025)",
      theme.border
    );

    // Rank Badge Pill
    const badgeW = idx === 0 ? 68 : 46;
    ctx.save();
    ctx.fillStyle = theme.badgeBg;
    drawRoundedRect(ctx, padX + 32, rowY + 15, badgeW, 30, 15);
    ctx.fill();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = theme.text;
    ctx.font = 'bold 13px "Noto Sans", Arial, sans-serif';
    ctx.textAlign = "center";
    ctx.fillText(theme.icon, padX + 32 + badgeW / 2, rowY + 35);
    ctx.textAlign = "left";
    ctx.restore();

    // Right-side Stats (Messages & Percentage)
    const rightStatX = padX + contentW - 40;
    ctx.save();
    ctx.textAlign = "right";
    ctx.fillStyle = "#FFFFFF";
    ctx.font = 'bold 18px "Outfit", "Noto Sans", Arial, sans-serif';
    ctx.fillText(`${chatter.count.toLocaleString()} msgs`, rightStatX, rowY + 27);

    ctx.fillStyle = "#94A3B8";
    ctx.font = '12px "Noto Sans", Arial, sans-serif';
    ctx.fillText(`${chatter.percent}% share`, rightStatX, rowY + 46);
    ctx.restore();

    // Name with strict bounding to avoid overlap with right stats
    const nameStartX = padX + 32 + badgeW + 16;
    const availableNameW = contentW - 40 - (32 + badgeW + 16) - 145; // generous safety margin
    const rowNameFont = 'bold 17px "Noto Sans", Arial, sans-serif';
    const cleanName = truncateText(ctx, chatter.name || "Member", availableNameW, rowNameFont);

    ctx.fillStyle = idx === 0 ? "#FDE047" : "#F8FAFC";
    ctx.font = rowNameFont;
    ctx.fillText(cleanName, nameStartX, rowY + 27);

    // Progress Bar under Name
    const barTrackW = availableNameW;
    const chatterBarPct = Math.max(2, (chatter.count / maxTopCount) * 100);
    drawProgressBar(
      ctx,
      nameStartX,
      rowY + 37,
      barTrackW,
      7,
      chatterBarPct,
      theme.barStart,
      theme.barEnd
    );
  });

  // ════════════════════════════════════════════════════════════════════════════
  // 6. CONTENT DISTRIBUTION & ACTIVITY RHYTHM (2 Bento Boxes)
  // ════════════════════════════════════════════════════════════════════════════
  const distY = 1118;
  const distW = (contentW - 16) / 2; // 480px
  const distH = 295;

  // Box A: Media vs Text Content Mix
  drawGlassCard(
    ctx,
    padX,
    distY,
    distW,
    distH,
    24,
    "rgba(15, 23, 42, 0.8)",
    "rgba(56, 189, 248, 0.35)",
    "rgba(56, 189, 248, 0.1)"
  );
  ctx.fillStyle = "#38BDF8";
  ctx.font = 'bold 18px "Outfit", "Noto Sans", Arial, sans-serif';
  ctx.fillText("Content Mix", padX + 24, distY + 38);

  const textPct = data.totalMessages > 0 ? Math.round((data.distribution.textCount / data.totalMessages) * 100) : 100;
  const mediaPct = Math.max(0, 100 - textPct);

  // Text Row
  ctx.fillStyle = "#FFFFFF";
  ctx.font = 'bold 16px "Noto Sans", Arial, sans-serif';
  ctx.fillText("Text Messages", padX + 24, distY + 80);
  ctx.textAlign = "right";
  ctx.fillStyle = "#38BDF8";
  ctx.font = 'bold 16px "Noto Sans", Arial, sans-serif';
  ctx.fillText(`${textPct}%`, padX + distW - 24, distY + 80);
  ctx.textAlign = "left";

  drawProgressBar(ctx, padX + 24, distY + 92, distW - 48, 12, textPct, "#00E5FF", "#3B82F6");

  ctx.fillStyle = "#94A3B8";
  ctx.font = '13px "Noto Sans", Arial, sans-serif';
  ctx.fillText(`${data.distribution.textCount.toLocaleString()} pure chat messages`, padX + 24, distY + 124);

  // Media Row
  ctx.fillStyle = "#FFFFFF";
  ctx.font = 'bold 16px "Noto Sans", Arial, sans-serif';
  ctx.fillText("Media, Stickers & Voice", padX + 24, distY + 175);
  ctx.textAlign = "right";
  ctx.fillStyle = "#F43F5E";
  ctx.font = 'bold 16px "Noto Sans", Arial, sans-serif';
  ctx.fillText(`${mediaPct}%`, padX + distW - 24, distY + 175);
  ctx.textAlign = "left";

  drawProgressBar(ctx, padX + 24, distY + 187, distW - 48, 12, mediaPct, "#FB7185", "#E11D48");

  ctx.fillStyle = "#94A3B8";
  ctx.font = '13px "Noto Sans", Arial, sans-serif';
  ctx.fillText(`${data.distribution.mediaCount.toLocaleString()} media & rich items`, padX + 24, distY + 219);

  // Summary Pill at bottom of Content Mix
  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
  drawRoundedRect(ctx, padX + 24, distY + 242, distW - 48, 36, 12);
  ctx.fill();
  ctx.fillStyle = "#CBD5E1";
  ctx.font = '13px "Noto Sans", Arial, sans-serif';
  ctx.fillText(`Ratio: ${textPct}% Text  /  ${mediaPct}% Visuals`, padX + 38, distY + 265);
  ctx.restore();

  // Box B: Daily Rhythm (IST)
  const dist2X = padX + distW + 16;
  drawGlassCard(
    ctx,
    dist2X,
    distY,
    distW,
    distH,
    24,
    "rgba(15, 23, 42, 0.8)",
    "rgba(244, 63, 94, 0.35)",
    "rgba(244, 63, 94, 0.1)"
  );
  ctx.fillStyle = "#FB7185";
  ctx.font = 'bold 18px "Outfit", "Noto Sans", Arial, sans-serif';
  ctx.fillText("Daily Rhythm (IST)", dist2X + 24, distY + 38);

  // Night Owls Row
  ctx.fillStyle = "#FFFFFF";
  ctx.font = 'bold 15px "Noto Sans", Arial, sans-serif';
  ctx.fillText("Night Owls (11 PM - 6 AM)", dist2X + 24, distY + 76);
  ctx.textAlign = "right";
  ctx.fillStyle = "#A855F7";
  ctx.fillText(`${data.distribution.nightPercent}%`, dist2X + distW - 24, distY + 76);
  ctx.textAlign = "left";
  drawProgressBar(ctx, dist2X + 24, distY + 86, distW - 48, 8, data.distribution.nightPercent, "#7C3AED", "#C084FC");

  // Daytime Traffic Row
  ctx.fillStyle = "#FFFFFF";
  ctx.font = 'bold 15px "Noto Sans", Arial, sans-serif';
  ctx.fillText("Daytime Traffic (6 AM - 6 PM)", dist2X + 24, distY + 128);
  ctx.textAlign = "right";
  ctx.fillStyle = "#38BDF8";
  ctx.fillText(`${data.distribution.dayPercent}%`, dist2X + distW - 24, distY + 128);
  ctx.textAlign = "left";
  drawProgressBar(ctx, dist2X + 24, distY + 138, distW - 48, 8, data.distribution.dayPercent, "#0284C7", "#38BDF8");

  // Evening Hours Row
  ctx.fillStyle = "#FFFFFF";
  ctx.font = 'bold 15px "Noto Sans", Arial, sans-serif';
  ctx.fillText("Evening Prime (6 PM - 11 PM)", dist2X + 24, distY + 180);
  ctx.textAlign = "right";
  ctx.fillStyle = "#F59E0B";
  ctx.fillText(`${data.distribution.eveningPercent}%`, dist2X + distW - 24, distY + 180);
  ctx.textAlign = "left";
  drawProgressBar(ctx, dist2X + 24, distY + 190, distW - 48, 8, data.distribution.eveningPercent, "#D97706", "#FBBF24");

  // Snapshot Timestamp Pill at bottom of Rhythm Box
  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
  drawRoundedRect(ctx, dist2X + 24, distY + 242, distW - 48, 36, 12);
  ctx.fill();
  ctx.fillStyle = "#94A3B8";
  ctx.font = '12px "Noto Sans", Arial, sans-serif';
  ctx.fillText(`Generated: ${formatISTDate(data.generatedAt, true)}`, dist2X + 34, distY + 265);
  ctx.restore();

  // ════════════════════════════════════════════════════════════════════════════
  // 7. FOOTER BRAND BAR
  // ════════════════════════════════════════════════════════════════════════════
  ctx.fillStyle = "#64748B";
  ctx.font = '14px "Noto Sans", Arial, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText(
    "Paw Paw Bot Analytics • Realtime Cloud Telemetry • @PawPawKitten_bot",
    width / 2,
    1480
  );

  return canvas.toBuffer("image/png");
}


