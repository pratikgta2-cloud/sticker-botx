import { Context, InlineKeyboard, InputFile } from "grammy";
import { upsertUser, setLastImage } from "../db/index.js";
import { getChatHistoryAsync } from "../services/chat-history.js";
import { assembleContext } from "../services/context-builder.js";
import { runMemoryExtraction } from "../services/memory-engine.js";
import { ChatMessage } from "../services/ai-client.js";
import { generateImage, downloadImage } from "../services/image-gen.js";
import { setCachedImage } from "../services/image-cache.js";
import { generateVoice } from "../services/tts.js";
import { sanitizeBotReply } from "../utils/text-sanitizer.js";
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

async function sendSmartReply(
  ctx: Context,
  replyToId: number | undefined,
  text: string,
  keyboard?: InlineKeyboard
) {
  const clean = sanitizeBotReply(text) || text.trim();
  if (!clean) {
    await ctx.reply("⚡ Samajh nahi aaya, please thoda clear likhein ya dubara try karein!", {
      reply_to_message_id: replyToId,
    });
    return;
  }

  if (clean.length <= 4000) {
    try {
      await ctx.reply(clean, {
        reply_to_message_id: replyToId,
        parse_mode: "Markdown",
        reply_markup: keyboard,
      });
      return;
    } catch {
      await ctx.reply(clean, {
        reply_to_message_id: replyToId,
        reply_markup: keyboard,
      });
      return;
    }
  }

  const chunks: string[] = [];
  let cur = clean;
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
    const isLast = i === chunks.length - 1;
    const markup = isLast ? keyboard : undefined;
    try {
      await ctx.reply(chunks[i], {
        reply_to_message_id: i === 0 ? replyToId : undefined,
        parse_mode: "Markdown",
        reply_markup: markup,
      });
    } catch {
      await ctx.reply(chunks[i], {
        reply_to_message_id: i === 0 ? replyToId : undefined,
        reply_markup: markup,
      });
    }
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
      `🧠 *PAW PAW GPT — MULTI-MODEL COUNCIL 2.0* ⚡\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `*World-Class AI Council + Dual-Direction Visualizer!*\n\n` +
      `👥 *Collaborative AI Council:*\n` +
      `• *Chief Reasoner:* Cerebras 120B & SambaNova 70B (Deep Logic & Math)\n` +
      `• *Vision Specialist:* Gemini 2.5 Flash & SambaNova Vision (OCR & Games)\n` +
      `• *Master Synthesizer:* High-accuracy consensus with zero hallucinations\n\n` +
      `🎨 *AI Image Visualization:*\n` +
      `• Ask \`/gpt visualize quantum computer\` ya \`/gpt draw a cyberpunk street\`\n` +
      `• Tap *🎨 Visualize Concept* on any answer to create an instant visual illustration!\n\n` +
      `🧩 *Game & Riddle Solver:*\n` +
      `• Kisi bhi photo/sticker ya quiz message ko reply karke \`/gpt\` likhein!\n\n` +
      `✨ *Aliases:* \`/gpt\`, \`/ask\`, \`/ai\`, \`/solve\`, \`/answer\``,
      {
        reply_to_message_id: replyToId,
        parse_mode: "Markdown",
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

        if (councilResult.replyText.length <= 1000) {
          try {
            await ctx.replyWithPhoto(new InputFile(imageBuf, "visualization.jpg"), {
              caption: councilResult.replyText,
              parse_mode: "Markdown",
              reply_markup: keyboard,
              reply_to_message_id: replyToId,
            });
            if (chatGroupId) runMemoryExtraction(chatGroupId).catch(() => {});
            return;
          } catch {
            // If markdown caption fails, retry without markdown
            await ctx.replyWithPhoto(new InputFile(imageBuf, "visualization.jpg"), {
              caption: councilResult.replyText,
              reply_markup: keyboard,
              reply_to_message_id: replyToId,
            });
            if (chatGroupId) runMemoryExtraction(chatGroupId).catch(() => {});
            return;
          }
        } else {
          // Long explanation: send photo with concept caption, then full structured explanation
          const teaserCaption = `🎨 *Visualized:* ${enhancedPrompt.slice(0, 240)}...\n⚡ _Paw Paw Council AI Visualizer_`;
          await ctx.replyWithPhoto(new InputFile(imageBuf, "visualization.jpg"), {
            caption: teaserCaption,
            parse_mode: "Markdown",
            reply_to_message_id: replyToId,
          });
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
      const caption = `🎨 *AI Visualization:* ${prompt.slice(0, 300)}\n\n⚡ _Council Visualizer (Flux / Turbo)_`;

      await ctx.replyWithPhoto(new InputFile(imageBuf, "visualization.jpg"), {
        caption,
        parse_mode: "Markdown",
        reply_markup: updatedKb,
        reply_to_message_id: ctx.callbackQuery?.message?.message_id,
      });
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
        text: `🧠 Council Consensus:\n${reasoningText}`,
        show_alert: true,
      });
    } else {
      await ctx.answerCallbackQuery("🧠 Council reasoning sent below!");
      await ctx.reply(
        `🧠 *COUNCIL COLLABORATIVE REASONING*\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `${reasoningText}\n\n` +
        `🤝 *Council Experts:* ${session.modelsCollaborated.join(" ⨁ ")}\n` +
        `⏱️ *Synthesis Time:* ${(session.latencyMs / 1000).toFixed(1)}s`,
        {
          reply_to_message_id: ctx.callbackQuery?.message?.message_id,
          parse_mode: "Markdown",
        }
      );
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
