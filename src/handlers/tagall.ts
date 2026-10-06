import { Context, InlineKeyboard } from "grammy";
import { getTaggedMembers, optOutUserFromTag, optInUserToTag, isTagAllDisabled, setTagAllDisabled, toggleTagAllDisabled } from "../db/index.js";
import { callAIRace, PROVIDERS } from "../services/ai-client.js";
import { isUnregBlocked, isOwner } from "../config.js";
import { getLangForContext } from "../utils/i18n.js";

const aiProviders = [
  PROVIDERS.groq("llama-3.3-70b-versatile"),
  PROVIDERS.groq("llama3-8b-8192"),
  PROVIDERS.mistral("open-mistral-nemo"),
  PROVIDERS.cloudflare("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
  PROVIDERS.openrouter("nvidia/nemotron-3-super-120b-a12b:free"),
  PROVIDERS.pollinations("openai"),
];


/** Inline keyboard for instant Opt Out / Opt In */
export function tagOptKeyboard() {
  return new InlineKeyboard()
    .text("🔕 Opt Out (/unreg)", "tag_opt:out")
    .text("🔔 Opt In (/reg)", "tag_opt:in");
}

const BULLET_EMOJIS = ["👤", "✨", "🔥", "💫", "⚡", "🌟", "🎯", "🍀", "💎", "🎨"];

/** `/all`, `/everyone`, `/tagall` — 5-member batch tag all engine with premium formatting */
export async function tagAllHandler(ctx: Context) {
  if (!ctx.from || !ctx.chat) return;

  const lang = await getLangForContext(ctx);
  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
  if (!isGroup) {
    await ctx.reply(lang === "en" ? "This command only works in groups!" : "Ye command sirf group me kaam karta hai!");
    return;
  }

  // Only admins can use this (owner bypass)
  if (!isOwner(ctx.from.id)) {
    try {
      const member = await ctx.api.getChatMember(ctx.chat.id, ctx.from.id);
      if (!["creator", "administrator"].includes(member.status)) {
        await ctx.reply(
          lang === "en" ? "Only admins can use @everyone! 🛡️" : "Sirf admin hi @everyone use kar sakte hain! 🛡️"
        );
        return;
      }
    } catch {
      await ctx.reply("Permission check failed.");
      return;
    }
  }

  // Check if /all is disabled in this group via /qall
  const tagDisabled = await isTagAllDisabled(ctx.chat.id);
  if (tagDisabled) {
    await ctx.reply(
      lang === "en"
        ? "🔕 <b>Tag-All is disabled in this group!</b>\n━━━━━━━━━━━━━━━━━━━━━\nAn admin has muted <code>/all</code> mentions using <code>/qall</code>.\n\n<i>To re-enable, an admin can type <code>/qall on</code> or <code>/qall</code>.</i>"
        : "🔕 <b>Tag-All iss group me band hai!</b>\n━━━━━━━━━━━━━━━━━━━━━\nAdmin ne <code>/qall</code> se iss group me <code>/all</code> band kiya hua hai.\n\n<i>Chalu karne ke liye admin <code>/qall on</code> ya <code>/qall</code> type karein.</i>",
      { parse_mode: "HTML" }
    );
    return;
  }

  // Fetch all members EXCEPT opted-out users (/unreg) + also fetch Telegram chat administrators
  const [rawMembers, chatAdmins] = await Promise.all([
    getTaggedMembers(ctx.chat.id),
    ctx.api.getChatAdministrators(ctx.chat.id).catch(() => []),
  ]);
  const botId = ctx.me?.id;

  const memberMap = new Map<number, { userId: number; name: string; username?: string }>();

  // 1. Add DB members
  for (const m of rawMembers) {
    if (m.userId && m.userId > 0 && m.userId !== botId && m.userId !== 777000 && m.userId !== 1087968824) {
      if (!memberMap.has(m.userId)) {
        memberMap.set(m.userId, m);
      }
    }
  }

  // 2. Add Telegram Chat Administrators (if not opted out and not bot)
  for (const admin of chatAdmins) {
    const u = admin.user;
    if (u && !u.is_bot && u.id > 0 && u.id !== botId && u.id !== 777000 && u.id !== 1087968824) {
      if (!memberMap.has(u.id)) {
        memberMap.set(u.id, {
          userId: u.id,
          name: u.first_name || u.username || "Admin",
          username: u.username || undefined,
        });
      }
    }
  }

  // 3. Add replied user if any
  if (ctx.message?.reply_to_message?.from) {
    const replyUser = ctx.message.reply_to_message.from;
    if (!replyUser.is_bot && replyUser.id > 0 && replyUser.id !== botId) {
      if (!memberMap.has(replyUser.id)) {
        memberMap.set(replyUser.id, {
          userId: replyUser.id,
          name: replyUser.first_name || replyUser.username || "User",
          username: replyUser.username || undefined,
        });
      }
    }
  }

  let members = Array.from(memberMap.values());
  if (members.length === 0) {
    members = [
      {
        userId: ctx.from.id,
        name: ctx.from.first_name || ctx.from.username || "Admin",
        username: ctx.from.username || undefined,
      },
    ];
  }

  // Get optional message after command
  const args = ctx.message?.text?.split(/\s+/);
  let userMessage = args?.slice(1)?.join(" ") || "";

  // If user gave a message, make it fun with AI
  if (userMessage) {
    try {
      const systemContent = lang === "en"
        ? "You are a fun Telegram group assistant. Rewrite the given message in a fun, lively English tone with emojis and engaging style (no Hindi words). 1-2 lines max. Don't add extra context, just rewrite what's given."
        : "You are a fun Telegram group assistant. Rewrite the given message in a fun, engaging, Hinglish tone. Keep the core meaning but make it more lively with emojis and casual language. 1-2 lines max. Don't add extra context, just rewrite what's given.";

      const messages = [
        {
          role: "system",
          content: systemContent,
        },
        {
          role: "user",
          content: `Rewrite this message in a fun engaging tone: "${userMessage}"`,
        },
      ];
      userMessage = await callAIRace(
        aiProviders,
        messages,
        {
          temperature: 0.8,
          maxTokens: 150,
        },
        "TagAll"
      );
    } catch {
      // Fallback to original user message if AI fails
    }
  }

  const replyToId = ctx.message?.reply_to_message?.message_id;
  const replyParams = replyToId ? { reply_to_message_id: replyToId } : {};
  const adminName = escapeHTML(ctx.from.first_name || "Admin");

  // 1. Send Main Header Announcement Card
  const headerText =
    `📢 <b>ATTENTION EVERYONE!</b>\n` +
    `<i>Call by ${adminName}</i>\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    (userMessage ? `💬 <b>${escapeHTML(userMessage)}</b>\n\n` : "") +
    `👥 <b>Active Tagged Members:</b> ${members.length}\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n` +
    `<i>💡 Don't want tags? Reply <b>/unreg</b> to opt out | <b>/reg</b> to join back</i>`;

  await ctx.reply(headerText, {
    parse_mode: "HTML",
    reply_markup: tagOptKeyboard(),
    ...replyParams,
  });

  // 2. Batch members in 5s with clean, structured list formatting
  const BATCH_SIZE = 5;

  for (let i = 0; i < members.length; i += BATCH_SIZE) {
    const batch = members.slice(i, i + BATCH_SIZE);

    const batchLines = batch.map((m) => {
      const emoji = BULLET_EMOJIS[Math.floor(Math.random() * BULLET_EMOJIS.length)];
      return `<a href="tg://user?id=${m.userId}">${emoji}</a>`;
    });

    let batchMsgText = batchLines.join(" ");
    let prefix = `🗣️ <b>${adminName}</b>`;
    if (userMessage) {
      prefix += `: <i>${escapeHTML(userMessage)}</i>`;
    }
    const batchMsg = `${prefix}\n${batchMsgText}`;

    // Send real message so Telegram fires mention notifications to all tagged users in batch
    await ctx.reply(batchMsg, {
      parse_mode: "HTML",
      ...replyParams,
    }).catch((err) => {
      console.error("[TagAll] Batch send error:", err?.message || err);
    });

    // 350ms delay between batches for smooth Telegram notifications & avoiding rate-limits
    if (i + BATCH_SIZE < members.length) {
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
  }
}

/** `/unreg` — Opt out of tag-all notifications */
export async function unregHandler(ctx: Context) {
  if (!ctx.from || !ctx.chat) return;

  const lang = await getLangForContext(ctx);
  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
  if (!isGroup) {
    await ctx.reply(lang === "en" ? "This command only works in groups!" : "Ye command group mein kaam karta hai!");
    return;
  }

  const userId = ctx.from.id;
  const chatId = ctx.chat.id;
  const userName = ctx.from.first_name || "User";

  if (isUnregBlocked(userId)) {
    await ctx.reply(
      lang === "en"
        ? `🔒 <b>Opt-out Disabled!</b>\n━━━━━━━━━━━━━━━━━━━━━\n\nHey ${escapeHTML(userName)}, you are not permitted to use <code>/unreg</code>. You will remain permanently registered for group tags (<code>/all</code>). 🔔`
        : `🔒 <b>Opt-out Disabled!</b>\n━━━━━━━━━━━━━━━━━━━━━\n\nHey ${escapeHTML(userName)}, aapko <code>/unreg</code> karne ki permission nahi hai. Aap group tags (<code>/all</code>) ke liye permanently registered rahenge. 🔔`,
      { parse_mode: "HTML" }
    );
    return;
  }

  await optOutUserFromTag(chatId, userId);

  await ctx.reply(
    lang === "en"
      ? `🔕 <b>Opted Out from Group Tags!</b>\n━━━━━━━━━━━━━━━━━━━━━\n\nHey ${escapeHTML(userName)}, you have been unsubscribed from <code>@everyone</code> / <code>/all</code> tags in this group.\nNext time an admin runs <b>/all</b>, the bot will not tag you. 🚫\n\n<i>Type \`/reg\` anytime to subscribe back!</i>`
      : `🔕 <b>Opted Out from Group Tags!</b>\n━━━━━━━━━━━━━━━━━━━━━\n\nHey ${escapeHTML(userName)}, aap iss group ke <code>@everyone</code> / <code>/all</code> tags se remove ho gaye ho.\nNext time se jab admin <b>/all</b> run karega, bot aapko call nahi karega. 🚫\n\n<i>Dobara join karne ke liye \`/reg\` type karo!</i>`,
    {
      parse_mode: "HTML",
      reply_markup: new InlineKeyboard().text("🔔 Re-Subscribe (/reg)", "tag_opt:in"),
    }
  );
}

/** `/reg` — Opt back into tag-all notifications */
export async function regHandler(ctx: Context) {
  if (!ctx.from || !ctx.chat) return;

  const lang = await getLangForContext(ctx);
  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
  if (!isGroup) {
    await ctx.reply(lang === "en" ? "This command only works in groups!" : "Ye command group mein kaam karta hai!");
    return;
  }

  const userId = ctx.from.id;
  const chatId = ctx.chat.id;
  const userName = ctx.from.first_name || "User";

  await optInUserToTag(chatId, userId);

  await ctx.reply(
    lang === "en"
      ? `🔔 <b>Opted IN to Group Tags!</b>\n━━━━━━━━━━━━━━━━━━━━━\n\nHey ${escapeHTML(userName)}, you are now re-subscribed to group tags! ✅\nNext time an admin calls <b>/all</b>, you will receive a mention.`
      : `🔔 <b>Opted IN to Group Tags!</b>\n━━━━━━━━━━━━━━━━━━━━━\n\nHey ${escapeHTML(userName)}, aap dobara group tags ke liye subscribe ho gaye ho! ✅\nNext time admin ke <b>/all</b> call par aapko mention milega.`,
    {
      parse_mode: "HTML",
      reply_markup: new InlineKeyboard().text("🔕 Opt Out (/unreg)", "tag_opt:out"),
    }
  );
}

/** Inline Callback Query router for tag opt out/in */
export async function tagOptCallbackHandler(ctx: Context) {
  if (!ctx.callbackQuery?.data || !ctx.from || !ctx.chat) return;

  const lang = await getLangForContext(ctx);
  const action = ctx.callbackQuery.data;
  const userId = ctx.from.id;
  const chatId = ctx.chat.id;

  if (action === "tag_opt:out") {
    if (isUnregBlocked(userId)) {
      await ctx.answerCallbackQuery({
        text:
          lang === "en"
            ? "❌ You cannot opt-out (/unreg)! You remain permanently registered for tags. 🔔"
            : "❌ Aap opt-out (/unreg) nahi kar sakte! Aap tags ke liye permanently registered rahenge. 🔔",
        show_alert: true,
      }).catch(() => {});
      return;
    }
    await optOutUserFromTag(chatId, userId);
    await ctx.answerCallbackQuery({
      text: "🔕 You opted OUT! Next time /all won't tag you.",
      show_alert: true,
    }).catch(() => {});
  } else if (action === "tag_opt:in") {
    await optInUserToTag(chatId, userId);
    await ctx.answerCallbackQuery({
      text: "🔔 You opted IN! You will receive group tags again.",
      show_alert: true,
    }).catch(() => {});
  }
}

/**
 * `/qall`, `/quietall`, `/muteall` — Disable or Enable `/all` and tag-all mentions for this group
 */
export async function qallHandler(ctx: Context) {
  if (!ctx.from || !ctx.chat) return;

  const lang = await getLangForContext(ctx);
  const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
  if (!isGroup) {
    await ctx.reply(
      lang === "en" ? "❌ This command only works in groups!" : "❌ Ye command sirf group me kaam karta hai!"
    );
    return;
  }

  // Only admins or bot owner can use this
  if (!isOwner(ctx.from.id)) {
    try {
      const member = await ctx.api.getChatMember(ctx.chat.id, ctx.from.id);
      if (!["creator", "administrator"].includes(member.status)) {
        await ctx.reply(
          lang === "en"
            ? "🛡️ <b>Admin Only!</b> Only group admins can toggle <code>/all</code> mentions."
            : "🛡️ <b>Sirf Admin!</b> Group admins hi <code>/all</code> mentions ko on/off kar sakte hain.",
          { parse_mode: "HTML" }
        );
        return;
      }
    } catch {
      await ctx.reply("Permission check failed.");
      return;
    }
  }

  const args = ctx.message?.text?.trim().split(/\s+/).slice(1) || [];
  const actionArg = args[0]?.toLowerCase();

  let disabled: boolean;
  if (["off", "disable", "mute", "quiet", "stop", "close", "band"].includes(actionArg)) {
    await setTagAllDisabled(ctx.chat.id, true, ctx.from.id);
    disabled = true;
  } else if (["on", "enable", "unmute", "active", "start", "open", "chalu"].includes(actionArg)) {
    await setTagAllDisabled(ctx.chat.id, false, ctx.from.id);
    disabled = false;
  } else {
    // Toggle
    disabled = await toggleTagAllDisabled(ctx.chat.id, ctx.from.id);
  }

  if (disabled) {
    await ctx.reply(
      lang === "en"
        ? "🔕 <b>Tag-All (/all) is now DISABLED in this group!</b>\n━━━━━━━━━━━━━━━━━━━━━\n\nNobody can use <code>/all</code>, <code>/everyone</code>, or <code>/tagall</code> mentions in this chat now.\n\n<i>To enable it back, type <code>/qall on</code> or <code>/qall</code>.</i>"
        : "🔕 <b>Tag-All (/all) iss group me BAND kar diya gaya!</b>\n━━━━━━━━━━━━━━━━━━━━━\n\nAb iss group me koi bhi <code>/all</code>, <code>/everyone</code> ya <code>/tagall</code> se sabhi ko tag nahi kar payega.\n\n<i>Dobara chalu karne ke liye <code>/qall on</code> ya <code>/qall</code> use karein.</i>",
      { parse_mode: "HTML" }
    );
  } else {
    await ctx.reply(
      lang === "en"
        ? "🔔 <b>Tag-All (/all) is now ENABLED in this group!</b>\n━━━━━━━━━━━━━━━━━━━━━\n\nAdmins can now use <code>/all</code>, <code>/everyone</code>, and <code>/tagall</code> to mention group members.\n\n<i>To disable it again, type <code>/qall off</code> or <code>/qall</code>.</i>"
        : "🔔 <b>Tag-All (/all) iss group me CHALU kar diya gaya!</b>\n━━━━━━━━━━━━━━━━━━━━━\n\nAdmins ab <code>/all</code>, <code>/everyone</code> ya <code>/tagall</code> use karke members ko mention kar sakte hain.\n\n<i>Band karne ke liye <code>/qall off</code> ya <code>/qall</code> use karein.</i>",
      { parse_mode: "HTML" }
    );
  }
}

function escapeHTML(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
