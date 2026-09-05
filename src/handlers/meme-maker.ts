import { Context, InlineKeyboard, InputFile } from "grammy";
import { execFile } from "child_process";
import fs from "fs";
import { join } from "path";
import { tmpdir } from "os";
import {
  createMeme,
  createMemeOverlay,
  MemeOptions,
  MemeStyle,
  MemeLayout,
  MemePosition,
  MemeFontSize,
  MemeCase,
} from "../services/meme-maker.js";
import { resolveFfmpegPath } from "../services/anim-encode.js";
import { isTgsBuffer, renderTgsMeme, renderTgsFirstFrame } from "../services/tgs-renderer.js";
import { FxFilterType } from "../services/image-fx.js";
import { generateMemeText } from "../services/meme.js";
import { getChatHistory } from "../services/chat-history.js";
import { imageToSticker } from "../services/sticker.js";
import { saveDbMemeSession, getDbMemeSession, deleteDbMemeSession } from "../db/index.js";
import { addMemeStickerToPack } from "./kang.js";
import { callAIRace, PROVIDERS } from "../services/ai-client.js";
import { replyEphemeral } from "../utils/ephemeral.js";

const MEME_ADVANCED_HELP = `🎭 <b>MEME MAKER STUDIO 2.0</b> 🎛️
━━━━━━━━━━━━━━━━━━━━━━━━━━━
Kisi photo/sticker pe reply karke use karo:
• <code>/mmfs text</code> — Interactive Studio with live buttons
• <code>/mmf top | bottom</code> — Quick top & bottom meme
• <code>/mms bottom text</code> — Bottom caption meme

<b>Available Flags (optional):</b>
• <code>-layout &lt;type&gt;</code> — classic, header, subtitle, speech, tweet
• <code>-style &lt;style&gt;</code> — classic, neon, cyberpunk, firestorm, toxic, goldglitz, retro, gradient, rainbow, shadow, extrude, comic, highlighter
• <code>-font &lt;font&gt;</code> — Anton, Bangers, RozhaOne, Kalam, Modak, Baloo2, Pacifico...
• <code>-color &lt;hex/name&gt;</code> — yellow, cyan, gold, red, lime, pink, #FF0055...
• <code>-fx &lt;filter&gt;</code> — glitch, neon, gold, cyber, fire, ice, vintage, pixelate, lightning
• <code>-pos &lt;pos&gt;</code> — top, center, bottom, both
• <code>-size &lt;s|m|l|xl&gt;</code> — Font size
• <code>-case &lt;upper|lower|title|sponge&gt;</code> — Text case

<b>Example:</b>
<code>/mmfs Bhai ye kya dekh liya | Meri aankhein -layout header -style neon</code>`;

const STYLE_ALIASES: Record<string, MemeStyle> = {
  classic: "classic",
  normal: "classic",
  default: "classic",
  neon: "neon",
  glow: "neon",
  cyberpunk: "cyberpunk",
  cyber: "cyberpunk",
  firestorm: "firestorm",
  fire: "firestorm",
  flame: "firestorm",
  toxic: "toxic",
  sludge: "toxic",
  goldglitz: "goldglitz",
  gold: "goldglitz",
  retro: "retro",
  synthwave: "retro",
  "80s": "retro",
  highlighter: "highlighter",
  highlight: "highlighter",
  gradient: "gradient",
  rainbow: "rainbow",
  shadow: "shadow",
  extrude: "extrude",
  "3d": "extrude",
  comic: "comic",
};

const LAYOUT_ALIASES: Record<string, MemeLayout> = {
  classic: "classic",
  normal: "classic",
  header: "header",
  head: "header",
  box: "header",
  banner: "header",
  subtitle: "subtitle",
  sub: "subtitle",
  anime: "subtitle",
  movie: "subtitle",
  speech: "speech",
  bubble: "speech",
  comic: "speech",
  tweet: "tweet",
  twitter: "tweet",
  x: "tweet",
};

const POS_ALIASES: Record<string, MemePosition> = {
  top: "top",
  t: "top",
  up: "top",
  center: "center",
  mid: "center",
  middle: "center",
  c: "center",
  bottom: "bottom",
  bot: "bottom",
  b: "bottom",
  down: "bottom",
  both: "both",
};

const SIZE_ALIASES: Record<string, MemeFontSize> = {
  s: "s",
  small: "s",
  m: "m",
  medium: "m",
  l: "l",
  large: "l",
  xl: "xl",
  giant: "xl",
  huge: "xl",
};

const CASE_ALIASES: Record<string, MemeCase> = {
  upper: "upper",
  caps: "upper",
  uppercase: "upper",
  lower: "lower",
  lowercase: "lower",
  title: "title",
  titlecase: "title",
  sponge: "sponge",
  spongebob: "sponge",
  mock: "sponge",
};

const FX_ALIASES: Record<string, FxFilterType> = {
  glitch: "glitch",
  neon: "neon",
  gold: "gold",
  cyber: "cyber",
  pixelate: "pixelate",
  outline: "outline",
  fire: "fire",
  ice: "ice",
  kawaii: "kawaii",
  vintage: "vintage",
  invert: "invert",
  gothic: "gothic",
  lightning: "lightning",
  toxic: "toxic",
  slime: "toxic",
  acid: "toxic",
  vaporwave: "vaporwave",
  vapor: "vaporwave",
  synth: "vaporwave",
  sepia: "sepia",
  matrix: "matrix",
  hacker: "matrix",
  sunset: "sunset",
  sunrise: "sunset",
  cosmic: "cosmic",
  space: "cosmic",
  galaxy: "cosmic",
  monochrome: "monochrome",
  mono: "monochrome",
  bw: "monochrome",
  noir: "monochrome",
  deepfry: "deepfry",
  fry: "deepfry",
  fried: "deepfry",
};

const NAMED_COLORS: Record<string, string> = {
  white: "#FFFFFF",
  yellow: "#FFD700",
  red: "#FF3344",
  green: "#00E676",
  blue: "#00B0FF",
  gold: "#FFAB00",
  pink: "#FF4081",
  orange: "#FF6D00",
  purple: "#D500F9",
  cyan: "#00E5FF",
  lime: "#AEEA00",
  black: "#18181B",
  crimson: "#FF0033",
  emerald: "#00FF88",
  amber: "#FFBF00",
  magenta: "#FF007F",
  coral: "#FF6F61",
  teal: "#008080",
  lavender: "#B388FF",
  mint: "#69F0AE",
  hotpink: "#FF1493",
  electric: "#7DF9FF",
  silver: "#E0E0E0",
  sunset: "#FF4500",
};

export interface ParsedMeme {
  text: string;
  options: MemeOptions;
  showHelp: boolean;
}

export function parseMemeFlags(input: string): ParsedMeme {
  const options: MemeOptions = {};
  if (/(?:^|\s)(?:--help|-help|-h)(?=\s|$)/i.test(input)) {
    return { text: "", options: {}, showHelp: true };
  }

  const FLAG_RE = /(?:^|\s+)(-(?:style|s|layout|l|pos|position|p|size|z|case|fx|filter|f|font|color|c))\s+("[^"]*"|'[^']*'|\S+)/gi;

  let remaining = input;
  let match: RegExpExecArray | null;
  const matchedRanges: Array<{ start: number; end: number }> = [];

  while ((match = FLAG_RE.exec(input)) !== null) {
    const fullMatch = match[0];
    const flagWithDash = match[1].toLowerCase();
    const flag = flagWithDash.replace(/^-+/, "");
    let rawVal = match[2].trim();
    if ((rawVal.startsWith('"') && rawVal.endsWith('"')) || (rawVal.startsWith("'") && rawVal.endsWith("'"))) {
      rawVal = rawVal.slice(1, -1);
    }
    const valLower = rawVal.toLowerCase();

    let recognized = false;
    if (flag === "style" || flag === "s") {
      const st = STYLE_ALIASES[valLower];
      if (st) { options.style = st; recognized = true; }
    } else if (flag === "layout" || flag === "l") {
      const lay = LAYOUT_ALIASES[valLower];
      if (lay) { options.layout = lay; recognized = true; }
    } else if (flag === "pos" || flag === "p" || flag === "position") {
      const p = POS_ALIASES[valLower];
      if (p) { options.position = p; recognized = true; }
    } else if (flag === "size" || flag === "z") {
      const sz = SIZE_ALIASES[valLower];
      if (sz) { options.fontSize = sz; recognized = true; }
    } else if (flag === "case") {
      const cs = CASE_ALIASES[valLower];
      if (cs) { options.textCase = cs; recognized = true; }
    } else if (flag === "fx" || flag === "filter" || flag === "f") {
      const fx = FX_ALIASES[valLower];
      if (fx) { options.filter = fx; recognized = true; }
    } else if (flag === "font") {
      if (rawVal) { options.font = rawVal; recognized = true; }
    } else if (flag === "color" || flag === "c") {
      const hex = rawVal.replace(/^#/, "");
      const named = NAMED_COLORS[valLower];
      if (/^[0-9a-fA-F]{6}$/.test(hex)) {
        options.color = `#${hex}`;
        recognized = true;
      } else if (named) {
        options.color = named;
        recognized = true;
      }
    }

    if (recognized) {
      matchedRanges.push({ start: match.index, end: match.index + fullMatch.length });
    }
  }

  matchedRanges.sort((a, b) => b.start - a.start);
  for (const r of matchedRanges) {
    remaining = remaining.slice(0, r.start) + remaining.slice(r.end);
  }

  return { text: remaining.trim(), options, showHelp: false };
}

type ImageData =
  | { ok: true; buffer: Buffer; isSticker: boolean; isVideo: boolean; isAnimated?: boolean }
  | { ok: false; reason: "animated" | "none" };

/** promisified execFile */
function runExec(cmd: string, args: string[]): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    execFile(cmd, args, { maxBuffer: 1024 * 1024 * 16 }, (error, stdout, stderr) => {
      if (error) {
        (error as any).stderr = stderr;
        reject(error);
        return;
      }
      resolve(stdout);
    });
  });
}

async function fetchFile(filePath: string | undefined, token: string): Promise<Buffer> {
  if (!filePath) throw new Error("File path is missing");
  const url = `https://api.telegram.org/file/bot${token}/${filePath}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to download file: ${res.statusText}`);
  return Buffer.from(await res.arrayBuffer());
}

async function extractFirstFrame(videoBuffer: Buffer): Promise<Buffer> {
  const bin = resolveFfmpegPath();
  const dir = join(tmpdir(), `ffframe_${Date.now()}_${Math.floor(Math.random() * 1e6)}`);
  fs.mkdirSync(dir, { recursive: true });
  const inPath = join(dir, "input.webm");
  const outPath = join(dir, "frame.png");
  fs.writeFileSync(inPath, videoBuffer);

  try {
    await runExec(bin, [
      "-y",
      "-i", inPath,
      "-vframes", "1",
      "-f", "image2",
      outPath,
    ]);
    if (!fs.existsSync(outPath)) throw new Error("FRAME_EXTRACT_FAILED");
    return fs.readFileSync(outPath);
  } finally {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {}
  }
}

async function overlayOnVideoSticker(
  videoBuffer: Buffer,
  overlayPng: Buffer
): Promise<Buffer> {
  const bin = resolveFfmpegPath();
  const dir = join(tmpdir(), `ffoverlay_${Date.now()}_${Math.floor(Math.random() * 1e6)}`);
  fs.mkdirSync(dir, { recursive: true });

  const inPath = join(dir, "input.bin");
  const overlayPath = join(dir, "overlay.png");
  const outPath = join(dir, "output.webm");

  fs.writeFileSync(inPath, videoBuffer);
  fs.writeFileSync(overlayPath, overlayPng);

  const attempts = [
    { crf: 32, fps: 30, scale: 512, duration: 3.0 },
    { crf: 40, fps: 24, scale: 512, duration: 3.0 },
    { crf: 48, fps: 20, scale: 448, duration: 3.0 },
    { crf: 56, fps: 16, scale: 384, duration: 2.8 },
    { crf: 62, fps: 12, scale: 320, duration: 2.5 },
  ];

  try {
    let best: Buffer | null = null;

    for (const a of attempts) {
      const filterComplex =
        `[0:v]scale=${a.scale}:${a.scale}:force_original_aspect_ratio=decrease,pad=${a.scale}:${a.scale}:(ow-iw)/2:(oh-ih)/2:color=0x00000000[base];` +
        `[1:v]scale=${a.scale}:${a.scale}[over];` +
        `[base][over]overlay=0:0:format=auto[v]`;

      let encoded = false;
      // Try libvpx-vp9 decoder first (retains alpha on WebM stickers), fallback to auto decoder for MP4/GIF/other
      for (const useLibvpxInput of [true, false]) {
        try {
          const inputArgs = useLibvpxInput ? ["-c:v", "libvpx-vp9", "-i", inPath] : ["-i", inPath];
          await runExec(bin, [
            "-y",
            ...inputArgs,
            "-i", overlayPath,
            "-filter_complex", filterComplex,
            "-map", "[v]",
            "-c:v", "libvpx-vp9",
            "-pix_fmt", "yuva420p",
            "-b:v", "0",
            "-crf", String(a.crf),
            "-an",
            "-auto-alt-ref", "0",
            "-lag-in-frames", "0",
            "-deadline", "realtime",
            "-cpu-used", "5",
            "-r", String(a.fps),
            "-t", String(a.duration),
            outPath,
          ]);
          encoded = true;
          break;
        } catch {
          continue;
        }
      }

      if (!encoded || !fs.existsSync(outPath)) continue;
      const buf = fs.readFileSync(outPath);
      if (buf.length === 0) continue;
      if (buf.length <= 250 * 1024) return buf;
      if (!best || buf.length < best.length) best = buf;
    }

    if (best) return best;
    throw new Error("OVERLAY_FFMPEG_FAILED");
  } finally {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {}
  }
}

async function renderMemeResult(
  imageData: Extract<ImageData, { ok: true }>,
  top: string,
  bottom: string,
  options: MemeOptions,
  cachedFrames?: Buffer[],
  cachedFps?: number
): Promise<{ buffer: Buffer; isVideo: boolean; frames?: Buffer[]; fps?: number }> {
  if (isTgsBuffer(imageData.buffer) || imageData.isAnimated) {
    try {
      const res = await renderTgsMeme(imageData.buffer, top, bottom, options, cachedFrames, cachedFps);
      return { buffer: res.buffer, isVideo: true, frames: res.frames, fps: res.fps };
    } catch (err) {
      console.error("[MemeMaker] TGS animated render failed, falling back to static first frame:", err);
      try {
        const frame = await renderTgsFirstFrame(imageData.buffer);
        const meme = await createMeme(frame, top, bottom, options);
        return { buffer: await imageToSticker(meme), isVideo: false };
      } catch (err2) {
        console.error("[MemeMaker] TGS first frame fallback failed:", err2);
      }
    }
  }

  if (imageData.isVideo) {
    try {
      const overlay = await createMemeOverlay(512, 512, top, bottom, options);
      const webm = await overlayOnVideoSticker(imageData.buffer, overlay);
      return { buffer: webm, isVideo: true };
    } catch (err) {
      console.error("[MemeMaker] video overlay failed, falling back to static frame:", err);
      const frame = await extractFirstFrame(imageData.buffer);
      const meme = await createMeme(frame, top, bottom, options);
      return { buffer: await imageToSticker(meme), isVideo: false };
    }
  }

  const meme = await createMeme(imageData.buffer, top, bottom, options);
  return { buffer: await imageToSticker(meme), isVideo: false };
}

async function getImageFromReply(ctx: Context): Promise<ImageData> {
  const msg = ctx.message;
  const target = msg?.reply_to_message || msg;

  // 1. Stickers: static, video (.webm), or animated (.tgs)
  if (target?.sticker) {
    const sticker = target.sticker;
    const file = await ctx.api.getFile(sticker.file_id);
    const buf = await fetchFile(file.file_path, ctx.api.token);
    if (sticker.is_video) {
      return { ok: true, buffer: buf, isSticker: true, isVideo: true, isAnimated: false };
    }
    if (sticker.is_animated || isTgsBuffer(buf)) {
      return { ok: true, buffer: buf, isSticker: true, isVideo: false, isAnimated: true };
    }
    return { ok: true, buffer: buf, isSticker: true, isVideo: false, isAnimated: false };
  }

  // 2. Telegram animation (GIF or MP4)
  if (target?.animation) {
    const file = await ctx.api.getFile(target.animation.file_id);
    const buf = await fetchFile(file.file_path, ctx.api.token);
    return { ok: true, buffer: buf, isSticker: false, isVideo: true, isAnimated: false };
  }

  // 3. Telegram video or video note
  if (target?.video) {
    const file = await ctx.api.getFile(target.video.file_id);
    const buf = await fetchFile(file.file_path, ctx.api.token);
    return { ok: true, buffer: buf, isSticker: false, isVideo: true, isAnimated: false };
  }
  if (target?.video_note) {
    const file = await ctx.api.getFile(target.video_note.file_id);
    const buf = await fetchFile(file.file_path, ctx.api.token);
    return { ok: true, buffer: buf, isSticker: false, isVideo: true, isAnimated: false };
  }

  // 4. Photos (largest resolution)
  if (target?.photo && target.photo.length > 0) {
    const photo = target.photo[target.photo.length - 1];
    const file = await ctx.api.getFile(photo.file_id);
    return { ok: true, buffer: await fetchFile(file.file_path, ctx.api.token), isSticker: false, isVideo: false };
  }

  // 5. Documents (sticker files, webm, tgs, gif, mp4, webp, png)
  if (target?.document) {
    const doc = target.document;
    const mime = (doc.mime_type || "").toLowerCase();
    const name = (doc.file_name || "").toLowerCase();
    const isTgs = name.endsWith(".tgs") || mime.includes("tgsticker") || mime.includes("gzip");
    const isVid = mime.startsWith("video/") || name.endsWith(".webm") || name.endsWith(".mp4") || name.endsWith(".gif");
    const isImg = mime.startsWith("image/") || name.endsWith(".webp") || name.endsWith(".png") || name.endsWith(".jpg") || name.endsWith(".jpeg");

    if (isTgs || isVid || isImg) {
      const file = await ctx.api.getFile(doc.file_id);
      const buf = await fetchFile(file.file_path, ctx.api.token);
      if (isTgs || isTgsBuffer(buf)) {
        return { ok: true, buffer: buf, isSticker: true, isVideo: false, isAnimated: true };
      }
      if (isVid) {
        return { ok: true, buffer: buf, isSticker: name.endsWith(".webm"), isVideo: true, isAnimated: false };
      }
      return { ok: true, buffer: buf, isSticker: name.endsWith(".webp"), isVideo: false, isAnimated: false };
    }
  }

  return { ok: false, reason: "none" };
}

async function getAIMemeText(ctx: Context): Promise<{ top: string; bottom: string } | null> {
  if (!ctx.chat) return null;
  try {
    const history = getChatHistory(ctx.chat.id, 15);
    if (history.length < 2) return null;
    return await generateMemeText(history);
  } catch (err) {
    console.error("[MemeMaker] AI text generation failed:", err);
    return null;
  }
}

async function generateSpicyAICaptions(chatId: number): Promise<{ roast: string; desi: string; genz: string }> {
  try {
    const history = getChatHistory(chatId, 12);
    const context = history.map((m) => `${m.name}: ${m.text}`).join("\n") || "Meme chat room";

    const prompt = `You are a legendary meme creator for Telegram. Generate 3 distinct funny meme captions based on this vibe:
Context:\n${context}\n\nRespond ONLY with 3 lines in this EXACT format:
ROAST: <savage roast punchline, 4-6 words>
DESI: <famous Bollywood/desi meme dialogue or twist, 4-6 words>
GENZ: <brainrot / sarcastic Gen-Z caption, 4-6 words>`;

    const raw = await callAIRace(
      [PROVIDERS.groq(), PROVIDERS.cerebras(), PROVIDERS.mistral()],
      [{ role: "user", content: prompt }],
      { temperature: 0.9, maxTokens: 120 },
      "MemeAI"
    );

    let roast = "Bhai ne sab kuch barbaad kar diya | GG";
    let desi = "Yeh scheme tere liye nahi hai | Samjhe?";
    let genz = "Bro really thought he cooked | Caught in 4K";

    const lines = raw.split("\n").map((l) => l.trim());
    for (const l of lines) {
      if (l.toUpperCase().startsWith("ROAST:")) roast = l.replace(/^ROAST:\s*/i, "").trim();
      else if (l.toUpperCase().startsWith("DESI:")) desi = l.replace(/^DESI:\s*/i, "").trim();
      else if (l.toUpperCase().startsWith("GENZ:")) genz = l.replace(/^GENZ:\s*/i, "").trim();
    }

    return { roast, desi, genz };
  } catch {
    return {
      roast: "Aukaat se bahar baat mat karo | Samjhe?",
      desi: "Zor zor se bolke scheme bata de | Babu Bhaiya",
      genz: "Bro thinks he is the main character | Real",
    };
  }
}

export async function runMemeMaker(ctx: Context, cmd: "mmg" | "mms" | "mmgs" | "mmf" | "mmfs", openWizard: boolean) {
  const rawInput = ctx.message?.text || ctx.message?.caption || "";
  const raw = rawInput.replace(/^\/\S+\s*/, "");
  const { text, options, showHelp } = parseMemeFlags(raw);

  if (showHelp) {
    await replyEphemeral(ctx, MEME_ADVANCED_HELP, { parse_mode: "HTML" });
    return;
  }

  const bottomOnly = cmd === "mms";

  try {
    let topText = "";
    let bottomText = "";

    if (bottomOnly) {
      bottomText = text;
    } else if (text.includes("|")) {
      const parts = text.split("|").map((p) => p.trim());
      topText = parts[0] || "";
      bottomText = parts[1] || "";
    } else if (text) {
      topText = text;
    }

    const imageData = await getImageFromReply(ctx);

    if (!imageData.ok) {
      return replyEphemeral(
        ctx,
        `🎭 <b>MEME MAKER STUDIO 2.0</b> 💬\n` +
        `Kisi photo, static ya animated sticker ko reply karein:\n` +
        `• <code>/mmfs &lt;text&gt;</code> — Interactive button studio\n` +
        `• <code>/mmf top | bottom</code> — Instant meme\n` +
        `• <code>/mms bottom text</code>`,
        { parse_mode: "HTML" }
      );
    }

    // Attach user profile info for tweet card
    if (ctx.from) {
      options.authorName = ctx.from.first_name || "User";
      options.authorUsername = ctx.from.username || "user";
    }

    // If no text provided:
    // In /mmgs (wizard), keep empty so user can use ✏️ Edit Text or 🎲 AI Caption cleanly
    // In /mmg / /mms (direct), try to get smart AI text from recent chat or inform user
    if (!topText && !bottomText && !openWizard) {
      const aiText = await getAIMemeText(ctx);
      if (aiText) {
        if (bottomOnly) {
          bottomText = aiText.bottom;
        } else {
          topText = aiText.top;
          bottomText = aiText.bottom;
        }
      } else {
        return replyEphemeral(
          ctx,
          `🎭 <b>Meme text provide karein:</b>\n` +
          `• <code>/${cmd} Top text | Bottom text</code>\n` +
          `• ya <code>/mmfs</code> use karke button se text set karein!`,
          { parse_mode: "HTML" }
        );
      }
    }

    const statusMsg = await ctx.reply("🎭 <b>Meme ban raha hai...</b>", { parse_mode: "HTML" });

    const result = await renderMemeResult(imageData, topText, bottomText, options);

    const sent = await ctx.replyWithSticker(
      new InputFile(result.buffer, result.isVideo ? "sticker.webm" : "sticker.webp")
    );

    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});

    // Wizard panel ONLY for /mmgs (and legacy /mmfs)
    if (openWizard && ctx.from?.id) {
      const isAnim = Boolean(imageData.isAnimated || isTgsBuffer(imageData.buffer));
      (options as any)._isAnimated = isAnim;
      (options as any)._isVideo = Boolean(result.isVideo);

      await openMemeWizard(ctx, {
        chatId: ctx.chat!.id,
        stickerMsgId: sent.message_id,
        imageBuffer: imageData.buffer,
        isVideo: result.isVideo,
        isAnimated: isAnim,
        cachedFrames: result.frames,
        cachedFps: result.fps,
        top: topText,
        bottom: bottomText,
        options,
      });
    }
  } catch (err: any) {
    console.error("[MemeMaker] Error:", err?.message || err);
    ctx.reply("❌ Meme nahi ban paya! Dobara try karein.");
  }
}

export async function mmgHandler(ctx: Context) {
  await runMemeMaker(ctx, "mmg", false);
}

export async function mmsHandler(ctx: Context) {
  await runMemeMaker(ctx, "mms", false);
}

export async function mmgsHandler(ctx: Context) {
  await runMemeMaker(ctx, "mmgs", true);
}

// Backward compatibility aliases
export async function mmfHandler(ctx: Context) {
  await runMemeMaker(ctx, "mmg", false);
}

export async function mmfsHandler(ctx: Context) {
  await runMemeMaker(ctx, "mmgs", true);
}

// ══════════════════════════════════════════════════════════════
//  MEME EDITOR WIZARD 2.0 (LIVE INLINE TWEAKING)
// ══════════════════════════════════════════════════════════════

export interface MemeSession {
  chatId: number;
  stickerMsgId: number;
  controlMsgId?: number;
  imageBuffer: Buffer;
  isVideo: boolean;
  isAnimated?: boolean;
  cachedFrames?: Buffer[];
  cachedFps?: number;
  top: string;
  bottom: string;
  options: MemeOptions;
  lastStickerBuffer?: Buffer;
}

const memeSessions = new Map<number, MemeSession>();

// Waiting for text edit state
const waitingMemeText = new Map<number, { chatId: number; promptMsgId: number }>();

const CURATED_FONTS = [
  "Anton",
  "Bangers",
  "BebasNeue",
  "TitanOne",
  "LuckiestGuy",
  "Righteous",
  "Fredoka-Bold",
  "Poppins-Bold",
  "LilitaOne",
  "Baloo2",
  "Modak",
  "Kalam",
  "RozhaOne",
  "Lobster",
  "Pacifico",
  "Bungee",
  "BlackOpsOne",
  "PressStart2P",
  "RubikGlitch",
  "PermanentMarker",
  "Shrikhand",
  "Creepster",
  "RubikMonoOne",
  "AlfaSlabOne",
  "Courgette",
  "Caveat",
  "Orbitron",
  "Nabla",
  "ChakraPetch-Bold",
  "TradeWinds",
  "Monoton",
  "Cinzel-Bold",
  "Syne-Bold",
  "Comfortaa-Bold",
  "Fascinate",
  "RacingSansOne",
];

const WIZARD_LAYOUTS: MemeLayout[] = ["classic", "header", "subtitle", "speech", "tweet"];

const WIZARD_STYLES: MemeStyle[] = [
  "classic",
  "neon",
  "cyberpunk",
  "firestorm",
  "toxic",
  "goldglitz",
  "retro",
  "gradient",
  "rainbow",
  "shadow",
  "extrude",
  "comic",
  "highlighter",
];

const WIZARD_FILTERS: FxFilterType[] = [
  "glitch",
  "neon",
  "gold",
  "cyber",
  "toxic",
  "fire",
  "ice",
  "vaporwave",
  "matrix",
  "sunset",
  "cosmic",
  "lightning",
  "deepfry",
  "kawaii",
  "vintage",
  "sepia",
  "monochrome",
  "gothic",
  "pixelate",
  "outline",
  "invert",
];

const COLOR_EMOJIS: Record<string, string> = {
  white: "⚪ White",
  yellow: "🟡 Yellow",
  red: "🔴 Red",
  green: "🟢 Green",
  blue: "🔵 Blue",
  gold: "🏆 Gold",
  pink: "🌸 Pink",
  orange: "🟠 Orange",
  purple: "🟣 Purple",
  cyan: "💎 Cyan",
  lime: "🍋 Lime",
  black: "⚫ Black",
  crimson: "🩸 Crimson",
  emerald: "❇️ Emerald",
  amber: "🍯 Amber",
  magenta: "💖 Magenta",
  coral: "🪸 Coral",
  teal: "🦚 Teal",
  lavender: "🪻 Lavender",
  mint: "🌿 Mint",
  hotpink: "💅 Hot Pink",
  electric: "⚡ Electric",
  silver: "🪙 Silver",
  sunset: "🌅 Sunset",
};

const LAYOUT_NAMES: Record<MemeLayout, string> = {
  classic: "🅰️ Classic",
  header: "📦 Header Box",
  subtitle: "🎬 Subtitle",
  speech: "💬 Speech Bubble",
  tweet: "🐦 Tweet Card",
};

const STYLE_NAMES: Record<MemeStyle, string> = {
  classic: "🅰️ Classic",
  neon: "💡 Neon Glow",
  cyberpunk: "🌆 Cyberpunk",
  firestorm: "🔥 Firestorm",
  toxic: "🧪 Toxic Green",
  goldglitz: "🏆 Gold Glitz",
  retro: "📼 Retro 80s",
  gradient: "🌅 Gradient",
  rainbow: "🌈 Rainbow",
  shadow: "👥 Shadow",
  extrude: "🧊 3D Extrude",
  comic: "💥 Comic Pop",
  highlighter: "🖍️ Highlight",
};

const FILTER_NAMES: Record<string, string> = {
  glitch: "👾 Glitch",
  neon: "💡 Neon FX",
  gold: "🏆 Golden",
  cyber: "🤖 Cyberpunk",
  toxic: "🧪 Toxic Slime",
  fire: "🔥 Fire Flare",
  ice: "❄️ Ice Frost",
  vaporwave: "🌴 Vaporwave",
  matrix: "💻 Matrix Code",
  sunset: "🌅 Sunset Glow",
  cosmic: "🌌 Cosmic Nebula",
  lightning: "⚡ Lightning",
  deepfry: "🍟 Deep Fried",
  kawaii: "🌸 Kawaii Pink",
  vintage: "📼 90s Vintage",
  sepia: "📜 Sepia Film",
  monochrome: "🎬 Noir B&W",
  gothic: "🖤 Gothic Noir",
  pixelate: "🧱 8-Bit Pixel",
  outline: "✂️ Sticker Cut",
  invert: "🔄 Invert Neg",
  none: "🚫 No Filter",
};

function mainKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("📐 Layout", "memew:layouts")
    .text("🎨 Style", "memew:styles")
    .text("✨ Filter", "memew:filters")
    .row()
    .text("🌈 Color", "memew:colors")
    .text("🔤 Font", "memew:fonts")
    .text("📍 Position", "memew:pos")
    .row()
    .text("🔍 Size", "memew:size")
    .text("🔠 Case", "memew:case")
    .text("✏️ Edit Text", "memew:edit_text")
    .row()
    .text("🎲 AI Caption", "memew:ai")
    .text("➕ Add to Pack", "memew:kang")
    .text("✅ Done", "memew:done");
}

function layoutKeyboard(curLayout?: MemeLayout): InlineKeyboard {
  const kb = new InlineKeyboard();
  const active = curLayout || "classic";
  WIZARD_LAYOUTS.forEach((l, i) => {
    if (i > 0 && i % 2 === 0) kb.row();
    const isAct = l === active;
    const label = `${LAYOUT_NAMES[l]}${isAct ? " ✅" : ""}`;
    kb.text(label, `memew:layout:${l}`);
  });
  kb.row().text("⬅️ Back to Studio", "memew:main");
  return kb;
}

function styleKeyboard(curStyle?: MemeStyle): InlineKeyboard {
  const kb = new InlineKeyboard();
  const active = curStyle || "classic";
  WIZARD_STYLES.forEach((s, i) => {
    if (i > 0 && i % 2 === 0) kb.row();
    const isAct = s === active;
    const label = `${STYLE_NAMES[s] || s}${isAct ? " ✅" : ""}`;
    kb.text(label, `memew:style:${s}`);
  });
  kb.row().text("⬅️ Back to Studio", "memew:main");
  return kb;
}

function fontKeyboard(curFont?: string, page = 1): InlineKeyboard {
  const kb = new InlineKeyboard();
  const active = curFont || "Anton";
  const pageSize = 12;
  const totalPages = Math.ceil(CURATED_FONTS.length / pageSize);
  const curPage = Math.max(1, Math.min(page, totalPages));
  const start = (curPage - 1) * pageSize;
  const pageFonts = CURATED_FONTS.slice(start, start + pageSize);

  pageFonts.forEach((f, i) => {
    if (i > 0 && i % 3 === 0) kb.row();
    const isAct = f.toLowerCase() === active.toLowerCase();
    const label = `${f}${isAct ? " ✅" : ""}`;
    kb.text(label, `memew:font:${f}`);
  });

  kb.row();
  if (curPage > 1) {
    kb.text("◀️ Prev", `memew:fonts_page:${curPage - 1}`);
  }
  kb.text(`📄 ${curPage}/${totalPages}`, `memew:fonts_page:${curPage}`);
  if (curPage < totalPages) {
    kb.text("Next ▶️", `memew:fonts_page:${curPage + 1}`);
  }

  kb.row()
    .text("🎲 Random Font", "memew:font:__random__")
    .text("⬅️ Back to Studio", "memew:main");
  return kb;
}

function colorKeyboard(curColor?: string, page = 1): InlineKeyboard {
  const kb = new InlineKeyboard();
  const keys = Object.keys(NAMED_COLORS);
  const activeHex = (curColor || "#ffffff").toLowerCase();
  const pageSize = 12;
  const totalPages = Math.ceil(keys.length / pageSize);
  const curPage = Math.max(1, Math.min(page, totalPages));
  const start = (curPage - 1) * pageSize;
  const pageKeys = keys.slice(start, start + pageSize);

  pageKeys.forEach((c, i) => {
    if (i > 0 && i % 3 === 0) kb.row();
    const hex = NAMED_COLORS[c].toLowerCase();
    const isAct = hex === activeHex || c.toLowerCase() === activeHex;
    const label = `${COLOR_EMOJIS[c] || c}${isAct ? " ✅" : ""}`;
    kb.text(label, `memew:color:${c}`);
  });

  kb.row();
  if (curPage > 1) {
    kb.text("◀️ Prev", `memew:colors_page:${curPage - 1}`);
  }
  kb.text(`🎨 ${curPage}/${totalPages}`, `memew:colors_page:${curPage}`);
  if (curPage < totalPages) {
    kb.text("Next ▶️", `memew:colors_page:${curPage + 1}`);
  }

  kb.row().text("⬅️ Back to Studio", "memew:main");
  return kb;
}

function filterKeyboard(curFilter?: FxFilterType | "none", page = 1): InlineKeyboard {
  const kb = new InlineKeyboard();
  const active = curFilter || "none";
  const all: (FxFilterType | "none")[] = [...WIZARD_FILTERS, "none"];
  const pageSize = 12;
  const totalPages = Math.ceil(all.length / pageSize);
  const curPage = Math.max(1, Math.min(page, totalPages));
  const start = (curPage - 1) * pageSize;
  const pageFilters = all.slice(start, start + pageSize);

  pageFilters.forEach((f, i) => {
    if (i > 0 && i % 3 === 0) kb.row();
    const isAct = f === active;
    const label = `${FILTER_NAMES[f] || f}${isAct ? " ✅" : ""}`;
    kb.text(label, `memew:filter:${f}`);
  });

  kb.row();
  if (curPage > 1) {
    kb.text("◀️ Prev", `memew:filters_page:${curPage - 1}`);
  }
  kb.text(`✨ ${curPage}/${totalPages}`, `memew:filters_page:${curPage}`);
  if (curPage < totalPages) {
    kb.text("Next ▶️", `memew:filters_page:${curPage + 1}`);
  }

  kb.row().text("⬅️ Back to Studio", "memew:main");
  return kb;
}

function positionKeyboard(curPos?: MemePosition): InlineKeyboard {
  const kb = new InlineKeyboard();
  const active = curPos || "both";
  const positions: { id: MemePosition; label: string }[] = [
    { id: "top", label: "⬆️ Top Only" },
    { id: "center", label: "⏺️ Center" },
    { id: "bottom", label: "⬇️ Bottom Only" },
    { id: "both", label: "↕️ Top & Bottom" },
  ];
  positions.forEach((p, i) => {
    if (i > 0 && i % 2 === 0) kb.row();
    const isAct = p.id === active;
    kb.text(`${p.label}${isAct ? " ✅" : ""}`, `memew:pos:${p.id}`);
  });
  kb.row().text("⬅️ Back to Studio", "memew:main");
  return kb;
}

function sizeKeyboard(curSize?: MemeFontSize): InlineKeyboard {
  const kb = new InlineKeyboard();
  const active = curSize || "m";
  const sizes: { id: MemeFontSize; label: string }[] = [
    { id: "s", label: "🔤 S (Small)" },
    { id: "m", label: "🔤 M (Default)" },
    { id: "l", label: "🔤 L (Large)" },
    { id: "xl", label: "🔤 XL (Giant)" },
  ];
  sizes.forEach((s, i) => {
    if (i > 0 && i % 2 === 0) kb.row();
    const isAct = s.id === active;
    kb.text(`${s.label}${isAct ? " ✅" : ""}`, `memew:size:${s.id}`);
  });
  kb.row().text("⬅️ Back to Studio", "memew:main");
  return kb;
}

function caseKeyboard(curCase?: MemeCase): InlineKeyboard {
  const kb = new InlineKeyboard();
  const active = curCase || "upper";
  const cases: { id: MemeCase; label: string }[] = [
    { id: "upper", label: "🔠 ALL CAPS" },
    { id: "title", label: "🔤 Title Case" },
    { id: "lower", label: "🔡 lowercase" },
    { id: "sponge", label: "🤪 sPoNgEbOb" },
  ];
  cases.forEach((c, i) => {
    if (i > 0 && i % 2 === 0) kb.row();
    const isAct = c.id === active;
    kb.text(`${c.label}${isAct ? " ✅" : ""}`, `memew:case:${c.id}`);
  });
  kb.row().text("⬅️ Back to Studio", "memew:main");
  return kb;
}

function aiCaptionKeyboard(captions: { roast: string; desi: string; genz: string }): InlineKeyboard {
  return new InlineKeyboard()
    .text(`🌶️ ${captions.roast.slice(0, 26)}...`, "memew:setai:roast")
    .row()
    .text(`🎭 ${captions.desi.slice(0, 26)}...`, "memew:setai:desi")
    .row()
    .text(`🧠 ${captions.genz.slice(0, 26)}...`, "memew:setai:genz")
    .row()
    .text("🎲 Re-roll AI Captions", "memew:ai")
    .text("⬅️ Back", "memew:main");
}

const cachedAICaptions = new Map<number, { roast: string; desi: string; genz: string }>();

function panelText(session: MemeSession): string {
  const o = session.options;
  const layoutDisplay = LAYOUT_NAMES[o.layout || "classic"] || "Classic";
  const styleDisplay = STYLE_NAMES[o.style || "classic"] || "Classic";
  const filterDisplay = o.filter ? (FILTER_NAMES[o.filter] || o.filter) : "None";
  const colorKey = Object.keys(NAMED_COLORS).find(k => NAMED_COLORS[k].toLowerCase() === (o.color || "#ffffff").toLowerCase());
  const colorDisplay = colorKey ? COLOR_EMOJIS[colorKey] : (o.color || "⚪ White");
  const fontDisplay = o.font || "Anton";
  const posDisplay = o.position ? o.position.toUpperCase() : "BOTH";
  const sizeDisplay = (o.fontSize || "m").toUpperCase();
  const caseDisplay = (o.textCase || "upper").toUpperCase();

  const isAnim = Boolean(session.isAnimated || (session.options as any)?._isAnimated || isTgsBuffer(session.imageBuffer));
  const typeBadge = isAnim ? " 🎞️ <i>[Animated]</i>" : (session.isVideo ? " 🎥 <i>[Video]</i>" : "");

  const previewText = [session.top, session.bottom].filter(Boolean).join(" | ");
  const textDisplay = previewText ? `<i>"${previewText}"</i>` : `<i>(No text yet — click ✏️ Edit Text or 🎲 AI Caption)</i>`;

  return (
    `🎭 <b>Meme Maker Studio 2.0</b>${typeBadge} 🎛️\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
    `💬 ${textDisplay}\n\n` +
    `📐 <b>Layout:</b> ${layoutDisplay} | 🎨 <b>Style:</b> ${styleDisplay}\n` +
    `🌈 <b>Color:</b> ${colorDisplay} | 🔤 <b>Font:</b> <code>${fontDisplay}</code>\n` +
    `📍 <b>Pos:</b> ${posDisplay} | 🔍 <b>Size:</b> ${sizeDisplay} | 🔠 <b>Case:</b> ${caseDisplay}\n` +
    `✨ <b>Filter:</b> ${filterDisplay}\n\n` +
    `<i>Tap any button below to customize in real-time:</i>`
  );
}

async function openMemeWizard(ctx: Context, session: MemeSession): Promise<void> {
  if (!ctx.from?.id) return;
  const control = await ctx.reply(panelText(session), {
    parse_mode: "HTML",
    reply_markup: mainKeyboard(),
  });
  session.controlMsgId = control.message_id;
  memeSessions.set(ctx.from.id, session);
  await saveDbMemeSession(ctx.from.id, session);
}

async function renderSticker(ctx: Context, session: MemeSession): Promise<void> {
  const isAnim = Boolean(session.isAnimated || (session.options as any)?._isAnimated || isTgsBuffer(session.imageBuffer));
  const isVid = Boolean(session.isVideo || (session.options as any)?._isVideo);

  const result = await renderMemeResult(
    { ok: true, buffer: session.imageBuffer, isSticker: true, isVideo: isVid, isAnimated: isAnim },
    session.top,
    session.bottom,
    session.options,
    session.cachedFrames,
    session.cachedFps
  );
  session.lastStickerBuffer = result.buffer;
  session.isVideo = result.isVideo;
  session.isAnimated = isAnim;
  if (result.frames) session.cachedFrames = result.frames;
  if (result.fps) session.cachedFps = result.fps;

  const sent = await ctx.api.sendSticker(
    session.chatId,
    new InputFile(result.buffer, result.isVideo ? "sticker.webm" : "sticker.webp")
  );
  if (session.stickerMsgId) {
    try {
      await ctx.api.deleteMessage(session.chatId, session.stickerMsgId);
    } catch {}
  }
  session.stickerMsgId = sent.message_id;
}

export async function handleMemeTextReply(ctx: Context): Promise<boolean> {
  const userId = ctx.from?.id;
  const text = ctx.message?.text?.trim();
  if (!userId || !text) return false;

  const waiting = waitingMemeText.get(userId);
  if (!waiting) return false;

  // Consume the state
  waitingMemeText.delete(userId);

  let session = memeSessions.get(userId);
  if (!session) {
    const dbSession = await getDbMemeSession(userId);
    if (dbSession) {
      session = dbSession as any;
      const opt = session!.options as any;
      session!.isAnimated = session!.isAnimated || Boolean(opt?._isAnimated) || isTgsBuffer(session!.imageBuffer);
      session!.isVideo = session!.isVideo || Boolean(opt?._isVideo);
      memeSessions.set(userId, session!);
    }
  }

  if (!session) {
    await ctx.reply("⚠️ Session expired! /mmgs dobara chalayein.");
    return true;
  }

  // Update text
  if (text.includes("|")) {
    const parts = text.split("|").map((p) => p.trim());
    session.top = parts[0] || "";
    session.bottom = parts[1] || "";
  } else {
    session.top = text;
    session.bottom = "";
  }

  // Delete waiting prompt if possible
  if (waiting.promptMsgId) {
    await ctx.api.deleteMessage(waiting.chatId, waiting.promptMsgId).catch(() => {});
  }

  // Re-render sticker
  await renderSticker(ctx, session);
  await saveDbMemeSession(userId, session);

  // Update control panel
  if (session.controlMsgId) {
    await ctx.api.editMessageText(session.chatId, session.controlMsgId, panelText(session), {
      parse_mode: "HTML",
      reply_markup: mainKeyboard(),
    }).catch(() => {});
  }

  await ctx.reply("✅ <b>Meme text updated!</b>", { parse_mode: "HTML" }).then((m) => {
    setTimeout(() => { ctx.api.deleteMessage(session!.chatId, m.message_id).catch(() => {}); }, 3000);
  });

  return true;
}

export async function memeWizardCallbackHandler(ctx: Context) {
  const cb = ctx.callbackQuery;
  if (!cb?.data) return;
  const data = cb.data;
  const userId = ctx.from?.id;
  if (!userId) return;

  let session = memeSessions.get(userId);
  if (!session) {
    const dbSession = await getDbMemeSession(userId);
    if (dbSession) {
      session = dbSession as any;
      const opt = session!.options as any;
      session!.isAnimated = session!.isAnimated || Boolean(opt?._isAnimated) || isTgsBuffer(session!.imageBuffer);
      session!.isVideo = session!.isVideo || Boolean(opt?._isVideo);
      memeSessions.set(userId, session!);
    }
  }

  if (!session) {
    await ctx.answerCallbackQuery({ text: "⚠️ Session expired! /mmgs dobara try karein." }).catch(() => {});
    return;
  }

  const parts = data.split(":");
  const action = parts[1];

  try {
    switch (action) {
      case "main":
        await ctx.editMessageText(panelText(session), {
          parse_mode: "HTML",
          reply_markup: mainKeyboard(),
        });
        await ctx.answerCallbackQuery();
        break;

      case "layouts":
        await ctx.editMessageText("📐 <b>Select Meme Layout:</b>", {
          parse_mode: "HTML",
          reply_markup: layoutKeyboard(session.options.layout),
        });
        await ctx.answerCallbackQuery();
        break;

      case "layout": {
        const selected = parts[2] as MemeLayout;
        session.options.layout = selected;
        await ctx.answerCallbackQuery({ text: `Layout set to ${LAYOUT_NAMES[selected] || selected}` });
        await renderSticker(ctx, session);
        await saveDbMemeSession(userId, session);
        await ctx.editMessageText(panelText(session), {
          parse_mode: "HTML",
          reply_markup: mainKeyboard(),
        });
        break;
      }

      case "styles":
        await ctx.editMessageText("🎨 <b>Select Text Style:</b>", {
          parse_mode: "HTML",
          reply_markup: styleKeyboard(session.options.style),
        });
        await ctx.answerCallbackQuery();
        break;

      case "style": {
        const selected = parts[2] as MemeStyle;
        session.options.style = selected;
        await ctx.answerCallbackQuery({ text: `Style set to ${STYLE_NAMES[selected] || selected}` });
        await renderSticker(ctx, session);
        await saveDbMemeSession(userId, session);
        await ctx.editMessageText(panelText(session), {
          parse_mode: "HTML",
          reply_markup: mainKeyboard(),
        });
        break;
      }

      case "fonts":
        await ctx.editMessageText("🔤 <b>Select Font:</b>", {
          parse_mode: "HTML",
          reply_markup: fontKeyboard(session.options.font, 1),
        });
        await ctx.answerCallbackQuery();
        break;

      case "fonts_page": {
        const page = parseInt(parts[2] || "1", 10) || 1;
        await ctx.editMessageText("🔤 <b>Select Font:</b>", {
          parse_mode: "HTML",
          reply_markup: fontKeyboard(session.options.font, page),
        });
        await ctx.answerCallbackQuery();
        break;
      }

      case "font": {
        let selected = parts[2];
        if (selected === "__random__") {
          const others = CURATED_FONTS.filter((f) => f.toLowerCase() !== (session!.options.font || "").toLowerCase());
          selected = others[Math.floor(Math.random() * others.length)] || "Bangers";
        }
        session.options.font = selected;
        await ctx.answerCallbackQuery({ text: `Font set to ${selected}` });
        await renderSticker(ctx, session);
        await saveDbMemeSession(userId, session);
        await ctx.editMessageText(panelText(session), {
          parse_mode: "HTML",
          reply_markup: mainKeyboard(),
        });
        break;
      }

      case "colors":
        await ctx.editMessageText("🌈 <b>Select Color:</b>", {
          parse_mode: "HTML",
          reply_markup: colorKeyboard(session.options.color, 1),
        });
        await ctx.answerCallbackQuery();
        break;

      case "colors_page": {
        const page = parseInt(parts[2] || "1", 10) || 1;
        await ctx.editMessageText("🌈 <b>Select Color:</b>", {
          parse_mode: "HTML",
          reply_markup: colorKeyboard(session.options.color, page),
        });
        await ctx.answerCallbackQuery();
        break;
      }

      case "color": {
        const colKey = parts[2];
        const hex = NAMED_COLORS[colKey] || "#FFFFFF";
        session.options.color = hex;
        await ctx.answerCallbackQuery({ text: `Color set to ${COLOR_EMOJIS[colKey] || colKey}` });
        await renderSticker(ctx, session);
        await saveDbMemeSession(userId, session);
        await ctx.editMessageText(panelText(session), {
          parse_mode: "HTML",
          reply_markup: mainKeyboard(),
        });
        break;
      }

      case "filters":
        await ctx.editMessageText("✨ <b>Select Filter:</b>", {
          parse_mode: "HTML",
          reply_markup: filterKeyboard(session.options.filter, 1),
        });
        await ctx.answerCallbackQuery();
        break;

      case "filters_page": {
        const page = parseInt(parts[2] || "1", 10) || 1;
        await ctx.editMessageText("✨ <b>Select Filter:</b>", {
          parse_mode: "HTML",
          reply_markup: filterKeyboard(session.options.filter, page),
        });
        await ctx.answerCallbackQuery();
        break;
      }

      case "filter": {
        const selected = parts[2];
        if (selected === "none") {
          session.options.filter = undefined;
          await ctx.answerCallbackQuery({ text: "Filter removed" });
        } else {
          session.options.filter = selected as FxFilterType;
          await ctx.answerCallbackQuery({ text: `Filter set to ${FILTER_NAMES[selected] || selected}` });
        }
        await renderSticker(ctx, session);
        await saveDbMemeSession(userId, session);
        await ctx.editMessageText(panelText(session), {
          parse_mode: "HTML",
          reply_markup: mainKeyboard(),
        });
        break;
      }

      case "pos":
        await ctx.editMessageText("📍 <b>Select Text Position:</b>", {
          parse_mode: "HTML",
          reply_markup: positionKeyboard(session.options.position),
        });
        await ctx.answerCallbackQuery();
        break;

      case "pos_set":
      default: {
        if (action === "pos" && parts.length > 2) {
          const selected = parts[2] as MemePosition;
          session.options.position = selected;
          await ctx.answerCallbackQuery({ text: `Position set to ${selected.toUpperCase()}` });
          await renderSticker(ctx, session);
          await saveDbMemeSession(userId, session);
          await ctx.editMessageText(panelText(session), {
            parse_mode: "HTML",
            reply_markup: mainKeyboard(),
          });
          break;
        }

        if (action === "size") {
          if (parts.length === 2) {
            await ctx.editMessageText("🔍 <b>Select Font Size:</b>", {
              parse_mode: "HTML",
              reply_markup: sizeKeyboard(session.options.fontSize),
            });
            await ctx.answerCallbackQuery();
          } else {
            const selected = parts[2] as MemeFontSize;
            session.options.fontSize = selected;
            await ctx.answerCallbackQuery({ text: `Font size set to ${selected.toUpperCase()}` });
            await renderSticker(ctx, session);
            await saveDbMemeSession(userId, session);
            await ctx.editMessageText(panelText(session), {
              parse_mode: "HTML",
              reply_markup: mainKeyboard(),
            });
          }
          break;
        }

        if (action === "case") {
          if (parts.length === 2) {
            await ctx.editMessageText("🔠 <b>Select Text Case:</b>", {
              parse_mode: "HTML",
              reply_markup: caseKeyboard(session.options.textCase),
            });
            await ctx.answerCallbackQuery();
          } else {
            const selected = parts[2] as MemeCase;
            session.options.textCase = selected;
            await ctx.answerCallbackQuery({ text: `Case set to ${selected.toUpperCase()}` });
            await renderSticker(ctx, session);
            await saveDbMemeSession(userId, session);
            await ctx.editMessageText(panelText(session), {
              parse_mode: "HTML",
              reply_markup: mainKeyboard(),
            });
          }
          break;
        }

        if (action === "edit_text") {
          const promptMsg = await ctx.reply(
            `✏️ <b>Send new meme text in chat:</b>\n` +
            `• Format: <code>Top text | Bottom text</code> ya single line text\n\n` +
            `<i>Bhejo aur meme real-time update ho jayega!</i>`,
            { parse_mode: "HTML" }
          );
          waitingMemeText.set(userId, { chatId: ctx.chat!.id, promptMsgId: promptMsg.message_id });
          await ctx.answerCallbackQuery({ text: "💬 Naya text chat me bhejo!" });
          break;
        }

        if (action === "ai") {
          await ctx.answerCallbackQuery({ text: "🤖 AI captions generate ho rahe hain..." });
          const captions = await generateSpicyAICaptions(ctx.chat!.id);
          cachedAICaptions.set(userId, captions);
          await ctx.editMessageText(
            `🤖 <b>AI Suggested Captions:</b>\n<i>Choose one to apply instantly:</i>`,
            {
              parse_mode: "HTML",
              reply_markup: aiCaptionKeyboard(captions),
            }
          );
          break;
        }

        if (action === "setai") {
          const type = parts[2] as "roast" | "desi" | "genz";
          const cached = cachedAICaptions.get(userId);
          if (cached && cached[type]) {
            const textVal = cached[type];
            if (textVal.includes("|")) {
              const p = textVal.split("|").map((s) => s.trim());
              session.top = p[0];
              session.bottom = p[1];
            } else {
              session.top = textVal;
              session.bottom = "";
            }
            await ctx.answerCallbackQuery({ text: "✅ AI Caption applied!" });
            await renderSticker(ctx, session);
            await saveDbMemeSession(userId, session);
            await ctx.editMessageText(panelText(session), {
              parse_mode: "HTML",
              reply_markup: mainKeyboard(),
            });
          } else {
            await ctx.answerCallbackQuery({ text: "Caption expire ho gaya, dobara click karein!" });
          }
          break;
        }

        if (action === "kang") {
          await ctx.answerCallbackQuery({ text: "➕ Sticker pack me add ho raha hai..." });
          const isAnim = Boolean(session.isAnimated || (session.options as any)?._isAnimated || isTgsBuffer(session.imageBuffer));
          const isVid = Boolean(session.isVideo || (session.options as any)?._isVideo);
          const resBuf = session.lastStickerBuffer || (await renderMemeResult(
            { ok: true, buffer: session.imageBuffer, isSticker: true, isVideo: isVid, isAnimated: isAnim },
            session.top,
            session.bottom,
            session.options,
            session.cachedFrames,
            session.cachedFps
          )).buffer;

          const kangRes = await addMemeStickerToPack(ctx, userId, resBuf, isVid || isAnim, "🎭");
          if (kangRes.ok) {
            await ctx.reply(
              `✅ <b>Sticker Successfully Added to Your Pack!</b>\n\n` +
              `📦 <b>Pack:</b> <a href="${kangRes.packUrl}">${kangRes.packName}</a>\n` +
              `🔢 <b>Total Stickers:</b> ${kangRes.count}`,
              { parse_mode: "HTML" }
            );
          } else {
            await ctx.reply(`❌ Pack me add nahi ho paya: ${kangRes.error || "Unknown error"}`);
          }
          break;
        }

        if (action === "done") {
          memeSessions.delete(userId);
          await deleteDbMemeSession(userId);
          await ctx.answerCallbackQuery({ text: "🎉 Meme finalized!" });
          await ctx.editMessageText(
            `✅ <b>Meme Studio Complete!</b>\nAapka customized sticker ready hai. 🐱🐾\n\n<i>/mmfs naye sticker pe use karein!</i>`,
            { parse_mode: "HTML" }
          );
          break;
        }

        break;
      }
    }
  } catch (err: any) {
    console.error("[MemeWizardCallback] Error:", err?.message || err);
    await ctx.answerCallbackQuery({ text: "❌ Error updating meme!" }).catch(() => {});
  }
}
