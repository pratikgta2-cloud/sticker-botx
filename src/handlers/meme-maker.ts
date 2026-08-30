import { Context, InlineKeyboard, InputFile } from "grammy";
import { execFile } from "child_process";
import fs from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { createMeme, createMemeOverlay, MemeOptions, MemeStyle } from "../services/meme-maker.js";
import { resolveFfmpegPath } from "../services/anim-encode.js";
import { FxFilterType } from "../services/image-fx.js";
import { generateMemeText } from "../services/meme.js";
import { getChatHistory } from "../services/chat-history.js";
import { imageToSticker } from "../services/sticker.js";
import { saveDbMemeSession, getDbMemeSession, deleteDbMemeSession } from "../db/index.js";

const MEME_ADVANCED_HELP = `🎭 <b>MEME MAKER GUIDE</b>
━━━━━━━━━━━━━━━━━━━━━
Kisi photo/sticker pe reply karke use karo:
• <code>/mmf top text</code>
• <code>/mmf top | bottom</code>
• <code>/mms bottom text</code>
• <code>/mmfs text</code> — Sticker + Interactive button editor

<b>Flags (optional):</b>
• <code>-style &lt;style&gt;</code> — classic, neon, gradient, rainbow, shadow, extrude, comic
• <code>-font &lt;font&gt;</code> — Bangers, Lobster, Modak, Pacifico, Anton...
• <code>-color &lt;hex/name&gt;</code> — red, cyan, gold, yellow, FF0000...
• <code>-fx &lt;filter&gt;</code> — glitch, neon, gold, cyber, fire, ice, vintage, pixelate, lightning

<b>Example:</b>
<code>/mmfs Aaj sabko party | Meri taraf se -style neon -fx cyber</code>`;

const STYLE_ALIASES: Record<string, MemeStyle> = {
  classic: "classic",
  normal: "classic",
  default: "classic",
  neon: "neon",
  glow: "neon",
  gradient: "gradient",
  rainbow: "rainbow",
  shadow: "shadow",
  extrude: "extrude",
  "3d": "extrude",
  comic: "comic",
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
};


export interface ParsedMeme {
  text: string;
  options: MemeOptions;
  showHelp: boolean;
}

export function parseMemeFlags(input: string): ParsedMeme {
  const options: MemeOptions = {};
  const tokens = input.split(" ");
  const out: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i].trim();
    const lower = token.toLowerCase();

    if (lower === "-help" || lower === "--help" || lower === "-h") {
      return { text: "", options: {}, showHelp: true };
    }

    if (token.startsWith("-") && token.length > 1) {
      const flag = lower.slice(1);
      const value = (tokens[i + 1] || "").trim();

      if (flag === "style" || flag === "s") {
        const st = STYLE_ALIASES[value.toLowerCase()];
        if (st) {
          options.style = st;
          i++;
        }
      } else if (flag === "fx" || flag === "f") {
        const fx = FX_ALIASES[value.toLowerCase()];
        if (fx) {
          options.filter = fx;
          i++;
        }
      } else if (flag === "font") {
        if (value) {
          options.font = value;
          i++;
        }
      } else if (flag === "color" || flag === "c") {
        const hex = value.replace(/^#/, "");
        const named = NAMED_COLORS[value.toLowerCase()];
        if (/^[0-9a-fA-F]{6}$/.test(hex)) {
          options.color = `#${hex}`;
          i++;
        } else if (named) {
          options.color = named;
          i++;
        }
      }
    } else if (token) {
      out.push(token);
    }
  }

  return { text: out.join(" ").trim(), options, showHelp: false };
}

type ImageData =
  | { ok: true; buffer: Buffer; isSticker: boolean; isVideo: boolean }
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

  const inPath = join(dir, "input.webm");
  const overlayPath = join(dir, "overlay.png");
  const outPath = join(dir, "output.webm");

  fs.writeFileSync(inPath, videoBuffer);
  fs.writeFileSync(overlayPath, overlayPng);

  const attempts = [
    { crf: 32, fps: 30, scale: 512 },
    { crf: 40, fps: 24, scale: 512 },
    { crf: 48, fps: 20, scale: 448 },
    { crf: 56, fps: 16, scale: 384 },
  ];

  try {
    let best: Buffer | null = null;

    for (const a of attempts) {
      const filterComplex =
        `[0:v]scale=${a.scale}:${a.scale}:force_original_aspect_ratio=decrease,pad=${a.scale}:${a.scale}:(ow-iw)/2:(oh-ih)/2:color=0x00000000[base];` +
        `[1:v]scale=${a.scale}:${a.scale}[over];` +
        `[base][over]overlay=0:0:format=auto[v]`;

      try {
        await runExec(bin, [
          "-y",
          "-c:v", "libvpx-vp9",
          "-i", inPath,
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
          "-t", "3",
          outPath,
        ]);
      } catch (err) {
        continue;
      }
      if (!fs.existsSync(outPath)) continue;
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
  options: MemeOptions
): Promise<{ buffer: Buffer; isVideo: boolean }> {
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

  if (msg?.reply_to_message?.sticker) {
    const sticker = msg.reply_to_message.sticker;
    if (sticker.is_animated) return { ok: false, reason: "animated" };
    const file = await ctx.api.getFile(sticker.file_id);
    if (sticker.is_video) {
      const buf = await fetchFile(file.file_path, ctx.api.token);
      return { ok: true, buffer: buf, isSticker: true, isVideo: true };
    }
    return { ok: true, buffer: await fetchFile(file.file_path, ctx.api.token), isSticker: true, isVideo: false };
  }

  if (msg?.reply_to_message?.photo) {
    const photo = msg.reply_to_message.photo[msg.reply_to_message.photo.length - 1];
    const file = await ctx.api.getFile(photo.file_id);
    return { ok: true, buffer: await fetchFile(file.file_path, ctx.api.token), isSticker: false, isVideo: false };
  }

  if (msg?.photo) {
    const photo = msg.photo[msg.photo.length - 1];
    const file = await ctx.api.getFile(photo.file_id);
    return { ok: true, buffer: await fetchFile(file.file_path, ctx.api.token), isSticker: false, isVideo: false };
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

export async function runMemeMaker(ctx: Context, cmd: "mmf" | "mms" | "mmfs", openWizard: boolean) {
  const raw = ctx.message?.text?.replace(/^\/\w+\s*/, "") || "";
  const { text, options, showHelp } = parseMemeFlags(raw);

  if (showHelp) {
    await ctx.reply(MEME_ADVANCED_HELP, { parse_mode: "HTML" });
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
      if (imageData.reason === "animated") {
        return ctx.reply("🪄 Lottie (.tgs) animated stickers unsupported. Static photo ya video sticker pe use karein!");
      }
      return ctx.reply(
        `🎭 <b>MEME MAKER</b> 💬\n` +
        `Kisi photo/sticker ko reply karein:\n` +
        `• <code>/${cmd} &lt;text&gt;</code>\n` +
        `• <code>/${cmd} top | bottom</code>`,
        { parse_mode: "HTML" }
      );
    }

    // If no text provided, use AI
    if (!topText && !bottomText) {
      const aiText = await getAIMemeText(ctx);
      if (aiText) {
        if (bottomOnly) {
          bottomText = aiText.bottom;
        } else {
          topText = aiText.top;
          bottomText = aiText.bottom;
        }
      } else {
        topText = "KUCH TOH GADBAD HAI";
        bottomText = "DAYA";
      }
    }

    const statusMsg = await ctx.reply("🎭 <b>Meme ban raha hai...</b>", { parse_mode: "HTML" });

    const result = await renderMemeResult(imageData, topText, bottomText, options);

    const sent = await ctx.replyWithSticker(
      new InputFile(result.buffer, result.isVideo ? "sticker.webm" : "sticker.webp")
    );

    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});

    // Wizard panel ONLY for /mmfs
    if (openWizard && ctx.from?.id) {
      await openMemeWizard(ctx, {
        chatId: ctx.chat!.id,
        stickerMsgId: sent.message_id,
        imageBuffer: imageData.buffer,
        isVideo: imageData.isVideo,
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

export async function mmfHandler(ctx: Context) {
  await runMemeMaker(ctx, "mmf", false);
}

export async function mmsHandler(ctx: Context) {
  await runMemeMaker(ctx, "mms", false);
}

export async function mmfsHandler(ctx: Context) {
  await runMemeMaker(ctx, "mmfs", true);
}

// ═══════════════════════════════════════
//  MEME EDITOR WIZARD (inline tweaking)
// ═══════════════════════════════════════

interface MemeSession {
  chatId: number;
  stickerMsgId: number;
  controlMsgId?: number;
  imageBuffer: Buffer;
  isVideo: boolean;
  top: string;
  bottom: string;
  options: MemeOptions;
}

const memeSessions = new Map<number, MemeSession>();

const CURATED_FONTS = [
  "Bangers",
  "Anton",
  "Lobster",
  "Pacifico",
  "Modak",
  "LilitaOne",
  "PressStart2P",
  "RampartOne",
  "Righteous",
  "Sigmar",
  "Rowdies",
  "Shrikhand",
];

const WIZARD_STYLES: MemeStyle[] = ["classic", "neon", "gradient", "rainbow", "shadow", "extrude", "comic"];

const WIZARD_FILTERS: FxFilterType[] = [
  "glitch",
  "neon",
  "gold",
  "cyber",
  "fire",
  "ice",
  "vintage",
  "pixelate",
  "lightning",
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
};

const STYLE_NAMES: Record<string, string> = {
  classic: "🅰️ Classic",
  neon: "💡 Neon Glow",
  gradient: "🌅 Gradient",
  rainbow: "🌈 Rainbow",
  shadow: "👥 Shadow",
  extrude: "🧊 3D Extrude",
  comic: "💥 Comic Pop",
};

const FILTER_NAMES: Record<string, string> = {
  glitch: "👾 Glitch",
  neon: "💡 Neon FX",
  gold: "🏆 Golden",
  cyber: "🤖 Cyberpunk",
  fire: "🔥 Fire Flare",
  ice: "❄️ Ice Frost",
  vintage: "📼 Vintage",
  pixelate: "🧱 Pixelate",
  lightning: "⚡ Lightning",
  none: "🚫 No Filter",
};

function mainKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("🎨 Style", "memew:styles")
    .text("✨ Filter", "memew:filters")
    .row()
    .text("🌈 Color", "memew:colors")
    .text("🔤 Font", "memew:fonts")
    .row()
    .text("🔄 Randomize", "memew:regen")
    .text("✅ Done", "memew:done");
}

function fontKeyboard(curFont?: string): InlineKeyboard {
  const kb = new InlineKeyboard();
  const active = curFont || "Anton";
  CURATED_FONTS.forEach((f, i) => {
    if (i > 0 && i % 3 === 0) kb.row();
    const isAct = f.toLowerCase() === active.toLowerCase();
    const label = `${f}${isAct ? " ✅" : ""}`;
    kb.text(label, `memew:font:${f}`);
  });
  kb.row().text("🎲 Random", "memew:font:__random__").text("⬅️ Back", "memew:main");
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
  kb.row().text("⬅️ Back to Menu", "memew:main");
  return kb;
}

function colorKeyboard(curColor?: string): InlineKeyboard {
  const kb = new InlineKeyboard();
  const keys = Object.keys(NAMED_COLORS);
  const activeHex = (curColor || "#ffffff").toLowerCase();
  keys.forEach((c, i) => {
    if (i > 0 && i % 3 === 0) kb.row();
    const hex = NAMED_COLORS[c].toLowerCase();
    const isAct = hex === activeHex || c.toLowerCase() === activeHex;
    const label = `${COLOR_EMOJIS[c] || c}${isAct ? " ✅" : ""}`;
    kb.text(label, `memew:color:${c}`);
  });
  kb.row().text("⬅️ Back to Menu", "memew:main");
  return kb;
}

function filterKeyboard(curFilter?: FxFilterType | "none"): InlineKeyboard {
  const kb = new InlineKeyboard();
  const active = curFilter || "none";
  const all: (FxFilterType | "none")[] = [...WIZARD_FILTERS, "none"];
  all.forEach((f, i) => {
    if (i > 0 && i % 3 === 0) kb.row();
    const isAct = f === active;
    const label = `${FILTER_NAMES[f] || f}${isAct ? " ✅" : ""}`;
    kb.text(label, `memew:filter:${f}`);
  });
  kb.row().text("⬅️ Back to Menu", "memew:main");
  return kb;
}

function panelText(session: MemeSession): string {
  const o = session.options;
  const styleDisplay = STYLE_NAMES[o.style || "classic"] || "Classic";
  const filterDisplay = o.filter ? (FILTER_NAMES[o.filter] || o.filter) : "None";
  const colorKey = Object.keys(NAMED_COLORS).find(k => NAMED_COLORS[k].toLowerCase() === (o.color || "#ffffff").toLowerCase());
  const colorDisplay = colorKey ? COLOR_EMOJIS[colorKey] : (o.color || "⚪ White");
  const fontDisplay = o.font || "Anton";

  return (
    `🎭 <b>Meme Studio</b> 🎛️\n` +
    `🎨 <b>Style:</b> ${styleDisplay} | 🌈 <b>Color:</b> ${colorDisplay}\n` +
    `✨ <b>Filter:</b> ${filterDisplay} | 🔤 <b>Font:</b> <code>${fontDisplay}</code>\n` +
    `<i>Tap buttons below to customize:</i>`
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
  const result = await renderMemeResult(
    { ok: true, buffer: session.imageBuffer, isSticker: true, isVideo: session.isVideo },
    session.top,
    session.bottom,
    session.options
  );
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
      memeSessions.set(userId, session!);
    }
  }

  if (!session) {
    await ctx.answerCallbackQuery({ text: "⚠️ Session expired! /mmfs dobara try karein." }).catch(() => {});
    return;
  }

  const action = data.split(":")[1];

  try {
    switch (action) {
      case "main":
        await ctx.editMessageText(panelText(session), {
          parse_mode: "HTML",
          reply_markup: mainKeyboard(),
        });
        await ctx.answerCallbackQuery();
        break;

      case "fonts":
        await ctx.editMessageText("🔤 <b>Select Font:</b>", {
          parse_mode: "HTML",
          reply_markup: fontKeyboard(session.options.font),
        });
        await ctx.answerCallbackQuery();
        break;

      case "styles":
        await ctx.editMessageText("🎨 <b>Select Style:</b>", {
          parse_mode: "HTML",
          reply_markup: styleKeyboard(session.options.style),
        });
        await ctx.answerCallbackQuery();
        break;

      case "colors":
        await ctx.editMessageText("🌈 <b>Select Color:</b>", {
          parse_mode: "HTML",
          reply_markup: colorKeyboard(session.options.color),
        });
        await ctx.answerCallbackQuery();
        break;

      case "filters":
        await ctx.editMessageText("✨ <b>Select Image Filter:</b>", {
          parse_mode: "HTML",
          reply_markup: filterKeyboard(session.options.filter || "none"),
        });
        await ctx.answerCallbackQuery();
        break;

      case "style": {
        const v = data.split(":")[2] as MemeStyle;
        if (WIZARD_STYLES.includes(v)) {
          session.options.style = v;
          await saveDbMemeSession(userId, session);
          await ctx.answerCallbackQuery({ text: `🎨 Style: ${STYLE_NAMES[v] || v}` }).catch(() => {});
          await renderSticker(ctx, session);
          await ctx.editMessageReplyMarkup({
            reply_markup: styleKeyboard(session.options.style),
          }).catch(() => {});
        }
        break;
      }

      case "font": {
        const v = data.split(":")[2];
        session.options.font =
          v === "__random__" ? CURATED_FONTS[Math.floor(Math.random() * CURATED_FONTS.length)] : v;
        await saveDbMemeSession(userId, session);
        await ctx.answerCallbackQuery({ text: `🔤 Font: ${session.options.font}` }).catch(() => {});
        await renderSticker(ctx, session);
        await ctx.editMessageReplyMarkup({
          reply_markup: fontKeyboard(session.options.font),
        }).catch(() => {});
        break;
      }

      case "color": {
        const v = data.split(":")[2];
        session.options.color = NAMED_COLORS[v] || `#${v}`;
        await saveDbMemeSession(userId, session);
        await ctx.answerCallbackQuery({ text: `🌈 Color: ${COLOR_EMOJIS[v] || v}` }).catch(() => {});
        await renderSticker(ctx, session);
        await ctx.editMessageReplyMarkup({
          reply_markup: colorKeyboard(session.options.color),
        }).catch(() => {});
        break;
      }

      case "filter": {
        const v = data.split(":")[2] as FxFilterType | "none";
        session.options.filter = v === "none" ? undefined : v;
        await saveDbMemeSession(userId, session);
        await ctx.answerCallbackQuery({ text: `✨ Filter: ${FILTER_NAMES[v] || v}` }).catch(() => {});
        await renderSticker(ctx, session);
        await ctx.editMessageReplyMarkup({
          reply_markup: filterKeyboard(session.options.filter || "none"),
        }).catch(() => {});
        break;
      }

      case "regen": {
        session.options.style = WIZARD_STYLES[Math.floor(Math.random() * WIZARD_STYLES.length)];
        session.options.font = CURATED_FONTS[Math.floor(Math.random() * CURATED_FONTS.length)];
        const colorKeys = Object.keys(NAMED_COLORS);
        session.options.color = NAMED_COLORS[colorKeys[Math.floor(Math.random() * colorKeys.length)]];
        if (Math.random() < 0.6) {
          session.options.filter = WIZARD_FILTERS[Math.floor(Math.random() * WIZARD_FILTERS.length)];
        } else {
          session.options.filter = undefined;
        }
        await saveDbMemeSession(userId, session);
        await ctx.answerCallbackQuery({ text: "🔄 Random combination applied!" }).catch(() => {});
        await renderSticker(ctx, session);
        await ctx.editMessageText(panelText(session), {
          parse_mode: "HTML",
          reply_markup: mainKeyboard(),
        }).catch(() => {});
        break;
      }

      case "done": {
        memeSessions.delete(userId);
        await ctx.answerCallbackQuery({ text: "✅ Meme final! 🎉" });
        if (session.controlMsgId) {
          try {
            await ctx.api.deleteMessage(session.chatId, session.controlMsgId);
          } catch {}
        }
        break;
      }

      default:
        await ctx.answerCallbackQuery({ text: "❌ Invalid action" });
    }
  } catch (err) {
    console.error("[MemeWizard] Error:", err);
    try {
      await ctx.answerCallbackQuery({ text: "❌ Error! Dobara try karo." });
    } catch {}
  }
}
