import { Context } from "grammy";
import { sql, getGroupSettings, setGroupSetting } from "../db/index.js";
import { MODE_CATALOG, getChatModeConfig } from "../data/mode-catalog.js";
import {
  setActiveChatMode,
  castChatModeVote,
  getVoteTally,
  tallyVotesAndCheckQuorum,
  getActiveChatMode,
} from "../services/mode-engine.js";
import { clearGroupMemoryDb, getGroupMemorySummaryForAdmin } from "../services/memory-engine.js";
import { OWNER_IDS, isOwner } from "../config.js";
import { getLangForContext } from "../utils/i18n.js";

/**
 * Checks if a user is admin or bot owner.
 */
async function isAdmin(ctx: Context, userId: number): Promise<boolean> {
  if (isOwner(userId)) return true;
  if (!ctx.chat || ctx.chat.type === "private") return true;

  try {
    const member = await ctx.api.getChatMember(ctx.chat.id, userId);
    return ["creator", "administrator"].includes(member.status);
  } catch {
    return false;
  }
}

/**
 * Handles /chatmode subcommands (list, set, custom, vote, status)
 */
export async function chatmodeHandler(ctx: Context) {
  if (!ctx.from || !ctx.chat) return;

  const lang = await getLangForContext(ctx);
  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
  const userId = ctx.from.id;
  const replyToId = ctx.message?.message_id;

  const rawText = ctx.message?.text?.trim() || "";
  const parts = rawText.split(/\s+/);
  const subcommand = parts[1]?.toLowerCase();

  // 0. /chatmode on / off
  if (subcommand === "on" || subcommand === "off") {
    const hasPermission = isGroup ? await isAdmin(ctx, userId) : true;
    if (!hasPermission) {
      await ctx.reply(
        lang === "en"
          ? "❌ Only group admins or owner can toggle chatbot mode! 🛡️"
          : "❌ Sirf group admins ya owner hi chatbot mode toggle kar sakte hain! 🛡️",
        { reply_to_message_id: replyToId }
      );
      return;
    }

    const enabled = subcommand === "on";
    await setGroupSetting(ctx.chat.id, "chatbot_enabled", enabled);

    if (enabled) {
      await ctx.reply(
        isGroup
          ? (lang === "en"
              ? "🤖 Chat Mode **ON**! The bot will now reply when mentioned or replied to. ✨"
              : "🤖 Chat Mode **ON**! Ab jab bhi mujhe tag karoge ya reply karoge, main jawab dungi. ✨")
          : (lang === "en"
              ? "🤖 Chat Mode **ON**! Bot will now chat with you. ✨"
              : "🤖 Chat Mode **ON**! Ab main aapse private chat me baatein karungi. ✨"),
        {
          parse_mode: "Markdown",
          reply_to_message_id: replyToId
        }
      );
    } else {
      await ctx.reply(
        isGroup
          ? (lang === "en"
              ? "🤖 Chat Mode **OFF**! Bot is now silent in this group 💤"
              : "🤖 Chat Mode **OFF**! Bot ab group me silent mode pe hai 💤")
          : (lang === "en"
              ? "🤖 Chat Mode **OFF**! Bot will no longer auto-chat in DM 💤"
              : "🤖 Chat Mode **OFF**! Bot ab private chat me auto-reply nahi karega 💤"),
        {
          parse_mode: "Markdown",
          reply_to_message_id: replyToId
        }
      );
    }
    return;
  }

  // 1. /chatmode list
  if (subcommand === "list") {
    let listText = "🤖 **Available Chat Modes:**\n━━━━━━━━━━━━━━━━━━━━━\n\n";
    for (const mode of MODE_CATALOG) {
      listText += `• **${mode.name}** (\`${mode.id}\`)\n  _${mode.description}_\n\n`;
    }
    listText += "💡 _Set a mode with_ `/chatmode set <mode_id>`\n" + (isGroup ? "_Members can vote with_ `/chatmode vote <mode_id>`" : "");
    await ctx.reply(listText, { parse_mode: "Markdown", reply_to_message_id: replyToId });
    return;
  }

  // 2. /chatmode set <mode_id>
  if (subcommand === "set") {
    const targetModeId = parts[2]?.toLowerCase();
    if (!targetModeId) {
      await ctx.reply("❌ Usage: `/chatmode set <mode_id>`\nUse `/chatmode list` to see all IDs.", { parse_mode: "Markdown", reply_to_message_id: replyToId });
      return;
    }

    const hasPermission = isGroup ? await isAdmin(ctx, userId) : true;
    if (!hasPermission) {
      await ctx.reply("❌ Sirf group admins ya owner hi chat mode change kar sakte hain! 🛡️", { reply_to_message_id: replyToId });
      return;
    }

    const config = getChatModeConfig(targetModeId);
    if (!config) {
      await ctx.reply(`❌ Mode ID \`${targetModeId}\` nahi mila! Use \`/chatmode list\` to check valid IDs.`, { parse_mode: "Markdown", reply_to_message_id: replyToId });
      return;
    }

    await setActiveChatMode(ctx.chat.id, targetModeId, userId);
    await setGroupSetting(ctx.chat.id, "chatbot_enabled", true);
    await ctx.reply(`🤖 **Chat Mode set to: ${config.name}!** ✨\nChat mode is now **ON**.\n\n_${config.description}_`, { parse_mode: "Markdown", reply_to_message_id: replyToId });
    return;
  }

  // 3. /chatmode custom <prompt>
  if (subcommand === "custom") {
    const customPrompt = parts.slice(2).join(" ").trim();
    if (!customPrompt) {
      await ctx.reply("❌ Usage: `/chatmode custom <system prompt instructions>`", { parse_mode: "Markdown", reply_to_message_id: replyToId });
      return;
    }

    const hasPermission = isGroup ? await isAdmin(ctx, userId) : true;
    if (!hasPermission) {
      await ctx.reply("❌ Sirf group admins ya owner hi custom prompt set kar sakte hain! 🛡️", { reply_to_message_id: replyToId });
      return;
    }

    await setActiveChatMode(ctx.chat.id, "custom", userId, customPrompt);
    await setGroupSetting(ctx.chat.id, "chatbot_enabled", true);
    await ctx.reply("🤖 **Custom Chat Mode enabled & turned ON!** ✨\nBot ab aapke custom instructions follow karega.", { reply_to_message_id: replyToId });
    return;
  }

  // 4. /chatmode vote <mode_id>
  if (subcommand === "vote") {
    if (!isGroup) {
      await ctx.reply("❌ Voting sirf groups mein kaam karti hai! 🐾", { reply_to_message_id: replyToId });
      return;
    }
    const targetModeId = parts[2]?.toLowerCase();
    if (!targetModeId) {
      await ctx.reply("❌ Usage: `/chatmode vote <mode_id>`\nUse `/chatmode list` to see IDs.", { parse_mode: "Markdown", reply_to_message_id: replyToId });
      return;
    }

    const config = getChatModeConfig(targetModeId);
    if (!config) {
      await ctx.reply(`❌ Mode ID \`${targetModeId}\` nahi mila!`, { parse_mode: "Markdown", reply_to_message_id: replyToId });
      return;
    }

    try {
      const votes = await castChatModeVote(ctx.chat.id, userId, targetModeId);
      await ctx.reply(`🗳️ **Vote registered for ${config.name}!**\n\nCurrent votes: **${votes}/3** required for quorum. ✨`, {
        parse_mode: "Markdown",
        reply_to_message_id: replyToId,
      });

      // Check quorum
      const winningMode = await tallyVotesAndCheckQuorum(ctx.chat.id);
      if (winningMode) {
        await ctx.reply(`🎉 **Quorum reached! Chat mode has been auto-switched to: ${winningMode}!**\n_(Expires in 60 minutes)_ ✨`);
      }
    } catch (err: any) {
      if (err.code === "23505") { // Unique constraint violation
        await ctx.reply("❌ Aap pehle hi is mode ke liye vote de chuke hain!", { reply_to_message_id: replyToId });
      } else {
        await ctx.reply("❌ Vote register karne me error aaya!", { reply_to_message_id: replyToId });
      }
    }
    return;
  }

  // 5. /chatmode revert or /chatmode automatic (Admin/Owner Only)
  if (subcommand === "revert" || subcommand === "automatic") {
    const hasPermission = isGroup ? await isAdmin(ctx, userId) : true;
    if (!hasPermission) {
      await ctx.reply("❌ Sirf group admins ya owner hi chatbot settings revert kar sakte hain! 🛡️", { reply_to_message_id: replyToId });
      return;
    }

    // Set mode back to default preset
    await setActiveChatMode(ctx.chat.id, "default", userId);
    // Turn genre mode ON
    await setGroupSetting(ctx.chat.id, "genre_mode", true);

    await ctx.reply(
      "🔄 **Chatbot settings revert ho gayi hain!**\n" +
      "Ab standard settings active hain aur style genres automatic select honge! ✨",
      { reply_to_message_id: replyToId }
    );
    return;
  }

  // Default / status: /chatmode or /chatmode status
  const activeMode = await getActiveChatMode(ctx.chat.id);
  const settings = await getGroupSettings(ctx.chat.id);
  const voteTallies = isGroup ? await getVoteTally(ctx.chat.id) : {};

  let statusText = isGroup ? `🤖 **Group Chatbot Status**\n` : `🤖 **Chatbot Status**\n`;
  statusText += `━━━━━━━━━━━━━━━━━━━━━\n\n`;
  statusText += `• **Chat Mode (Auto-Reply):** ${settings && settings.chatbot_enabled ? "ON ✅" : "OFF ❌"}\n`;
  if (isGroup) {
    statusText += `• **Genre Mode:** ${settings && settings.genre_mode ? "ON ✅" : "OFF ❌"}\n`;
  }
  statusText += `• **Current Persona Mode:** **${activeMode.name}** (\`${activeMode.id}\`)\n`;
  statusText += `  _${activeMode.description}_\n\n`;

  if (isGroup && Object.keys(voteTallies).length > 0) {
    statusText += `🗳️ **Current Vote Status (3 votes changes mode):**\n`;
    for (const [mid, count] of Object.entries(voteTallies)) {
      const config = getChatModeConfig(mid);
      statusText += `- ${config ? config.name : mid}: **${count} votes**\n`;
    }
    statusText += `\n`;
  }

  statusText += `💡 **Commands:**\n`;
  statusText += `• \`/chatmode on\` — Chat mode chalu karo\n`;
  statusText += `• \`/chatmode off\` — Chat mode band karo (silent)\n`;
  statusText += `• \`/chatmode list\` — Preset options dekho\n`;
  if (isGroup) {
    statusText += `• \`/chatmode vote <id>\` — Mode change karne ka vote do\n`;
    statusText += `• \`/chatmode set <id>\` — Mode change karo (Admin)\n`;
    statusText += `• \`/chatmode custom <prompt>\` — Custom prompt set karo (Admin)\n`;
    statusText += `• \`/chatmode automatic\` — Revert to automatic default setup (Admin)\n`;
  } else {
    statusText += `• \`/chatmode set <id>\` — Persona change karo\n`;
    statusText += `• \`/chatmode custom <prompt>\` — Custom prompt set karo\n`;
  }

  await ctx.reply(statusText, { parse_mode: "Markdown", reply_to_message_id: replyToId });
}

/**
 * Handles /genremode on|off
 */
export async function genremodeHandler(ctx: Context) {
  if (!ctx.from || !ctx.chat) return;

  const lang = await getLangForContext(ctx);
  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
  if (!isGroup) {
    await ctx.reply(lang === "en" ? "❌ This command only works in groups! 🐾" : "❌ Ye command sirf groups mein kaam karta hai! 🐾");
    return;
  }

  const userId = ctx.from.id;
  const replyToId = ctx.message?.message_id;

  const hasPermission = await isAdmin(ctx, userId);
  if (!hasPermission) {
    await ctx.reply(
      lang === "en"
        ? "❌ Only group admins or owner can change genre mode! 🛡️"
        : "❌ Sirf group admins ya owner hi genre mode change kar sakte hain! 🛡️",
      { reply_to_message_id: replyToId }
    );
    return;
  }

  const args = ctx.message?.text?.split(/\s+/);
  const mode = args?.[1]?.toLowerCase();

  if (!mode || !["on", "off"].includes(mode)) {
    const settings = await getGroupSettings(ctx.chat.id);
    const isGenreOn = settings ? !!settings.genre_mode : false;
    await ctx.reply(
      lang === "en"
        ? `🎨 **Genre Mode Status**\n\n` +
          `Current: ${isGenreOn ? "ON ✅" : "OFF ❌"}\n\n` +
          `Usage:\n` +
          `  \`/genremode on\` — Injects diverse stylistic genres into responses\n` +
          `  \`/genremode off\` — Keeps standard persona styles`
        : `🎨 **Genre Mode Status**\n\n` +
          `Current: ${isGenreOn ? "ON ✅" : "OFF ❌"}\n\n` +
          `Usage:\n` +
          `  \`/genremode on\` — Random/weight-based 500-genre styles inject karega\n` +
          `  \`/genremode off\` — Normal standard persona styles keep karega`,
      { parse_mode: "Markdown", reply_to_message_id: replyToId }
    );
    return;
  }

  const enabled = mode === "on";
  await setGroupSetting(ctx.chat.id, "genre_mode", enabled);

  if (enabled) {
    await ctx.reply(
      lang === "en"
        ? "🎨 **Genre Mode ON!** Bot responses will now adopt creative stylistic genres! ✨"
        : "🎨 **Genre Mode ON!** Ab replies random stylistic costumes adopt karenge! ✨",
      { reply_to_message_id: replyToId }
    );
  } else {
    await ctx.reply(
      lang === "en"
        ? "🎨 **Genre Mode OFF!** Responses will run on standard settings."
        : "🎨 **Genre Mode OFF!** Replies ab standard settings pe chalenge.",
      { reply_to_message_id: replyToId }
    );
  }
}

/**
 * Handles /forgetgroup (soft deletes group_memory facts)
 */
export async function forgetgroupHandler(ctx: Context) {
  if (!ctx.from || !ctx.chat) return;

  const lang = await getLangForContext(ctx);
  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
  if (!isGroup) {
    await ctx.reply(lang === "en" ? "❌ This command only works in groups! 🐾" : "❌ Ye command sirf groups mein kaam karta hai! 🐾");
    return;
  }

  const userId = ctx.from.id;
  const replyToId = ctx.message?.message_id;

  if (!isOwner(userId)) {
    await ctx.reply(
      lang === "en"
        ? "❌ Only the bot owner can reset group memory records! 🛡️"
        : "❌ Sirf bot owner hi group memory reset kar sakte hain! 🛡️",
      { reply_to_message_id: replyToId }
    );
    return;
  }

  await clearGroupMemoryDb(ctx.chat.id);
  await ctx.reply(
    lang === "en"
      ? "🧹 **The bot has cleared all learned memories and inside jokes for this group!** ✨"
      : "🧹 **Bot ne is group ki saari learned group memories aur inside jokes ko bhula diya hai!** ✨",
    {
      reply_to_message_id: replyToId,
    }
  );
}

/**
 * Handles /groupmemory — Bot Owner command to view learned Group Memory profile.
 */
export async function groupMemoryHandler(ctx: Context) {
  if (!ctx.from || !ctx.chat) return;

  const lang = await getLangForContext(ctx);
  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
  if (!isGroup) {
    await ctx.reply(lang === "en" ? "❌ This command only works in groups!" : "❌ Ye command sirf groups mein kaam karta hai!");
    return;
  }

  const userId = ctx.from.id;
  const replyToId = ctx.message?.message_id;

  if (!isOwner(userId)) {
    await ctx.reply(
      lang === "en"
        ? "❌ Only the bot owner can view Group Memory! 🛡️"
        : "❌ Sirf bot owner hi Group Memory dekh sakte hain! 🛡️",
      { reply_to_message_id: replyToId }
    );
    return;
  }

  try {
    const memories = await getGroupMemorySummaryForAdmin(ctx.chat.id);

    if (memories.length === 0) {
      await ctx.reply(
        `🧠 **Group Memory Profile**\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `Is group ki koi learned memory nahi hai abhi. 📭\n\n` +
        `💡 _Chatmode continuous background learning se automatically topics, jokes, slang aur context profile banata hai!_`,
        { parse_mode: "Markdown", reply_to_message_id: replyToId }
      );
      return;
    }

    let text = `🧠 **Group Memory Profile** (${memories.length})\n`;
    text += `━━━━━━━━━━━━━━━━━━━━━\n\n`;

    const typeIcons: Record<string, string> = {
      topic: "📌",
      joke: "😄",
      slang: "💬",
      faq: "❓",
      project: "🚀",
      culture: "🎭",
    };

    for (const m of memories) {
      const icon = typeIcons[m.type] || "💾";
      const conf = m.confidence >= 0.8 ? "🟢" : m.confidence >= 0.5 ? "🟡" : "🔴";
      text += `${icon} **[${m.type.toUpperCase()}]** ${m.text} ${conf}\n`;
    }

    text += `\n💡 _Clean memory: \`/forgetgroup\` (Owner only)_`;

    await ctx.reply(text, { parse_mode: "Markdown", reply_to_message_id: replyToId });
  } catch (err) {
    console.error("[GroupMemory] Error:", err);
    await ctx.reply("❌ Group Memory load karne mein error aaya!", { reply_to_message_id: replyToId });
  }
}



