import { createCanvas, CanvasRenderingContext2D } from "canvas";
import { GroupWrappedData } from "./wrap-analytics.js";
import { loadAllFonts } from "../utils/font-loader.js";

let fontsReady: Promise<void> | null = null;
function ensureFonts(): Promise<void> {
  if (!fontsReady) fontsReady = loadAllFonts().catch(() => {});
  return fontsReady;
}

export function normalizeFancyUnicode(str: string): string {
  if (!str) return "";
  // 1. Normalize compatibility characters (Math bold, Fraktur, Fullwidth, etc.)
  let normalized = str.normalize("NFKD");

  // 2. Map small caps characters (e.g. ᴀʟᴏᴋ -> ALOK)
  const smallCapsMap: Record<string, string> = {
    'ᴀ': 'A', 'ʙ': 'B', 'ᴄ': 'C', 'ᴅ': 'D', 'ᴇ': 'E', 'ꜰ': 'F', 'ɢ': 'G',
    'ʜ': 'H', 'ɪ': 'I', 'ᴊ': 'J', 'ᴋ': 'K', 'ʟ': 'L', 'ᴍ': 'M', 'ɴ': 'N',
    'ᴏ': 'O', 'ᴘ': 'P', 'ǫ': 'Q', 'ʀ': 'R', 'ꜱ': 'S', 'ᴛ': 'T', 'ᴜ': 'U',
    'ᴠ': 'V', 'ᴡ': 'W', 'x': 'X', 'ʏ': 'Y', 'ᴢ': 'Z'
  };
  normalized = normalized.replace(/[ᴀ-ᴢǫ]/gu, (ch) => smallCapsMap[ch] || ch);

  // 3. Remove non-printable / unrenderable surrogate artifacts if any
  normalized = normalized.replace(/[\uD800-\uDFFF]/g, "");

  // 4. Strip emojis for canvas text render if fonts don't support color emoji
  normalized = normalized.replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{2B50}\u{2B06}]/gu, '').trim();

  return normalized.trim();
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBentoBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number = 28,
  bgColor: string = "#1E293B",
  textColor: string = "#FFFFFF"
) {
  ctx.save();
  // Drop Shadow for 3D pop effect
  ctx.shadowColor = "rgba(0, 0, 0, 0.4)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 12;
  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.restore();

  // Inner subtle highlight
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = textColor;
}

function drawGradientBackground(ctx: CanvasRenderingContext2D, width: number, height: number) {
  ctx.fillStyle = "#09090B"; // Deep zinc/black
  ctx.fillRect(0, 0, width, height);

  // Soft radiant orbs in background
  const glow1 = ctx.createRadialGradient(200, 200, 0, 200, 200, 800);
  glow1.addColorStop(0, "rgba(59, 130, 246, 0.15)"); // Blue
  glow1.addColorStop(1, "transparent");
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, width, height);

  const glow2 = ctx.createRadialGradient(width - 200, height - 300, 0, width - 200, height - 300, 900);
  glow2.addColorStop(0, "rgba(236, 72, 153, 0.15)"); // Pink
  glow2.addColorStop(1, "transparent");
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, width, height);
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (!text) return "";
  if (ctx.measureText(text).width <= maxWidth) return text;
  let truncated = text;
  while (truncated.length > 0 && ctx.measureText(truncated + "...").width > maxWidth) {
    truncated = truncated.substring(0, truncated.length - 1);
  }
  return truncated + "...";
}

// ═══════════════════════════════════════
//  PURE CANVAS VECTOR ICON DRAWING HELPERS
// ═══════════════════════════════════════

function drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, rOuter: number, rInner: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawMoonIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0.5 * Math.PI, 1.5 * Math.PI, false);
  ctx.bezierCurveTo(cx + r * 0.5, cy - r, cx + r * 0.5, cy + r, cx, cy + r);
  ctx.closePath();
  ctx.fill();
  drawStar(ctx, cx + r * 0.8, cy - r * 0.4, r * 0.35, r * 0.15, "#FBBF24");
  ctx.restore();
}

function drawFlameIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx + r * 0.8, cy - r * 0.2, cx + r * 0.7, cy + r * 0.4);
  ctx.quadraticCurveTo(cx + r * 0.6, cy + r, cx, cy + r);
  ctx.quadraticCurveTo(cx - r * 0.6, cy + r, cx - r * 0.7, cy + r * 0.4);
  ctx.quadraticCurveTo(cx - r * 0.8, cy - r * 0.2, cx, cy - r);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#FDE047";
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.3);
  ctx.quadraticCurveTo(cx + r * 0.4, cy, cx + r * 0.3, cy + r * 0.6);
  ctx.quadraticCurveTo(cx, cy + r * 0.8, cx - r * 0.3, cy + r * 0.6);
  ctx.quadraticCurveTo(cx - r * 0.4, cy, cx, cy - r * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawHeartIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  const topY = cy - r * 0.4;
  ctx.moveTo(cx, topY + r * 0.4);
  ctx.bezierCurveTo(cx, topY, cx - r, topY, cx - r, topY + r * 0.6);
  ctx.bezierCurveTo(cx - r, topY + r * 1.2, cx, cy + r * 0.9, cx, cy + r * 0.9);
  ctx.bezierCurveTo(cx, cy + r * 0.9, cx + r, topY + r * 1.2, cx + r, topY + r * 0.6);
  ctx.bezierCurveTo(cx + r, topY, cx, topY, cx, topY + r * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSpeechIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  const w = r * 1.6;
  const h = r * 1.2;
  drawRoundedRect(ctx, cx - w / 2, cy - h / 2 - r * 0.1, w, h, h * 0.3);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.4, cy + h / 2 - r * 0.1);
  ctx.lineTo(cx - r * 0.7, cy + h / 2 + r * 0.4);
  ctx.lineTo(cx, cy + h / 2 - r * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.beginPath();
  ctx.arc(cx - r * 0.4, cy - r * 0.1, r * 0.15, 0, Math.PI * 2);
  ctx.arc(cx, cy - r * 0.1, r * 0.15, 0, Math.PI * 2);
  ctx.arc(cx + r * 0.4, cy - r * 0.1, r * 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMediaIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  const w = r * 1.6;
  const h = r * 1.1;
  drawRoundedRect(ctx, cx - w / 2, cy - h / 2 + r * 0.1, w, h, r * 0.2);
  ctx.fill();
  drawRoundedRect(ctx, cx - r * 0.3, cy - h / 2 - r * 0.15, r * 0.6, r * 0.3, r * 0.08);
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.1, r * 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.1, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawZapIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx + r * 0.2, cy - r);
  ctx.lineTo(cx - r * 0.6, cy + r * 0.1);
  ctx.lineTo(cx, cy + r * 0.1);
  ctx.lineTo(cx - r * 0.2, cy + r);
  ctx.lineTo(cx + r * 0.6, cy - r * 0.1);
  ctx.lineTo(cx, cy - r * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawAwardVectorIcon(ctx: CanvasRenderingContext2D, awardKey: string, cx: number, cy: number, r: number) {
  switch (awardKey) {
    case "night_owl": drawMoonIcon(ctx, cx, cy, r, "#FFFFFF"); break;
    case "yap_master": drawSpeechIcon(ctx, cx, cy, r, "#FFFFFF"); break;
    case "hype_man": drawFlameIcon(ctx, cx, cy, r, "#FFFFFF"); break;
    case "media_king": drawMediaIcon(ctx, cx, cy, r, "#FFFFFF"); break;
    case "simp_award": drawHeartIcon(ctx, cx, cy, r, "#FFFFFF"); break;
    case "chat_catalyst": drawZapIcon(ctx, cx, cy, r, "#FFFFFF"); break;
    default: drawStar(ctx, cx, cy, r, r * 0.4, "#FFFFFF"); break;
  }
}

/** Render Master Bento Box Wrapped Card (1080x1520) */
export async function renderMasterWrapCard(data: GroupWrappedData): Promise<Buffer> {
  await ensureFonts();

  const width = 1080;
  const height = 1520;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  // 1. Background
  drawGradientBackground(ctx, width, height);

  // 2. Top Header (y: 50 to 200)
  ctx.save();
  ctx.fillStyle = "#A1A1AA"; // Zinc-400
  ctx.font = "bold 24px 'Fira Code', 'Noto Sans Devanagari', monospace";
  ctx.fillText("PAW_PAW_BOT // GROUP_WRAPPED_2026", 60, 75);

  const periodLabel = data.period.toUpperCase();
  drawRoundedRect(ctx, 880, 48, 140, 42, 21);
  ctx.fillStyle = "#10B981"; // Emerald
  ctx.fill();
  ctx.fillStyle = "#022C22"; // Dark Emerald
  ctx.font = "bold 22px 'Outfit', 'Noto Sans Devanagari', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(periodLabel, 950, 75);
  ctx.textAlign = "left";
  ctx.restore();

  // 3. Group Title & Vibe
  ctx.save();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "900 48px 'Outfit', 'Noto Sans Devanagari', sans-serif";
  const cleanTitleStr = normalizeFancyUnicode(data.groupTitle) || "Secret Group";
  const cleanTitle = truncateText(ctx, cleanTitleStr, 900);
  ctx.fillText(cleanTitle, 60, 145);

  ctx.fillStyle = "#94A3B8";
  ctx.font = "500 24px 'Inter', 'Noto Sans Devanagari', sans-serif";
  const cleanTagline = normalizeFancyUnicode(data.vibeTagline) || "Unstoppable yapping & non-stop energy ⚡";
  ctx.fillText(cleanTagline, 60, 185);
  ctx.restore();

  // ═══════════════════════════════════════
  // BENTO GRID SYSTEM
  // ═══════════════════════════════════════

  // Block 1: Top Chatters (Left Column, y: 215, w: 465, h: 490)
  const lbX = 60, lbY = 215, lbW = 465, lbH = 490;
  drawBentoBlock(ctx, lbX, lbY, lbW, lbH, 28, "#4338CA"); // Indigo-700
  
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 26px 'Outfit', 'Noto Sans Devanagari', sans-serif";
  ctx.fillText("🏆 TOP CHATTERS", lbX + 35, lbY + 48);

  const barColors = ["#FDE047", "#D9F99D", "#A7F3D0", "#BAE6FD", "#E9D5FF"];
  let rowY = lbY + 95;
  const topList = data.topChatters.slice(0, 5);

  if (topList.length === 0) {
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.font = "500 22px 'Inter', sans-serif";
    ctx.fillText("No messages logged yet.", lbX + 35, lbY + 150);
  } else {
    topList.forEach((chatter, idx) => {
      // Rank Circle
      ctx.beginPath();
      ctx.arc(lbX + 45, rowY + 12, 16, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 18px 'Outfit', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`${idx + 1}`, lbX + 45, rowY + 18);
      ctx.textAlign = "left";

      // Name
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 22px 'Inter', 'Noto Sans Devanagari', sans-serif";
      const nameStr = truncateText(ctx, normalizeFancyUnicode(chatter.firstName) || "Member", 195);
      ctx.fillText(nameStr, lbX + 75, rowY + 6);

      // Count
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.font = "600 15px 'Fira Code', monospace";
      ctx.fillText(`${chatter.msgCount.toLocaleString()} msgs • ${chatter.percentage}%`, lbX + 75, rowY + 26);

      // Progress Bar
      const pBarW = 260;
      drawRoundedRect(ctx, lbX + 75, rowY + 36, pBarW, 6, 3);
      ctx.fillStyle = "rgba(255,255,255,0.15)";
      ctx.fill();
      const fillW = Math.max(10, (chatter.percentage / 100) * pBarW);
      drawRoundedRect(ctx, lbX + 75, rowY + 36, fillW, 6, 3);
      ctx.fillStyle = barColors[idx] || "#FFF";
      ctx.fill();

      rowY += 72;
    });
  }

  // Block 2: Total Yaps (Top Right, y: 215, w: 465, h: 230)
  const stX = 555, stY = 215, stW = 465, stH = 230;
  drawBentoBlock(ctx, stX, stY, stW, stH, 28, "#E11D48", "#FFFFFF"); // Rose-600
  ctx.font = "700 22px 'Outfit', 'Noto Sans Devanagari', sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.fillText("💬 TOTAL YAPS", stX + 35, stY + 48);

  ctx.fillStyle = "#FFFFFF";
  const numFontSize = data.totalMsgs > 999999 ? 56 : data.totalMsgs > 99999 ? 66 : 74;
  ctx.font = `900 ${numFontSize}px 'Outfit', 'Noto Sans Devanagari', sans-serif`;
  ctx.fillText(data.totalMsgs.toLocaleString(), stX + 35, stY + 135);

  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.font = "bold 20px 'Inter', 'Noto Sans Devanagari', sans-serif";
  ctx.fillText(`FROM ${data.totalChatters} ACTIVE MEMBERS`, stX + 35, stY + 185);

  // Block 3: Peak Hour (Bottom Right, y: 465, w: 465, h: 240)
  const pkY = 465, pkH = 240;
  drawBentoBlock(ctx, stX, pkY, stW, pkH, 28, "#059669", "#FFFFFF"); // Emerald-600
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = "700 22px 'Outfit', 'Noto Sans Devanagari', sans-serif";
  ctx.fillText("⚡ PEAK YAPPING HOUR", stX + 35, pkY + 48);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "900 56px 'Outfit', 'Noto Sans Devanagari', sans-serif";
  ctx.fillText(data.peakHourStr, stX + 35, pkY + 130);

  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.font = "bold 22px 'Inter', 'Noto Sans Devanagari', sans-serif";
  const peakPeriodText = normalizeFancyUnicode(data.timeDistribution.peakPeriodName).toUpperCase();
  ctx.fillText(peakPeriodText, stX + 35, pkY + 185);

  // Block 4: Time Slot Distribution (Wide, y: 725, w: 960, h: 175)
  const tmY = 725, tmH = 175;
  drawBentoBlock(ctx, 60, tmY, 960, tmH, 28, "#27272A"); // Zinc-800
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 22px 'Outfit', 'Noto Sans Devanagari', sans-serif";
  ctx.fillText("⏰ DAILY ACTIVITY RHYTHM", 95, tmY + 42);

  const totalSlotMsgs = Math.max(1, data.timeDistribution.morning + data.timeDistribution.afternoon + data.timeDistribution.evening + data.timeDistribution.midnight);
  const slots = [
    { label: "Morning", val: data.timeDistribution.morning, color: "#FBBF24" }, // Amber
    { label: "Afternoon", val: data.timeDistribution.afternoon, color: "#38BDF8" }, // Sky
    { label: "Evening", val: data.timeDistribution.evening, color: "#A78BFA" }, // Purple
    { label: "Midnight", val: data.timeDistribution.midnight, color: "#F472B6" } // Pink
  ];

  // Segmented Metric Badges above progress bar
  const lineW = 890;
  const colW = lineW / 4;
  slots.forEach((s, idx) => {
    const pct = Math.round((s.val / totalSlotMsgs) * 100);
    const colX = 95 + idx * colW;

    // Small colored dot
    ctx.beginPath();
    ctx.arc(colX + 8, tmY + 75, 5, 0, Math.PI * 2);
    ctx.fillStyle = s.color;
    ctx.fill();

    ctx.fillStyle = "#E4E4E7";
    ctx.font = "bold 18px 'Outfit', sans-serif";
    ctx.fillText(`${s.label.toUpperCase()} ${pct}%`, colX + 20, tmY + 81);
  });

  // Continuous Segmented Progress Bar
  ctx.save();
  drawRoundedRect(ctx, 95, tmY + 105, lineW, 20, 10);
  ctx.clip();
  let currX = 95;
  slots.forEach(s => {
    const w = (s.val / totalSlotMsgs) * lineW;
    ctx.fillStyle = s.color;
    ctx.fillRect(currX, tmY + 105, w, 20);
    currX += w;
  });
  ctx.restore();

  // Block 5: Hall of Fame Superlatives (Wide Grid, y: 920, w: 960, h: 320)
  const awY = 920, awH = 320;
  drawBentoBlock(ctx, 60, awY, 960, awH, 28, "#18181B"); // Zinc-900
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 24px 'Outfit', 'Noto Sans Devanagari', sans-serif";
  ctx.fillText("🏅 SQUAD SUPERLATIVES & AWARDS", 95, awY + 45);

  const awardList = data.awards.slice(0, 6);
  awardList.forEach((award, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const colX = 95 + col * 305;
    const rowCardY = awY + 70 + row * 110;

    // Award sub-card container
    ctx.save();
    drawRoundedRect(ctx, colX, rowCardY, 290, 95, 16);
    ctx.fillStyle = "rgba(255,255,255,0.04)";
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.stroke();
    ctx.restore();

    // Award Icon Circle
    ctx.beginPath();
    ctx.arc(colX + 30, rowCardY + 48, 18, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fill();
    drawAwardVectorIcon(ctx, award.awardKey, colX + 30, rowCardY + 48, 10);

    // Title
    ctx.fillStyle = "#94A3B8"; // Slate-400
    ctx.font = "800 15px 'Outfit', sans-serif";
    ctx.fillText(normalizeFancyUnicode(award.title).toUpperCase(), colX + 58, rowCardY + 30);

    // Winner Name
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 20px 'Inter', 'Noto Sans Devanagari', sans-serif";
    const wName = truncateText(ctx, normalizeFancyUnicode(award.firstName) || "Member", 215);
    ctx.fillText(wName, colX + 58, rowCardY + 56);

    // Detail stat
    ctx.fillStyle = "#CBD5E1"; // Slate-300
    ctx.font = "600 13px 'Fira Code', monospace";
    const detailStr = truncateText(ctx, normalizeFancyUnicode(award.detail), 215);
    ctx.fillText(detailStr, colX + 58, rowCardY + 78);
  });

  // Block 6: Top Emojis (Bottom Container, y: 1260, w: 960, h: 160)
  const emY = 1260, emH = 160;
  drawBentoBlock(ctx, 60, emY, 960, emH, 28, "#27272A"); // Zinc-800
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 22px 'Outfit', 'Noto Sans Devanagari', sans-serif";
  ctx.fillText("🔥 TOP GROUP EMOJIS", 95, emY + 42);

  // 5 Clean Pill Badges
  const emojisToShow = data.topEmojis.slice(0, 5);
  const pillW = 166;
  const pillGap = 15;
  const pillStartX = 95;

  emojisToShow.forEach((e, i) => {
    const px = pillStartX + i * (pillW + pillGap);
    const py = emY + 68;

    // Pill background
    drawRoundedRect(ctx, px, py, pillW, 60, 20);
    ctx.fillStyle = "#F59E0B"; // Amber-500
    ctx.fill();

    // Emoji icon + Name
    ctx.fillStyle = "#451A03"; // Amber-950
    ctx.font = "bold 16px 'Outfit', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${e.emoji} ${e.name}`, px + (pillW / 2), py + 26);

    // Percentage + Count
    ctx.fillStyle = "#78350F"; // Amber-900
    ctx.font = "700 14px 'Fira Code', monospace";
    ctx.fillText(`${e.percentage}% (${e.count.toLocaleString()})`, px + (pillW / 2), py + 48);
    ctx.textAlign = "left";
  });

  // Footer (y: 1475)
  ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
  ctx.font = "500 18px 'Fira Code', 'Noto Sans Devanagari', monospace";
  ctx.textAlign = "center";
  ctx.fillText("🐾 PAW PAW BOT // t.me/PawPawKitten_bot • GENERATED WITH LOVE", width / 2, 1475);

  return canvas.toBuffer("image/png");
}


