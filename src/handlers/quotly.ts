import { Context, InputFile, InlineKeyboard } from "grammy";
import { generateQuotlySticker, QuotlyMessage } from "../services/quotly-renderer.js";
import { getCachedReply, getCachedMessage } from "../utils/reply-cache.js";
import { BOT_TOKEN } from "../config.js";
import { sql } from "../db/index.js";
import { replyEphemeral } from "../utils/ephemeral.js";

export const COLORS = [
  "red", "blue", "green", "yellow", "pink", "purple", "orange", "cyan", "white", "black",
  "gold", "lime", "coral", "teal", "violet", "rose", "emerald", "amber", "indigo", "midnight", "ruby", "dark"
];

export const COLOR_MAP: Record<string, string> = {
  red: "#2B1114",
  orange: "#2D1A0A",
  purple: "#221133",
  blue: "#0D1E36",
  green: "#0C2417",
  cyan: "#0A252C",
  pink: "#2B0F24",
  yellow: "#2B2406",
  white: "#F8FAFC",
  black: "#0C0C0E",
  gold: "#2B2108",
  lime: "#16280B",
  coral: "#2E1510",
  teal: "#0A2624",
  violet: "#201032",
  rose: "#2C0E18",
  emerald: "#0B2618",
  amber: "#2E1E08",
  indigo: "#121435",
  midnight: "#080912",
  ruby: "#2F0B14",
  dark: "#141419",
};

const _QUOTE_ENDPOINTS = [
  { url: "https://quote.nubcoders.com/generate", base64Ok: true },
  { url: "http://quote-api:3000/generate", base64Ok: true },
  { url: "http://127.0.0.1:3000/generate", base64Ok: true },
  { url: "https://bot.lyo.su/quote/generate", base64Ok: false },
  { url: "https://quotly.ninja/api/generate", base64Ok: true },
  { url: "https://quote.lyo.su/generate", base64Ok: false },
];

/**
 * Save created quote to database for /qtop and /qrand
 */
async function saveQuote(groupId: number, userId: number, authorName: string, text: string, color?: string) {
  try {
    await sql`
      INSERT INTO saved_quotes (group_id, user_id, author_name, text, color)
      VALUES (${groupId}, ${userId}, ${authorName}, ${text}, ${color || null})
    `;
  } catch (e) {
    console.error("[Quotly] Failed to save quote", e);
  }
}

export function updateMessageAndEntities(
  text: string,
  entities: any[] = [],
  wordsToRemove: string[] = []
): { text: string; entities: any[] } {
  if (!text) return { text: "", entities: entities ? [...entities] : [] };

  let currentText = text;
  let currentEntities = entities ? entities.map((e) => ({ ...e })) : [];

  if (!wordsToRemove || wordsToRemove.length === 0) {
    return { text: currentText, entities: currentEntities };
  }

  for (const word of wordsToRemove) {
    if (!word) continue;
    while (true) {
      const idx = currentText.indexOf(word);
      if (idx === -1) break;
      const wordLen = word.length;
      currentText = currentText.slice(0, idx) + currentText.slice(idx + wordLen);

      currentEntities = currentEntities.filter(
        (e) => !(e.offset >= idx && e.offset < idx + wordLen)
      );

      for (const e of currentEntities) {
        if (e.offset > idx) {
          e.offset -= wordLen;
        }
      }
    }
  }

  const trimmed = currentText.trim();
  const leadingSpaces = currentText.length - currentText.trimStart().length;
  if (leadingSpaces > 0) {
    for (const e of currentEntities) {
      e.offset = Math.max(0, e.offset - leadingSpaces);
    }
  }

  return { text: trimmed, entities: currentEntities };
}

/**
 * Convert Telegram entity types to Quote API format
 * Direct port of convert_entities from stickers.py
 */
export function convertEntities(entities: any[]): any[] {
  if (!entities || !Array.isArray(entities)) return [];

  const entityTypeMapping: Record<string, string> = {
    bold: "bold",
    italic: "italic",
    code: "code",
    pre: "pre",
    text_link: "text_link",
    url: "url",
    mention: "mention",
    hashtag: "hashtag",
    bot_command: "bot_command",
    strikethrough: "strikethrough",
    underline: "underline",
    custom_emoji: "custom_emoji",
    spoiler: "spoiler",
    cashtag: "cashtag",
    phone_number: "phone_number",
    email: "email",
    blockquote: "blockquote",
    expandable_blockquote: "expandable_blockquote",
    text_mention: "text_mention",
  };

  const converted: any[] = [];

  for (const entity of entities) {
    try {
      const typeStr = (entity.type || "").toLowerCase();
      const apiType = entityTypeMapping[typeStr] || "text";

      const entityDict: any = {
        type: apiType,
        offset: entity.offset,
        length: entity.length,
      };

      if (entity.url) {
        entityDict.url = entity.url;
      }
      if (entity.custom_emoji_id) {
        entityDict.custom_emoji_id = String(entity.custom_emoji_id);
      }
      if (entity.language) {
        entityDict.language = entity.language;
      }
      if (entity.user) {
        entityDict.user = entity.user;
      }

      converted.push(entityDict);
    } catch (e) {
      console.warn("[Quotly] Error converting entity:", e);
    }
  }

  return converted;
}

/**
 * Check if a message contains media
 */
export function hasMedia(message: any): boolean {
  if (!message) return false;
  return Boolean(
    message.sticker ||
    (message.photo && message.photo.length > 0) ||
    message.video ||
    message.audio ||
    message.voice ||
    message.document ||
    message.animation ||
    message.video_note
  );
}

/**
 * Extract content from any message type according to quote-api standards
 * Direct port of get_message_content from stickers.py
 */
export function getMessageContent(message: any): string {
  if (!message) return "";

  if (message.text) return message.text;
  if (message.caption) return message.caption;
  if (message.sticker) return "";

  if (
    (message.photo && message.photo.length > 0) ||
    message.video ||
    message.audio ||
    message.voice ||
    message.document ||
    message.animation ||
    message.video_note
  ) {
    return "";
  }

  if (message.contact) {
    return `${message.contact.first_name || ""} ${message.contact.last_name || ""}`.trim();
  }

  if (message.location) return "🔗 Location";
  if (message.venue) return message.venue.title || "🔗 Location";
  if (message.poll) return message.poll.question || "Poll";
  if (message.dice) return message.dice.emoji || "🎲";
  if (message.game) return message.game.title || "Game";

  return "";
}

/**
 * Download a telegram file and return as base64 string
 */
async function downloadTelegramFileBase64(ctx: Context, fileId: string): Promise<string | null> {
  try {
    if (!fileId || !BOT_TOKEN) return null;
    const file = await ctx.api.getFile(fileId);
    if (!file.file_path) return null;

    const url = `https://api.telegram.org/file/bot${BOT_TOKEN}/${file.file_path}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!res.ok) return null;

    const buffer = Buffer.from(await res.arrayBuffer());
    return buffer.toString("base64");
  } catch (e: any) {
    console.warn(`[Quotly] Failed to download file ${fileId}:`, e.message);
    return null;
  }
}

/**
 * Build user info according to quote-api spec
 * Direct port of build_user_info from stickers.py
 */
async function buildUserInfo(ctx: Context, userOrChat: any): Promise<any> {
  try {
    if (!userOrChat) return null;

    const id = userOrChat.id || 0;
    const firstName = userOrChat.first_name || userOrChat.title || "User";
    const lastName = userOrChat.last_name || "";
    const username = userOrChat.username ? userOrChat.username.replace(/^@/, "") : "";
    const name = lastName ? `${firstName} ${lastName}`.trim() : firstName;

    const userInfo: any = {
      id,
      first_name: firstName,
      last_name: lastName,
      name,
    };

    if (username) {
      userInfo.username = username;
    }

    // Photo extraction
    try {
      let fileId: string | null = null;
      let photoBase64: string | null = null;

      // 1. If it's a user, get profile photo
      if (userOrChat.id && !userOrChat.title) {
        const photos = await ctx.api.getUserProfilePhotos(userOrChat.id, { limit: 1 }).catch(() => null);
        if (photos && photos.total_count > 0 && photos.photos[0] && photos.photos[0].length > 0) {
          const p = photos.photos[0][0];
          fileId = p.file_id;
        }
      }

      // 2. If it's a chat (channel / group), get chat photo
      if (!fileId && userOrChat.photo) {
        fileId = userOrChat.photo.big_file_id || userOrChat.photo.small_file_id || null;
      }

      if (fileId) {
        photoBase64 = await downloadTelegramFileBase64(ctx, fileId);
      }

      const photoObj: any = {};
      if (photoBase64) {
        photoObj.base64 = photoBase64;
      }
      if (fileId) {
        photoObj._file_id = fileId;
      }

      if (Object.keys(photoObj).length > 0) {
        userInfo.photo = photoObj;
      }
    } catch (e: any) {
      console.warn("[Quotly] Error getting user photo:", e.message);
    }

    // Emoji status
    if (userOrChat.emoji_status_custom_emoji_id) {
      userInfo.emoji_status = String(userOrChat.emoji_status_custom_emoji_id);
    }

    return userInfo;
  } catch (e) {
    console.error("[Quotly] Critical error in buildUserInfo:", e);
    return null;
  }
}

/**
 * Extract media information for quote-api according to spec
 * Direct port of get_media_info from stickers.py
 */
async function getMediaInfo(ctx: Context, message: any): Promise<any> {
  if (!message || !hasMedia(message)) return null;

  try {
    let thumbFileId: string | null = null;

    if (message.photo && message.photo.length > 0) {
      // Use medium or largest photo
      const p = message.photo[message.photo.length - 1];
      thumbFileId = p.file_id;
    } else if (message.sticker) {
      thumbFileId = message.sticker.thumbnail?.file_id || message.sticker.file_id;
    } else if (message.animation) {
      thumbFileId = message.animation.thumbnail?.file_id || message.animation.file_id;
    } else if (message.video) {
      thumbFileId = message.video.thumbnail?.file_id || message.video.file_id;
    } else if (message.video_note) {
      thumbFileId = message.video_note.thumbnail?.file_id || message.video_note.file_id;
    } else if (message.document) {
      thumbFileId = message.document.thumbnail?.file_id || message.document.file_id;
    } else if (message.audio) {
      thumbFileId = message.audio.thumbnail?.file_id || message.audio.file_id;
    } else if (message.voice) {
      thumbFileId = message.voice.file_id;
    }

    if (!thumbFileId) return null;

    const base64Data = await downloadTelegramFileBase64(ctx, thumbFileId);
    if (base64Data) {
      return { base64: base64Data, _file_id: thumbFileId };
    } else {
      return { _file_id: thumbFileId };
    }
  } catch (e: any) {
    console.warn("[Quotly] Error in getMediaInfo:", e.message);
    return null;
  }
}

/**
 * Extract forward information if message was forwarded
 * Direct port of build_forward_info from stickers.py
 */
async function buildForwardInfo(ctx: Context, message: any): Promise<any> {
  if (!message) return null;
  try {
    // Bot API 7.0+ forward_origin
    const origin = message.forward_origin;
    if (origin) {
      if (origin.type === "user" && origin.sender_user) {
        return await buildUserInfo(ctx, origin.sender_user);
      } else if (origin.type === "chat" && origin.sender_chat) {
        const info = await buildUserInfo(ctx, origin.sender_chat);
        if (origin.author_signature && info) {
          info.name = `${info.name} (${origin.author_signature})`;
        }
        return info;
      } else if (origin.type === "channel" && origin.chat) {
        const info = await buildUserInfo(ctx, origin.chat);
        if (origin.author_signature && info) {
          info.name = `${info.name} (${origin.author_signature})`;
        }
        return info;
      } else if (origin.type === "hidden_user" && origin.sender_user_name) {
        return {
          name: origin.sender_user_name,
          first_name: origin.sender_user_name,
        };
      }
    }

    // Legacy forward fields
    const forwardTarget = message.forward_from_chat || message.forward_from;
    if (forwardTarget) {
      const info = await buildUserInfo(ctx, forwardTarget);
      const sig = message.forward_signature || message.author_signature;
      if (sig && info && info.name) {
        info.name = `${info.name} (${sig})`;
      }
      return info;
    }

    if (message.forward_sender_name) {
      return {
        name: message.forward_sender_name,
        first_name: message.forward_sender_name,
      };
    }

    return null;
  } catch (e: any) {
    console.warn("[Quotly] Error building forward info:", e.message);
    return null;
  }
}

/**
 * Build reply message information according to API spec
 * Direct port of build_reply_info from stickers.py
 */
async function buildReplyInfo(ctx: Context, replyMessage: any): Promise<any> {
  if (!replyMessage) return null;
  try {
    const replyUser = replyMessage.from || replyMessage.sender_chat || replyMessage.chat;
    if (!replyUser) return null;

    let replyText = getMessageContent(replyMessage);
    let replyMedia: any = null;

    try {
      replyMedia = await getMediaInfo(ctx, replyMessage);
    } catch (e) {
      console.warn("[Quotly] Error getting reply media:", e);
    }

    // For media-only replies, use a whitespace placeholder to keep API payload valid
    if (!replyText && replyMedia) {
      replyText = " ";
    }

    const replyUserInfo = await buildUserInfo(ctx, replyUser);
    if (!replyUserInfo) return null;

    let replyEntities: any[] = [];
    try {
      const sourceEntities = replyMessage.entities || replyMessage.caption_entities;
      if (sourceEntities) {
        replyEntities = convertEntities(sourceEntities);
      }
    } catch (e) {
      console.warn("[Quotly] Error getting reply entities:", e);
    }

    const replyInfo: any = {
      name: replyUserInfo.name || replyUserInfo.first_name || "Unknown",
      text: (replyText || "").slice(0, 100),
      entities: replyEntities,
      chatId: replyMessage.chat?.id || 0,
      from: replyUserInfo,
    };

    if (replyMedia) {
      replyInfo.media = replyMedia;
    }

    return replyInfo;
  } catch (e) {
    console.error("[Quotly] Error building reply info:", e);
    return null;
  }
}

/**
 * Render one collected media dict in target endpoint dialect
 * Direct port of _shape_media from stickers.py
 */
function _shapeMedia(media: any, base64Ok: boolean): any {
  if (!media) return null;
  if (base64Ok && media.base64) {
    return { base64: media.base64 };
  }
  const fileId = media._file_id;
  return fileId ? [{ file_id: fileId }] : null;
}

/**
 * Copy payload with every media/photo entry shaped for endpoint and strip internal _file_id
 * Direct port of _shape_payload from stickers.py
 */
function _shapePayload(payload: any, base64Ok: boolean): any {
  function shapeUser(user: any): any {
    if (!user || typeof user !== "object" || !user.photo) {
      return user;
    }
    const u = { ...user };
    const photo = { ...u.photo };
    delete u.photo;

    if (base64Ok && photo.base64) {
      u.photo = { base64: photo.base64 };
    } else if (photo._file_id) {
      u.photo = { big_file_id: photo._file_id };
    }
    return u;
  }

  function shapeMessage(msg: any): any {
    if (!msg || typeof msg !== "object") return msg;
    const m = { ...msg };

    if (m.from && typeof m.from === "object") {
      m.from = shapeUser(m.from);
    }
    if (m.media && typeof m.media === "object") {
      const shaped = _shapeMedia(m.media, base64Ok);
      if (shaped) {
        m.media = shaped;
      } else {
        delete m.media;
      }
    }
    if (m.replyMessage && typeof m.replyMessage === "object") {
      m.replyMessage = shapeMessage(m.replyMessage);
    }
    return m;
  }

  const body = { ...payload };
  body.messages = (payload.messages || []).map((m: any) => shapeMessage(m));
  return body;
}

/**
 * Generate quote sticker using remote APIs in cascade with local Canvas fallback
 * Direct port of generate_quote from stickers.py
 */
async function generateRemoteQuoteSticker(
  quotePayload: any,
  localFallbackMessages: QuotlyMessage[],
  color?: string
): Promise<Buffer> {
  for (let i = 0; i < _QUOTE_ENDPOINTS.length; i++) {
    const ep = _QUOTE_ENDPOINTS[i];
    try {
      const shapedBody = _shapePayload(quotePayload, ep.base64Ok);
      const res = await fetch(ep.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "TelegramBot Quotly/2.0",
        },
        body: JSON.stringify(shapedBody),
        signal: AbortSignal.timeout(15000),
      });

      if (res.ok) {
        const contentType = res.headers.get("content-type") || "";
        if (contentType.includes("json")) {
          const resJson: any = await res.json();
          if (resJson.ok && resJson.result?.image) {
            const cleanB64 = resJson.result.image.replace(/^data:image\/\w+;base64,/, "");
            return Buffer.from(cleanB64, "base64");
          }
          if (typeof resJson.result === "string") {
            const cleanB64 = resJson.result.replace(/^data:image\/\w+;base64,/, "");
            return Buffer.from(cleanB64, "base64");
          }
        }

        const rawBuf = Buffer.from(await res.arrayBuffer());
        if (rawBuf.length > 500) {
          return rawBuf;
        }
      }
    } catch (e: any) {
      console.warn(`[Quotly] Endpoint ${i + 1} (${ep.url}) failed:`, e.message);
    }
  }

  console.log(`[Quotly] All remote endpoints failed, falling back to local Canvas renderer with color '${color || "default"}'...`);
  return generateQuotlySticker(localFallbackMessages, color || undefined);
}

export interface QuoteOptions {
  isFake?: boolean;
  includeReply?: boolean;
  isVideo?: boolean;
  commandName?: string;
}

/**
 * Master quote handler supporting combined flags (-r, -f, -rf, -fr, -c, -color, -v, video) and shortcut commands
 * Fully ported from duck_command_handler in stickers.py
 */
export async function handleQuoteCore(ctx: Context, options: QuoteOptions = {}) {
  const repliedMessage = ctx.message?.reply_to_message;
  if (!repliedMessage) {
    return replyEphemeral(
      ctx,
      "✨ <b>PAW PAW QUOTE STUDIO</b> 🐱💬\n" +
      "━━━━━━━━━━━━━━━━━━━━━\n" +
      "<i>Kisi bhi message par reply karke instant quote sticker ya video animation banayein!</i>\n\n" +
      "📌 <b>Commands:</b>\n" +
      "• <code>/q [color]</code> ➔ Normal Quote Sticker\n" +
      "• <code>/qv [color]</code> or <code>/q video</code> ➔ <b>🎬 Animated Video Quote (MP4)</b>\n" +
      "• <code>/qr [color]</code> ➔ Reply-Chain Quote (Parent reply included)\n" +
      "• <code>/qf [color] &lt;text&gt;</code> ➔ Fake Quote (Apna text + Unka avatar/naam)\n" +
      "• <code>/qtrf [color] &lt;text&gt;</code> ➔ <b>Fake Quote + Reply Chain (-r -f Combined)</b>\n" +
      "• <code>/qt -r -f &lt;text&gt;</code> ➔ Inline flags support\n\n" +
      "🎨 <b>Colors:</b> <code>red</code>, <code>blue</code>, <code>green</code>, <code>cyan</code>, <code>pink</code>, <code>purple</code>, <code>orange</code>, <code>yellow</code>, <code>white</code>, <code>black</code>, <code>gold</code>, <code>lime</code>\n\n" +
      "💡 <i>Example:</i> Reply with <code>/qv cyan Aaj sabko party meri taraf se 🎉</code>",
      { parse_mode: "HTML" }
    );
  }

  const rawMessageText = ctx.message?.text || ctx.message?.caption || "";
  const wordsToRemove: string[] = [];

  // Match command invocation prefix e.g. /qtrf@bot, /qt, .qt, !qt
  const cmdMatch = rawMessageText.match(/^([\/!_?^.]\w+(@\w+)?)/);
  if (cmdMatch) {
    wordsToRemove.push(cmdMatch[1]);
  }

  let includeReply = Boolean(options.includeReply);
  let forceCustom = Boolean(options.isFake);
  let isVideo = Boolean(options.isVideo);
  let color = "";

  // Check for inline flags (-r, -f, -rf, -fr, -c, -color, -v, video, vid)
  const tokens = rawMessageText.split(/\s+/);
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const t = token.toLowerCase();
    if (t === "-r") {
      includeReply = true;
      wordsToRemove.push(token);
    } else if (t === "-f") {
      forceCustom = true;
      wordsToRemove.push(token);
    } else if (t === "-rf" || t === "-fr" || t === "-r-f" || t === "-f-r") {
      includeReply = true;
      forceCustom = true;
      wordsToRemove.push(token);
    } else if (t === "-v" || t === "--video" || t === "video" || t === "vid") {
      isVideo = true;
      wordsToRemove.push(token);
    } else if (t === "-c" || t === "-color" || t === "-theme") {
      wordsToRemove.push(token);
      if (tokens[i + 1]) {
        color = tokens[i + 1].toLowerCase();
        wordsToRemove.push(tokens[i + 1]);
        i++;
      }
    }
  }

  // Extract clean command text and custom entities after removing command & flags
  const { text: commandText, entities: customEntities } = updateMessageAndEntities(
    rawMessageText,
    ctx.message?.entities || ctx.message?.caption_entities || [],
    wordsToRemove
  );

  // Check for color keyword in first argument of command text if not set by flag
  let finalText = commandText;

  if (!color && commandText) {
    const textWords = commandText.split(/\s+/);
    const firstWord = textWords[0].toLowerCase();
    if (COLORS.includes(firstWord) || /^#[0-9a-fA-F]{6}$/.test(firstWord)) {
      color = firstWord;
      finalText = textWords.slice(1).join(" ");
    }
  }

  // Determine quote text based on flags and available text
  let quoteText = "";
  if (forceCustom && finalText) {
    quoteText = finalText;
  } else {
    quoteText = getMessageContent(repliedMessage);
  }

  // If no text content but message has media, use space placeholder
  if (!quoteText && hasMedia(repliedMessage)) {
    quoteText = " ";
  }

  if (forceCustom && !quoteText.trim() && !hasMedia(repliedMessage)) {
    const cmd = options.commandName || "/qtrf";
    return ctx.reply(
      "🐾 <b>Custom text likhna zaroori hai!</b>\n\n" +
      `💡 <b>Usage:</b> <code>${cmd} &lt;aapka custom text&gt;</code>\n` +
      `🎨 <b>With Color:</b> <code>${cmd} cyan &lt;aapka custom text&gt;</code>\n` +
      `✨ <b>With Flags:</b> <code>/qt -r -f &lt;aapka custom text&gt;</code>`,
      { parse_mode: "HTML" }
    );
  }

  if (!quoteText) {
    return ctx.reply("🐾 <b>Oops!</b> Is message me quote karne ke liye koi text ya media nahi mila.", { parse_mode: "HTML" });
  }

  const user = repliedMessage.from || (repliedMessage.sender_chat as any) || repliedMessage.chat;
  if (!user) {
    return ctx.reply("❌ User info retrieve karne me dikkat aayi.", { parse_mode: "HTML" });
  }

  const statusMsg = await ctx.reply(
    isVideo
      ? "🎬 <b>Rendering animated video quote with typewriter effect...</b> 🎨"
      : "✨ <b>Paw Paw is generating your quote sticker...</b> 🐱",
    { parse_mode: "HTML" }
  );

  try {
    // Step 1: Collect User Information
    const userInfo = await buildUserInfo(ctx, user);
    if (!userInfo || !userInfo.id) {
      await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});
      return ctx.reply("❌ User info process nahi ho paya.", { parse_mode: "HTML" });
    }

    // Step 2: Collect Entities
    let entities: any[] = [];
    if (forceCustom && finalText) {
      // Shift custom entities if color keyword was stripped from finalText
      if (color) {
        const { entities: shiftedEntities } = updateMessageAndEntities(
          commandText,
          customEntities,
          [color]
        );
        entities = convertEntities(shiftedEntities);
      } else {
        entities = convertEntities(customEntities);
      }
    } else {
      const sourceEntities = repliedMessage.entities || repliedMessage.caption_entities;
      if (sourceEntities) {
        entities = convertEntities(sourceEntities);
      }
    }

    // Step 3: Collect Media Information (only if not using custom text with -f flag)
    let mediaInfo: any = null;
    if (!(forceCustom && finalText)) {
      mediaInfo = await getMediaInfo(ctx, repliedMessage);
    }

    // Step 4: Collect Reply Information (if reply chain enabled)
    let replyInfo: any = null;
    if (includeReply) {
      // 1. Direct Telegram reply_to_message on repliedMessage (if present)
      if (repliedMessage.reply_to_message) {
        replyInfo = await buildReplyInfo(ctx, repliedMessage.reply_to_message);
      }

      // 2. In-memory reply cache (has raw Telegram message object for recent messages)
      if (!replyInfo && ctx.chat?.id) {
        const cached = getCachedReply(ctx.chat.id, repliedMessage.message_id);
        if (cached?.replyToMessage) {
          replyInfo = await buildReplyInfo(ctx, cached.replyToMessage);
        } else if (cached?.replyToMsgId) {
          const parentCached = getCachedMessage(ctx.chat.id, cached.replyToMsgId);
          if (parentCached?.rawMessage) {
            replyInfo = await buildReplyInfo(ctx, parentCached.rawMessage);
          } else if (parentCached) {
            const pUser = parentCached.from || { id: 0, first_name: parentCached.replyToName || "User" };
            const pUserInfo = await buildUserInfo(ctx, pUser);
            replyInfo = {
              name: pUserInfo?.name || pUserInfo?.first_name || parentCached.replyToName || "User",
              text: (parentCached.text || cached.replyToText || "💬 Message").slice(0, 100),
              entities: [],
              chatId: ctx.chat.id,
              from: pUserInfo || { id: 0, first_name: "User", name: "User" },
            };
          } else if (cached.replyToText || cached.replyToName) {
            replyInfo = {
              name: cached.replyToName || "User",
              text: (cached.replyToText || "💬 Message").slice(0, 100),
              entities: [],
              chatId: ctx.chat.id,
              from: { id: 0, first_name: cached.replyToName || "User", name: cached.replyToName || "User" },
            };
          }
        }
      }

      // 3. Telegram Bot API 7.0+ quote feature
      if (!replyInfo) {
        const quoteObj = (repliedMessage as any).quote;
        if (quoteObj?.text) {
          const qEntities = quoteObj.entities ? convertEntities(quoteObj.entities) : [];
          replyInfo = {
            name: "Quote",
            text: quoteObj.text.slice(0, 100),
            entities: qEntities,
            chatId: ctx.chat!.id,
            from: { id: 0, first_name: "Quote", name: "Quote" },
          };
        }
      }

      // 4. Database fallback: query chat_messages using accurate column names
      if (!replyInfo) {
        try {
          const currentGroupId = ctx.chat?.id;
          const currentMsgId = repliedMessage.message_id;
          if (currentGroupId && currentMsgId) {
            const rows = await sql`
              SELECT reply_to_msg_id, reply_to_name, reply_to
              FROM chat_messages
              WHERE group_id = ${currentGroupId} AND telegram_msg_id = ${currentMsgId}
              LIMIT 1
            `;

            if (rows.length > 0 && (rows[0].reply_to_msg_id || rows[0].reply_to || rows[0].reply_to_name)) {
              const r = rows[0];
              const parentMsgId = r.reply_to_msg_id ? Number(r.reply_to_msg_id) : null;

              let pName = r.reply_to_name || "User";
              let pText = r.reply_to || "💬 Message";
              let pUserId = 0;
              let pUsername = "";
              let pUserInfo: any = null;

              if (parentMsgId) {
                const parentRows = await sql`
                  SELECT user_id, username, first_name, message, photo_file_id, sticker_file_id
                  FROM chat_messages
                  WHERE group_id = ${currentGroupId} AND telegram_msg_id = ${parentMsgId}
                  LIMIT 1
                `;

                if (parentRows.length > 0) {
                  const pr = parentRows[0];
                  pUserId = Number(pr.user_id || 0);
                  pUsername = pr.username || "";
                  pName = pr.first_name || (pr.username ? `@${pr.username}` : pName);
                  pText = pr.message || pText;
                }
              }

              if (pUserId > 0) {
                pUserInfo = await buildUserInfo(ctx, { id: pUserId, first_name: pName, username: pUsername });
              }

              replyInfo = {
                name: pUserInfo?.name || pName,
                text: (pText || "💬 Message").slice(0, 100),
                entities: [],
                chatId: currentGroupId,
                from: pUserInfo || {
                  id: pUserId,
                  first_name: pName,
                  username: pUsername,
                  name: pName,
                },
              };
            }
          }
        } catch (e: any) {
          console.warn("[Quotly] DB parent lookup error:", e?.message);
        }
      }
    }

    // Step 5: Build Quotly Message Data
    const msgDate = new Date((repliedMessage.date || Math.floor(Date.now() / 1000)) * 1000);
    const timeStr = msgDate.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });

    let avatarBuf: Buffer | undefined = undefined;
    if (userInfo.photo?.base64) {
      avatarBuf = Buffer.from(userInfo.photo.base64, "base64");
    }

    const localMessage: QuotlyMessage = {
      text: quoteText,
      author: userInfo.name || userInfo.first_name || "User",
      username: userInfo.username ? `@${userInfo.username}` : undefined,
      userId: userInfo.id,
      avatarBuffer: avatarBuf,
      color: color || undefined,
      time: timeStr,
      replyContext: replyInfo ? { author: replyInfo.name, text: replyInfo.text } : undefined,
    };

    // ── STATIC STICKER QUOTE MODE ──
    const messageObj: any = {
      from: userInfo,
      text: quoteText.slice(0, 4096),
      entities,
      avatar: true,
    };

    if (mediaInfo) messageObj.media = mediaInfo;
    if (replyInfo) messageObj.replyMessage = replyInfo;

    const backgroundColor = color && COLOR_MAP[color] ? COLOR_MAP[color] : color && /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#1b1429";

    const quotePayload = {
      type: "quote",
      format: "webp",
      backgroundColor,
      width: 512,
      height: 768,
      scale: 2,
      emojiBrand: "apple",
      botToken: BOT_TOKEN,
      messages: [messageObj],
    };

    const stickerBuffer = await generateRemoteQuoteSticker(
      quotePayload,
      [localMessage],
      color
    );

    const keyboard = new InlineKeyboard()
      .text("🎨 Colors", "action:qcolors_info")
      .url("🐱 Paw Paw", "https://t.me/PawPawKitten_bot");

    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});

    await ctx.replyWithSticker(new InputFile(stickerBuffer, "quote.webp"), {
      reply_parameters: { message_id: repliedMessage.message_id },
      reply_markup: keyboard,
    });

    if (ctx.chat?.type === "supergroup" || ctx.chat?.type === "group") {
      await saveQuote(
        ctx.chat.id,
        userInfo.id || 0,
        userInfo.name || userInfo.first_name || "User",
        quoteText,
        color
      );
    }
  } catch (err: any) {
    console.error("[Quotly] Error generating quote:", err.message);
    try {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        `❌ <b>Quote generate karne me error aayi:</b> <i>${err.message}</i>`,
        { parse_mode: "HTML" }
      );
    } catch {}
  }
}

/**
 * /q [color] - Normal quote of replied message
 */
export async function qHandler(ctx: Context) {
  await handleQuoteCore(ctx, { includeReply: false, isFake: false, commandName: "/q" });
}

/**
 * /qr [color] - Reply-chain quote (includes replied parent message)
 */
export async function qrHandler(ctx: Context) {
  await handleQuoteCore(ctx, { includeReply: true, isFake: false, commandName: "/qr" });
}

/**
 * /qf [color] <custom text> - Fake quote attributed to replied user
 */
export async function qfHandler(ctx: Context) {
  await handleQuoteCore(ctx, { includeReply: false, isFake: true, commandName: "/qf" });
}

/**
 * /qtrf [color] <custom text> or /qfr - Fake quote + reply chain combined (-r and -f)
 */
export async function qtrfHandler(ctx: Context) {
  await handleQuoteCore(ctx, { includeReply: true, isFake: true, commandName: "/qtrf" });
}

// Backward compatibility alias
export const qfrHandler = qtrfHandler;

export async function qtopHandler(ctx: Context) {
  if (ctx.chat?.type === "private") {
    return ctx.reply("🐾 <b>Ye command sirf group chats me kaam karta hai!</b>", { parse_mode: "HTML" });
  }

  try {
    const topQuotes = await sql`
      SELECT author_name, count(*) as count 
      FROM saved_quotes 
      WHERE group_id = ${ctx.chat!.id}
      GROUP BY author_name 
      ORDER BY count DESC 
      LIMIT 10
    `;

    if (topQuotes.length === 0) {
      return ctx.reply(
        "🏆 <b>PAW PAW QUOTE LEGENDS</b>\n" +
        "━━━━━━━━━━━━━━━━━━━━━\n" +
        "Abhi tak is group me koi quote save nahi hua hai!\n" +
        "Kisi ke message par <code>/q</code> use karke quotes create karein.",
        { parse_mode: "HTML" }
      );
    }

    let msg = "👑 <b>PAW PAW QUOTE LEGENDS</b> 🏆\n" +
      "━━━━━━━━━━━━━━━━━━━━━\n" +
      "<i>Is group ke top quoted members:</i>\n\n";

    const medals = ["🥇", "🥈", "🥉", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣", "🔟"];
    topQuotes.forEach((q, i) => {
      const badge = medals[i] || "•";
      msg += `${badge} <b>${q.author_name}</b> ➔ <code>${q.count} quotes</code>\n`;
    });

    await ctx.reply(msg, { parse_mode: "HTML" });
  } catch (err) {
    console.error("[Quotly] qtop Error:", err);
    ctx.reply("❌ Top quotes fetch karne me dikkat aayi.");
  }
}

export async function qrandHandler(ctx: Context) {
  if (ctx.chat?.type === "private") {
    return ctx.reply("🐾 <b>Ye command sirf group chats me kaam karta hai!</b>", { parse_mode: "HTML" });
  }

  try {
    const randomQuote = await sql`
      SELECT * FROM saved_quotes 
      WHERE group_id = ${ctx.chat!.id}
      ORDER BY RANDOM() 
      LIMIT 1
    `;

    if (randomQuote.length === 0) {
      return ctx.reply("Abhi tak is group me koi quotes saved nahi hain! Use <code>/q</code> on any message.", { parse_mode: "HTML" });
    }

    const q = randomQuote[0];
    const msg: QuotlyMessage = {
      text: q.text,
      author: q.author_name,
      color: q.color || undefined,
    };

    const statusMsg = await ctx.reply("🎲 <b>Paw Paw Random Flashback laa raha hai...</b>", { parse_mode: "HTML" });
    const theme = q.color === "white" ? "light" : "dark";
    const localBuf = await generateQuotlySticker([msg], theme);
    await ctx.replyWithSticker(new InputFile(localBuf, "quote.webp"));
    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});
  } catch (err) {
    console.error("[Quotly] qrand Error:", err);
    ctx.reply("❌ Random quote fetch karne me issue aaya.");
  }
}

export async function qcolorHandler(ctx: Context) {
  const text =
    `🎨 <b>PAW PAW COLOR PALETTE</b> 💬\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n` +
    `Quote bubbles ko unique background colors me customize karein:\n\n` +
    `🔴 <code>red</code> ➔ Neon Crimson\n` +
    `🔵 <code>blue</code> ➔ Ocean Blue\n` +
    `🟢 <code>green</code> ➔ Mint Emerald\n` +
    `🔷 <code>cyan</code> ➔ Cyber Cyan\n` +
    `🌸 <code>pink</code> ➔ Pastel Candy Pink\n` +
    `🟣 <code>purple</code> ➔ Royal Purple\n` +
    `🟠 <code>orange</code> ➔ Sunset Coral\n` +
    `🟡 <code>yellow</code> ➔ Solar Amber\n` +
    `⚪ <code>white</code> ➔ Minimalist White\n` +
    `⚫ <code>black</code> ➔ Midnight Dark\n\n` +
    `💡 <b>How to use:</b>\n` +
    `• <code>/q cyan</code> (Reply to message)\n` +
    `• <code>/qr purple</code> (Reply-chain quote)\n` +
    `• <code>/qf pink Hello Paw Paw!</code> (Custom fake quote)\n` +
    `• <code>/qtrf orange Main party dunga</code> (Fake quote + reply chain)\n` +
    `• <code>/qt -r -f Main party dunga</code> (Combined flags)`;

  await replyEphemeral(ctx, text, { parse_mode: "HTML" });
}

