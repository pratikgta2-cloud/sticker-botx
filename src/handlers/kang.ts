import { Context, InputFile, InlineKeyboard } from "grammy";
import { BOT_TOKEN } from "../config.js";
import { imageToSticker } from "../services/sticker.js";
import { convertToVideoSticker } from "../services/video-sticker.js";
import { sql } from "../db/index.js";

const MAX_EMOJI_LIST = 20;
const PACK_LIMITS: Record<string, number> = {
  static: 120,
  animated: 120,
  video: 50,
};

// ══════════════════════════════════════════════════════════════════════════
//  DATABASE MODELS & HELPERS
// ══════════════════════════════════════════════════════════════════════════

export interface UserKangSettings {
  user_id: number;
  default_pack_name?: string;
  default_pack_title?: string;
  default_emoji: string;
  auto_switch: boolean;
}

export interface StickerPackRecord {
  id?: number;
  user_id: number;
  pack_name: string;
  pack_title: string;
  sticker_count: number;
  format: "static" | "animated" | "video";
  is_standard: boolean;
  is_active: boolean;
  created_at?: Date;
}

let isDbInitialized = false;

export async function initKangDb(): Promise<void> {
  if (isDbInitialized) return;
  isDbInitialized = true;
  sql`
    CREATE TABLE IF NOT EXISTS sticker_packs (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL,
      pack_name TEXT NOT NULL,
      pack_title TEXT,
      sticker_count INTEGER DEFAULT 0,
      format TEXT DEFAULT 'static',
      is_standard BOOLEAN DEFAULT FALSE,
      is_active BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT now(),
      UNIQUE(user_id, pack_name)
    )
  `.catch(() => {});

  sql`ALTER TABLE sticker_packs ADD COLUMN IF NOT EXISTS pack_title TEXT`.catch(() => {});
  sql`ALTER TABLE sticker_packs ADD COLUMN IF NOT EXISTS format TEXT DEFAULT 'static'`.catch(() => {});
  sql`ALTER TABLE sticker_packs ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT FALSE`.catch(() => {});
  sql`CREATE INDEX IF NOT EXISTS idx_sticker_packs_user ON sticker_packs(user_id)`.catch(() => {});

  sql`
    CREATE TABLE IF NOT EXISTS user_kang_settings (
      user_id BIGINT PRIMARY KEY,
      default_pack_name TEXT,
      default_pack_title TEXT,
      default_emoji TEXT DEFAULT '🤔',
      auto_switch BOOLEAN DEFAULT TRUE,
      updated_at TIMESTAMPTZ DEFAULT now()
    )
  `.catch(() => {});
}

const kangSettingsCache = new Map<number, { data: UserKangSettings; ts: number }>();
const KANG_CACHE_TTL = 300_000; // 5 mins

export async function getUserKangSettings(userId: number): Promise<UserKangSettings> {
  const cached = kangSettingsCache.get(userId);
  if (cached && Date.now() - cached.ts < KANG_CACHE_TTL) {
    return cached.data;
  }

  void initKangDb();
  try {
    const rows = await sql<UserKangSettings[]>`
      SELECT user_id, default_pack_name, default_pack_title, default_emoji, auto_switch
      FROM user_kang_settings
      WHERE user_id = ${userId}
      LIMIT 1
    `;
    if (rows.length > 0) {
      const data: UserKangSettings = {
        user_id: userId,
        default_pack_name: rows[0].default_pack_name || undefined,
        default_pack_title: rows[0].default_pack_title || undefined,
        default_emoji: rows[0].default_emoji || "🤔",
        auto_switch: rows[0].auto_switch !== false,
      };
      kangSettingsCache.set(userId, { data, ts: Date.now() });
      return data;
    }
  } catch (e) {
    console.warn("[Kang DB] getUserKangSettings error:", e);
  }
  const defaultData: UserKangSettings = {
    user_id: userId,
    default_emoji: "🤔",
    auto_switch: true,
  };
  kangSettingsCache.set(userId, { data: defaultData, ts: Date.now() });
  return defaultData;
}

export async function setUserDefaultPack(
  userId: number,
  packName: string,
  packTitle?: string,
  format: "static" | "animated" | "video" = "static",
  count: number = 0
): Promise<void> {
  const titleVal = packTitle || packName;
  const current = kangSettingsCache.get(userId)?.data || { user_id: userId, default_emoji: "🤔", auto_switch: true };
  current.default_pack_name = packName;
  current.default_pack_title = titleVal;
  kangSettingsCache.set(userId, { data: current, ts: Date.now() });

  void initKangDb();
  try {
    sql`
      INSERT INTO user_kang_settings (user_id, default_pack_name, default_pack_title, updated_at)
      VALUES (${userId}, ${packName}, ${titleVal}, now())
      ON CONFLICT (user_id) DO UPDATE SET
        default_pack_name = ${packName},
        default_pack_title = ${titleVal},
        updated_at = now()
    `.catch(() => {});

    sql`UPDATE sticker_packs SET is_active = FALSE WHERE user_id = ${userId}`.catch(() => {});
    sql`
      INSERT INTO sticker_packs (user_id, pack_name, pack_title, sticker_count, format, is_active)
      VALUES (${userId}, ${packName}, ${titleVal}, ${count}, ${format}, TRUE)
      ON CONFLICT (user_id, pack_name) DO UPDATE SET
        is_active = TRUE,
        pack_title = ${titleVal},
        format = ${format}
    `.catch(() => {});
  } catch (e) {
    console.warn("[Kang DB] setUserDefaultPack error:", e);
  }
}

export async function setUserDefaultEmoji(userId: number, emoji: string): Promise<void> {
  const current = kangSettingsCache.get(userId)?.data || { user_id: userId, default_emoji: emoji, auto_switch: true };
  current.default_emoji = emoji;
  kangSettingsCache.set(userId, { data: current, ts: Date.now() });

  void initKangDb();
  sql`
    INSERT INTO user_kang_settings (user_id, default_emoji, updated_at)
    VALUES (${userId}, ${emoji}, now())
    ON CONFLICT (user_id) DO UPDATE SET
      default_emoji = ${emoji},
      updated_at = now()
  `.catch(() => {});
}

export async function toggleUserAutoSwitch(userId: number): Promise<boolean> {
  const current = await getUserKangSettings(userId);
  const nextVal = !current.auto_switch;
  current.auto_switch = nextVal;
  kangSettingsCache.set(userId, { data: current, ts: Date.now() });

  void initKangDb();
  sql`
    INSERT INTO user_kang_settings (user_id, auto_switch, updated_at)
    VALUES (${userId}, ${nextVal}, now())
    ON CONFLICT (user_id) DO UPDATE SET
      auto_switch = ${nextVal},
      updated_at = now()
  `.catch(() => {});
  return nextVal;
}

export async function resetUserDefaultPack(userId: number): Promise<void> {
  await initKangDb();
  try {
    await sql`
      UPDATE user_kang_settings
      SET default_pack_name = NULL, default_pack_title = NULL, updated_at = now()
      WHERE user_id = ${userId}
    `;
    await sql`UPDATE sticker_packs SET is_active = FALSE WHERE user_id = ${userId}`;
  } catch (e) {
    console.warn("[Kang DB] resetUserDefaultPack error:", e);
  }
}

export async function getUserPacks(userId: number): Promise<StickerPackRecord[]> {
  await initKangDb();
  try {
    return await sql<StickerPackRecord[]>`
      SELECT id, user_id, pack_name, pack_title, sticker_count, format, is_standard, is_active, created_at
      FROM sticker_packs
      WHERE user_id = ${userId}
      ORDER BY is_active DESC, created_at DESC
    `;
  } catch (e) {
    console.warn("[Kang DB] getUserPacks error:", e);
    return [];
  }
}

export async function upsertPackInDb(
  userId: number,
  packName: string,
  packTitle: string,
  format: "static" | "animated" | "video",
  count: number,
  isStandard: boolean = false,
  isActive: boolean = false
): Promise<void> {
  await initKangDb();
  try {
    await sql`
      INSERT INTO sticker_packs (user_id, pack_name, pack_title, sticker_count, format, is_standard, is_active)
      VALUES (${userId}, ${packName}, ${packTitle}, ${count}, ${format}, ${isStandard}, ${isActive})
      ON CONFLICT (user_id, pack_name) DO UPDATE SET
        pack_title = ${packTitle},
        sticker_count = ${count},
        format = ${format},
        is_standard = ${isStandard},
        is_active = CASE WHEN ${isActive} THEN TRUE ELSE sticker_packs.is_active END
    `;
  } catch (e) {
    console.warn("[Kang DB] upsertPackInDb error:", e);
  }
}

export async function updatePackCountInDb(packName: string, count: number): Promise<void> {
  await initKangDb();
  try {
    await sql`UPDATE sticker_packs SET sticker_count = ${count} WHERE pack_name = ${packName}`;
  } catch (e) {
    console.warn("[Kang DB] updatePackCountInDb error:", e);
  }
}

// ══════════════════════════════════════════════════════════════════════════
//  TELEGRAM ERROR HELPERS
// ══════════════════════════════════════════════════════════════════════════

function isInvalidPackNameError(err: any): boolean {
  const msg = (err.message || "").toLowerCase();
  const desc = (err.description || "").toLowerCase();
  return (
    msg.includes("stickerset_invalid") ||
    desc.includes("stickerset_invalid") ||
    msg.includes("sticker set name") ||
    desc.includes("sticker set name") ||
    msg.includes("invalid sticker set") ||
    desc.includes("invalid sticker set")
  );
}

function isAlreadyExistsError(err: any): boolean {
  const msg = (err.message || "").toLowerCase();
  const desc = (err.description || "").toLowerCase();
  return (
    msg.includes("sticker_set_not_modified") ||
    desc.includes("sticker_set_not_modified") ||
    msg.includes("sticker set not modified") ||
    desc.includes("sticker set not modified")
  );
}

function isNotWhitelistedError(err: any): boolean {
  const msg = (err.message || "").toLowerCase();
  const desc = (err.description || "").toLowerCase();
  return (
    msg.includes("not_whitelisted") ||
    desc.includes("not_whitelisted") ||
    msg.includes("not allowed") ||
    desc.includes("not allowed")
  );
}

function isFloodError(err: any): boolean {
  const msg = (err.message || "").toLowerCase();
  const desc = (err.description || "").toLowerCase();
  return msg.includes("too many") || desc.includes("too many") || msg.includes("flood") || desc.includes("flood");
}

function isFileTooBigError(err: any): boolean {
  const msg = (err.message || "").toLowerCase();
  const desc = (err.description || "").toLowerCase();
  return (
    msg.includes("file is too big") ||
    desc.includes("file is too big") ||
    msg.includes("sticker_video_big") ||
    desc.includes("sticker_video_big") ||
    msg.includes("request entity too large") ||
    desc.includes("request entity too large")
  );
}

function isPeerIdError(err: any): boolean {
  const msg = (err.message || "").toLowerCase();
  const desc = (err.description || "").toLowerCase();
  return msg.includes("peer id") || desc.includes("peer id") || msg.includes("invalid user id") || desc.includes("invalid user id");
}

function isPackFullError(err: any): boolean {
  const msg = (err.message || "").toLowerCase();
  const desc = (err.description || "").toLowerCase();
  return (
    msg.includes("sticker set limit reached") ||
    desc.includes("stickers_too_much") ||
    desc.includes("sticker set limit reached")
  );
}

function getErrorMessage(err: any): string {
  if (isNotWhitelistedError(err)) {
    return "Bot ko sticker set banane ka permission nahi hai!\nOwner ko contact karo: @Pratik8901";
  }
  if (isPeerIdError(err)) {
    return "Pehle bot ko private chat me /start karo, phir group me /kang use karo!\n\n👉 /start in private chat with bot";
  }
  if (isAlreadyExistsError(err)) {
    return "Ye sticker tumhare pack me pehle se hai! 🤔";
  }
  if (isInvalidPackNameError(err)) {
    return "Pack name invalid ya unavailable hai. Dusra pack name choose karo!";
  }
  if (isFloodError(err)) {
    return "Bahut zyada requests ho gayi! Thodi der baad try karo. ⏳";
  }
  if (isFileTooBigError(err)) {
    return "Sticker file bahut bada hai! Video sticker 256KB se chhota hona chahiye.";
  }
  if (isPackFullError(err)) {
    return "Ye pack full ho gaya hai! Nayi pack ban rahi hai, dobara try karo.";
  }
  const raw = err.description || err.message || String(err);
  return `Sticker kang nahi ho paya: ${raw}`;
}

async function downloadFileById(ctx: Context, fileId: string): Promise<Buffer> {
  const file = await ctx.api.getFile(fileId);
  const fileUrl = `https://api.telegram.org/file/bot${BOT_TOKEN}/${file.file_path}`;
  const res = await fetch(fileUrl);
  if (!res.ok) throw new Error(`Failed to download file: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

function validateEmojis(raw: string): string[] | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > 200) return null;
  return [trimmed];
}

// ══════════════════════════════════════════════════════════════════════════
//  NAME & LINK PARSERS
// ══════════════════════════════════════════════════════════════════════════

export function getPackPrefix(userId: number, firstName: string): string {
  const letter = (firstName || "u").charAt(0).toLowerCase().replace(/[^a-z]/, "u");
  const last3 = String(Math.abs(userId) % 1000).padStart(3, "0");
  return `${letter}${last3}`;
}

export function getStdPackName(prefix: string, botUsername: string, format: string = "static"): string {
  if (format === "video") return `${prefix}vid_by_${botUsername}`;
  if (format === "animated") return `${prefix}anim_by_${botUsername}`;
  return `${prefix}std_by_${botUsername}`;
}

export function getSeqPackName(prefix: string, seq: number, botUsername: string, format: string = "static"): string {
  const fTag = format === "video" ? "v" : format === "animated" ? "a" : "p";
  return `${prefix}${fTag}${String(seq).padStart(2, "0")}_by_${botUsername}`;
}

/**
 * Extracts clean pack name and validates if it belongs to this bot
 */
export function parsePackIdentifier(
  rawInput: string,
  botUsername: string
): { packName: string; isBotPack: boolean; cleanRaw: string } {
  let cleaned = rawInput.trim();
  // Strip url parts if present
  cleaned = cleaned.replace(/^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/addstickers\//i, "");
  // Strip leading @ or /
  cleaned = cleaned.replace(/^[@/]/, "").trim();

  const botSuffix = `_by_${botUsername.toLowerCase()}`;
  let packName = cleaned;
  let isBotPack = false;

  if (cleaned.toLowerCase().endsWith(botSuffix)) {
    isBotPack = true;
    packName = cleaned;
  } else if (!cleaned.toLowerCase().includes("_by_")) {
    // If user provided a short alias like "myfavorites", attach bot suffix
    packName = `${cleaned}_by_${botUsername}`;
    isBotPack = true;
  }

  return {
    packName,
    isBotPack,
    cleanRaw: cleaned,
  };
}

async function getStickerSetSafe(ctx: Context, packName: string) {
  try {
    return await ctx.api.getStickerSet(packName);
  } catch {
    return null;
  }
}

// ══════════════════════════════════════════════════════════════════════════
//  KANG FIND OR CREATE
// ══════════════════════════════════════════════════════════════════════════

async function findOrCreateKangPack(
  ctx: Context,
  userId: number,
  targetPack: string,
  title: string,
  sticker: any,
  prefix: string,
  botUsername: string,
  autoSwitch: boolean
): Promise<{ packName: string; count: number; wasSwitched: boolean }> {
  const format = sticker.format || "static";
  const limit = PACK_LIMITS[format] || 120;

  const currentSet = await getStickerSetSafe(ctx, targetPack);

  if (!currentSet) {
    // Create new sticker set
    await ctx.api.createNewStickerSet(userId, targetPack, title, [sticker]);
    upsertPackInDb(userId, targetPack, title, format, 1, false, true).catch(() => {});
    return { packName: targetPack, count: 1, wasSwitched: false };
  }

  const count = currentSet.stickers.length;

  if (count < limit) {
    await ctx.api.addStickerToSet(userId, targetPack, sticker);
    updatePackCountInDb(targetPack, count + 1).catch(() => {});
    return { packName: targetPack, count: count + 1, wasSwitched: false };
  }

  // Pack is full!
  if (!autoSwitch) {
    throw new Error("PACK_FULL_NO_AUTOSWITCH");
  }

  // Find next available sequence pack
  let seq = 1;
  while (true) {
    const nextName = getSeqPackName(prefix, seq, botUsername, format);
    const nextSet = await getStickerSetSafe(ctx, nextName);

    if (!nextSet) {
      const nextTitle = `${title} Vol ${seq + 1}`;
      await ctx.api.createNewStickerSet(userId, nextName, nextTitle, [sticker]);
      upsertPackInDb(userId, nextName, nextTitle, format, 1, false, true).catch(() => {});
      setUserDefaultPack(userId, nextName, nextTitle, format, 1).catch(() => {});
      return { packName: nextName, count: 1, wasSwitched: true };
    }

    if (nextSet.stickers.length < limit) {
      await ctx.api.addStickerToSet(userId, nextName, sticker);
      updatePackCountInDb(nextName, nextSet.stickers.length + 1).catch(() => {});
      setUserDefaultPack(userId, nextName, nextSet.title, format, nextSet.stickers.length + 1).catch(() => {});
      return { packName: nextName, count: nextSet.stickers.length + 1, wasSwitched: true };
    }

    seq++;
    if (seq > 99) {
      throw new Error("All pack sequence slots are full! Please clear or create a custom pack.");
    }
  }
}

// ══════════════════════════════════════════════════════════════════════════
//  KANG HANDLER (MAIN COMMAND /kang)
// ══════════════════════════════════════════════════════════════════════════

export async function kangHandler(ctx: Context) {
  const reply = ctx.message?.reply_to_message;
  const replyToId = ctx.message?.reply_to_message?.message_id;
  const userId = ctx.from?.id;

  if (!userId) return;

  const rawText = ctx.message?.text || "";
  const cmdArgs = rawText.replace(/^\/kang(@\w+)?\s*/i, "").trim();

  // ── SUB-COMMAND DISPATCH ──
  // If user ran: /kang set <link>, /kang link <link>, /kang packs, /kang settings, /kang reset, /kang emoji <e>
  if (cmdArgs.length > 0) {
    const parts = cmdArgs.split(/\s+/);
    const sub = parts[0].toLowerCase();

    if (sub === "set" || sub === "link" || sub === "setpack") {
      const linkArg = parts.slice(1).join(" ").trim();
      if (!linkArg) {
        await ctx.reply(
          `🔗 **Set Default Kang Pack**\n\n` +
          `Usage:\n\`/kang set https://t.me/addstickers/yourpack_by_bot\`\n` +
          `ya \`/kangset yourpack\``,
          { parse_mode: "Markdown", reply_to_message_id: ctx.message?.message_id }
        );
        return;
      }
      await handleSetPackByLink(ctx, userId, linkArg);
      return;
    }

    if (sub === "settings" || sub === "config" || sub === "panel" || sub === "menu") {
      await renderKangSettingsMenu(ctx, userId);
      return;
    }

    if (sub === "packs" || sub === "list" || sub === "mypacks") {
      await renderKangPacksMenu(ctx, userId, 0);
      return;
    }

    if (sub === "reset" || sub === "default" || sub === "std") {
      await resetUserDefaultPack(userId);
      await ctx.reply(
        `✅ **Default pack reset to Standard Pack!**\n\nFuture stickers will be added to your personal standard pack.`,
        { parse_mode: "Markdown", reply_to_message_id: ctx.message?.message_id }
      );
      return;
    }

    if (sub === "emoji") {
      const em = parts.slice(1).join(" ").trim();
      if (!em) {
        await ctx.reply(`Usage: \`/kang emoji 🔥\` — Set default sticker reaction emoji.`, { parse_mode: "Markdown" });
        return;
      }
      await setUserDefaultEmoji(userId, em);
      await ctx.reply(`✅ **Default emoji updated to:** ${em}`, { parse_mode: "Markdown" });
      return;
    }

    if (sub === "new" || sub === "create") {
      const customTitle = parts.slice(1).join(" ").trim() || "My Pack";
      await handleCreateCustomPack(ctx, userId, customTitle);
      return;
    }
  }

  // ── IF NO REPLY, OPEN KANG CONTROL PANEL ──
  if (!reply) {
    await renderKangSettingsMenu(ctx, userId);
    return;
  }

  // ── DETECT MEDIA TYPE & EXTRACT SOURCE ──
  let sourceBuffer: Buffer | undefined;
  let stickerFileId: string | undefined;
  let format: "static" | "animated" | "video" = "static";
  let detectedEmoji = "🤔";

  if (reply.sticker) {
    stickerFileId = reply.sticker.file_id;
    detectedEmoji = reply.sticker.emoji || "🤔";
    if (reply.sticker.is_animated) format = "animated";
    else if (reply.sticker.is_video) format = "video";
  } else if (reply.photo) {
    const photo = reply.photo[reply.photo.length - 1];
    sourceBuffer = await downloadFileById(ctx, photo.file_id);
    format = "static";
  } else if (reply.video) {
    sourceBuffer = await downloadFileById(ctx, reply.video.file_id);
    format = "video";
  } else if (reply.animation) {
    sourceBuffer = await downloadFileById(ctx, reply.animation.file_id);
    format = "video";
  } else if (reply.document) {
    const mime = reply.document.mime_type || "";
    if (mime.startsWith("image/")) {
      sourceBuffer = await downloadFileById(ctx, reply.document.file_id);
      format = "static";
    } else if (mime.startsWith("video/")) {
      sourceBuffer = await downloadFileById(ctx, reply.document.file_id);
      format = "video";
    } else {
      await ctx.reply("❌ Sirf image ya video document ko sticker mein convert kar sakta hoon!", {
        reply_to_message_id: replyToId,
      });
      return;
    }
  } else {
    await ctx.reply("❌ Reply to a sticker, photo, video, or GIF with /kang!", {
      reply_to_message_id: replyToId,
    });
    return;
  }

  // ── DETERMINE USER SETTINGS & EMOJIS ──
  const userSettings = await getUserKangSettings(userId);
  let emojis = cmdArgs || detectedEmoji || userSettings.default_emoji || "🤔";
  const emojiList = validateEmojis(emojis);

  if (!emojiList) {
    await ctx.reply(`❌ Sirf valid emoji characters daalo (max ${MAX_EMOJI_LIST}).\n\nUsage: /kang ya /kang 😀🔥`, {
      reply_to_message_id: replyToId,
    });
    return;
  }

  // ── PREPARE STICKER INPUT ──
  let stickerInput: string | InputFile;
  if (stickerFileId) {
    stickerInput = stickerFileId;
  } else if (sourceBuffer) {
    if (format === "video") {
      stickerInput = new InputFile(await convertToVideoSticker(sourceBuffer), "sticker.webm");
    } else {
      stickerInput = new InputFile(await imageToSticker(sourceBuffer), "sticker.webp");
    }
  } else {
    await ctx.reply("❌ Media source resolve nahi ho paya!", { reply_to_message_id: replyToId });
    return;
  }

  const loadingMsg = await ctx.reply("⏳ Sticker kanging... please wait!", {
    reply_to_message_id: replyToId,
  });

  try {
    const botInfo = ctx.me || (await ctx.api.getMe());
    const botUsername = (botInfo.username || "").replace(/[^a-zA-Z0-9_]/g, "");
    if (!botUsername) throw new Error("Bot username resolve nahi ho paya!");

    const firstName = (ctx.from?.first_name || "User").replace(/[^a-zA-Z0-9]/g, "") || "User";
    const prefix = getPackPrefix(userId, firstName);

    // Determine target pack name
    let targetPack = userSettings.default_pack_name;
    let targetTitle = userSettings.default_pack_title;

    if (!targetPack) {
      targetPack = getStdPackName(prefix, botUsername, format);
      targetTitle = `@${botUsername} | ${ctx.from?.first_name || "User"}`;
    }

    const inputSticker = {
      sticker: stickerInput,
      emoji_list: emojiList,
      format: format,
    };

    const result = await findOrCreateKangPack(
      ctx,
      userId,
      targetPack,
      targetTitle || `@${botUsername} | ${firstName}`,
      inputSticker,
      prefix,
      botUsername,
      userSettings.auto_switch
    );

    const packUrl = `https://t.me/addstickers/${result.packName}`;
    const limit = PACK_LIMITS[format] || 120;
    const shortTitle = result.packName.length > 22 ? `${result.packName.slice(0, 20)}...` : result.packName;

    let successText = `✅ **Sticker Kanged!** [${shortTitle}](${packUrl}) • \`${result.count}/${limit}\` ${emojiList.join("")}`;
    if (result.wasSwitched) {
      successText += `\n*(⚠️ Pack full, auto-switched to new pack)*`;
    }

    const kb = new InlineKeyboard()
      .url("📥 Add Pack", packUrl)
      .text("⚙️ Settings", "kang_menu:main")
      .text("🗑️ Undo", `kang_del_last:${result.packName}`);

    try {
      await ctx.api.editMessageText(ctx.chat!.id, loadingMsg.message_id, successText, {
        parse_mode: "Markdown",
        reply_markup: kb,
      });
    } catch {
      await ctx.reply(successText, {
        parse_mode: "Markdown",
        reply_to_message_id: replyToId,
        reply_markup: kb,
      });
    }
  } catch (err: any) {
    console.error("[KangHandler] Error:", err);
    const userMsg = getErrorMessage(err);
    try {
      await ctx.api.editMessageText(ctx.chat!.id, loadingMsg.message_id, `❌ ${userMsg}`);
    } catch {
      await ctx.reply(`❌ ${userMsg}`, { reply_to_message_id: replyToId });
    }
  }
}


// ══════════════════════════════════════════════════════════════════════════
//  DIRECT PACK ADDITION HELPER (FOR MMGS STUDIO & OTHER HANDLERS)
// ══════════════════════════════════════════════════════════════════════════

export async function addMemeStickerToPack(
  ctx: Context,
  userId: number,
  stickerBuffer: Buffer,
  isVideo: boolean,
  emoji: string = "🎭"
): Promise<{ ok: boolean; packName?: string; packUrl?: string; count?: number; error?: string }> {
  try {
    const botInfo = ctx.me || (await ctx.api.getMe());
    const botUsername = (botInfo.username || "").replace(/[^a-zA-Z0-9_]/g, "");
    if (!botUsername) throw new Error("Bot username resolve nahi ho paya!");

    const firstName = (ctx.from?.first_name || "User").replace(/[^a-zA-Z0-9]/g, "") || "User";
    const prefix = getPackPrefix(userId, firstName);
    const format: "static" | "video" = isVideo ? "video" : "static";

    const userSettings = await getUserKangSettings(userId);
    let targetPack = userSettings.default_pack_name;
    let targetTitle = userSettings.default_pack_title;

    if (!targetPack) {
      targetPack = getStdPackName(prefix, botUsername, format);
      targetTitle = `@${botUsername} | ${ctx.from?.first_name || "User"}`;
    }

    const stickerInput = new InputFile(
      stickerBuffer,
      isVideo ? "sticker.webm" : "sticker.webp"
    );

    const inputSticker = {
      sticker: stickerInput,
      emoji_list: [emoji || "🎭"],
      format: format,
    };

    const result = await findOrCreateKangPack(
      ctx,
      userId,
      targetPack,
      targetTitle || `@${botUsername} | ${firstName}`,
      inputSticker,
      prefix,
      botUsername,
      userSettings.auto_switch
    );

    return {
      ok: true,
      packName: result.packName,
      packUrl: `https://t.me/addstickers/${result.packName}`,
      count: result.count,
    };
  } catch (err: any) {
    console.error("[addMemeStickerToPack] Error:", err);
    return { ok: false, error: err.message || String(err) };
  }
}


export async function kangSettingsCommandHandler(ctx: Context) {
  const userId = ctx.from?.id;
  if (!userId) return;

  const rawText = ctx.message?.text || "";
  const parts = rawText.trim().split(/\s+/);

  // If user used /kangset <link>
  if (parts[0].toLowerCase().startsWith("/kangset") && parts.length > 1) {
    const linkArg = parts.slice(1).join(" ").trim();
    await handleSetPackByLink(ctx, userId, linkArg);
    return;
  }

  // If user used /kangpacks
  if (parts[0].toLowerCase().startsWith("/kangpack")) {
    await renderKangPacksMenu(ctx, userId, 0);
    return;
  }

  // Default: open main settings menu
  await renderKangSettingsMenu(ctx, userId);
}

// ══════════════════════════════════════════════════════════════════════════
//  INTERACTIVE MENUS & UI RENDERING
// ══════════════════════════════════════════════════════════════════════════

export async function renderKangSettingsMenu(ctx: Context, userId: number, editMsgId?: number) {
  const settings = await getUserKangSettings(userId);
  const packs = await getUserPacks(userId);

  const botInfo = ctx.me || (await ctx.api.getMe());
  const botUsername = (botInfo.username || "").replace(/[^a-zA-Z0-9_]/g, "");
  const firstName = (ctx.from?.first_name || "User").replace(/[^a-zA-Z0-9]/g, "") || "User";
  const prefix = getPackPrefix(userId, firstName);
  const defaultStdPack = getStdPackName(prefix, botUsername);

  const activePackName = settings.default_pack_name || defaultStdPack;
  const activePackUrl = `https://t.me/addstickers/${activePackName}`;
  const isCustom = !!settings.default_pack_name;

  let currentPackCount = "Auto";
  try {
    const set = await ctx.api.getStickerSet(activePackName);
    currentPackCount = `${set.stickers.length} stickers`;
  } catch {
    currentPackCount = "Not created yet (starts on 1st kang)";
  }

  let text = `👑 **KANG STICKER CONTROL PANEL**\n`;
  text += `━━━━━━━━━━━━━━━━━━━━━\n\n`;
  text += `📌 **Active Default Pack:**\n`;
  text += `• **Name:** 🟢 [${activePackName}](${activePackUrl})\n`;
  text += `• **Status:** ${isCustom ? "⭐ Custom Pack" : "📦 Standard Auto Pack"}\n`;
  text += `• **Stickers:** \`${currentPackCount}\`\n\n`;
  text += `🏷️ **Default Emoji:** ${settings.default_emoji || "🤔"}\n`;
  text += `🔄 **Auto-Rollover:** ${settings.auto_switch ? "✅ ON (Auto-creates next volume when full)" : "❌ OFF"}\n`;
  text += `📂 **Saved Packs:** ${packs.length} pack(s)\n\n`;
  text += `💡 *Reply to any media with* \`/kang\` *to add to your default pack!*`;

  const kb = new InlineKeyboard()
    .text("🔗 Set by Pack Link", "kang_menu:by_link")
    .text(`📂 My Packs (${packs.length})`, "kang_menu:packs:0")
    .row()
    .text("➕ New Custom Pack", "kang_menu:new_pack")
    .text("🏷️ Default Emoji", "kang_menu:emoji")
    .row()
    .text(settings.auto_switch ? "🔄 Auto-Rollover: ON" : "🔄 Auto-Rollover: OFF", "kang_toggle_autoswitch")
    .text("🔁 Reset Std", "kang_reset_std")
    .row()
    .text("❌ Close", "kang_close");

  const chatId = ctx.chat?.id;
  if (editMsgId && chatId) {
    try {
      await ctx.api.editMessageText(chatId, editMsgId, text, {
        parse_mode: "Markdown",
        reply_markup: kb,
      });
      return;
    } catch {}
  }

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, {
        parse_mode: "Markdown",
        reply_markup: kb,
      });
      return;
    } catch {}
  }

  await ctx.reply(text, {
    parse_mode: "Markdown",
    reply_markup: kb,
    reply_to_message_id: ctx.message?.message_id,
  });
}

export async function renderKangPacksMenu(ctx: Context, userId: number, page: number = 0, editMsgId?: number) {
  const packs = await getUserPacks(userId);
  const settings = await getUserKangSettings(userId);
  const PAGE_SIZE = 4;
  const totalPages = Math.ceil(packs.length / PAGE_SIZE) || 1;
  const safePage = Math.max(0, Math.min(page, totalPages - 1));

  const pagePacks = packs.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  let text = `📂 **MY STICKER PACKS** (Page ${safePage + 1}/${totalPages})\n`;
  text += `━━━━━━━━━━━━━━━━━━━━━\n\n`;

  if (packs.length === 0) {
    text += `Aapke paas abhi tak koi saved packs nahi hain.\n\n`;
    text += `👉 \`/kang\` use karo ya naya custom pack banao!`;
  } else {
    text += `🟢 = Default Pack (Active)\n🔴 = Inactive Pack (Tap to make default)\n\n`;
  }

  const kb = new InlineKeyboard();

  for (let i = 0; i < pagePacks.length; i++) {
    const p = pagePacks[i];
    const isCurDefault = settings.default_pack_name === p.pack_name || (p.is_active && !settings.default_pack_name);
    const packUrl = `https://t.me/addstickers/${p.pack_name}`;
    const title = p.pack_title || p.pack_name;
    const shortName = title.length > 18 ? `${title.slice(0, 16)}...` : title;
    const itemNum = safePage * PAGE_SIZE + i + 1;

    if (isCurDefault) {
      text += `🟢 **${itemNum}.** [${title}](${packUrl})\n`;
      text += `   └ \`${p.sticker_count} stickers\` • \`${p.format.toUpperCase()}\` • **🟢 DEFAULT**\n\n`;
      kb.text(`🟢 Default: ${shortName}`, "kang_menu:cur_active").row();
    } else {
      text += `🔴 **${itemNum}.** [${title}](${packUrl})\n`;
      text += `   └ \`${p.sticker_count} stickers\` • \`${p.format.toUpperCase()}\` • 🔴 Inactive\n\n`;
      kb.text(`🔴 Set Default: ${shortName}`, `kang_set_default:${p.pack_name}`).row();
    }
  }

  // Pagination navigation
  if (safePage > 0) {
    kb.text("⬅️ Prev", `kang_menu:packs:${safePage - 1}`);
  }
  if (safePage < totalPages - 1) {
    kb.text("Next ➡️", `kang_menu:packs:${safePage + 1}`);
  }
  kb.row();

  kb.text("➕ New Pack", "kang_menu:new_pack")
    .text("🔙 Settings", "kang_menu:main");

  const chatId = ctx.chat?.id;
  if (editMsgId && chatId) {
    try {
      await ctx.api.editMessageText(chatId, editMsgId, text, {
        parse_mode: "Markdown",
        reply_markup: kb,
      });
      return;
    } catch {}
  }

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, {
        parse_mode: "Markdown",
        reply_markup: kb,
      });
      return;
    } catch {}
  }

  await ctx.reply(text, {
    parse_mode: "Markdown",
    reply_markup: kb,
    reply_to_message_id: ctx.message?.message_id,
  });
}

// ══════════════════════════════════════════════════════════════════════════
//  ACTION HANDLERS: SET BY LINK & CREATE CUSTOM PACK
// ══════════════════════════════════════════════════════════════════════════

async function handleSetPackByLink(ctx: Context, userId: number, linkArg: string) {
  const botInfo = ctx.me || (await ctx.api.getMe());
  const botUsername = (botInfo.username || "").replace(/[^a-zA-Z0-9_]/g, "");

  const parsed = parsePackIdentifier(linkArg, botUsername);

  if (!parsed.isBotPack) {
    await ctx.reply(
      `⚠️ **Pack Bot Ownership Notice**\n\n` +
      `Telegram API sirf un packs me stickers add karne deta hai jo is bot (@${botUsername}) ne banaye hon!\n\n` +
      `💡 **Do Options:**\n` +
      `1️⃣ Is pack ke kisi sticker par reply karke \`/clonekang\` use karo taaki pura pack aapke bot-editable pack me clone ho jaye!\n` +
      `2️⃣ Ya naya pack banayein: \`/kang new MyPack\``,
      { parse_mode: "Markdown", reply_to_message_id: ctx.message?.message_id }
    );
    return;
  }

  try {
    const set = await ctx.api.getStickerSet(parsed.packName);
    const format = set.stickers[0]?.is_animated ? "animated" : set.stickers[0]?.is_video ? "video" : "static";

    await setUserDefaultPack(userId, parsed.packName, set.title, format, set.stickers.length);

    const packUrl = `https://t.me/addstickers/${parsed.packName}`;
    const kb = new InlineKeyboard()
      .url("📥 Open Pack", packUrl)
      .text("⚙️ Kang Settings", "kang_menu:main");

    await ctx.reply(
      `🎉 **Default Kang Pack Set Successfully!**\n\n` +
      `📌 **Pack:** [${set.title}](${packUrl})\n` +
      `📊 **Current Count:** ${set.stickers.length} stickers (${format.toUpperCase()})\n\n` +
      `Ab aap jab bhi \`/kang\` use karenge, stickers isi pack me add honge! 🚀`,
      {
        parse_mode: "Markdown",
        reply_markup: kb,
        reply_to_message_id: ctx.message?.message_id,
      }
    );
  } catch (err: any) {
    if (isInvalidPackNameError(err)) {
      // Pack doesn't exist on Telegram yet, register as intended default pack
      await setUserDefaultPack(userId, parsed.packName, parsed.cleanRaw, "static", 0);
      await ctx.reply(
        `✅ **Default Pack Name Registered!**\n\n` +
        `Pack Name: \`${parsed.packName}\`\n\n` +
        `Ye pack Telegram par pehle se maujood nahi tha. Jaise hi aap pehla sticker \`/kang\` karenge, ye pack automatically create ho jayega! 🎉`,
        { parse_mode: "Markdown", reply_to_message_id: ctx.message?.message_id }
      );
      return;
    }

    console.error("[Kang] handleSetPackByLink error:", err);
    await ctx.reply(`❌ Pack verify nahi ho paya: ${err.message || String(err)}`, {
      reply_to_message_id: ctx.message?.message_id,
    });
  }
}

async function handleCreateCustomPack(ctx: Context, userId: number, customTitle: string) {
  const botInfo = ctx.me || (await ctx.api.getMe());
  const botUsername = (botInfo.username || "").replace(/[^a-zA-Z0-9_]/g, "");
  const firstName = (ctx.from?.first_name || "User").replace(/[^a-zA-Z0-9]/g, "") || "User";
  const prefix = getPackPrefix(userId, firstName);

  const finalTitle = customTitle.startsWith(`@${botUsername}`) ? customTitle : `@${botUsername} | ${customTitle}`;
  const cleanNamePart = customTitle.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 16) || "custom";
  const customPackName = `${prefix}_${cleanNamePart}_by_${botUsername}`;

  await setUserDefaultPack(userId, customPackName, finalTitle, "static", 0);

  const kb = new InlineKeyboard()
    .text("⚙️ Kang Settings", "kang_menu:main")
    .text("📂 My Packs", "kang_menu:packs:0");

  await ctx.reply(
    `✨ **Custom Pack Configured as Default!**\n\n` +
    `📌 **Title:** ${finalTitle}\n` +
    `📦 **Pack Name:** \`${customPackName}\`\n\n` +
    `Ab kisi bhi photo, GIF ya sticker par reply karke \`/kang\` likhein — ye custom pack automatically create ho jayega! 🚀`,
    { parse_mode: "Markdown", reply_markup: kb, reply_to_message_id: ctx.message?.message_id }
  );
}

// ══════════════════════════════════════════════════════════════════════════
//  CALLBACK QUERY ROUTER (FOR INLINE BUTTONS)
// ══════════════════════════════════════════════════════════════════════════

export async function kangCallbackHandler(ctx: Context) {
  const data = ctx.callbackQuery?.data;
  const userId = ctx.from?.id;

  if (!data || !userId) return;

  // 1. Close
  if (data === "kang_close") {
    await ctx.answerCallbackQuery();
    await ctx.deleteMessage().catch(() => {});
    return;
  }

  // 2. Navigation
  if (data === "kang_menu:main") {
    await ctx.answerCallbackQuery();
    await renderKangSettingsMenu(ctx, userId);
    return;
  }

  if (data.startsWith("kang_menu:packs:")) {
    const page = parseInt(data.split(":")[2] || "0", 10);
    await ctx.answerCallbackQuery();
    await renderKangPacksMenu(ctx, userId, page);
    return;
  }

  if (data === "kang_menu:by_link") {
    await ctx.answerCallbackQuery();
    const botInfo = ctx.me || (await ctx.api.getMe());
    const botUsername = (botInfo.username || "").replace(/[^a-zA-Z0-9_]/g, "");

    const kb = new InlineKeyboard().text("🔙 Back to Settings", "kang_menu:main");
    await ctx.editMessageText(
      `🔗 **Set Default Pack by Link / Name**\n\n` +
      `Aap apna sticker pack link ya pack name bhejkar use default set kar sakte hain!\n\n` +
      `**Usage Commands:**\n` +
      `• \`/kang set https://t.me/addstickers/mypack_by_${botUsername}\`\n` +
      `• \`/kangset mypack\`\n` +
      `• \`/kang link mypack_by_${botUsername}\`\n\n` +
      `👉 Chat me upar diya gaya command bhejein!`,
      { parse_mode: "Markdown", reply_markup: kb }
    );
    return;
  }

  if (data === "kang_menu:cur_active") {
    await ctx.answerCallbackQuery({ text: "Ye pehle se aapka Active Default Pack hai! 🟢", show_alert: false });
    return;
  }

  if (data === "kang_menu:new_pack") {
    await ctx.answerCallbackQuery();
    const kb = new InlineKeyboard().text("🔙 Back to Settings", "kang_menu:main");
    await ctx.editMessageText(
      `➕ **Create New Custom Sticker Pack**\n\n` +
      `Naya pack create karne ke liye command bhejein:\n\n` +
      `📌 \`/kang new <Your Pack Name>\`\n\n` +
      `**Examples:**\n` +
      `• \`/kang new MyMemes\`\n` +
      `• \`/kang new AnimeVibes\`\n` +
      `• \`/kang new DostiGang\`\n\n` +
      `Yeh pack create hokar automatically aapka default kang pack ban jayega!`,
      { parse_mode: "Markdown", reply_markup: kb }
    );
    return;
  }

  if (data === "kang_menu:emoji") {
    await ctx.answerCallbackQuery();
    const emojis = ["🤔", "😂", "🔥", "❤️", "🤡", "😎", "✨", "🥺", "💀", "⚡"];
    const kb = new InlineKeyboard();

    for (let i = 0; i < emojis.length; i++) {
      kb.text(emojis[i], `kang_set_emoji:${emojis[i]}`);
      if ((i + 1) % 5 === 0) kb.row();
    }
    kb.row().text("🔙 Back to Settings", "kang_menu:main");

    await ctx.editMessageText(
      `🏷️ **Choose Default Sticker Emoji**\n\n` +
      `Jab aap /kang me koi emoji nahi specify karte, to yeh default emoji use hoga:\n\n` +
      `Neeche se choose karein ya command use karein: \`/kang emoji 🔥\``,
      { parse_mode: "Markdown", reply_markup: kb }
    );
    return;
  }

  // 3. Set Default Emoji
  if (data.startsWith("kang_set_emoji:")) {
    const chosen = data.split(":")[1];
    await setUserDefaultEmoji(userId, chosen);
    await ctx.answerCallbackQuery({ text: `Default emoji set to: ${chosen}` });
    await renderKangSettingsMenu(ctx, userId);
    return;
  }

  // 4. Toggle Auto Switch
  if (data === "kang_toggle_autoswitch") {
    const nextVal = await toggleUserAutoSwitch(userId);
    await ctx.answerCallbackQuery({ text: `Auto-Rollover is now ${nextVal ? "ON" : "OFF"}` });
    await renderKangSettingsMenu(ctx, userId);
    return;
  }

  // 5. Reset Std
  if (data === "kang_reset_std") {
    await resetUserDefaultPack(userId);
    await ctx.answerCallbackQuery({ text: "Reset to standard pack!" });
    await renderKangSettingsMenu(ctx, userId);
    return;
  }

  // 6. Set Default Pack from List
  if (data.startsWith("kang_set_default:")) {
    const packName = data.replace("kang_set_default:", "").trim();
    try {
      const set = await ctx.api.getStickerSet(packName);
      const format = set.stickers[0]?.is_animated ? "animated" : set.stickers[0]?.is_video ? "video" : "static";
      await setUserDefaultPack(userId, packName, set.title, format, set.stickers.length);
      await ctx.answerCallbackQuery({ text: `✅ Default pack updated!` });
    } catch {
      await setUserDefaultPack(userId, packName);
      await ctx.answerCallbackQuery({ text: `✅ Default pack updated!` });
    }
    await renderKangPacksMenu(ctx, userId, 0);
    return;
  }

  // 7. Undo / Delete Last Sticker
  if (data.startsWith("kang_del_last:")) {
    const packName = data.replace("kang_del_last:", "").trim();
    try {
      const set = await ctx.api.getStickerSet(packName);
      if (!set.stickers || set.stickers.length === 0) {
        await ctx.answerCallbackQuery({ text: "Pack is already empty!", show_alert: true });
        return;
      }

      const lastSticker = set.stickers[set.stickers.length - 1];
      await ctx.api.deleteStickerFromSet(lastSticker.file_id);
      const newCount = Math.max(0, set.stickers.length - 1);
      await updatePackCountInDb(packName, newCount);

      await ctx.answerCallbackQuery({ text: `🗑️ Last sticker deleted! (${newCount} remaining)`, show_alert: true });

      // Update message text
      const currentText = ctx.callbackQuery.message?.text || "";
      const updatedText = `${currentText}\n\n*(🗑️ Last added sticker was deleted)*`;
      await ctx.editMessageText(updatedText, {
        parse_mode: "Markdown",
        reply_markup: new InlineKeyboard()
          .url("📥 Open Pack", `https://t.me/addstickers/${packName}`)
          .text("⚙️ Kang Settings", "kang_menu:main"),
      }).catch(() => {});
    } catch (err: any) {
      console.error("[Kang] Delete last error:", err);
      await ctx.answerCallbackQuery({ text: `Failed to delete sticker: ${err.message || String(err)}`, show_alert: true });
    }
    return;
  }
}
