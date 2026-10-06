import { Context } from "grammy";
import { recordUserChat, fetchChatHistoryFromDb } from "../db/index.js";

export interface StoredMessage {
  name: string;
  text: string;
  userId: number;
  username?: string;
  timestamp: number;
  messageId: number;
  /** Set when this message was itself a reply to another message. */
  replyToMsgId?: number;
  replyToName?: string;
  replyToText?: string;
}

// chatId → messages[]
const chatMessages = new Map<number, StoredMessage[]>();

const MAX_MESSAGES_PER_CHAT = 300;

/**
 * grammY middleware — call this in bot.use() before command handlers.
 * Captures every text message (including commands with text) into the in-memory store.
 */
export async function chatHistoryMiddleware(ctx: Context, next: () => Promise<void>) {
  if (ctx.chat && ctx.from && ctx.chat.type !== "private") {
    recordUserChat(ctx.from.id, ctx.chat.id).catch(() => {});
  }

  if (ctx.message?.text && ctx.chat && ctx.from) {
    const chatId = ctx.chat.id;
    const name = ctx.from.first_name || ctx.from.username || "Unknown";
    const text = ctx.message.text;
    const username = ctx.from.username || undefined;

    // Store all messages. For commands, store just the content after the command.
    let storeText = text;
    if (text.startsWith("/")) {
      // Extract text after command: "/gen hello" → "hello"
      const spaceIdx = text.indexOf(" ");
      if (spaceIdx > 0) {
        storeText = text.substring(spaceIdx + 1).trim();
      } else {
        // Bare command like "/start" — skip storing
        await next();
        return;
      }
    }

    if (storeText && ctx.message?.message_id) {
      const messages = chatMessages.get(chatId) || [];
      const repliedTo = ctx.message.reply_to_message;
      messages.push({
        name,
        text: storeText,
        userId: ctx.from.id,
        username,
        timestamp: Date.now(),
        messageId: ctx.message.message_id,
        replyToMsgId: repliedTo?.message_id,
        replyToName: repliedTo?.from?.first_name,
        replyToText: repliedTo?.text || repliedTo?.caption || undefined,
      });

      // Keep only last N messages
      if (messages.length > MAX_MESSAGES_PER_CHAT) {
        messages.splice(0, messages.length - MAX_MESSAGES_PER_CHAT);
      }

      chatMessages.set(chatId, messages);
    }
  }

  await next();
}

/**
 * Get recent messages for a chat synchronously.
 */
export function getChatHistory(chatId: number, count = 15): StoredMessage[] {
  const messages = chatMessages.get(chatId) || [];
  return messages.slice(-count);
}

/**
 * Get recent messages for a chat asynchronously, reading from DB if memory is insufficient.
 */
export async function getChatHistoryAsync(chatId: number, count = 150): Promise<StoredMessage[]> {
  let memoryMsgs = chatMessages.get(chatId) || [];
  if (memoryMsgs.length < count) {
    try {
      const dbMsgs = await fetchChatHistoryFromDb(chatId, count);
      if (dbMsgs.length > 0) {
        const mergedMap = new Map<string, StoredMessage>();
        for (const m of dbMsgs) {
          const key = m.messageId ? `id:${m.messageId}` : `${m.userId}:${m.text}`;
          mergedMap.set(key, m);
        }
        for (const m of memoryMsgs) {
          const key = m.messageId ? `id:${m.messageId}` : `${m.userId}:${m.text}`;
          mergedMap.set(key, m);
        }
        const combined = Array.from(mergedMap.values()).sort((a, b) => a.timestamp - b.timestamp);
        chatMessages.set(chatId, combined.slice(-MAX_MESSAGES_PER_CHAT));
        return combined.slice(-count);
      }
    } catch (e) {
      console.error("[getChatHistoryAsync] Error:", e);
    }
  }
  return memoryMsgs.slice(-count);
}


/**
 * Get message count for a chat.
 */
export function getChatMessageCount(chatId: number): number {
  return (chatMessages.get(chatId) || []).length;
}

/**
 * Get unique users from recent chat (for fun commands).
 */
export function getRecentUsers(chatId: number, count = 20): string[] {
  const messages = chatMessages.get(chatId) || [];
  const recent = messages.slice(-count);
  const names = new Set(recent.map((m) => m.name));
  return Array.from(names);
}

/**
 * Clear chat history for a specific chat.
 */
export function clearChatHistory(chatId: number): void {
  chatMessages.delete(chatId);
}

/**
 * Find the latest message ID for a user in a specific chat.
 */
export function getLatestMessageIdForUser(chatId: number, userId: number): number | undefined {
  const messages = chatMessages.get(chatId) || [];
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].userId === userId) {
      return messages[i].messageId;
    }
  }
  return undefined;
}

export interface ActiveGroupMember {
  userId: number;
  name: string;
  username?: string;
  recentQuotes: string[];
  messageCount: number;
}

/**
 * Retrieves the most active members in a group with real message quotes,
 * usernames, and activity counts. Used by GPT and Chatbot for group review/roast.
 */
export async function getActiveGroupMembers(chatId: number, limit = 10): Promise<ActiveGroupMember[]> {
  const history = await getChatHistoryAsync(chatId, 300);
  const userMap = new Map<number, ActiveGroupMember>();

  for (const m of history) {
    if (!m.userId || m.text.startsWith("/")) continue;
    let entry = userMap.get(m.userId);
    if (!entry) {
      entry = {
        userId: m.userId,
        name: m.name || "Member",
        username: m.username,
        recentQuotes: [],
        messageCount: 0,
      };
      userMap.set(m.userId, entry);
    }
    entry.messageCount++;
    if (m.username && !entry.username) entry.username = m.username;
    if (entry.recentQuotes.length < 3 && m.text.length > 2 && m.text.length < 120) {
      if (!entry.recentQuotes.includes(m.text)) {
        entry.recentQuotes.push(m.text);
      }
    }
  }

  // If fewer than limit members found in memory, query database
  if (userMap.size < limit) {
    try {
      const dbMsgs = await fetchChatHistoryFromDb(chatId, 200);
      for (const m of dbMsgs) {
        if (!m.userId || m.text.startsWith("/")) continue;
        let entry = userMap.get(m.userId);
        if (!entry) {
          entry = {
            userId: m.userId,
            name: m.name || "Member",
            username: m.username,
            recentQuotes: [],
            messageCount: 1,
          };
          userMap.set(m.userId, entry);
        } else {
          entry.messageCount++;
        }
        if (m.username && !entry.username) entry.username = m.username;
        if (entry.recentQuotes.length < 3 && m.text.length > 2 && m.text.length < 120) {
          if (!entry.recentQuotes.includes(m.text)) {
            entry.recentQuotes.push(m.text);
          }
        }
      }
    } catch {}
  }

  return Array.from(userMap.values())
    .sort((a, b) => b.messageCount - a.messageCount)
    .slice(0, limit);
}
