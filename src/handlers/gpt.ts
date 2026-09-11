import { Context, InlineKeyboard, InputFile } from "grammy";
import { upsertUser, setLastImage } from "../db/index.js";
import { getChatHistoryAsync } from "../services/chat-history.js";
import { assembleContext } from "../services/context-builder.js";
import { runMemoryExtraction } from "../services/memory-engine.js";
import { ChatMessage } from "../services/ai-client.js";
import { generateImage, downloadImage } from "../services/image-gen.js";
import { setCachedImage } from "../services/image-cache.js";
import { generateVoice } from "../services/tts.js";
import { sanitizeBotReply, filterProfanityAndToxicity } from "../utils/text-sanitizer.js";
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
  let text = raw;

  // 1. Remove reasoning / chain-of-thought blocks like <think>...</think>
  text = text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();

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
 * Backed by Multi-Model Collaborative Council & Dual-Direction Image Visualizer.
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
      `🧠 <b>PAW PAW GPT — MULTI-MODEL COUNCIL 2.0</b> ⚡\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `<b>World-Class AI Council + Dual-Direction Visualizer!</b>\n\n` +
      `👥 <b>Collaborative AI Council:</b>\n` +
      `• <b>Chief Reasoner:</b> Cerebras 120B & SambaNova 70B (Deep Logic & Math)\n` +
      `• <b>Vision Specialist:</b> Gemini 2.5 Flash & SambaNova Vision (OCR & Games)\n` +
      `• <b>Master Synthesizer:</b> High-accuracy consensus with zero hallucinations\n\n` +
      `🎨 <b>AI Image Visualization:</b>\n` +
      `• Ask <code>/gpt visualize quantum computer</code> ya <code>/gpt draw a cyberpunk street</code>\n` +
      `• Tap <b>🎨 Visualize Concept</b> on any answer to create an instant visual illustration!\n\n` +
      `🧩 <b>Game & Riddle Solver:</b>\n` +
      `• Kisi bhi photo/sticker ya quiz message ko reply karke <code>/gpt</code> likhein!\n\n` +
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
    // Parallel context & history assembly
    const [contextResult, recentContext] = await Promise.all([
      assembleContext(chatGroupId, user.id, "You are Paw Paw's Master AI Council."),
      ctx.chat ? getChatHistoryAsync(ctx.chat.id, 8) : Promise.resolve([]),
    ]);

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

    // Run Multi-Model Council
    const councilResult = await executeMultiModelCouncil({
      query,
      mediaDataUrl: mediaInfo.dataUrl,
      mediaType: mediaInfo.mediaType,
      repliedText: mediaInfo.repliedText,
      contextMessages,
      systemContextPrompt: contextResult.systemPrompt,
      lang,
    });

    const session: CouncilSession = {
      id: councilResult.sessionId,
      chatId: ctx.chat?.id || 0,
      userId: user.id,
      query: query || mediaInfo.repliedText || "Image Query",
      finalReply: councilResult.replyText,
      reasoningChain: councilResult.reasoningChain,
      visualPrompt: councilResult.visualPrompt,
      modelsCollaborated: councilResult.modelsCollaborated,
      latencyMs: councilResult.latencyMs,
      hasImageInput: councilResult.hasImageInput,
      createdAt: Date.now(),
    };
    saveCouncilSession(session);

    // ── CASE 1: Visual Request (Generate concept illustration) ──
    if (councilResult.isVisualRequest && councilResult.visualPrompt) {
      void ctx.replyWithChatAction("upload_photo").catch(() => {});
      try {
        const enhancedPrompt = councilResult.visualPrompt;
        const imageUrl = generateImage(enhancedPrompt, false, "turbo");
        const imageBuf = await downloadImage(imageUrl, enhancedPrompt, false);

        setCachedImage(user.id, imageBuf);
        void setLastImage(user.id, imageUrl).catch(() => {});

        const keyboard = buildGptKeyboard(session.id, true);
        const formattedCaption = formatGptTextForTelegram(councilResult.replyText);

        if (formattedCaption.length <= 1000) {
          try {
            await ctx.replyWithPhoto(new InputFile(imageBuf, "visualization.jpg"), {
              caption: formattedCaption,
              parse_mode: "HTML",
              reply_markup: keyboard,
              reply_to_message_id: replyToId,
            });
            if (chatGroupId) runMemoryExtraction(chatGroupId).catch(() => {});
            return;
          } catch (capErr: any) {
            console.warn("[GPT Photo Caption HTML failed, falling back to clean text]:", capErr?.message);
            const plainCaption = stripHtmlTags(formattedCaption).slice(0, 1020);
            await ctx.replyWithPhoto(new InputFile(imageBuf, "visualization.jpg"), {
              caption: plainCaption,
              reply_markup: keyboard,
              reply_to_message_id: replyToId,
            });
            if (chatGroupId) runMemoryExtraction(chatGroupId).catch(() => {});
            return;
          }
        } else {
          // Long explanation: send photo with concept caption, then full structured explanation
          const safePrompt = enhancedPrompt.slice(0, 240).replace(/[<>&]/g, "");
          const teaserCaption = `🎨 <b>Visualized:</b> ${safePrompt}...\n⚡ <i>Paw Paw Council AI Visualizer</i>`;
          try {
            await ctx.replyWithPhoto(new InputFile(imageBuf, "visualization.jpg"), {
              caption: teaserCaption,
              parse_mode: "HTML",
              reply_to_message_id: replyToId,
            });
          } catch {
            await ctx.replyWithPhoto(new InputFile(imageBuf, "visualization.jpg"), {
              caption: stripHtmlTags(teaserCaption),
              reply_to_message_id: replyToId,
            });
          }
          await sendSmartReply(ctx, replyToId, councilResult.replyText, keyboard);
          if (chatGroupId) runMemoryExtraction(chatGroupId).catch(() => {});
          return;
        }
      } catch (visErr: any) {
        console.warn("[GPT Visualizer Error, falling back to text]:", visErr?.message);
      }
    }

    // ── CASE 2: Text / Game Solution Output ──
    const keyboard = buildGptKeyboard(session.id, false);
    await sendSmartReply(ctx, replyToId, councilResult.replyText, keyboard);

    if (chatGroupId) {
      runMemoryExtraction(chatGroupId).catch(() => {});
    }
  } catch (err: any) {
    console.error("[GPT Council Failure]:", err?.message || err);
    await ctx.reply(
      "⚠️ AI Council thoda busy hai, please 2 second baad dubara try karein!",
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
