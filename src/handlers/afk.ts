import { Context } from "grammy";
import { setAfk, removeAfk, getAfk, getAllAfk, getUser } from "../db/index.js";
import { getLangForContext } from "../utils/i18n.js";

export async function afkHandler(ctx: Context) {
  const text = ctx.message?.text?.trim();
  if (!text || !ctx.from || !ctx.chat) return;

  const lang = await getLangForContext(ctx);
  const reason = text.split(/\s+/).slice(1).join(" ") || (lang === "en" ? "No reason" : "No reason");
  const now = new Date();

  await setAfk(ctx.from.id, ctx.chat.id, reason);

  const name = ctx.from.first_name || "User";
  const line = "━".repeat(15);
  const title = lang === "en" ? `🚶 *${name}* is now AFK!` : `🚶 *${name}* AFK ho gaya!`;

  await ctx.reply(
    `${title}\n${line}\n📝 Reason: ${reason}\n⏱️ Since: ${formatTime(now)}`,
    { parse_mode: "Markdown" }
  );
}

function formatTime(date: Date): string {
  const ist = new Date(date.getTime() + (5.5 * 60 * 60 * 1000));
  const h = ist.getUTCHours().toString().padStart(2, "0");
  const m = ist.getUTCMinutes().toString().padStart(2, "0");
  return `${h}:${m} IST`;
}

export async function handleAfkReturn(ctx: Context) {
  if (!ctx.from || !ctx.chat) return;
  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
  if (!isGroup) return;
  if (!ctx.message?.text && !ctx.message?.sticker && !ctx.message?.photo && !ctx.message?.video) return;

  const existing = await getAfk(ctx.from.id, ctx.chat.id);
  if (!existing) return;

  await removeAfk(ctx.from.id, ctx.chat.id);

  const lang = await getLangForContext(ctx);
  const name = ctx.from.first_name || "User";
  const duration = formatDuration(existing.set_at);
  const line = "━".repeat(15);
  const title = lang === "en" ? `👋 *${name}* is back from AFK!` : `👋 *${name}* AFK se wapas aa gaya!`;

  await ctx.reply(
    `${title}\n${line}\n⏱️ Duration: ${duration}\n📝 Reason: ${existing.reason}`,
    { parse_mode: "Markdown" }
  );
}

export async function handleAfkMention(ctx: Context) {
  if (!ctx.message || !ctx.chat || !ctx.from) return;

  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
  if (!isGroup) return;

  const text = ctx.message.text || ctx.message.caption || "";
  const replyTo = ctx.message.reply_to_message;

  const allAfk = await getAllAfk();
  if (allAfk.length === 0) return;

  let mentionedAfkUser: typeof allAfk[0] | undefined;

  for (const afk of allAfk) {
    if (Number(afk.telegram_id) === ctx.from.id) continue;

    if (replyTo && Number(replyTo.from?.id) === Number(afk.telegram_id)) {
      mentionedAfkUser = afk;
      break;
    }

    const mentionMatch = text.match(/@(\w+)/gi);
    if (mentionMatch) {
      const name = (afk as any).username || "";
      for (const mention of mentionMatch) {
        if (name.toLowerCase() === mention.replace("@", "").toLowerCase()) {
          mentionedAfkUser = afk;
          break;
        }
      }
    }
    if (mentionedAfkUser) break;
  }

  if (!mentionedAfkUser) return;

  const lang = await getLangForContext(ctx);
  const userInfo = await getUser(Number(mentionedAfkUser.telegram_id));
  const displayName = userInfo?.first_name || `User ${mentionedAfkUser.telegram_id}`;
  const duration = formatDuration(mentionedAfkUser.set_at);

  const line = "━".repeat(15);
  const title = lang === "en" ? `⏳ *${displayName}* is currently AFK!` : `⏳ *${displayName}* AFK hai!`;

  await ctx.reply(
    `${title}\n${line}\n⏱️ Duration: ${duration}\n📝 Reason: ${mentionedAfkUser.reason}`,
    { parse_mode: "Markdown" }
  );
}

function formatDuration(date: Date): string {
  const diff = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  const remainMins = mins % 60;
  if (hours < 24) return `${hours}h ${remainMins}m`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`;
}
