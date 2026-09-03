import { Context, InlineKeyboard } from "grammy";
import {
  chatWithWaifu,
  fetchRandomWaifu,
  fetchWaifuReaction,
  REACTION_TITLES,
  ReactionCategory,
  WAIFU_NAME,
} from "../services/waifu.js";

function makeWaifuMenuKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("🤗 Hug", "waifu:react:hug")
    .text("💆 Pat", "waifu:react:pat")
    .text("💋 Kiss", "waifu:react:kiss")
    .row()
    .text("👋 Wave", "waifu:react:wave")
    .text("🥰 Cuddle", "waifu:react:cuddle")
    .text("😊 Smile", "waifu:react:smile")
    .row()
    .text("😉 Wink", "waifu:react:wink")
    .text("✋ Highfive", "waifu:react:highfive")
    .text("💃 Dance", "waifu:react:dance")
    .row()
    .text("👋 Slap", "waifu:react:slap")
    .text("🔨 Bonk", "waifu:react:bonk")
    .text("🎲 Random", "waifu:random")
    .row()
    .text("💬 Chat with Miku", "waifu:chat_prompt");
}

/**
 * Main /waifu and /miku command handler
 */
export async function waifuHandler(ctx: Context) {
  const text = ctx.message?.text?.replace(/^\/(?:waifu|miku)(?:@\w+)?\s*/i, "").trim();
  const userId = ctx.from?.id || ctx.chat!.id;
  const userName = ctx.from?.first_name || "Friend";

  // If user provided a message, chat with Waifu Miku!
  if (text) {
    const typing = ctx.replyWithChatAction("typing").catch(() => {});
    try {
      const reply = await chatWithWaifu(userId, userName, text);
      const kb = new InlineKeyboard()
        .text("🤗 Hug Miku", "waifu:react:hug")
        .text("💆 Pat Miku", "waifu:react:pat")
        .row()
        .text("🌸 Waifu Menu", "waifu:menu");

      await ctx.reply(reply, {
        reply_to_message_id: ctx.message?.message_id,
        reply_markup: kb,
      });
    } catch (err: any) {
      console.error("[WaifuHandler] Chat error:", err?.message || err);
      await ctx.reply("Aww, network issue ho gaya! Dobara bolo na~ 💕");
    }
    return;
  }

  // If no text, show Waifu Profile & Interactive Reaction Menu
  const waifu = await fetchRandomWaifu();
  const caption =
    `🌸 <b>AI WAIFU STUDIO — ${WAIFU_NAME}</b> 💕\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
    `Hii~ I'm <b>${WAIFU_NAME}</b>, aapki cute anime companion! ✨\n` +
    `Mujhse chat karein ya friends ke saath anime reactions use karein.\n\n` +
    `💬 <b>Chat with me:</b> <code>/waifu &lt;message&gt;</code>\n` +
    `🎭 <b>Direct Reactions:</b> <code>/hug</code>, <code>/pat</code>, <code>/kiss</code>, <code>/slap</code>, <code>/bonk</code>...`;

  const kb = makeWaifuMenuKeyboard();

  if (waifu?.url) {
    try {
      await ctx.replyWithPhoto(waifu.url, {
        caption,
        parse_mode: "HTML",
        reply_markup: kb,
      });
      return;
    } catch {}
  }

  await ctx.reply(caption, {
    parse_mode: "HTML",
    reply_markup: kb,
  });
}

/**
 * Handles individual reaction commands (/hug, /pat, /kiss, /slap, etc.)
 */
export async function reactionHandler(ctx: Context, categoryOverride?: string) {
  const cmd =
    categoryOverride ||
    ctx.message?.text?.split(/\s+/)[0]?.replace(/^\//, "").split("@")[0]?.toLowerCase() ||
    "hug";

  const info = REACTION_TITLES[cmd] || { emoji: "✨", verb: cmd, verbHi: `ko ${cmd} kiya` };
  const senderName = ctx.from?.first_name || "Someone";
  const senderId = ctx.from?.id;

  const replyTo = ctx.message?.reply_to_message;
  const targetUser = replyTo?.from;
  const isReply = Boolean(targetUser && targetUser.id !== senderId);

  let caption: string;
  const kb = new InlineKeyboard();

  if (isReply) {
    const targetName = targetUser!.first_name;
    const targetId = targetUser!.id;
    caption = `${info.emoji} <a href="tg://user?id=${senderId}"><b>${senderName}</b></a> ne <a href="tg://user?id=${targetId}"><b>${targetName}</b></a> ${info.verbHi}! 💕`;
    kb.text(`${info.emoji} React Back`, `waifu:react:${cmd}:${senderId}`);
  } else {
    caption = `${info.emoji} <b>${senderName}</b> ${info.verb} you! 💕`;
    kb.text(`${info.emoji} Another ${cmd}`, `waifu:react:${cmd}`);
  }
  kb.text("🌸 Waifu Menu", "waifu:menu");

  const reaction = await fetchWaifuReaction(cmd);

  if (reaction?.url) {
    try {
      await ctx.replyWithAnimation(reaction.url, {
        caption,
        parse_mode: "HTML",
        reply_markup: kb,
        reply_to_message_id: ctx.message?.message_id,
      });
      return;
    } catch (err: any) {
      console.warn(`[ReactionHandler] Animation send failed for ${cmd}, trying photo:`, err?.message);
      try {
        await ctx.replyWithPhoto(reaction.url, {
          caption,
          parse_mode: "HTML",
          reply_markup: kb,
          reply_to_message_id: ctx.message?.message_id,
        });
        return;
      } catch {}
    }
  }

  await ctx.reply(caption, {
    parse_mode: "HTML",
    reply_markup: kb,
    reply_to_message_id: ctx.message?.message_id,
  });
}

/**
 * Handles waifu: inline button callbacks
 */
export async function waifuCallbackHandler(ctx: Context) {
  const data = ctx.callbackQuery?.data;
  if (!data) return;

  const parts = data.split(":");
  const action = parts[1];

  if (action === "menu") {
    await ctx.answerCallbackQuery().catch(() => {});
    const caption =
      `🌸 <b>AI WAIFU STUDIO — ${WAIFU_NAME}</b> 💕\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `Reaction choose karein ya chat karein:`;
    await ctx.editMessageReplyMarkup({
      reply_markup: makeWaifuMenuKeyboard(),
    }).catch(() => {});
    return;
  }

  if (action === "chat_prompt") {
    await ctx.answerCallbackQuery({
      text: "💬 Chat karne ke liye /waifu <message> likhein! Jaise: /waifu Kaise ho?",
      show_alert: true,
    });
    return;
  }

  if (action === "random") {
    await ctx.answerCallbackQuery({ text: "🎲 Fetching new waifu..." });
    const waifu = await fetchRandomWaifu();
    if (waifu?.url) {
      await ctx.replyWithPhoto(waifu.url, {
        caption: `✨ <b>Random Waifu Art</b> 🌸\n<i>Artist: ${waifu.artist || "Anime Artist"}</i>`,
        parse_mode: "HTML",
        reply_markup: makeWaifuMenuKeyboard(),
      });
    }
    return;
  }

  if (action === "react") {
    const category = parts[2] || "hug";
    const targetId = parts[3] ? parseInt(parts[3], 10) : undefined;
    const info = REACTION_TITLES[category] || { emoji: "✨", verb: category, verbHi: `ko ${category} kiya` };
    const senderName = ctx.from?.first_name || "Someone";
    const senderId = ctx.from?.id;

    await ctx.answerCallbackQuery({ text: `${info.emoji} ${category.toUpperCase()}!` });

    let caption: string;
    const kb = new InlineKeyboard();

    if (targetId && targetId !== senderId) {
      caption = `${info.emoji} <a href="tg://user?id=${senderId}"><b>${senderName}</b></a> ne <a href="tg://user?id=${targetId}">friend</a> ${info.verbHi}! 💕`;
      kb.text(`${info.emoji} React Back`, `waifu:react:${category}:${senderId}`);
    } else {
      caption = `${info.emoji} <b>${senderName}</b> ${info.verb} everyone! 💕`;
      kb.text(`${info.emoji} Another ${category}`, `waifu:react:${category}`);
    }
    kb.text("🌸 Waifu Menu", "waifu:menu");

    const reaction = await fetchWaifuReaction(category);
    if (reaction?.url) {
      try {
        await ctx.replyWithAnimation(reaction.url, {
          caption,
          parse_mode: "HTML",
          reply_markup: kb,
        });
        return;
      } catch {
        try {
          await ctx.replyWithPhoto(reaction.url, {
            caption,
            parse_mode: "HTML",
            reply_markup: kb,
          });
          return;
        } catch {}
      }
    }

    await ctx.reply(caption, { parse_mode: "HTML", reply_markup: kb });
  }
}
