import { Context, InlineKeyboard } from "grammy";
import {
  chatWithWaifu,
  fetchRandomWaifu,
  fetchWaifuReaction,
  REACTION_TITLES,
  WAIFU_NAME,
} from "../services/waifu.js";

/**
 * Main /waifu and /miku command handler
 */
export async function waifuHandler(ctx: Context) {
  const text = ctx.message?.text?.replace(/^\/(?:waifu|miku)(?:@\w+)?\s*/i, "").trim();
  const userId = ctx.from?.id || ctx.chat!.id;
  const userName = ctx.from?.first_name || "Friend";

  // If user provided a message, chat with Waifu Miku!
  if (text) {
    ctx.replyWithChatAction("typing").catch(() => {});
    try {
      const reply = await chatWithWaifu(userId, userName, text);

      const formatted =
        `<blockquote>🌸 <b>${WAIFU_NAME}</b> • <i>Anime Companion</i>\n` +
        `━━━━━━━━━━━━━━━━━━━━\n` +
        `<i>"${reply}"</i> ✨💕</blockquote>`;

      await ctx.reply(formatted, {
        parse_mode: "HTML",
        reply_to_message_id: ctx.message?.message_id,
      });
    } catch (err: any) {
      console.error("[WaifuHandler] Chat error:", err?.message || err);
      await ctx.reply(
        `<blockquote>🌸 <b>${WAIFU_NAME}</b>\n<i>"Aww, something went wrong for a moment! Try telling me again~"</i> 💕</blockquote>`,
        { parse_mode: "HTML" }
      );
    }
    return;
  }

  // If no text, show clean, aesthetic Waifu profile card without spammy buttons
  const waifu = await fetchRandomWaifu();

  const caption =
    `<blockquote>🌸 <b>AI WAIFU STUDIO</b> • <i>${WAIFU_NAME}</i>\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `<i>"Hii~ I'm <b>${WAIFU_NAME}</b>! Talk to me anytime or share adorable anime reactions with friends."</i> 💕\n\n` +
    `💬 <b>Chat:</b> <code>/waifu &lt;message&gt;</code>\n` +
    `🎭 <b>Reactions:</b> <code>/hug</code>, <code>/pat</code>, <code>/kiss</code>, <code>/cuddle</code>, <code>/slap</code>, <code>/bonk</code>...</blockquote>`;

  const kb = new InlineKeyboard().text("🎲 Another Artwork", "waifu:random");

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

  const info = REACTION_TITLES[cmd] || {
    emoji: "✨",
    verb: cmd,
    action: `performs a ${cmd} on`,
  };

  const senderName = ctx.from?.first_name || "Someone";
  const senderId = ctx.from?.id;

  const replyTo = ctx.message?.reply_to_message;
  const targetUser = replyTo?.from;
  const isReply = Boolean(targetUser && targetUser.id !== senderId);

  let caption: string;
  let kb: InlineKeyboard | undefined;

  if (isReply) {
    const targetName = targetUser!.first_name;
    const targetId = targetUser!.id;
    caption =
      `<blockquote>${info.emoji} <b><a href="tg://user?id=${senderId}">${senderName}</a></b> ` +
      `<i>${info.action}</i> ` +
      `<b><a href="tg://user?id=${targetId}">${targetName}</a></b>! 💕</blockquote>`;

    // Only 1 neat button if replied to someone so they can easily react back
    kb = new InlineKeyboard().text(`${info.emoji} React Back`, `waifu:react:${cmd}:${senderId}`);
  } else {
    caption =
      `<blockquote>${info.emoji} <b><a href="tg://user?id=${senderId}">${senderName}</a></b> ` +
      `<i>${info.verb} everyone with warm affection!</i> 💕</blockquote>`;
    // Clean - no buttons when not replying to anyone to avoid chat clutter
    kb = undefined;
  }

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
      console.warn(`[ReactionHandler] Animation send failed for ${cmd}, fallback photo:`, err?.message);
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
 * Handles waifu: callbacks cleanly
 */
export async function waifuCallbackHandler(ctx: Context) {
  const data = ctx.callbackQuery?.data;
  if (!data) return;

  const parts = data.split(":");
  const action = parts[1];

  if (action === "random") {
    await ctx.answerCallbackQuery({ text: "🎲 Fetching artwork..." });
    const waifu = await fetchRandomWaifu();
    if (waifu?.url) {
      const caption =
        `<blockquote>✨ <b>Random Waifu Art</b> 🌸\n` +
        `<i>Artist: <b>${waifu.artist || "Anime Artist"}</b></i></blockquote>`;
      const kb = new InlineKeyboard().text("🎲 Another Artwork", "waifu:random");
      await ctx.replyWithPhoto(waifu.url, {
        caption,
        parse_mode: "HTML",
        reply_markup: kb,
      });
    }
    return;
  }

  if (action === "react") {
    const category = parts[2] || "hug";
    const targetId = parts[3] ? parseInt(parts[3], 10) : undefined;
    const info = REACTION_TITLES[category] || {
      emoji: "✨",
      verb: category,
      action: `performs a ${category} on`,
    };

    const senderName = ctx.from?.first_name || "Someone";
    const senderId = ctx.from?.id;

    await ctx.answerCallbackQuery({ text: `${info.emoji} ${category.toUpperCase()}!` });

    let caption: string;
    let kb: InlineKeyboard | undefined;

    if (targetId && targetId !== senderId) {
      caption =
        `<blockquote>${info.emoji} <b><a href="tg://user?id=${senderId}">${senderName}</a></b> ` +
        `<i>${info.action}</i> ` +
        `<b><a href="tg://user?id=${targetId}">friend</a></b>! 💕</blockquote>`;
      kb = new InlineKeyboard().text(`${info.emoji} React Back`, `waifu:react:${category}:${senderId}`);
    } else {
      caption =
        `<blockquote>${info.emoji} <b><a href="tg://user?id=${senderId}">${senderName}</a></b> ` +
        `<i>${info.verb} everyone with warm affection!</i> 💕</blockquote>`;
    }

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
