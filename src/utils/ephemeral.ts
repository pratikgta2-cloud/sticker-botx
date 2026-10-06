import { Context } from "grammy";

/**
 * Sends a message in Telegram Ephemeral mode in group chats so that ONLY the calling user
 * sees the instruction/hint, completely eliminating chat spam.
 * In private PM chats or unsupported chats, seamlessly falls back to standard reply.
 */
export async function replyEphemeral(
  ctx: Context,
  text: string,
  options: any = {}
) {
  if (!ctx.chat || !ctx.from) return;

  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";

  // In private chat (DM), only the calling user is present, so standard reply
  if (!isGroup) {
    return await ctx.reply(text, options);
  }

  // In groups / supergroups: Send strictly in Ephemeral Mode so ONLY the sender sees it!
  try {
    return await (ctx.api.raw.sendMessage as any)({
      chat_id: ctx.chat.id,
      text: text,
      parse_mode: options.parse_mode || "HTML",
      ephemeral_message_parameters: {
        receiver_user_id: ctx.from.id,
      },
      disable_web_page_preview: options.disable_web_page_preview ?? true,
      reply_markup: options.reply_markup,
      reply_parameters: options.reply_to_message_id ? { message_id: options.reply_to_message_id } : undefined,
    });
  } catch (err) {
    // Graceful fallback to normal reply if ephemeral parameter is rejected by Telegram
    return await ctx.reply(text, options).catch(() => {});
  }
}
