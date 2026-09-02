export interface CachedMessageData {
  chatId: number;
  messageId: number;
  from?: any;
  text?: string;
  rawMessage?: any;
  replyToMessage?: any;
  replyToMsgId?: number;
  replyToName?: string;
  replyToText?: string;
  quote?: any;
  externalReply?: any;
  timestamp: number;
}

const MAX_CACHE_SIZE = 2500;
const messageCache = new Map<string, CachedMessageData>();

function makeKey(chatId: number, messageId: number): string {
  return `${chatId}:${messageId}`;
}

export function rememberMessage(chatId: number, msg: any): void {
  if (!msg || !msg.message_id) return;

  const key = makeKey(chatId, msg.message_id);

  let text = msg.text || msg.caption || "";
  if (!text) {
    if (msg.photo) text = "📷 Photo";
    else if (msg.sticker) text = `🎭 Sticker ${msg.sticker.emoji || ""}`.trim();
    else if (msg.video || msg.animation) text = "📹 Video";
    else if (msg.voice) text = "🎤 Voice Note";
    else if (msg.audio) text = `🎵 ${msg.audio.title || "Audio"}`;
    else if (msg.document) text = `📄 ${msg.document.file_name || "Document"}`;
  }

  const replyMsg = msg.reply_to_message;
  let replyText = replyMsg?.text || replyMsg?.caption || undefined;
  if (!replyText && replyMsg) {
    if (replyMsg.photo) replyText = "📷 Photo";
    else if (replyMsg.sticker) replyText = `🎭 Sticker ${replyMsg.sticker.emoji || ""}`.trim();
    else if (replyMsg.video || replyMsg.animation) replyText = "📹 Video";
    else if (replyMsg.voice) replyText = "🎤 Voice Note";
    else if (replyMsg.audio) replyText = `🎵 ${replyMsg.audio.title || "Audio"}`;
    else if (replyMsg.document) replyText = `📄 ${replyMsg.document.file_name || "Document"}`;
    else replyText = "💬 Message";
  }

  const replySender = replyMsg?.from;
  const replyName = replySender?.first_name || (replySender?.username ? `@${replySender.username}` : (replyMsg?.sender_chat?.title || undefined));

  const data: CachedMessageData = {
    chatId,
    messageId: msg.message_id,
    from: msg.from || msg.sender_chat,
    text,
    rawMessage: msg,
    replyToMessage: replyMsg || undefined,
    replyToMsgId: replyMsg?.message_id,
    replyToName: replyName,
    replyToText: replyText,
    quote: msg.quote,
    externalReply: msg.external_reply,
    timestamp: Date.now(),
  };

  if (messageCache.has(key)) {
    messageCache.delete(key);
  } else if (messageCache.size >= MAX_CACHE_SIZE) {
    const oldestKey = messageCache.keys().next().value;
    if (oldestKey) messageCache.delete(oldestKey);
  }

  messageCache.set(key, data);
}

export function getCachedMessage(chatId: number, messageId: number): CachedMessageData | undefined {
  const key = makeKey(chatId, messageId);
  const data = messageCache.get(key);
  if (data) {
    messageCache.delete(key);
    messageCache.set(key, data);
  }
  return data;
}

export function getCachedReply(chatId: number, messageId: number): {
  replyToMessage?: any;
  replyToMsgId?: number;
  replyToName?: string;
  replyToText?: string;
  quote?: any;
  externalReply?: any;
} | undefined {
  const cached = getCachedMessage(chatId, messageId);
  if (!cached) return undefined;

  if (cached.replyToMessage || cached.replyToMsgId || cached.replyToText || cached.quote || cached.externalReply) {
    return {
      replyToMessage: cached.replyToMessage,
      replyToMsgId: cached.replyToMsgId,
      replyToName: cached.replyToName,
      replyToText: cached.replyToText,
      quote: cached.quote,
      externalReply: cached.externalReply,
    };
  }

  return undefined;
}
