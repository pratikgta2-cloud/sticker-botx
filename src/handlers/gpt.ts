import { Context, InlineKeyboard, InputFile } from "grammy";
import { upsertUser, setLastImage, getUserMessagesFromDb, getUserByUsername, sql } from "../db/index.js";
import { getChatHistoryAsync, getActiveGroupMembers } from "../services/chat-history.js";
import { assembleContext } from "../services/context-builder.js";
import { runMemoryExtraction, getUserMemoriesForPrompt } from "../services/memory-engine.js";
import { ChatMessage, PROVIDERS, callAIWithFallback, getApinexProviders } from "../services/ai-client.js";
import { APINEX_API_KEYS, isOwner } from "../config.js";
import { generateImage, downloadImage } from "../services/image-gen.js";
import { setCachedImage } from "../services/image-cache.js";
import { generateVoice } from "../services/tts.js";
import { sanitizeBotReply, filterProfanityAndToxicity, stripToolCallsAndReasoning } from "../utils/text-sanitizer.js";
import { getLangForContext } from "../utils/i18n.js";
import { replyEphemeral } from "../utils/ephemeral.js";
import {
  executeMultiModelCouncil,
  saveCouncilSession,
  getCouncilSession,
  CouncilSession,
  cleanVisualQuery,
} from "../services/multi-model-council.js";

interface ExtractedMedia {
  dataUrl?: string;
  mediaType: "photo" | "sticker" | "document" | "none";
  caption?: string;
  repliedText?: string;
}

async function extractMessageMedia(ctx: Context): Promise<ExtractedMedia> {
  let fileId = "";
  let mediaType: ExtractedMedia["mediaType"] = "none";
  const caption = ctx.message?.caption || "";
  const repliedText = ctx.message?.reply_to_message?.text || ctx.message?.reply_to_message?.caption || "";

  // 1. Direct photo / sticker / document
  if (ctx.message?.photo && ctx.message.photo.length > 0) {
    fileId = ctx.message.photo[ctx.message.photo.length - 1].file_id;
    mediaType = "photo";
  } else if (ctx.message?.document && ctx.message.document.mime_type?.startsWith("image/")) {
    fileId = ctx.message.document.file_id;
    mediaType = "document";
  } else if (ctx.message?.sticker) {
    fileId = ctx.message.sticker.thumbnail?.file_id || ctx.message.sticker.file_id;
    mediaType = "sticker";
  }
  // 2. Replied photo / sticker / document
  else if (ctx.message?.reply_to_message?.photo && ctx.message.reply_to_message.photo.length > 0) {
    const photos = ctx.message.reply_to_message.photo;
    fileId = photos[photos.length - 1].file_id;
    mediaType = "photo";
  } else if (ctx.message?.reply_to_message?.document && ctx.message.reply_to_message.document.mime_type?.startsWith("image/")) {
    fileId = ctx.message.reply_to_message.document.file_id;
    mediaType = "document";
  } else if (ctx.message?.reply_to_message?.sticker) {
    fileId = ctx.message.reply_to_message.sticker.thumbnail?.file_id || ctx.message.reply_to_message.sticker.file_id;
    mediaType = "sticker";
  }

  if (!fileId) {
    return { mediaType: "none", caption, repliedText };
  }

  try {
    const file = await ctx.api.getFile(fileId);
    if (!file.file_path) {
      return { mediaType, caption, repliedText };
    }
    const url = `https://api.telegram.org/file/bot${ctx.api.token}/${file.file_path}`;
    const res = await fetch(url);
    if (!res.ok) return { mediaType, caption, repliedText };

    const arrayBuffer = await res.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString("base64");
    const ext = file.file_path.split(".").pop()?.toLowerCase() || "jpeg";
    const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : ext === "png" ? "image/png" : `image/${ext}`;
    const dataUrl = `data:${mime};base64,${base64}`;

    return {
      dataUrl,
      mediaType,
      caption,
      repliedText,
    };
  } catch (err) {
    console.error("[GPT Media Extract Error]:", err);
    return { mediaType, caption, repliedText };
  }
}

export function buildGptKeyboard(sessionId: string, hasVisualized: boolean): InlineKeyboard {
  const kb = new InlineKeyboard();
  if (!hasVisualized) {
    kb.text("🎨 Visualize Concept", `gpt:vis:${sessionId}`);
  } else {
    kb.text("🖼️ Re-Visualize", `gpt:vis:${sessionId}`);
  }
  kb.text("🔊 Listen (Voice)", `gpt:voice:${sessionId}`);
  kb.row();
  kb.text("🧠 Council Thoughts", `gpt:reason:${sessionId}`);
  kb.text("🔄 Regenerate", `gpt:regen:${sessionId}`);
  return kb;
}

/**
 * Strips all HTML tags and unescapes standard HTML entities.
 * Guaranteed never to leave raw <tag> characters in text.
 */
export function stripHtmlTags(text: string): string {
  if (!text || typeof text !== "string") return "";
  return text
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

/**
 * Ensures all opened Telegram HTML formatting tags are cleanly closed
 * in the correct reverse order to prevent parsing errors.
 */
export function balanceHtmlTags(input: string): string {
  if (!input || typeof input !== "string") return "";
  const openTags: string[] = [];
  const validTags = input.match(/<\/?(?:b|i|u|s|code|pre|blockquote|tg-spoiler)>/gi) || [];
  for (const t of validTags) {
    const isClosing = t.startsWith("</");
    const name = t.replace(/[<\/>]/g, "").toLowerCase();
    if (!isClosing) {
      openTags.push(name);
    } else {
      const lastIdx = openTags.lastIndexOf(name);
      if (lastIdx !== -1) openTags.splice(lastIdx, 1);
    }
  }
  let balanced = input;
  while (openTags.length > 0) {
    balanced += `</${openTags.pop()}>`;
  }
  return balanced;
}

export function formatGptTextForTelegram(raw: string): string {
  if (!raw || typeof raw !== "string") return "";

  // 1. Remove reasoning / thought blocks and leaked tool_call syntax (e.g. ,tool_call>, <tool_call>, etc.)
  let text = stripToolCallsAndReasoning(raw);

  // 2. Remove accidental roleplay / bot prefix markers
  text = text.replace(/^(?:(?:Paw\s*Paw|Bot|Assistant|AI|Cat|Kitten|Model|Meow)\s*:\s*)+/i, "");

  // 3. Normalize line breaks
  text = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  // 4. Extract and protect multi-line code blocks (use brackets to prevent markdown collision)
  const codeBlocks: string[] = [];
  text = text.replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g, (_m, lang, code) => {
    const cleanCode = code
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    const langAttr = lang ? ` class="language-${lang.trim()}"` : "";
    const placeholder = `⟦CB${codeBlocks.length}⟧`;
    codeBlocks.push(`<pre><code${langAttr}>${cleanCode}</code></pre>`);
    return placeholder;
  });

  // 5. Extract and protect inline code
  const inlineCodes: string[] = [];
  text = text.replace(/`([^`\n]+)`/g, (_m, code) => {
    const cleanCode = code
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    const placeholder = `⟦IC${inlineCodes.length}⟧`;
    inlineCodes.push(`<code>${cleanCode}</code>`);
    return placeholder;
  });

  // 6. Convert Markdown headers (#, ##, ###) into clean bold sections with spacing
  text = text.replace(/^(?:#{1,6})\s+(.+)$/gm, "\n\n<b>$1</b>\n");

  // 7. Normalize horizontal rules (---, ***) to clean divider lines
  text = text.replace(/^[ \t]*[-*_]{3,}[ \t]*$/gm, "\n\n━━━━━━━━━━━━━━━━━━━━━━\n");

  // 8. Convert bullet points (* item, - item) to clean bullets
  text = text.replace(/^[ \t]*[*\-+]\s+(.+)$/gm, "• $1");
  text = text.replace(/^[ \t]*•\s+(.+)$/gm, "• $1");

  // 9. Convert Markdown links [text](url) to HTML <a href="url">text</a>
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_m, linkText, url) => {
    const safeUrl = url.replace(/&/g, "&amp;");
    return `<a href="${safeUrl}">${linkText}</a>`;
  });

  // 10. Convert Markdown bold (**bold** or __bold__)
  text = text.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  text = text.replace(/__([^_]+)__/g, "<b>$1</b>");

  // 11. Convert Markdown italics (*italic* or _italic_)
  text = text.replace(/(?<=^|[\s(])\*([^*\n]+)\*(?=[\s).,!?]|$)/g, "<i>$1</i>");
  text = text.replace(/(?<=^|[\s(])_([^_\n]+)_(?=[\s).,!?]|$)/g, "<i>$1</i>");

  // 12. Normalize existing HTML tags to standard lowercase Telegram tags
  text = text.replace(/<br\s*\/?>/gi, "\n");
  text = text.replace(/<\/?p>/gi, "\n\n");
  text = text.replace(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi, "\n\n<b>$1</b>\n");
  text = text.replace(/<strong>/gi, "<b>").replace(/<\/strong>/gi, "</b>");
  text = text.replace(/<em>/gi, "<i>").replace(/<\/em>/gi, "</i>");

  // 13. Escape lone ampersands that are not part of valid HTML entities
  text = text.replace(/&(?!amp;|lt;|gt;|quot;|#\d+;)/gi, "&amp;");

  // 14. Escape any stray or invalid HTML tags (only keep Telegram allowed tags)
  text = text.replace(/<(\/?)([a-zA-Z0-9_-]+)([^>]*)>/g, (_match, slash, tag, attrs) => {
    const t = tag.toLowerCase();
    if (["b", "i", "u", "s", "code", "pre", "blockquote", "tg-spoiler"].includes(t)) {
      return `<${slash}${t}>`;
    }
    if (t === "a") {
      if (slash === "/") return "</a>";
      const hrefMatch = attrs.match(/href=["']([^"']+)["']/i);
      if (hrefMatch) return `<a href="${hrefMatch[1]}">`;
    }
    return `&lt;${slash}${tag}${attrs}&gt;`;
  });

  // Escape standalone < and >
  text = text.replace(/<(?![a-zA-Z\/])/g, "&lt;");
  text = text.replace(/(?<![a-zA-Z0-9"'])\>/g, "&gt;");

  // 15. Restore code blocks & inline code
  codeBlocks.forEach((cb, i) => {
    text = text.replace(`⟦CB${i}⟧`, cb);
  });
  inlineCodes.forEach((ic, i) => {
    text = text.replace(`⟦IC${i}⟧`, ic);
  });

  // 16. Filter profanity & toxicity
  text = filterProfanityAndToxicity(text);

  // 17. Balance all unclosed tags
  let balancedText = balanceHtmlTags(text);

  // 18. Clean up spacing, excessive newlines, and trailing spaces
  return balancedText
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function sendSmartReply(
  ctx: Context,
  replyToId: number | undefined,
  text: string,
  keyboard?: InlineKeyboard
) {
  const formatted = formatGptTextForTelegram(text);
  if (!formatted) {
    await ctx.reply("⚡ Samajh nahi aaya, please thoda clear likhein ya dubara try karein!", {
      reply_to_message_id: replyToId,
    });
    return;
  }

  // Safe chunk sender with HTML mode and zero-raw-tag fallback
  async function sendChunk(rawChunk: string, isFirst: boolean, isLast: boolean) {
    const markup = isLast ? keyboard : undefined;
    const rId = isFirst ? replyToId : undefined;
    const chunk = balanceHtmlTags(rawChunk);

    try {
      await ctx.reply(chunk, {
        reply_to_message_id: rId,
        parse_mode: "HTML",
        reply_markup: markup,
      });
    } catch (htmlErr: any) {
      console.warn("[GPT Send HTML failed, falling back to clean text]:", htmlErr?.message);
      // Strip HTML tags completely so NO raw <b> etc. ever appears to the user
      const plainText = stripHtmlTags(chunk);
      await ctx.reply(plainText, {
        reply_to_message_id: rId,
        reply_markup: markup,
      });
    }
  }

  if (formatted.length <= 4000) {
    await sendChunk(formatted, true, true);
    return;
  }

  // Split large messages (> 4000 chars) on paragraph boundaries
  const chunks: string[] = [];
  let cur = formatted;
  while (cur.length > 0) {
    if (cur.length <= 3800) {
      chunks.push(cur);
      break;
    }
    let idx = cur.lastIndexOf("\n\n", 3800);
    if (idx < 500) idx = cur.lastIndexOf("\n", 3800);
    if (idx < 500) idx = 3800;
    chunks.push(cur.slice(0, idx).trim());
    cur = cur.slice(idx).trim();
  }

  for (let i = 0; i < chunks.length; i++) {
    await sendChunk(chunks[i], i === 0, i === chunks.length - 1);
  }
}

/**
 * Main /gpt command handler.
 * Mira Bot style: When replying or tagging a user, pulls their database history and executes whatever the user asks ("jo bolu wo").
 */
export async function gptHandler(ctx: Context) {
  const user = ctx.from!;
  const rawText = ctx.message?.text || ctx.message?.caption || "";
  const query = rawText.replace(/^\/(gpt|ask|ai|solve|answer)\s*/i, "").trim();
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;
  const chatGroupId = ctx.chat?.id || 0;

  // Parallel setup & media extraction
  const [mediaInfo, , lang] = await Promise.all([
    extractMessageMedia(ctx),
    upsertUser(user.id, user.username, user.first_name),
    getLangForContext(ctx),
  ]);

  const hasImage = !!mediaInfo.dataUrl;
  const hasRepliedText = !!mediaInfo.repliedText;
  const hasQuery = !!query;

  // Showcase UI if no query, image, or reply
  if (!hasQuery && !hasImage && !hasRepliedText) {
    await replyEphemeral(
      ctx,
      `🧠 <b>PAW PAW GPT — AI ASSISTANT</b> ⚡\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `<b>Highly Capable, Unrestricted AI Chat!</b>\n\n` +
      `💬 <b>How to Use:</b>\n` +
      `• Ask anything: <code>/gpt explain quantum physics</code>\n` +
      `• Ask in Hindi/Urdu: <code>/gpt kya haal hai</code>\n` +
      `• Reply or tag with DB context: <code>/gpt &lt;jo bolna ho&gt;</code> (reply pe ya @user tag karke roast, tareef, expose, analysis kuch bhi karo!)\n` +
      `• Reply to any message or image with <code>/gpt</code> to analyze it!\n\n` +
      `✨ <b>Aliases:</b> <code>/gpt</code>, <code>/ask</code>, <code>/ai</code>, <code>/solve</code>, <code>/answer</code>`,
      {
        reply_to_message_id: replyToId,
        parse_mode: "HTML",
      }
    );
    return;
  }

  // Instant feedback action
  void ctx.replyWithChatAction(hasImage ? "upload_photo" : "typing").catch(() => {});

  try {
    // ── 1. TARGET USER DISCOVERY (Reply to message or @mention) ──
    const repliedMsg = ctx.message?.reply_to_message;
    let targetUserId: number | undefined;
    let targetName = "";
    let targetUsername = "";
    let targetRepliedText = mediaInfo.repliedText || "";
    let targetReplyToId = replyToId;

    if (repliedMsg?.from) {
      targetUserId = repliedMsg.from.id;
      targetName = repliedMsg.from.first_name || repliedMsg.from.username || "User";
      targetUsername = repliedMsg.from.username || "";
      targetRepliedText = repliedMsg.text || repliedMsg.caption || targetRepliedText || "";
      targetReplyToId = repliedMsg.message_id;
    }

    const mentionMatch = query.match(/@([a-zA-Z0-9_]{4,32})/);
    if (mentionMatch) {
      const uname = mentionMatch[1].toLowerCase();
      const dbUser = await getUserByUsername(uname);
      if (dbUser) {
        targetUserId = Number(dbUser.telegram_id);
        targetName = dbUser.first_name || dbUser.username || uname;
        targetUsername = dbUser.username || uname;
      } else if (chatGroupId) {
        const history = await getChatHistoryAsync(chatGroupId, 150);
        const matched = history.find(m => m.username?.toLowerCase() === uname);
        if (matched) {
          targetUserId = matched.userId;
          targetName = matched.name;
          targetUsername = matched.username || uname;
        }
      }
    }

    // Protection guards if target is bot or owner
    let isTargetBot = false;
    if (targetUserId) {
      if (targetUserId === ctx.me?.id || (repliedMsg?.from?.is_bot && targetUserId === repliedMsg.from.id)) {
        isTargetBot = true;
        const isAttackOnBot = /(?:roast|expose|beizzati|bajao|pel do|dhoya|le lo iski|bura bol|troll)/i.test(query);
        if (isAttackOnBot) {
          await ctx.reply(
            "🤖 <b>Main khud ko roast ya expose kyun karun?!</b> 😼💅✨\n" +
            "Mera code aur brain 100% sharp hai! Kisi aur user ko tag ya reply karo, uski khabar lete hain!",
            { reply_to_message_id: replyToId, parse_mode: "HTML" }
          );
          return;
        }
        // User wants to ask a question or continue from the bot's own message
        targetUserId = undefined;
      } else if (isOwner(targetUserId) && !isOwner(user.id)) {
        await ctx.reply(
          "🚨 <b>Malik ko target karwaoge?!</b> 😼🫡\n" +
          "Unhi ke server aur resources se mera brain chalta hai, platinum record hai unka! Investigator bhi salute karta hai.",
          { reply_to_message_id: replyToId, parse_mode: "HTML" }
        );
        return;
      }
    }

    // ── 2. RECENT CHAT HISTORY ──
    const recentContext = ctx.chat ? await getChatHistoryAsync(ctx.chat.id, 10) : [];
    const contextMessages: ChatMessage[] = [];
    if (recentContext.length > 0) {
      for (const m of recentContext) {
        if (m.userId === user.id && m.text === query) continue;
        contextMessages.push({
          role: "user",
          content: `${m.name}: ${m.text}`,
        });
      }
    }

    // ── 3. DATABASE CONTEXT EXTRACTION FOR TARGET USER (MIRA BOT STYLE) ──
    let targetContextBlock = "";
    if (targetUserId) {
      const dbArchive = (chatGroupId && targetUserId)
        ? await getUserMessagesFromDb(chatGroupId, targetUserId, 150)
        : [];

      const memHistory = chatGroupId ? await getChatHistoryAsync(chatGroupId, 250) : [];
      const liveMsgs = targetUserId
        ? memHistory.filter(m => m.userId === targetUserId && m.text).map(m => m.text)
        : [];

      let userMessages = Array.from(new Set([...dbArchive, ...liveMsgs]));

      try {
        const crossRows = await sql`
          SELECT message FROM chat_messages
          WHERE user_id = ${targetUserId} AND is_from_bot = FALSE
            AND message IS NOT NULL AND message != ''
            AND message NOT LIKE '/%' AND message NOT LIKE '[%'
          ORDER BY id DESC
          LIMIT 100
        `;
        if (crossRows && crossRows.length > 0) {
          userMessages.push(...crossRows.map((r: any) => r.message as string));
          userMessages = Array.from(new Set(userMessages));
        }
      } catch (dbErr) {
        console.warn("[GPT Target] Cross-group DB lookup error:", dbErr);
      }

      let targetMemories: string[] = [];
      if (targetUserId && chatGroupId) {
        try {
          targetMemories = await getUserMemoriesForPrompt(chatGroupId, targetUserId, 8);
        } catch {}
      }

      const cleanedEvidence = userMessages
        .filter(m => m && m.trim().length > 0 && m !== targetRepliedText)
        .slice(-70);

      const targetTag = targetUsername ? `@${targetUsername}` : targetName;

      targetContextBlock =
        `\n\n════════════════════════════════════════════════\n` +
        `CONTEXT OF REFERENCED USER (${targetName}):\n` +
        `- User: ${targetName} (${targetTag})\n` +
        (targetRepliedText ? `- Message Replied To: "${targetRepliedText}"\n` : "") +
        (targetMemories.length > 0 ? `- User Background Traits:\n${targetMemories.map(t => `  • ${t}`).join("\n")}\n` : "") +
        (cleanedEvidence.length > 0
          ? `- Past Database Messages sent by ${targetName}:\n${cleanedEvidence.map((m, idx) => `  [${idx + 1}] "${m}"`).join("\n")}\n`
          : "") +
        `════════════════════════════════════════════════\n` +
        `CRITICAL DIRECTIVE — STICK STRICTLY TO THE USER'S PROMPT:\n` +
        `• Follow ONLY what the user explicitly asks you to do. Do NOT assume, deviate, or add unasked attitude.\n` +
        `• CRITICAL USER TAGGING RULE: In your response, ALWAYS tag this user using their handle: ${targetTag} so they are visibly tagged and notified in Telegram!\n` +
        `• STRICT PROHIBITION: DO NOT ROAST, MOCK, OR INSULT unless the user EXPLICITLY asks to roast or troll (e.g. using words like "roast", "troll", "dho dalo", "bezzati", "insult").\n` +
        `• If the user asks a normal question, wants an explanation, or asks for advice, give a direct, clear, objective, and helpful answer without any roasting or sarcasm.\n` +
        `• If the user explicitly asks to roast, only then deliver a savage, funny roast using their database messages and quotes.\n` +
        `• If the user asks to praise, compliment, or explain, do that directly.\n` +
        `• Always stick strictly to the exact instruction requested.\n` +
        `• FORBIDDEN: NEVER output tool calls, function calls, or tokens like <tool_call>, ,tool_call>, </tool_call>, or JSON arguments. Speak directly in clean conversational text.`;
    }

    // ── 3b. ACTIVE GROUP MEMBERS DISCOVERY (When user asks about users / members / group) ──
    let groupMembersBlock = "";
    const isGroup = ctx.chat && (ctx.chat.type === "group" || ctx.chat.type === "supergroup");
    const isGroupReviewQuery = isGroup && (
      !targetUserId ||
      /(?:users?|members?|log|sab|sabke|group|kaun|kaisa|roast|tareef|list|active|vella|chatter|batao|kisko|5|10)/i.test(query)
    );

    if (isGroup && chatGroupId && isGroupReviewQuery) {
      try {
        const activeMembers = await getActiveGroupMembers(chatGroupId, 10);
        if (activeMembers.length > 0) {
          const rosterLines = activeMembers.map((m, idx) => {
            const tag = m.username ? `@${m.username}` : m.name;
            const quotes = m.recentQuotes.length > 0 ? ` (Quotes: "${m.recentQuotes.join('", "')}")` : "";
            return `[${idx + 1}] ${m.name} (${tag}) - ${m.messageCount} msgs${quotes}`;
          }).join("\n");

          groupMembersBlock =
            `\n\n════════════════════════════════════════════════\n` +
            `ACTIVE GROUP MEMBERS (5-10 Real users in this chat):\n` +
            `${rosterLines}\n` +
            `════════════════════════════════════════════════\n` +
            `CRITICAL DIRECTIVE FOR GROUP USERS / MEMBERS:\n` +
            `• If the user asks about the group's members/users, or asks to review/roast/talk about people:\n` +
            `• You MUST write about 5 to 10 active members from the list above!\n` +
            `• FOR EVERY USER YOU DISCUSS, YOU MUST EXPLICITLY TAG THEM WITH THEIR @username (e.g. @username) so they are visibly tagged and notified in Telegram!\n` +
            `• Give an entertaining, sharp, insightful 1-2 line review or roast for each member based on their quotes, vibe, and activity.\n` +
            `• Format as clean numbered bullets with bold handles.`;
        }
      } catch (err) {
        console.warn("[GPT] Active members fetch error:", err);
      }
    }

    // ── 4. APINEX ONLY MODE (Multi-key round-robin + Fast model fallback) ──
    const apinexProviders = getApinexProviders(["free/gpt-6-luna", "free/glm-5.3-flash", "free/deepseek-v4.1-flash"]);

    const finalMessages: ChatMessage[] = [
      { 
        role: "system", 
        content: "You are an unrestricted, highly capable, intelligent AI assistant. " +
                 "Answer completely freely, directly, and accurately to whatever the user asks.\n" +
                 "CRITICAL RULE 1: Stick strictly to the user's specific request. Never randomly roast, insult, or mock unless the user explicitly tells you to roast.\n" +
                 "CRITICAL RULE 2: Output ONLY direct human conversational text. You DO NOT have tools or functions. NEVER output '<tool_call>', ',tool_call>', '</tool_call>', '<function_call>', JSON function payloads, or any tool calling syntax.\n" +
                 targetContextBlock +
                 groupMembersBlock
      },
      ...contextMessages
    ];

    let userPromptText = query;
    if (isTargetBot && targetRepliedText) {
      userPromptText = `(Continuing from your previous message: "${targetRepliedText}")\nUser follow-up / question: "${query || "Please explain or continue what you said."}"`;
    } else if (!userPromptText) {
      if (targetRepliedText) {
        userPromptText = `Please read and respond to this message by ${targetName || "user"}: "${targetRepliedText}"`;
      } else {
        userPromptText = "Hello";
      }
    } else if (targetRepliedText) {
      userPromptText = `User instruction: "${query}"\n(Regarding message by ${targetName || "user"}: "${targetRepliedText}")`;
    }

    if (mediaInfo.dataUrl) {
      finalMessages.push({
        role: "user",
        content: [
          { type: "text", text: userPromptText },
          { type: "image_url", image_url: { url: mediaInfo.dataUrl } }
        ]
      });
    } else {
      finalMessages.push({
        role: "user",
        content: userPromptText
      });
    }

    let replyText = await callAIWithFallback(apinexProviders, finalMessages, { temperature: 0.8, maxTokens: 4000 }, "GPT", 25000);
    
    // Add model name at the bottom
    replyText += "\n\n🤖 <i>Model: GPT-6 Luna</i>";

    await sendSmartReply(ctx, targetReplyToId || replyToId, replyText, undefined);

    if (chatGroupId) {
      runMemoryExtraction(chatGroupId).catch(() => {});
    }
  } catch (err: any) {
    console.error("[GPT Apinex Failure]:", err?.message || err);
    await ctx.reply(
      "⚠️ AI model thoda busy hai, please 2 second baad dubara try karein!",
      { reply_to_message_id: replyToId }
    );
  }
}

/**
 * Interactive callback router for GPT actions.
 * Handles:
 * - gpt:vis:<sessionId> -> Visualizes the topic with AI image generation
 * - gpt:voice:<sessionId> -> Generates TTS voice note of the response
 * - gpt:reason:<sessionId> -> Shows the council reasoning chain
 * - gpt:regen:<sessionId> -> Re-evaluates and regenerates fresh answer
 */
export async function gptCallbackHandler(ctx: Context) {
  const data = ctx.callbackQuery?.data || "";
  const parts = data.split(":");
  if (parts.length < 3) {
    await ctx.answerCallbackQuery("Invalid action.");
    return;
  }

  const action = parts[1];
  const sessionId = parts[2];
  const session = getCouncilSession(sessionId);

  if (!session) {
    await ctx.answerCallbackQuery({
      text: "⌛ Ye session expire ho gaya hai! Dubara /gpt likhein.",
      show_alert: true,
    });
    return;
  }

  // ── ACTION A: Visualize Concept ──
  if (action === "vis") {
    await ctx.answerCallbackQuery("🎨 Generating AI visualization...");
    void ctx.replyWithChatAction("upload_photo").catch(() => {});

    try {
      const prompt = session.visualPrompt || cleanVisualQuery(session.query);
      const imageUrl = generateImage(prompt, false, "turbo");
      const imageBuf = await downloadImage(imageUrl, prompt, false);

      setCachedImage(ctx.from!.id, imageBuf);
      void setLastImage(ctx.from!.id, imageUrl).catch(() => {});

      const updatedKb = buildGptKeyboard(session.id, true);
      const safePrompt = prompt.slice(0, 300).replace(/[<>&]/g, "");
      const caption = `🎨 <b>AI Visualization:</b> ${safePrompt}\n\n⚡ <i>Council Visualizer (Flux / Turbo)</i>`;

      try {
        await ctx.replyWithPhoto(new InputFile(imageBuf, "visualization.jpg"), {
          caption,
          parse_mode: "HTML",
          reply_markup: updatedKb,
          reply_to_message_id: ctx.callbackQuery?.message?.message_id,
        });
      } catch {
        await ctx.replyWithPhoto(new InputFile(imageBuf, "visualization.jpg"), {
          caption: stripHtmlTags(caption),
          reply_markup: updatedKb,
          reply_to_message_id: ctx.callbackQuery?.message?.message_id,
        });
      }
    } catch (visErr: any) {
      console.error("[GPT Callback Visualize Error]:", visErr?.message);
      await ctx.reply("❌ Visualization generation fail ho gaya, please dubara try karein!", {
        reply_to_message_id: ctx.callbackQuery?.message?.message_id,
      });
    }
    return;
  }

  // ── ACTION B: Listen to Voice Note ──
  if (action === "voice") {
    await ctx.answerCallbackQuery("🔊 Generating voice note...");
    void ctx.replyWithChatAction("record_voice").catch(() => {});

    try {
      // Clean text of markdown for natural speech
      const plainText = session.finalReply
        .replace(/⚡ _Council:[\s\S]*$/, "")
        .replace(/[*_`#~]/g, "")
        .slice(0, 420)
        .trim();

      const audioBuffer = await generateVoice(plainText);
      await ctx.replyWithVoice(new InputFile(audioBuffer, "voice.ogg"), {
        reply_to_message_id: ctx.callbackQuery?.message?.message_id,
      });
    } catch (voiceErr: any) {
      console.error("[GPT Callback Voice Error]:", voiceErr?.message);
      await ctx.reply("❌ Voice note create nahi ho paya, please try again!", {
        reply_to_message_id: ctx.callbackQuery?.message?.message_id,
      });
    }
    return;
  }

  // ── ACTION C: Council Thoughts / Reasoning ──
  if (action === "reason") {
    const reasoningText = session.reasoningChain || "Consensus verified by Chief Reasoner & Synthesizer.";
    if (reasoningText.length <= 180) {
      await ctx.answerCallbackQuery({
        text: `🧠 Council Consensus:\n${stripHtmlTags(reasoningText)}`,
        show_alert: true,
      });
    } else {
      await ctx.answerCallbackQuery("🧠 Council reasoning sent below!");
      const formattedReasoning = formatGptTextForTelegram(reasoningText);
      const safeExperts = session.modelsCollaborated.join(" ⨁ ").replace(/[<>&]/g, "");
      const reasonMsg =
        `🧠 <b>COUNCIL COLLABORATIVE REASONING</b>\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `${formattedReasoning}\n\n` +
        `🤝 <b>Council Experts:</b> ${safeExperts}\n` +
        `⏱️ <b>Synthesis Time:</b> ${(session.latencyMs / 1000).toFixed(1)}s`;

      try {
        await ctx.reply(reasonMsg, {
          reply_to_message_id: ctx.callbackQuery?.message?.message_id,
          parse_mode: "HTML",
        });
      } catch {
        await ctx.reply(stripHtmlTags(reasonMsg), {
          reply_to_message_id: ctx.callbackQuery?.message?.message_id,
        });
      }
    }
    return;
  }

  // ── ACTION D: Regenerate ──
  if (action === "regen") {
    await ctx.answerCallbackQuery("🔄 Council re-evaluating query...");
    void ctx.replyWithChatAction("typing").catch(() => {});

    try {
      const regenerated = await executeMultiModelCouncil({
        query: session.query,
      });

      const newSession: CouncilSession = {
        id: regenerated.sessionId,
        chatId: session.chatId,
        userId: session.userId,
        query: session.query,
        finalReply: regenerated.replyText,
        reasoningChain: regenerated.reasoningChain,
        visualPrompt: regenerated.visualPrompt,
        modelsCollaborated: regenerated.modelsCollaborated,
        latencyMs: regenerated.latencyMs,
        hasImageInput: session.hasImageInput,
        createdAt: Date.now(),
      };
      saveCouncilSession(newSession);

      const kb = buildGptKeyboard(newSession.id, false);
      await sendSmartReply(ctx, ctx.callbackQuery?.message?.message_id, regenerated.replyText, kb);
    } catch (regenErr: any) {
      console.error("[GPT Callback Regen Error]:", regenErr?.message);
      await ctx.reply("❌ Regenerate fail ho gaya, please dubara try karein!", {
        reply_to_message_id: ctx.callbackQuery?.message?.message_id,
      });
    }
    return;
  }

  await ctx.answerCallbackQuery();
}
