import { createCanvas, loadImage, registerFont } from "canvas";
import sharp from "sharp";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __dirname = dirname(fileURLToPath(import.meta.url));

// 100% EXACT LyoSU quote-api CONSTANTS
const NAME_COLORS_DARK = [
  '#FF8E86', '#FFA357', '#B18FFF', '#4DD6BF', '#45E8D1', '#7AC9FF', '#FF7FD5'
];

const AVATAR_COLORS = [
  ['#FF885E', '#FF516A'], ['#FFCD6A', '#FFA85C'], ['#E0A2F3', '#D669ED'],
  ['#A0DE7E', '#54CB68'], ['#53EDD6', '#28C9B7'], ['#72D5FD', '#2A9EF1'],
  ['#FFA8A8', '#FF719A']
];

const COLOR_MAP: Record<string, string> = {
  red: "#FF8E86",
  orange: "#FFA357",
  purple: "#B18FFF",
  blue: "#7AC9FF",
  green: "#4DD6BF",
  cyan: "#45E8D1",
  pink: "#FF7FD5",
  yellow: "#FFCD6A",
  white: "#FFFFFF"
};

export interface QuotlyMessage {
  text: string;
  author: string;
  username?: string;
  userId?: number;
  avatarBuffer?: Buffer;
  color?: string;
  time?: string;
  replyContext?: {
    author: string;
    text: string;
  };
}

// Emoji image cache
const emojiImageCache = new Map<string, any>();

async function getEmojiImage(hex: string): Promise<any> {
  if (emojiImageCache.has(hex)) return emojiImageCache.get(hex);
  try {
    const url = `https://abs.twimg.com/emoji/v2/72x72/${hex}.png`;
    const img = await loadImage(url);
    emojiImageCache.set(hex, img);
    return img;
  } catch (e) {
    // Try fallback without variant selectors
    const cleanHex = hex.replace(/-fe0f/g, "");
    if (cleanHex !== hex && emojiImageCache.has(cleanHex)) {
      return emojiImageCache.get(cleanHex);
    }
    try {
      const url = `https://abs.twimg.com/emoji/v2/72x72/${cleanHex}.png`;
      const img = await loadImage(url);
      emojiImageCache.set(hex, img);
      emojiImageCache.set(cleanHex, img);
      return img;
    } catch (err) {
      emojiImageCache.set(hex, null);
      return null;
    }
  }
}

interface TextSegment {
  type: "text" | "emoji";
  content: string;
  codeHex?: string;
}

function parseSegments(text: string): TextSegment[] {
  const EMOJI_REGEX = /(\p{Extended_Pictographic})/gu;
  const segments: TextSegment[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = EMOJI_REGEX.exec(text)) !== null) {
    if (match.index > lastIdx) {
      segments.push({ type: "text", content: text.slice(lastIdx, match.index) });
    }
    const emojiStr = match[0];
    const hex = [...emojiStr].map(c => c.codePointAt(0)!.toString(16)).join("-");
    segments.push({ type: "emoji", content: emojiStr, codeHex: hex });
    lastIdx = EMOJI_REGEX.lastIndex;
  }
  if (lastIdx < text.length) {
    segments.push({ type: "text", content: text.slice(lastIdx) });
  }
  return segments;
}

// Pre-fetch all emojis in text
async function preloadEmojis(text: string) {
  const segs = parseSegments(text);
  const promises = segs
    .filter(s => s.type === "emoji" && s.codeHex)
    .map(s => getEmojiImage(s.codeHex!));
  await Promise.all(promises);
}

function drawInitialsAvatar(name: string, index: number, size: number) {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext("2d");

  const gradColors = AVATAR_COLORS[index % AVATAR_COLORS.length];
  const gradient = ctx.createLinearGradient(0, 0, size, size);
  gradient.addColorStop(0, gradColors[0]);
  gradient.addColorStop(1, gradColors[1]);

  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  ctx.fill();

  const parts = name.trim().split(/\s+/);
  let initials = parts[0] ? parts[0][0] : "?";
  if (parts.length > 1 && parts[parts.length - 1]) {
    initials += parts[parts.length - 1][0];
  }
  initials = initials.toUpperCase();

  ctx.font = `600 ${Math.floor(size * 0.44)}px "Noto Sans Devanagari", "Noto Sans", "Roboto", "Segoe UI", Arial, sans-serif`;
  ctx.fillStyle = "#FFFFFF";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(initials, size / 2, size / 2 + 1);

  return canvas;
}

function drawQuotlyBubblePath(ctx: any, w: number, h: number, r: number, tailSize: number) {
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.arcTo(w, 0, w, h, r);
  ctx.arcTo(w, h, 0, h, r);

  if (tailSize > 0) {
    const t = tailSize;
    ctx.lineTo(-t, h);
    ctx.bezierCurveTo(-t * 0.4, h, 0, h - r * 0.3, 0, h - r);
  } else {
    ctx.arcTo(0, h, 0, 0, r);
  }

  ctx.arcTo(0, 0, w, 0, r);
  ctx.closePath();
}

function drawSegmentedLine(
  ctx: any,
  line: string,
  x: number,
  y: number,
  fontSize: number,
  textColor: string
) {
  const segs = parseSegments(line);
  let currentX = x;

  for (const seg of segs) {
    if (seg.type === "text") {
      ctx.fillStyle = textColor;
      ctx.fillText(seg.content, currentX, y);
      currentX += ctx.measureText(seg.content).width;
    } else if (seg.type === "emoji" && seg.codeHex) {
      const img = emojiImageCache.get(seg.codeHex) || emojiImageCache.get(seg.codeHex.replace(/-fe0f/g, ""));
      const emojiDrawSize = fontSize * 1.15;
      if (img) {
        ctx.drawImage(img, currentX, y - fontSize * 0.88, emojiDrawSize, emojiDrawSize);
      } else {
        ctx.fillStyle = textColor;
        ctx.fillText(seg.content, currentX, y);
      }
      currentX += emojiDrawSize + 2;
    }
  }
}

function measureSegmentedWidth(ctx: any, line: string, fontSize: number): number {
  const segs = parseSegments(line);
  let w = 0;
  for (const seg of segs) {
    if (seg.type === "text") {
      w += ctx.measureText(seg.content).width;
    } else {
      w += (fontSize * 1.15) + 2;
    }
  }
  return w;
}

export interface ColorTheme {
  bubbleBg: string;
  textColor: string;
  nameColors: string[];
  replyBg: string;
  timeColor: string;
  usernameColor: string;
  isLight: boolean;
}

export const QUOTE_COLOR_THEMES: Record<string, ColorTheme> = {
  default: {
    bubbleBg: "#1b1429", // Classic deep violet
    textColor: "#FFFFFF",
    nameColors: ['#FF8E86', '#FFA357', '#B18FFF', '#4DD6BF', '#45E8D1', '#7AC9FF', '#FF7FD5'],
    replyBg: "rgba(255, 255, 255, 0.08)",
    timeColor: "rgba(255, 255, 255, 0.45)",
    usernameColor: "rgba(255, 255, 255, 0.42)",
    isLight: false,
  },
  red: {
    bubbleBg: "#2B1114", // Rich dark crimson
    textColor: "#FFFFFF",
    nameColors: ['#FF6B6B', '#FFA8A8', '#FF8787', '#FA5252', '#FFC9C9'],
    replyBg: "rgba(255, 107, 107, 0.12)",
    timeColor: "rgba(255, 255, 255, 0.5)",
    usernameColor: "rgba(255, 200, 200, 0.6)",
    isLight: false,
  },
  orange: {
    bubbleBg: "#2D1A0A", // Warm sunset dark amber
    textColor: "#FFFFFF",
    nameColors: ['#FFA94D', '#FFD43B', '#FF922B', '#FD7E14', '#FFE066'],
    replyBg: "rgba(255, 169, 77, 0.12)",
    timeColor: "rgba(255, 255, 255, 0.5)",
    usernameColor: "rgba(255, 220, 180, 0.6)",
    isLight: false,
  },
  yellow: {
    bubbleBg: "#2B2406", // Deep solar gold
    textColor: "#FFFFFF",
    nameColors: ['#FFE066', '#FFD43B', '#FCC419', '#FAB005', '#F59F00'],
    replyBg: "rgba(255, 224, 102, 0.12)",
    timeColor: "rgba(255, 255, 255, 0.5)",
    usernameColor: "rgba(255, 240, 180, 0.6)",
    isLight: false,
  },
  green: {
    bubbleBg: "#0C2417", // Emerald dark forest
    textColor: "#FFFFFF",
    nameColors: ['#51CF66', '#69DB7C', '#8CE99A', '#38D9A9', '#20C997'],
    replyBg: "rgba(81, 207, 102, 0.12)",
    timeColor: "rgba(255, 255, 255, 0.5)",
    usernameColor: "rgba(180, 255, 200, 0.6)",
    isLight: false,
  },
  blue: {
    bubbleBg: "#0D1E36", // Deep ocean sapphire
    textColor: "#FFFFFF",
    nameColors: ['#4DABF7', '#74C0FC', '#339AF0', '#228BE6', '#A5D8FF'],
    replyBg: "rgba(77, 171, 247, 0.12)",
    timeColor: "rgba(255, 255, 255, 0.5)",
    usernameColor: "rgba(180, 220, 255, 0.6)",
    isLight: false,
  },
  cyan: {
    bubbleBg: "#0A252C", // Cyber neon cyan
    textColor: "#FFFFFF",
    nameColors: ['#3BC9DB', '#66D9E8', '#22B8CF', '#15AABF', '#99E9F2'],
    replyBg: "rgba(59, 201, 219, 0.12)",
    timeColor: "rgba(255, 255, 255, 0.5)",
    usernameColor: "rgba(180, 245, 255, 0.6)",
    isLight: false,
  },
  purple: {
    bubbleBg: "#221133", // Royal deep purple
    textColor: "#FFFFFF",
    nameColors: ['#CC5DE8', '#DA77F2', '#B197FC', '#9775FA', '#E599F7'],
    replyBg: "rgba(204, 93, 232, 0.12)",
    timeColor: "rgba(255, 255, 255, 0.5)",
    usernameColor: "rgba(230, 190, 255, 0.6)",
    isLight: false,
  },
  pink: {
    bubbleBg: "#2B0F24", // Candy velvet pink
    textColor: "#FFFFFF",
    nameColors: ['#F783AC', '#FAA2C1', '#F06595', '#E64980', '#FCC2D7'],
    replyBg: "rgba(247, 131, 172, 0.12)",
    timeColor: "rgba(255, 255, 255, 0.5)",
    usernameColor: "rgba(255, 200, 230, 0.6)",
    isLight: false,
  },
  white: {
    bubbleBg: "#F8FAFC", // Clean porcelain white
    textColor: "#0F172A",
    nameColors: ['#2563EB', '#D97706', '#059669', '#7C3AED', '#DC2626', '#0891B2'],
    replyBg: "rgba(0, 0, 0, 0.06)",
    timeColor: "rgba(15, 23, 42, 0.5)",
    usernameColor: "rgba(15, 23, 42, 0.45)",
    isLight: true,
  },
  black: {
    bubbleBg: "#0C0C0E", // True obsidian black
    textColor: "#FFFFFF",
    nameColors: ['#7048E8', '#20C997', '#339AF0', '#FCC419', '#FF6B6B'],
    replyBg: "rgba(255, 255, 255, 0.07)",
    timeColor: "rgba(255, 255, 255, 0.45)",
    usernameColor: "rgba(255, 255, 255, 0.42)",
    isLight: false,
  },
  gold: {
    bubbleBg: "#2B2108",
    textColor: "#FFFFFF",
    nameColors: ['#F59F00', '#F08C00', '#FFD43B', '#FFE066'],
    replyBg: "rgba(245, 159, 0, 0.12)",
    timeColor: "rgba(255, 255, 255, 0.5)",
    usernameColor: "rgba(255, 230, 160, 0.6)",
    isLight: false,
  },
  lime: {
    bubbleBg: "#16280B",
    textColor: "#FFFFFF",
    nameColors: ['#94D82D', '#A9E34B', '#74B816', '#C0EB75'],
    replyBg: "rgba(148, 216, 45, 0.12)",
    timeColor: "rgba(255, 255, 255, 0.5)",
    usernameColor: "rgba(200, 255, 160, 0.6)",
    isLight: false,
  }
};

export async function generateQuotlyImage(
  messages: QuotlyMessage[],
  format: "png" | "webp" = "png",
  customColor?: string
): Promise<Buffer> {
  const scale = 2;

  const requestedColor = (customColor || messages[0]?.color || "").toLowerCase().trim();
  let theme: ColorTheme = QUOTE_COLOR_THEMES[requestedColor] || QUOTE_COLOR_THEMES.default;

  if (!QUOTE_COLOR_THEMES[requestedColor] && /^#[0-9a-fA-F]{6}$/.test(requestedColor)) {
    // Custom hex color support
    const hex = requestedColor.replace("#", "");
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const isLight = luminance > 0.6;
    theme = {
      bubbleBg: requestedColor,
      textColor: isLight ? "#0F172A" : "#FFFFFF",
      nameColors: isLight ? ['#2563EB', '#D97706', '#059669', '#7C3AED', '#DC2626'] : ['#FF8E86', '#FFA357', '#B18FFF', '#4DD6BF', '#45E8D1', '#7AC9FF'],
      replyBg: isLight ? "rgba(0, 0, 0, 0.06)" : "rgba(255, 255, 255, 0.1)",
      timeColor: isLight ? "rgba(15, 23, 42, 0.5)" : "rgba(255, 255, 255, 0.5)",
      usernameColor: isLight ? "rgba(15, 23, 42, 0.45)" : "rgba(255, 255, 255, 0.45)",
      isLight,
    };
  }

  const bubbleBg = theme.bubbleBg;
  const textColor = theme.textColor;
  const replyBg = theme.replyBg;
  const timeColor = theme.timeColor;
  const usernameColor = theme.usernameColor;

  // Preload all emojis for full-color rendering
  for (const m of messages) {
    await preloadEmojis(m.author);
    await preloadEmojis(m.text);
    if (m.username) await preloadEmojis(m.username);
    if (m.replyContext) {
      await preloadEmojis(m.replyContext.author);
      await preloadEmojis(m.replyContext.text);
    }
  }

  const measureCanvas = createCanvas(1200, 2000);
  const mctx = measureCanvas.getContext("2d");

  const padX = 16 * scale;
  const padY = 12 * scale;
  const radius = 18 * scale;
  const tailSize = 12 * scale;
  const avatarSize = 48 * scale;
  const avatarGap = 8 * scale;

  const fontSize = 21 * scale;
  const nameSize = 19 * scale;
  const usernameSize = 15 * scale;
  const replyFontSize = 14 * scale;
  const timeFontSize = 11 * scale;

  const bubbleX = avatarSize + avatarGap + tailSize;
  const maxBubbleW = 380 * scale;
  const minBubbleW = 210 * scale;
  const maxTextW = maxBubbleW - (padX * 2);

  const fontStack = `"Noto Sans Devanagari", "Noto Sans", "Roboto", "Segoe UI", Arial, sans-serif`;

  const layoutMessages = messages.map((msg) => {
    let nameIndex = 0;
    if (msg.userId != null) nameIndex = Math.abs(msg.userId) % theme.nameColors.length;

    const nameColor = theme.nameColors[nameIndex % theme.nameColors.length];

    let h = padY;
    h += nameSize + (8 * scale);

    // Measure Name & Username Width
    mctx.font = `bold ${nameSize}px ${fontStack}`;
    const authorW = measureSegmentedWidth(mctx, msg.author, nameSize);
    
    let usernameW = 0;
    if (msg.username) {
      mctx.font = `${usernameSize}px ${fontStack}`;
      usernameW = measureSegmentedWidth(mctx, msg.username, usernameSize) + (6 * scale);
    }

    let maxLineWidth = authorW + usernameW;

    // Reply Box Height & Width
    let replyH = 0;
    if (msg.replyContext) {
      replyH = (44 * scale);
      h += replyH + (8 * scale);
      mctx.font = `bold ${replyFontSize}px ${fontStack}`;
      const raw = measureSegmentedWidth(mctx, msg.replyContext.author, replyFontSize) + (24 * scale);
      mctx.font = `${replyFontSize}px ${fontStack}`;
      let previewText = msg.replyContext.text;
      if (previewText.length > 50) previewText = previewText.substring(0, 50) + "...";
      const rw = measureSegmentedWidth(mctx, previewText, replyFontSize) + (24 * scale);
      const replyMaxW = Math.max(raw, rw);
      if (replyMaxW > maxLineWidth) maxLineWidth = replyMaxW;
    }

    // Text Wrapping
    mctx.font = `${fontSize}px ${fontStack}`;
    const paragraphs = msg.text.split(/\r?\n/);
    const lines: string[] = [];

    for (const paragraph of paragraphs) {
      const words = paragraph.split(" ");
      let currentLine = "";

      for (const w of words) {
        const testLine = currentLine ? `${currentLine} ${w}` : w;
        const width = measureSegmentedWidth(mctx, testLine, fontSize);

        if (width <= maxTextW) {
          currentLine = testLine;
        } else {
          if (currentLine.length > 0) {
            lines.push(currentLine);
            currentLine = w;
          } else {
            lines.push(w);
            currentLine = "";
          }
        }
      }
      if (currentLine) lines.push(currentLine);
    }

    // Find maximum line width to fit bubble tightly around text
    for (const line of lines) {
      const lw = measureSegmentedWidth(mctx, line, fontSize);
      if (lw > maxLineWidth) maxLineWidth = lw;
    }

    // Ensure timestamp fits on the right
    const timeStr = msg.time || "12:00 PM";
    mctx.font = `${timeFontSize}px ${fontStack}`;
    const timeW = measureSegmentedWidth(mctx, timeStr, timeFontSize) + (14 * scale);
    if (lines.length === 1) {
      maxLineWidth = Math.max(maxLineWidth + timeW + (10 * scale), maxLineWidth);
    }

    const textH = lines.length * (fontSize * 1.32);
    h += textH + (14 * scale);

    const calculatedW = Math.max(minBubbleW, Math.min(maxBubbleW, maxLineWidth + (padX * 2)));

    return {
      msg,
      nameColor,
      nameIndex,
      authorW,
      usernameW,
      lines,
      replyH,
      height: h,
      width: calculatedW
    };
  });

  const maxBubbleWidthAcross = Math.max(...layoutMessages.map(m => m.width));
  const totalH = layoutMessages.reduce((acc, m) => acc + m.height + (10 * scale), 0) + (16 * scale);

  const canvasW = Math.ceil(bubbleX + maxBubbleWidthAcross + (12 * scale));
  const canvasH = Math.ceil(totalH);

  const canvas = createCanvas(canvasW, canvasH);
  const ctx = canvas.getContext("2d");

  ctx.clearRect(0, 0, canvasW, canvasH);

  let currentY = 8 * scale;

  for (let i = 0; i < layoutMessages.length; i++) {
    const item = layoutMessages[i];
    const { msg, nameColor, nameIndex, lines, height, width } = item;

    // Render Avatar
    if (i === 0) {
      const avatarX = 2 * scale;
      const avatarY = currentY + height - avatarSize - (2 * scale);

      let avatarCanvas: any = null;
      if (msg.avatarBuffer) {
        try {
          const img = await loadImage(msg.avatarBuffer);
          const c = createCanvas(avatarSize, avatarSize);
          const cctx = c.getContext("2d");
          cctx.beginPath();
          cctx.arc(avatarSize / 2, avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
          cctx.clip();
          cctx.drawImage(img, 0, 0, avatarSize, avatarSize);
          avatarCanvas = c;
        } catch (e) {}
      }

      if (!avatarCanvas) {
        avatarCanvas = drawInitialsAvatar(msg.author, nameIndex, avatarSize);
      }

      ctx.drawImage(avatarCanvas, avatarX, avatarY, avatarSize, avatarSize);
    }

    // Drop Shadow & Bubble Path
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.4)";
    ctx.shadowBlur = 6 * scale;
    ctx.shadowOffsetY = 2 * scale;

    ctx.translate(bubbleX, currentY);
    ctx.fillStyle = bubbleBg;
    drawQuotlyBubblePath(ctx, width, height, radius, i === 0 ? tailSize : 0);
    ctx.fill();

    // Hairline border
    ctx.lineWidth = 1.25 * scale;
    ctx.strokeStyle = theme.isLight ? "rgba(0, 0, 0, 0.08)" : "rgba(255, 255, 255, 0.08)";
    ctx.stroke();

    const topGrad = ctx.createLinearGradient(0, 0, 0, height * 0.35);
    topGrad.addColorStop(0, theme.isLight ? "rgba(0, 0, 0, 0.04)" : "rgba(255, 255, 255, 0.12)");
    topGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.strokeStyle = topGrad;
    ctx.stroke();

    ctx.restore();

    let drawY = currentY + padY;

    // Render Name & Username with Emojis
    ctx.font = `bold ${nameSize}px ${fontStack}`;
    drawSegmentedLine(ctx, msg.author, bubbleX + padX, drawY + nameSize, nameSize, nameColor);

    if (msg.username) {
      ctx.font = `${usernameSize}px ${fontStack}`;
      drawSegmentedLine(ctx, msg.username, bubbleX + padX + item.authorW + (6 * scale), drawY + nameSize - (1 * scale), usernameSize, usernameColor);
    }

    drawY += nameSize + (8 * scale);

    // Render Reply Box
    if (msg.replyContext) {
      const replyY = drawY;
      const replyW = width - (padX * 2);
      
      ctx.fillStyle = replyBg;
      ctx.beginPath();
      ctx.roundRect(bubbleX + padX, replyY, replyW, item.replyH, 6 * scale);
      ctx.fill();

      ctx.fillStyle = nameColor;
      ctx.beginPath();
      ctx.roundRect(bubbleX + padX, replyY, 3.5 * scale, item.replyH, 2 * scale);
      ctx.fill();

      ctx.font = `bold ${replyFontSize}px ${fontStack}`;
      drawSegmentedLine(ctx, msg.replyContext.author, bubbleX + padX + (10 * scale), replyY + (16 * scale), replyFontSize, nameColor);

      ctx.font = `${replyFontSize}px ${fontStack}`;
      let rText = msg.replyContext.text;
      if (rText.length > 50) rText = rText.substring(0, 50) + "...";
      drawSegmentedLine(ctx, rText, bubbleX + padX + (10 * scale), replyY + (32 * scale), replyFontSize, theme.isLight ? "rgba(15, 23, 42, 0.85)" : "rgba(255, 255, 255, 0.85)");

      drawY += item.replyH + (8 * scale);
    }

    // Render Message Text with Emojis
    ctx.font = `${fontSize}px ${fontStack}`;
    for (const line of lines) {
      drawY += fontSize * 1.32;
      drawSegmentedLine(ctx, line, bubbleX + padX, drawY, fontSize, textColor);
    }

    // Render Timestamp at bottom-right inside bubble
    const timeStr = msg.time || "12:00 PM";
    ctx.font = `${timeFontSize}px ${fontStack}`;
    ctx.fillStyle = timeColor;
    ctx.textAlign = "right";
    ctx.fillText(timeStr, bubbleX + width - padX, currentY + height - (8 * scale));
    ctx.textAlign = "left";

    currentY += height + (10 * scale);
  }

  const pngBuf = canvas.toBuffer("image/png");
  if (format === "webp") {
    return sharp(pngBuf)
      .trim()
      .resize({
        width: 512,
        height: 512,
        fit: "inside",
        withoutEnlargement: false
      })
      .webp({ quality: 95, effort: 4 })
      .toBuffer();
  }
  return sharp(pngBuf)
    .trim()
    .resize({
      width: 512,
      height: 512,
      fit: "inside",
      withoutEnlargement: false
    })
    .png()
    .toBuffer();
}

export async function generateQuotlySticker(
  messages: QuotlyMessage[],
  colorOrTheme?: string
): Promise<Buffer> {
  return generateQuotlyImage(messages, "webp", colorOrTheme);
}

