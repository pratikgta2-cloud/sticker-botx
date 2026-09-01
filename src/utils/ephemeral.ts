import { Context } from "grammy";

/**
 * Sends a message in Ephemeral mode to the calling user in group chats (so only they see the instruction/hint),
 * while falling back to standard reply in PM or when the message contains an inline keyboard.
 */
export async function replyEphemeral(
  ctx: Context,
  text: string,
  options: any = {}
) {
  if (!ctx.chat || !ctx.from) return;

  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
  const hasInline = Boolean(
    options?.reply_markup &&
      ((options.reply_markup.inline_keyboard &&
        options.reply_markup.inline_keyboard.length > 0) ||
        (Array.isArray(options.reply_markup) && options.reply_markup.length > 0))
  );

  // If in PM (private chat) or has inline keyboard, send normal reply
  if (!isGroup || hasInline) {
    return await ctx.reply(text, options);
  }

  try {
    return await ctx.api.raw.sendMessage({
      chat_id: ctx.chat.id,
      text: text,
      parse_mode: options.parse_mode,
      ephemeral_message_parameters: {
        receiver_user_id: ctx.from.id,
      },
      ...options,
    });
  } catch (err) {
    // Graceful fallback to normal reply if ephemeral parameter is rejected
    return await ctx.reply(text, options).catch(() => {});
  }
}
