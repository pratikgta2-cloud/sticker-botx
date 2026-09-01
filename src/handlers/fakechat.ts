import { Context, InputFile } from "grammy";
import { FakeMessage, generateFakeChat, getColorForUser } from "../services/fakechat-card.js";
import { getUserByUsername } from "../db/index.js";
import { BOT_TOKEN } from "../config.js";
import { replyEphemeral } from "../utils/ephemeral.js";

interface ParsedSegment {
  username: string;
  text: string;
}

interface ResolvedUser {
  name: string;
  userId: number;
  color: string;
  avatarBuf?: Buffer;
}

async function downloadFileById(ctx: Context, fileId: string): Promise<Buffer | undefined> {
  try {
    const file = await ctx.api.getFile(fileId);
    const fileUrl = `https://api.telegram.org/file/bot${BOT_TOKEN}/${file.file_path}`;
    const res = await fetch(fileUrl);
    if (res.ok) return Buffer.from(await res.arrayBuffer());
  } catch {}
  return undefined;
}

async function getUserAvatar(ctx: Context, userId: number): Promise<Buffer | undefined> {
  try {
    const photos = await ctx.api.getUserProfilePhotos(userId, { limit: 1 });
    if (photos.total_count > 0 && photos.photos[0]?.length > 0) {
      return await downloadFileById(ctx, photos.photos[0][0].file_id);
    }
  } catch {}
  return undefined;
}

async function resolveFakeChatUsers(ctx: Context, segments: ParsedSegment[]): Promise<FakeMessage[]> {
  const userMap = new Map<string, ResolvedUser>();
  let colorIdx = 0;

  for (const seg of segments) {
    if (!userMap.has(seg.username)) {
      let name = seg.username;
      let userId = 0;
      let avatarBuf: Buffer | undefined;

      try {
        const dbUser = await getUserByUsername(seg.username);
        if (dbUser && dbUser.telegram_id) {
          userId = Number(dbUser.telegram_id);
          name = dbUser.first_name || `@${seg.username}`;
          avatarBuf = await getUserAvatar(ctx, userId);
        }
      } catch {}

      if (!userId) {
        try {
          const chat = await ctx.api.getChat(`@${seg.username}`) as any;
          userId = chat.id;
          name = chat.first_name ? `${chat.first_name} ${chat.last_name || ""}`.trim() : `@${seg.username}`;
        } catch {}
      }

      const color = getColorForUser(colorIdx++);
      userMap.set(seg.username, { name, userId, color, avatarBuf });
    }
  }

  return segments.map((seg) => {
    const user = userMap.get(seg.username)!;
    return { name: user.name, text: seg.text, avatarBuf: user.avatarBuf, color: user.color };
  });
}

function parseFakeChatInput(input: string): ParsedSegment[] {
  const parts = input.split("|").map((p) => p.trim()).filter(Boolean);
  const segments: ParsedSegment[] = [];
  let lastUsername = "";

  for (const part of parts) {
    const match = part.match(/^@(\w+)\s*:\s*(.+)/);
    if (match) {
      lastUsername = match[1];
      segments.push({ username: lastUsername, text: match[2].trim() });
    } else if (lastUsername) {
      segments.push({ username: lastUsername, text: part });
    }
  }

  return segments;
}

export async function fakechatHandler(ctx: Context) {
  const msg = ctx.message;
  const replyToId = msg?.reply_to_message?.message_id;
  const input = msg?.text?.replace(/^\/fakechat(?:@\w+)?\s*/, "").trim();
  const { getLangForContext } = await import("../utils/i18n.js");
  const lang = await getLangForContext(ctx);

  if (!input) {
    await replyEphemeral(
      ctx,
      "💬 FAKE CHAT STICKER\n━━━━━━━━━━━━━━━━━━━━━\n\n" +
      "Usage:\n/fakechat @user1: msg | @user2: msg | @user1: msg\n\n" +
      "Example:\n/fakechat @pratik: hey what's up | @rohit: all good | @pratik: let's game",
      { reply_to_message_id: replyToId }
    );
    return;
  }

  const segments = parseFakeChatInput(input);

  if (segments.length < 2) {
    await replyEphemeral(
      ctx,
      lang === "en"
        ? "❌ Please provide at least 2 messages!\n/fakechat @user1: msg | @user2: msg"
        : "❌ Kam se kam 2 messages do!\n/fakechat @user1: msg | @user2: msg",
      {
        reply_to_message_id: replyToId,
      }
    );
    return;
  }

  if (segments.length > 8) {
    await replyEphemeral(ctx, lang === "en" ? "❌ Maximum 8 messages allowed!" : "❌ Max 8 messages allowed!", {
      reply_to_message_id: replyToId,
    });
    return;
  }

  const statusMsg = await ctx.reply(lang === "en" ? "💬 Generating fake chat sticker..." : "💬 Fake chat sticker ban raha hai...");

  try {
    const fakeMessages = await resolveFakeChatUsers(ctx, segments);
    const stickerBuffer = await generateFakeChat(fakeMessages);

    await ctx.replyWithSticker(new InputFile(stickerBuffer, "sticker.webp"), {
      reply_to_message_id: replyToId,
    });
    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
  } catch (err) {
    console.error("[FakeChat] Error:", err);
    try {
      await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id);
    } catch {}
    await ctx.reply(
      lang === "en"
        ? "❌ Failed to generate fake chat sticker! Try again later."
        : "❌ Fake chat sticker nahi ban paya! Baad mein try karo.",
      {
        reply_to_message_id: replyToId,
      }
    );
  }
}
