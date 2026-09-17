import { Context } from "grammy";
import {
  saveUserMemory,
  deleteUserMemory,
  getUserMemoriesList,
  clearAllUserMemory,
} from "../services/memory-engine.js";
import { isOwner } from "../config.js";

const OWNER_ONLY_ERROR = "❌ Sirf bot owner hi memory commands execute kar sakte hain! 🛡️";

/**
 * /remember <text> — Save a personal memory for the user (Owner Only).
 */
export async function rememberHandler(ctx: Context) {
  if (!ctx.from || !ctx.chat) return;

  const replyToId = ctx.message?.message_id;
  const userId = ctx.from.id;

  if (!isOwner(userId)) {
    await ctx.reply(OWNER_ONLY_ERROR, { reply_to_message_id: replyToId });
    return;
  }

  const text = ctx.message?.text?.replace(/^\/remember\s*/, "").trim();

  if (!text) {
    await ctx.reply(
      `🧠 **Memory Save (Owner Only)**\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `Usage: \`/remember <text>\`\n\n` +
      `Examples:\n` +
      `• \`/remember mera naam Pratik hai\`\n` +
      `• \`/remember my birthday is 15 March\`\n` +
      `• \`/remember I love playing Valorant\`\n\n` +
      `💡 _Bot automatically bhi important things remember karta hai!_`,
      { parse_mode: "Markdown", reply_to_message_id: replyToId }
    );
    return;
  }

  const chatId = ctx.chat.id;

  try {
    const saved = await saveUserMemory(chatId, userId, text);
    if (saved) {
      await ctx.reply(`🧠 ✅ **Memory saved!**\n\n_"${text}"_\n\nYeh yaad rakhenge! 💫`, {
        parse_mode: "Markdown",
        reply_to_message_id: replyToId,
      });
    } else {
      await ctx.reply("❌ Memory save karne mein error aaya. Please try again!", {
        reply_to_message_id: replyToId,
      });
    }
  } catch (err) {
    console.error("[Remember] Error:", err);
    await ctx.reply("❌ Kuch gadbad ho gayi. Try again later!", {
      reply_to_message_id: replyToId,
    });
  }
}

/**
 * /forget <text> — Delete matching memories for the user (Owner Only).
 */
export async function forgetHandler(ctx: Context) {
  if (!ctx.from || !ctx.chat) return;

  const replyToId = ctx.message?.message_id;
  const userId = ctx.from.id;

  if (!isOwner(userId)) {
    await ctx.reply(OWNER_ONLY_ERROR, { reply_to_message_id: replyToId });
    return;
  }

  const text = ctx.message?.text?.replace(/^\/forget\s*/, "").trim();

  if (!text) {
    await ctx.reply(
      `🧠 **Forget Memory (Owner Only)**\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `Usage: \`/forget <text>\`\n\n` +
      `Examples:\n` +
      `• \`/forget birthday\`\n` +
      `• \`/forget Valorant\`\n\n` +
      `💡 _Matching memories automatically delete ho jaayengi._`,
      { parse_mode: "Markdown", reply_to_message_id: replyToId }
    );
    return;
  }

  const chatId = ctx.chat.id;

  try {
    const deleted = await deleteUserMemory(chatId, userId, text);
    if (deleted > 0) {
      await ctx.reply(`🧠 🗑️ **${deleted} memor${deleted === 1 ? "y" : "ies"} deleted!**\n\n_Matching: "${text}"_\n\nBhool gaye! 💨`, {
        parse_mode: "Markdown",
        reply_to_message_id: replyToId,
      });
    } else {
      await ctx.reply(`🧠 Koi matching memory nahi mili "${text}" ke liye. 🤔`, {
        reply_to_message_id: replyToId,
      });
    }
  } catch (err) {
    console.error("[Forget] Error:", err);
    await ctx.reply("❌ Kuch gadbad ho gayi. Try again later!", {
      reply_to_message_id: replyToId,
    });
  }
}

/**
 * /memories — Show all saved memories for the user (Owner Only).
 */
export async function memoriesHandler(ctx: Context) {
  if (!ctx.from || !ctx.chat) return;

  const replyToId = ctx.message?.message_id;
  const userId = ctx.from.id;

  if (!isOwner(userId)) {
    await ctx.reply(OWNER_ONLY_ERROR, { reply_to_message_id: replyToId });
    return;
  }

  const chatId = ctx.chat.id;

  try {
    const memories = await getUserMemoriesList(chatId, userId);

    if (memories.length === 0) {
      await ctx.reply(
        `🧠 **Your Memories (Owner Only)**\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `Koi saved memory nahi hai abhi. 📭\n\n` +
        `💡 Use \`/remember <text>\` to save memories!\n` +
        `Bot automatically bhi important things yaad rakhta hai.`,
        { parse_mode: "Markdown", reply_to_message_id: replyToId }
      );
      return;
    }

    let text = `🧠 **Your Memories** (${memories.length})\n`;
    text += `━━━━━━━━━━━━━━━━━━━━━\n\n`;

    const typeEmojis: Record<string, string> = {
      manual: "📌",
      interest: "⭐",
      trait: "🎭",
      joke: "😄",
      relationship: "🤝",
    };

    for (let i = 0; i < memories.length; i++) {
      const m = memories[i];
      const emoji = typeEmojis[m.type] || "💾";
      const confidenceBar = m.confidence >= 0.8 ? "🟢" : m.confidence >= 0.5 ? "🟡" : "🔴";
      text += `${emoji} ${m.text} ${confidenceBar}\n`;
    }

    text += `\n💡 _Manage: \`/forget <text>\` | \`/clear\\_memory\`_`;

    await ctx.reply(text, {
      parse_mode: "Markdown",
      reply_to_message_id: replyToId,
    });
  } catch (err) {
    console.error("[Memories] Error:", err);
    await ctx.reply("❌ Memories load karne mein error aaya!", {
      reply_to_message_id: replyToId,
    });
  }
}

/**
 * /clear_memory — Delete ALL memories for the user (Owner Only).
 */
export async function clearMemoryHandler(ctx: Context) {
  if (!ctx.from || !ctx.chat) return;

  const replyToId = ctx.message?.message_id;
  const userId = ctx.from.id;

  if (!isOwner(userId)) {
    await ctx.reply(OWNER_ONLY_ERROR, { reply_to_message_id: replyToId });
    return;
  }

  const chatId = ctx.chat.id;

  try {
    const count = await clearAllUserMemory(chatId, userId);
    if (count > 0) {
      await ctx.reply(
        `🧠 🗑️ **All memories cleared!**\n\n` +
        `${count} memor${count === 1 ? "y" : "ies"} delete ho gayi.\n` +
        `Fresh start! ✨`,
        { parse_mode: "Markdown", reply_to_message_id: replyToId }
      );
    } else {
      await ctx.reply("🧠 Koi memory thi hi nahi delete karne ko! 📭", {
        reply_to_message_id: replyToId,
      });
    }
  } catch (err) {
    console.error("[ClearMemory] Error:", err);
    await ctx.reply("❌ Memory clear karne mein error aaya!", {
      reply_to_message_id: replyToId,
    });
  }
}
