import { Context } from "grammy";
import {
  generateRizz,
  generateShayari,
  generate8Ball,
  generateQuote,
  generateDare,
  generateStory,
  generateRap,
  generateVibeCheck,
  generateDatingBio,
} from "../services/fun-ai.js";
import { getChatHistory, getChatHistoryAsync, getRecentUsers, getLatestMessageIdForUser } from "../services/chat-history.js";
import { getUserByUsername, getRecentChatMessages, getUserMessagesFromDb, sql } from "../db/index.js";
import { assembleContext } from "../services/context-builder.js";
import { runMemoryExtraction, getUserMemoriesForPrompt, getUserMemoriesByUsername } from "../services/memory-engine.js";
import { getLangForContext } from "../utils/i18n.js";
import { isOwner } from "../config.js";

function formatMentions(text: string): string {
  // Step 1: Protect existing HTML tags by temporarily replacing them
  const tagPlaceholders: string[] = [];
  let protectedText = text.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>/g, (match) => {
    const idx = tagPlaceholders.length;
    tagPlaceholders.push(match);
    return `__HTMLTAG_${idx}__`;
  });

  // Step 2: Escape remaining < > and &
  protectedText = protectedText
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  // Step 3: Convert Name (ID: 123) patterns to clickable mentions
  protectedText = protectedText.replace(
    /([^\n()]+)\s*\(ID:\s*(\d+)\)/g,
    (match, name, id) => {
      const safeName = name.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      return `<a href="tg://user?id=${id}">${safeName.trim()}</a>`;
    }
  );

  // Step 4: Restore HTML tags
  protectedText = protectedText.replace(/__HTMLTAG_(\d+)__/g, (_, idx) => {
    return tagPlaceholders[parseInt(idx)];
  });

  return protectedText;
}


// ═══════════════════════════════════════
//  /shayari [romantic/funny/sad/savage]
// ═══════════════════════════════════════
export async function rizzHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const chatId = ctx.chat?.id || 0;
  const botUser = ctx.me;
  const botName = botUser?.first_name || botUser?.username || "Bot";
  const botUsername = botUser?.username?.toLowerCase();

  // Check if replying to the bot itself
  const replyFrom = ctx.message?.reply_to_message?.from;
  if (replyFrom && (replyFrom.id === botUser?.id || replyFrom.is_bot)) {
    await ctx.reply("😳 *Mujhe hi rizz kar rahe ho?!* Main toh bot hu, mujh pe line maar ke koi fayda nahi! Single insaan ko tag karo 😉", {
      parse_mode: "Markdown",
      reply_parameters: replyToId ? { message_id: replyToId } : undefined,
    });
    return;
  }

  const statusMsg = await ctx.reply("🥀 Rizz shayari likhi ja rahi hai...", {
    reply_to_message_id: replyToId,
  });

  try {
    let rawText = ctx.message?.text?.replace(/^\/rizz\s*/i, "").trim() || "";

    let targetName: string | undefined;
    let targetUserId: number | undefined;
    let targetMessage: string | undefined;

    // 1. Tagged / Replied message extraction
    if (ctx.message?.reply_to_message) {
      const replyMsg = ctx.message.reply_to_message;
      targetMessage = replyMsg.text || replyMsg.caption || undefined;
      if (!targetMessage && replyMsg.sticker) {
        targetMessage = `[Sent ${replyMsg.sticker.emoji || ""} sticker]`;
      } else if (!targetMessage && replyMsg.photo) {
        targetMessage = "[Shared a photo]";
      } else if (!targetMessage && replyMsg.voice) {
        targetMessage = "[Sent a voice note]";
      } else if (!targetMessage && replyMsg.video) {
        targetMessage = "[Sent a video]";
      }

      if (replyMsg.from) {
        const u = replyMsg.from;
        targetUserId = u.id;
        const name = u.first_name ? `${u.first_name}${u.last_name ? ' ' + u.last_name : ''}` : (u.username || "Dost");
        targetName = u.id ? `${name} (ID: ${u.id})` : name;
      }
    } else if (rawText) {
      if (rawText.startsWith("@")) {
        const tokens = rawText.split(/\s+/);
        const uname = tokens[0].replace(/^@/, "").trim();
        targetName = `@${uname}`;
        try {
          const uDb = await getUserByUsername(uname);
          if (uDb) {
            targetUserId = Number(uDb.telegram_id);
            if (uDb.first_name) {
              targetName = `${uDb.first_name} (@${uname})`;
            }
          }
        } catch (e) {}
        const extra = tokens.slice(1).join(" ").trim();
        if (extra && !targetMessage) {
          targetMessage = extra;
        }
        rawText = "";
      } else if (!targetMessage) {
        // Direct statement passed to /rizz, e.g. "/rizz kal exam hai"
        targetMessage = rawText;
      }
    }

    // 2. Fetch preceding chat context history
    let history: { name: string; text: string; userId?: number; username?: string }[] = [];
    if (chatId) {
      const rawHistory = await getChatHistoryAsync(chatId, 25);
      history = rawHistory
        .filter((m) => m.userId !== botUser?.id && m.username?.toLowerCase() !== botUsername)
        .map((h) => ({
          name: h.name,
          text: h.text,
          userId: h.userId,
          username: h.username,
        }));

      if (!targetName && history.length > 0) {
        const lastMsg = history[history.length - 1];
        if (lastMsg) {
          const name = lastMsg.name;
          targetUserId = lastMsg.userId;
          targetName = lastMsg.userId ? `${name} (ID: ${lastMsg.userId})` : name;
          if (!targetMessage) {
            targetMessage = lastMsg.text;
          }
        }
      }
    }

    // 3. Fetch user's past messages & memories from database for deep personalization
    let userPastMessages: string[] = [];
    let targetMemories: string[] = [];
    if (chatId && targetUserId) {
      try {
        const [pastMsgs, mems] = await Promise.all([
          getUserMessagesFromDb(chatId, targetUserId, 40),
          getUserMemoriesForPrompt(chatId, targetUserId, 5),
        ]);
        userPastMessages = pastMsgs || [];
        targetMemories = mems || [];
        if (!targetMessage && userPastMessages.length > 0) {
          targetMessage = userPastMessages[userPastMessages.length - 1];
        }
      } catch (e) {}
    } else if (chatId && rawText && rawText.startsWith("@")) {
      try {
        const memObj = await getUserMemoriesByUsername(chatId, rawText, 5);
        if (memObj) {
          targetMemories = memObj.memories || [];
          if (!targetUserId && memObj.userId) {
            targetUserId = memObj.userId;
            userPastMessages = await getUserMessagesFromDb(chatId, targetUserId, 20);
          }
        }
      } catch (e) {}
    }

    const topic = rawText || undefined;

    const line = await generateRizz(
      topic,
      targetName,
      targetMessage,
      history,
      chatId,
      botName,
      userPastMessages,
      targetMemories
    );

    const formattedLine = formatMentions(line);

    await ctx.reply(formattedLine, {
      parse_mode: "HTML",
      reply_to_message_id: replyToId,
    });
    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
  } catch (err) {
    console.error("Rizz error:", err);
    try {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        "❌ Rizz fail ho gaya! Dobara try karo."
      );
    } catch (e) { }
  }
}


// ═══════════════════════════════════════
//  /shayari [romantic/funny/sad/savage]
// ═══════════════════════════════════════
export async function shayariHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const chatId = ctx.chat?.id || 0;
  const botUser = ctx.me;
  const botName = botUser?.first_name || botUser?.username || "Bot";
  const botUsername = botUser?.username?.toLowerCase();

  // Check if replying to the bot itself
  const replyFrom = ctx.message?.reply_to_message?.from;
  if (replyFrom && (replyFrom.id === botUser?.id || replyFrom.is_bot)) {
    await ctx.reply("📜 *Arey Paw Paw ke upar shayari?!* Main toh shayar hu, meri khud ki tarif mat karwao! Kisi aur dost pe try karo ✨", {
      parse_mode: "Markdown",
      reply_parameters: replyToId ? { message_id: replyToId } : undefined,
    });
    return;
  }

  const statusMsg = await ctx.reply("📜 Shayari likhi ja rahi hai...", {
    reply_to_message_id: replyToId,
  });

  try {
    let rawText = ctx.message?.text?.replace(/^\/shayari\s*/i, "").trim() || "";

    let targetName: string | undefined;
    let targetMessage: string | undefined;
    let targetUserId: number | undefined;

    // 1. Tagged / Replied message extraction
    if (ctx.message?.reply_to_message) {
      const replyMsg = ctx.message.reply_to_message;
      targetMessage = replyMsg.text || replyMsg.caption || undefined;

      if (replyMsg.from) {
        const u = replyMsg.from;
        targetUserId = u.id;
        const name = u.first_name ? `${u.first_name}${u.last_name ? ' ' + u.last_name : ''}` : (u.username || "Dost");
        targetName = u.id ? `${name} (ID: ${u.id})` : name;
      }
    } else if (rawText) {
      if (rawText.startsWith("@")) {
        targetName = rawText;
        rawText = "random";
      }
    }

    // 2. Fetch preceding chat context history
    let history: { name: string; text: string; userId?: number; username?: string }[] = [];
    if (chatId) {
      const rawHistory = await getChatHistoryAsync(chatId, 30);
      // Exclude bot's own messages so AI doesn't pick up bot as subject or target
      history = rawHistory
        .filter((m) => m.userId !== botUser?.id && m.username?.toLowerCase() !== botUsername)
        .map((h) => ({
          name: h.name,
          text: h.text,
          userId: h.userId,
          username: h.username,
        }));

      // If no reply & no targetName yet, default to the last user in history
      if (!targetName && history.length > 0) {
        const lastMsg = history[history.length - 1];
        if (lastMsg) {
          const name = lastMsg.name;
          targetUserId = lastMsg.userId;
          targetName = lastMsg.userId ? `${name} (ID: ${lastMsg.userId})` : name;
          if (!targetMessage) {
            targetMessage = lastMsg.text;
          }
        }
      }
    }

    // 3. Fetch target's memories and past messages for deep personalization
    let userPastMessages: string[] = [];
    let targetMemories: string[] = [];
    if (chatId && targetUserId) {
      try {
        const [pastMsgs, mems] = await Promise.all([
          getUserMessagesFromDb(chatId, targetUserId, 30),
          getUserMemoriesForPrompt(chatId, targetUserId, 5),
        ]);
        userPastMessages = pastMsgs || [];
        targetMemories = mems || [];
        if (!targetMessage && userPastMessages.length > 0) {
          targetMessage = userPastMessages[userPastMessages.length - 1];
        }
      } catch (e) {}
    } else if (chatId && targetName && targetName.startsWith("@")) {
      try {
        const memObj = await getUserMemoriesByUsername(chatId, targetName, 5);
        if (memObj) {
          targetMemories = memObj.memories || [];
          if (memObj.userId) {
            userPastMessages = await getUserMessagesFromDb(chatId, memObj.userId, 20);
          }
        }
      } catch (e) {}
    }

    const shayariType = rawText || "random";

    const shayari = await generateShayari(
      shayariType,
      history,
      targetName,
      targetMessage,
      chatId,
      botName,
      targetMemories,
      userPastMessages
    );

    const formattedShayari = formatMentions(shayari);

    await ctx.reply(formattedShayari, {
      parse_mode: "HTML",
      reply_to_message_id: replyToId,
    });
    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
  } catch (err) {
    console.error("Shayari error:", err);
    try {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        "❌ Shayari generate nahi ho payi! Dobara try karo."
      );
    } catch (e) { }
  }
}

// ═══════════════════════════════════════
//  /8ball <question>
// ═══════════════════════════════════════
export async function eightBallHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const question = ctx.message?.text?.replace(/^\/8ball\s*/i, "").trim();

  const lang = await getLangForContext(ctx);
  const isEn = lang === "en";

  if (!question) {
    await ctx.reply(isEn ? "🎱 Ask a question! Example: `/8ball will today be a lucky day?`" : "🎱 Sawal toh poocho! Example: `/8ball kya aaj acchhi kismat hai?`", {
      parse_mode: "Markdown",
      reply_to_message_id: replyToId,
    });
    return;
  }

  const statusMsg = await ctx.reply(isEn ? "🎱 Magic 8-Ball is spinning..." : "🎱 Magic 8-Ball ghoom raha hai...", {
    reply_to_message_id: replyToId,
  });

  try {
    const answer = await generate8Ball(question, lang);
    const formattedAnswer = formatMentions(answer);

    await ctx.reply(`🎱 *Q:* ${question}\n\n${formattedAnswer}`, {
      parse_mode: "HTML",
      reply_to_message_id: replyToId,
    });
    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
  } catch (err) {
    console.error("8ball error:", err);
    try {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        isEn ? "❌ Magic 8-Ball malfunctioned! Try again." : "❌ Magic 8-Ball toot gaya! Dobara try karo."
      );
    } catch (e) { }
  }
}

// ═══════════════════════════════════════
//  /quote
// ═══════════════════════════════════════
export async function quoteHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const lang = await getLangForContext(ctx);
  const isEn = lang === "en";
  const statusMsg = await ctx.reply(isEn ? "💬 Generating quote card..." : "💬 Quote ban raha hai...", { reply_to_message_id: replyToId });

  try {
    const quote = await generateQuote(lang);
    await ctx.reply(quote, { reply_to_message_id: replyToId });
    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
  } catch (err) {
    console.error("Quote error:", err);
    try {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        isEn ? "❌ Quote generation failed! Try again." : "❌ Quote generate nahi ho paya! Dobara try karo."
      );
    } catch (e) { }
  }
}

// ═══════════════════════════════════════
//  /dare
// ═══════════════════════════════════════
export async function dareHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const lang = await getLangForContext(ctx);
  const isEn = lang === "en";
  const statusMsg = await ctx.reply(isEn ? "🎯 Choosing a dare..." : "🎯 Dare soch raha hai...", {
    reply_to_message_id: replyToId,
  });

  try {
    const dare = await generateDare([], lang);
    const formattedDare = formatMentions(dare);

    await ctx.reply(formattedDare, {
      parse_mode: "HTML",
      reply_to_message_id: replyToId,
    });
    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
  } catch (err) {
    console.error("Dare error:", err);
    try {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        isEn ? "❌ Dare generation failed! Try again." : "❌ Dare generate nahi ho paya! Dobara try karo."
      );
    } catch (e) { }
  }
}

// ═══════════════════════════════════════
//  /story
// ═══════════════════════════════════════
export async function storyHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const targetName = ctx.message?.reply_to_message?.from?.first_name;
  const lang = await getLangForContext(ctx);
  const isEn = lang === "en";

  if (!ctx.chat || ctx.chat.type === "private") {
    await ctx.reply(
      isEn ? "📖 This command only works in group chats!" : "📖 Ye command sirf groups mein kaam karta hai!",
      {
        reply_to_message_id: replyToId,
      }
    );
    return;
  }
  const history = await getChatHistoryAsync(ctx.chat.id, 150);

  const statusMsg = await ctx.reply(isEn ? "📖 Writing group story..." : "📖 Story likh raha hai...", {
    reply_to_message_id: replyToId,
  });

  try {
    let chatMessages = history.map((h) => ({
      name: h.name,
      text: h.text,
      userId: h.userId,
      username: h.username,
    }));

    if (chatMessages.length === 0) {
      const senderName = ctx.from?.first_name || ctx.from?.username || "Group Member";
      chatMessages = [
        {
          name: senderName,
          text: `Group ${ctx.chat.title || "Chat"} story request`,
          userId: ctx.from?.id || 0,
          username: ctx.from?.username,
        },
      ];
    }

    const story = await generateStory(chatMessages, targetName, lang);
    const formattedStory = formatMentions(story);

    await ctx.reply(formattedStory, {
      parse_mode: "HTML",
      reply_to_message_id: replyToId,
    });
    await ctx.api.deleteMessage(ctx.chat.id, statusMsg.message_id);
  } catch (err) {
    console.error("Story error:", err);
    try {
      await ctx.api.editMessageText(
        ctx.chat.id,
        statusMsg.message_id,
        isEn ? "❌ Story generation failed! Try again." : "❌ Story generate nahi ho payi! Dobara try karo."
      );
    } catch (e) { }
  }
}

// ═══════════════════════════════════════
//  /rap
// ═══════════════════════════════════════
export async function rapHandler(ctx: Context) {
  const msg = ctx.message;
  const replyToId = msg?.reply_to_message?.message_id || msg?.message_id;

  const lang = await getLangForContext(ctx);
  const isEn = lang === "en";

  // If replying to someone
  if (msg?.reply_to_message?.text && msg.reply_to_message.from) {
    const targetName =
      msg.reply_to_message.from.first_name ||
      msg.reply_to_message.from.username ||
      "Unknown";
    const targetMessage = msg.reply_to_message.text;

    const statusMsg = await ctx.reply(isEn ? "🎤 Writing rap diss track..." : "🎤 Rap likh raha hai...", {
      reply_to_message_id: replyToId,
    });

    try {
      const history = ctx.chat ? await getChatHistoryAsync(ctx.chat.id, 150) : [];
      const chatMessages = history.map((h) => ({
        name: h.name,
        text: h.text,
        userId: h.userId,
        username: h.username,
      }));

      const rap = await generateRap(targetName, targetMessage, chatMessages, lang);
      const formattedRap = formatMentions(rap);

      await ctx.reply(formattedRap, {
        parse_mode: "HTML",
        reply_to_message_id: replyToId,
      });
      await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
    } catch (err) {
      console.error("Rap error:", err);
      try {
        await ctx.api.editMessageText(
          ctx.chat!.id,
          statusMsg.message_id,
          isEn ? "❌ Rap generation failed! Try again." : "❌ Rap generate nahi ho paya! Dobara try karo."
        );
      } catch (e) { }
    }
    return;
  }

  // Without reply — rap about the group
  if (ctx.chat && ctx.chat.type !== "private") {
    const history = await getChatHistoryAsync(ctx.chat.id, 150);

    const statusMsg = await ctx.reply(isEn ? "🎤 Writing group anthem..." : "🎤 Group ka anthem likh raha hai...", { reply_to_message_id: replyToId });

    try {
      let chatMessages = history.map((h) => ({
        name: h.name,
        text: h.text,
        userId: h.userId,
        username: h.username,
      }));

      if (chatMessages.length === 0) {
        const senderName = ctx.from?.first_name || ctx.from?.username || "Member";
        chatMessages = [
          {
            name: senderName,
            text: `Group ${ctx.chat.title || "Chat"} anthem`,
            userId: ctx.from?.id || 0,
            username: ctx.from?.username,
          },
        ];
      }

      const rap = await generateRap("the group", "", chatMessages, lang);
      const formattedRap = formatMentions(rap);

      await ctx.reply(formattedRap, {
        parse_mode: "HTML",
        reply_to_message_id: replyToId,
      });
      await ctx.api.deleteMessage(ctx.chat.id, statusMsg.message_id);
    } catch (err) {
      console.error("Rap error:", err);
      try {
        await ctx.api.editMessageText(
          ctx.chat!.id,
          statusMsg.message_id,
          isEn ? "❌ Rap generation failed! Try again." : "❌ Rap generate nahi ho paya! Dobara try karo."
        );
      } catch (e) { }
    }
    return;
  }

  await ctx.reply("Kisi ke message pe reply karke /rap lagao!\nYa group mein use karo.", {
    reply_to_message_id: replyToId,
  });
}

// ═══════════════════════════════════════
//  /vibe
// ═══════════════════════════════════════
const inFlightVibeChecks = new Map<number, number>();
const VIBE_LOCK_TIMEOUT_MS = 60000;

export async function vibeHandler(ctx: Context) {
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const lang = await getLangForContext(ctx);
  const isEn = lang === "en";

  if (!ctx.chat || ctx.chat.type === "private") {
    await ctx.reply(
      isEn ? "🌡️ This command only works in group chats!" : "🌡️ Ye command sirf groups mein kaam karta hai!",
      {
        reply_to_message_id: replyToId,
      }
    );
    return;
  }

  const chatId = ctx.chat.id;
  const existingStartTime = inFlightVibeChecks.get(chatId);
  const now = Date.now();

  // If already in flight, notify user and prevent duplicate spam
  if (existingStartTime && now - existingStartTime < VIBE_LOCK_TIMEOUT_MS) {
    await ctx.reply(
      isEn
        ? "⏳ A vibe check is already in progress for this group! Please wait a moment, the old one is processing..."
        : "⏳ Ek vibe check pehle se chal raha hai is group mein! Thoda wait karo, purana wala vibe check abhi ho raha hai...",
      { reply_to_message_id: replyToId }
    );
    return;
  }

  inFlightVibeChecks.set(chatId, now);

  const statusMsg = await ctx.reply(
    isEn ? "🌡️ Scanning group messages & checking vibe..." : "🌡️ Group ke messages aur sabka vibe analyze ho raha hai... ⏳",
    {
      reply_to_message_id: replyToId,
    }
  );

  try {
    const rawHistory = await getChatHistoryAsync(chatId, 300);

    // Filter out commands (e.g. /vibe, /start), bot mentions, or empty text
    const cleanHistory = rawHistory.filter((m) => {
      const t = m.text?.trim() || "";
      if (!t || t.startsWith("/")) return false;
      if (ctx.me?.id && m.userId === ctx.me.id) return false;
      return true;
    });

    // Aggregate user activity and recent message quotes
    const userMap = new Map<number | string, {
      userId?: number;
      name: string;
      username?: string;
      quotes: string[];
      count: number;
    }>();

    for (const msg of cleanHistory) {
      const key = msg.userId || msg.username || msg.name;
      const existing = userMap.get(key);
      const cleanText = msg.text.trim();
      if (existing) {
        existing.count++;
        if (existing.quotes.length < 3 && cleanText.length > 2 && !existing.quotes.includes(cleanText)) {
          existing.quotes.push(cleanText);
        }
      } else {
        userMap.set(key, {
          userId: msg.userId,
          name: msg.name,
          username: msg.username,
          quotes: cleanText.length > 2 ? [cleanText] : [],
          count: 1,
        });
      }
    }

    // Enrich quotes and gather at least 5 to 8 distinct users by querying DB chat_messages
    try {
      const extraRows = await sql`
        SELECT user_id, first_name, username, message
        FROM chat_messages
        WHERE group_id = ${chatId} AND is_from_bot = FALSE AND message IS NOT NULL AND message != ''
        ORDER BY id DESC
        LIMIT 400
      `;
      for (const r of extraRows) {
        const uid = Number(r.user_id);
        const name = r.first_name || r.username || "Member";
        const key = uid || r.username || name;
        const cleanMsg = (r.message || "").trim();
        if (cleanMsg.startsWith("/") || cleanMsg.length < 2) continue;

        if (userMap.has(key)) {
          const existing = userMap.get(key)!;
          if (existing.quotes.length < 3 && !existing.quotes.includes(cleanMsg)) {
            existing.quotes.push(cleanMsg.slice(0, 100));
          }
        } else if (userMap.size < 8) {
          userMap.set(key, {
            userId: uid,
            name,
            username: r.username || undefined,
            quotes: [cleanMsg.slice(0, 100)],
            count: 1,
          });
        }
      }
    } catch (dbErr) {
      console.warn("[vibeHandler] Extra member query error:", dbErr);
    }

    // Sort by activity, select top 5 to 8 active participants
    const allUsers = Array.from(userMap.values()).sort((a, b) => b.count - a.count);
    let activeUsers = allUsers.slice(0, 8);

    // Ensure the command caller is included if they participated
    if (ctx.from?.id) {
      const callerId = ctx.from.id;
      const callerInActive = activeUsers.some((u) => u.userId === callerId);
      if (!callerInActive) {
        const callerRecord = allUsers.find((u) => u.userId === callerId);
        if (callerRecord) {
          if (activeUsers.length >= 8) activeUsers.pop();
          activeUsers.push(callerRecord);
        } else {
          // Fetch caller's past messages from DB if available
          let callerQuotes: string[] = [];
          try {
            const callerRows = await sql`
              SELECT message FROM chat_messages 
              WHERE group_id = ${chatId} AND user_id = ${callerId} AND is_from_bot = FALSE AND message IS NOT NULL AND message != ''
              ORDER BY id DESC LIMIT 3
            `;
            callerQuotes = callerRows
              .map((r) => (r.message || "").trim())
              .filter((m) => m.length > 2 && !m.startsWith("/"));
          } catch {}

          if (activeUsers.length >= 8) activeUsers.pop();
          activeUsers.push({
            userId: callerId,
            name: ctx.from.first_name || ctx.from.username || "Vibe Requester",
            username: ctx.from.username,
            quotes: callerQuotes.length > 0 ? callerQuotes : ["(Requested /vibe check)"],
            count: 1,
          });
        }
      }
    }

    if (activeUsers.length > 8) {
      activeUsers = activeUsers.slice(0, 8);
    }

    let chatMessages = cleanHistory.map((h) => ({
      name: h.name,
      text: h.text,
      userId: h.userId,
      username: h.username,
    }));

    if (chatMessages.length === 0) {
      const senderName = ctx.from?.first_name || ctx.from?.username || "Group Member";
      chatMessages = [
        {
          name: senderName,
          text: `Vibe check request for group ${ctx.chat.title || "Chat"}`,
          userId: ctx.from?.id || 0,
          username: ctx.from?.username,
        },
      ];
    }

    const vibe = await generateVibeCheck(chatMessages, lang, {
      groupTitle: ctx.chat.title || "This Group",
      activeUsers: activeUsers.map((u) => ({
        name: u.name,
        userId: u.userId,
        username: u.username,
        messageCount: u.count,
        quotes: u.quotes,
      })),
      requesterName: ctx.from?.first_name,
    });

    // Normalize any markdown leaked into HTML: **text** -> <b>text</b>, ### Header -> <b>Header</b>
    let sanitizedVibe = vibe
      .replace(/^###?\s*(.*)$/gm, "<b>$1</b>")
      .replace(/\*\*(.*?)\*\*/g, "<b>$1</b>")
      .replace(/(?<!\*)\*(?!\*)(.*?)(?<!\*)\*(?!\*)/g, "<i>$1</i>");

    // Ensure text does not exceed Telegram 4000 characters
    if (sanitizedVibe.length > 3900) {
      sanitizedVibe = sanitizedVibe.slice(0, 3900) + "\n━━━━━━━━━━━━━━━━━━━━━";
    }

    const formattedVibe = formatMentions(sanitizedVibe);

    let sent = false;
    // Attempt 1: HTML with reply_to
    try {
      await ctx.reply(formattedVibe, {
        parse_mode: "HTML",
        reply_to_message_id: replyToId,
      });
      sent = true;
    } catch (e1: any) {
      console.warn("[vibeHandler] Attempt 1 (HTML with reply_to) failed:", e1.message);
    }

    // Attempt 2: HTML without reply_to (in case reply message was deleted)
    if (!sent) {
      try {
        await ctx.reply(formattedVibe, { parse_mode: "HTML" });
        sent = true;
      } catch (e2: any) {
        console.warn("[vibeHandler] Attempt 2 (HTML without reply_to) failed:", e2.message);
      }
    }

    // Attempt 3: Plain text without HTML tags
    if (!sent) {
      const plainVibe = formattedVibe.replace(/<[^>]+>/g, "");
      try {
        await ctx.reply(plainVibe, { reply_to_message_id: replyToId });
        sent = true;
      } catch (e3: any) {
        console.warn("[vibeHandler] Attempt 3 (Plain text with reply_to) failed:", e3.message);
        await ctx.reply(plainVibe).catch((e4: any) => {
          console.error("[vibeHandler] Attempt 4 (Final plain text) failed:", e4.message);
        });
      }
    }

    await ctx.api.deleteMessage(chatId, statusMsg.message_id).catch(() => {});
  } catch (err) {
    console.error("Vibe error:", err);
    try {
      await ctx.api.editMessageText(
        chatId,
        statusMsg.message_id,
        isEn ? "❌ Vibe check failed! Try again later." : "❌ Vibe check fail ho gaya! Dobara try karo."
      );
    } catch (e) { }
  } finally {
    inFlightVibeChecks.delete(chatId);
  }
}

// ═══════════════════════════════════════
//  /datingbio @user — Tinder/Bumble Style Bio
// ═══════════════════════════════════════

export async function datingBioHandler(ctx: Context) {
  const msg = ctx.message;
  const chatId = ctx.chat?.id;
  const lang = await getLangForContext(ctx);
  const isEn = lang === "en";

  if (!chatId || ctx.chat?.type === "private") {
    await ctx.reply(
      isEn ? "📱 This command only works in group chats!" : "📱 Ye command sirf groups mein kaam karti hai!",
      {
        reply_to_message_id: msg?.reply_to_message?.message_id,
      }
    );
    return;
  }

  let targetUserId: number | null = null;
  let targetName = "Unknown";
  const explicitReplyId = msg?.reply_to_message?.message_id;
  const taggedMessage = msg?.reply_to_message?.text || msg?.reply_to_message?.caption || "";

  // If replying to someone, use that user
  if (msg?.reply_to_message?.from) {
    if (msg.reply_to_message.from.id === ctx.me?.id || msg.reply_to_message.from.is_bot) {
      await ctx.reply(
        isEn
          ? "📱 *My dating bio?!* I'm an AI bot, I don't use dating apps! Tag a real human 😏"
          : "📱 *Mera dating bio?!* Main toh bot hu, mera toh profile banega hi nahi! Kisi insaan ko tag karo 😏",
        {
          parse_mode: "Markdown",
          reply_parameters: explicitReplyId ? { message_id: explicitReplyId } : undefined,
        }
      );
      return;
    }
    targetUserId = msg.reply_to_message.from.id;
    targetName = msg.reply_to_message.from.first_name || msg.reply_to_message.from.username || "Unknown";
  }

  // If @username in text, look up in DB
  const text = msg?.text || "";
  const mentionMatch = text.match(/@(\w+)/);
  if (!targetUserId && mentionMatch) {
    const username = mentionMatch[1];
    const dbUser = await getUserByUsername(username);
    if (dbUser) {
      targetUserId = Number(dbUser.telegram_id);
      targetName = dbUser.first_name || `@${username}`;
    }
  }

  if (!targetUserId) {
    await ctx.reply("📱 Kisi ke message pe reply karo ya @username do!\nUsage: /datingbio @username", {
      reply_to_message_id: msg?.message_id,
    });
    return;
  }

  // Resolve where to reply
  const targetReplyId = explicitReplyId || getLatestMessageIdForUser(chatId, targetUserId) || msg?.message_id;

  if (isOwner(targetUserId) && !isOwner(ctx.from?.id)) {
    await ctx.reply("Owner ka dating bio nahi banega! 🫡", { reply_to_message_id: targetReplyId });
    return;
  }

  if (targetUserId === ctx.me.id) {
    await ctx.reply("Bot ka dating bio nahi ban sakta! Main toh AI hoon 😏", { reply_to_message_id: targetReplyId });
    return;
  }

  // Fetch persistent database history
  const dbMessages = await getRecentChatMessages(chatId, 300);
  let userMessages = dbMessages
    .filter((m) => Number(m.user_id) === targetUserId)
    .map((m) => m.message);

  // Fallback to in-memory/DB history if DB has fewer than 10 messages
  if (userMessages.length < 10) {
    const memHistory = await getChatHistoryAsync(chatId, 300);
    const memUserMessages = memHistory
      .filter((m) => m.userId === targetUserId)
      .map((m) => m.text);
    if (memUserMessages.length > userMessages.length) {
      userMessages = memUserMessages;
    }
  }

  if (userMessages.length === 0) {
    userMessages = [`${targetName} dating bio request in ${ctx.chat?.title || "Group"}`];
  }

  const messagesForAI = userMessages.filter((m) => m !== taggedMessage).slice(-50);

  // Fetch messages where OTHERS are talking about the target user (by name or username)
  let mentionsAboutUser: string[] = [];
  const targetFirstName = targetName.split(" ")[0].toLowerCase();
  const allRecentMsgs = await getRecentChatMessages(chatId, 500);
  mentionsAboutUser = allRecentMsgs
    .filter((m) => Number(m.user_id) !== targetUserId && !m.is_from_bot)
    .map((m) => ({ name: m.first_name || m.username || "Someone", text: m.message as string }))
    .filter((m) => {
      const lowerText = m.text.toLowerCase();
      return lowerText.includes(targetFirstName) ||
        (targetName.toLowerCase().split(" ")[0] && lowerText.includes(targetName.toLowerCase().split(" ")[0]));
    })
    .map((m) => `${m.name}: ${m.text}`)
    .slice(-30);

  const statusMsg = await ctx.reply(isEn ? `📱 Creating dating bio for ${targetName}...` : `📱 ${targetName} ka dating bio ban raha hai...`, {
    reply_to_message_id: targetReplyId,
  });

  try {
    // Learned memories about this group + this user (inside jokes, traits)
    const { systemPrompt: contextBlock } = await assembleContext(chatId, targetUserId, "");

    const bio = await generateDatingBio(targetName, messagesForAI, {
      taggedMessage: taggedMessage || undefined,
      contextBlock,
    }, mentionsAboutUser, lang);
    const formattedBio = formatMentions(bio);

    await ctx.reply(formattedBio, {
      parse_mode: "HTML",
      reply_to_message_id: targetReplyId,
    }).catch(async () => {
      // Fallback: strip HTML if parsing fails
      const plainBio = formattedBio.replace(/<[^>]+>/g, "");
      await ctx.reply(plainBio, {
        reply_to_message_id: targetReplyId,
      });
    });
    await ctx.api.deleteMessage(chatId, statusMsg.message_id);

    // Self-learning: distil fresh chat into long-term memories (fire-and-forget)
    runMemoryExtraction(chatId).catch(() => { });
  } catch (err) {
    console.error("DatingBio error:", err);
    try {
      await ctx.api.deleteMessage(chatId, statusMsg.message_id);
    } catch { }
    await ctx.reply(isEn ? "📱 Dating bio creation failed! Try again later." : "📱 Dating bio nahi ban paya! Thodi der baad try karo.", {
      reply_to_message_id: targetReplyId,
    });
  }
}

