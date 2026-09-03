import { Context, InlineKeyboard } from "grammy";
import {
  fetchRandomWaifuArtwork,
  fetchWaifuReaction,
  REACTION_CATEGORIES,
  REACTION_TITLES,
  ReactionCategory,
} from "../services/waifu.js";
import { replyEphemeral } from "../utils/ephemeral.js";

/**
 * Builds the stylish Anime Reaction Directory
 */
function buildWaifuDirectoryText(): string {
  return (
    `<blockquote>🌸 <b>ANIME REACTION DIRECTORY</b> • <i>Waifu Studio</i>\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `Total <b>30 Anime Reaction Commands</b> available!\n` +
    `Reply to any user or use directly in chats:\n\n` +
    `💖 <b>Affection:</b>\n` +
    `• <code>/hug</code> • <code>/pat</code> • <code>/kiss</code> • <code>/cuddle</code> • <code>/handhold</code> • <code>/feed</code>\n\n` +
    `🌸 <b>Playful:</b>\n` +
    `• <code>/tickle</code> • <code>/poke</code> • <code>/bite</code> • <code>/wink</code> • <code>/smug</code> • <code>/pout</code>\n\n` +
    `✨ <b>Social & Fun:</b>\n` +
    `• <code>/smile</code> • <code>/wave</code> • <code>/dance</code> • <code>/laugh</code> • <code>/highfive</code> • <code>/cheers</code>\n\n` +
    `💥 <b>Action & Drama:</b>\n` +
    `• <code>/slap</code> • <code>/bonk</code> • <code>/punch</code> • <code>/yeet</code> • <code>/stare</code> • <code>/run</code>\n\n` +
    `🎭 <b>Emotions & Vibe:</b>\n` +
    `• <code>/blush</code> • <code>/cry</code> • <code>/sleep</code> • <code>/think</code> • <code>/shrug</code> • <code>/nom</code>\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `<i>Multi-source anime GIFs from OtakuGIFs, PurrBot & Nekos!</i></blockquote>`
  );
}

/**
 * Main /waifu command handler: displays full directory strictly in Ephemeral Mode in groups
 */
export async function waifuHandler(ctx: Context) {
  const isGroup = ctx.chat?.type === "group" || ctx.chat?.type === "supergroup";
  const caption = buildWaifuDirectoryText();

  // In groups: Send directory strictly in Ephemeral Mode so ONLY the user who typed /waifu sees it!
  if (isGroup) {
    await replyEphemeral(ctx, caption, { parse_mode: "HTML" });
    return;
  }

  // In private DMs: Show with random waifu artwork and search buttons
  const waifu = await fetchRandomWaifuArtwork();
  const kb = new InlineKeyboard()
    .switchInlineCurrent("🔎 Search Reactions", "waifu ")
    .text("🎲 Random Waifu Art", "waifu:random_art");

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
 * Handles all 30 anime reaction commands (/hug, /pat, /slap, /bonk, /feed, etc.)
 */
export async function reactionHandler(ctx: Context, categoryOverride?: string) {
  const cmd = (
    categoryOverride ||
    ctx.message?.text?.split(/\s+/)[0]?.replace(/^\//, "").split("@")[0]?.toLowerCase() ||
    "hug"
  ) as ReactionCategory;

  const info = REACTION_TITLES[cmd] || {
    emoji: "✨",
    verb: cmd,
    action: `performs a ${cmd} on`,
    category: "Social",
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

    // Clean: only 1 subtle button for the replied user to react back
    kb = new InlineKeyboard().text(`${info.emoji} React Back`, `waifu:react:${cmd}:${senderId}`);
  } else {
    caption =
      `<blockquote>${info.emoji} <b><a href="tg://user?id=${senderId}">${senderName}</a></b> ` +
      `<i>${info.verb} everyone with radiant anime energy!</i> 💕</blockquote>`;
    // Zero buttons when not replying to keep chat clean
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
 * Handles waifu: callbacks cleanly
 */
export async function waifuCallbackHandler(ctx: Context) {
  const data = ctx.callbackQuery?.data;
  if (!data) return;

  const parts = data.split(":");
  const action = parts[1];

  if (action === "random_art") {
    await ctx.answerCallbackQuery({ text: "🎲 Fetching new artwork..." });
    const waifu = await fetchRandomWaifuArtwork();
    if (waifu?.url) {
      const caption =
        `<blockquote>🌸 <b>Random Waifu Art</b>\n` +
        `━━━━━━━━━━━━━━━━━━━━\n` +
        `<i>Artist: <b>${waifu.artist || "Anime Artist"}</b></i> • <i>Source: ${waifu.source || "Web"}</i></blockquote>`;

      const kb = new InlineKeyboard()
        .switchInlineCurrent("🔎 Search Reactions", "waifu ")
        .text("🎲 Another Artwork", "waifu:random_art");

      await ctx.replyWithPhoto(waifu.url, {
        caption,
        parse_mode: "HTML",
        reply_markup: kb,
      });
    }
    return;
  }

  if (action === "react") {
    const category = (parts[2] || "hug") as ReactionCategory;
    const targetId = parts[3] ? parseInt(parts[3], 10) : undefined;
    const info = REACTION_TITLES[category] || {
      emoji: "✨",
      verb: category,
      action: `performs a ${category} on`,
      category: "Social",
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
        `<i>${info.verb} everyone with radiant anime energy!</i> 💕</blockquote>`;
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
