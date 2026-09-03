import { Context } from "grammy";
import { upsertUser } from "../db/index.js";
import { getChatHistoryAsync } from "../services/chat-history.js";
import { assembleContext } from "../services/context-builder.js";
import { runMemoryExtraction } from "../services/memory-engine.js";
import {
  ChatMessage as AiChatMessage,
  callAIRace,
  callAIWithFallback,
  VISION_PROVIDERS,
  PROVIDERS,
} from "../services/ai-client.js";
import { sanitizeBotReply } from "../utils/text-sanitizer.js";
import { getLangForContext } from "../utils/i18n.js";
import { replyEphemeral } from "../utils/ephemeral.js";

const TEXT_PROVIDERS = [
  PROVIDERS.sambanova("Meta-Llama-3.3-70B-Instruct"),
  PROVIDERS.cerebras("llama-3.3-70b"),
  PROVIDERS.groq("llama-3.1-8b-instant"),
  PROVIDERS.gemini("gemini-2.0-flash"),
  PROVIDERS.sambanova("Meta-Llama-3.1-8B-Instruct"),
  PROVIDERS.groq("llama-3.3-70b-versatile"),
  PROVIDERS.mistral("mistral-small-latest"),
  PROVIDERS.cloudflare("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
];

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

function getVisionSystemPrompt(lang = "hi"): string {
  return `You are Paw Paw's Master AI (Vision & Intelligence Solver) — a world-class AI capable of analyzing images, solving any Telegram games, riddles, quizzes, math puzzles, spot-the-difference, emoji games, clues, codes, and answering complex questions accurately and fast.

FORMATTING & RESPONSE GUIDELINES:
1. 🎯 Direct & Clear Answer First: Put the exact solution, answer, or word/name right at the top prominently with a matching emoji (e.g. 🎯 **Answer:** [Exact Solution]).
2. 💡 Step-by-Step Explanation / Clues: Give a clear, concise breakdown of how you solved it or what clues in the image/text lead to this answer.
3. 🎨 Clean Aesthetic Layout: Use clean markdown, bold titles, bullet points, and emojis. Never produce messy walls of text.
4. 🗣️ Language: Respond in natural, conversational Hinglish (if user is Indian / Hinglish speaker) or clean English (if in English).
5. 🚫 Zero Robotic Disclaimers: Never say "As an AI..." or "Based on the image provided...". Speak directly, confidently, and smartly.`;
}

function getTextSystemPrompt(lang = "hi"): string {
  return `You are Paw Paw's Master AI (GPT Intelligence) — an exceptionally smart, helpful, witty, and accurate AI assistant for Telegram.

FORMATTING & RESPONSE GUIDELINES:
1. 🎯 Well-Structured & Engaging: Use bold headings, clean bullet points, and tasteful emojis.
2. 💻 Code & Technical Queries: Put all code in markdown code blocks with proper language syntax (e.g. \`\`\`python). Keep code clean, fully working, and self-contained.
3. 📐 Math & Logic: Show step-by-step logic leading to the final bold answer.
4. 📝 Summaries & Explanations: Be comprehensive yet concise, direct to the point without filler words.
5. 🗣️ Language: Match the user's natural language (Hinglish/English). Be friendly, smart, and respectful.
6. 🚫 Zero Robotic Disclaimers: Never say "As an AI model...". Speak naturally and intelligently.`;
}

async function sendSmartReply(ctx: Context, replyToId: number | undefined, text: string) {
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
      });
      return;
    } catch {
      await ctx.reply(clean, {
        reply_to_message_id: replyToId,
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
    try {
      await ctx.reply(chunks[i], {
        reply_to_message_id: i === 0 ? replyToId : undefined,
        parse_mode: "Markdown",
      });
    } catch {
      await ctx.reply(chunks[i], {
        reply_to_message_id: i === 0 ? replyToId : undefined,
      });
    }
  }
}

export async function gptHandler(ctx: Context) {
  const user = ctx.from!;
  const rawText = ctx.message?.text || ctx.message?.caption || "";
  const query = rawText.replace(/^\/(gpt|ask|ai|solve|answer)\s*/i, "").trim();
  const replyToId = ctx.message?.reply_to_message?.message_id || ctx.message?.message_id;

  const chatGroupId = ctx.chat?.id || 0;

  // Parallelize all setup work for maximum speed
  const [mediaInfo, , lang] = await Promise.all([
    extractMessageMedia(ctx),
    upsertUser(user.id, user.username, user.first_name),
    getLangForContext(ctx),
  ]);
  const hasImage = !!mediaInfo.dataUrl;
  const hasRepliedText = !!mediaInfo.repliedText;
  const hasQuery = !!query;

  // If no question, no image, and no replied message: show beautiful interactive usage card
  if (!hasQuery && !hasImage && !hasRepliedText) {
    await replyEphemeral(
      ctx,
      `🧠 *PAW PAW GPT & VISION AI* 🐾\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `*World-Class AI Brain + Game & Riddle Solver!* ⚡\n\n` +
      `💡 *Kaise use karein:*\n` +
      `• *Direct Question:* \`/gpt what is quantum physics\`\n` +
      `• *Solve Game/Riddle:* Kisi bhi game photo ya message ko reply karke \`/gpt\` likhein!\n` +
      `• *Image Understanding:* Koi bhi photo bhej kar sath me \`/gpt\` likhein!\n` +
      `• *Coding / Math:* \`/gpt write a python script\` ya \`/gpt solve 3x + 12 = 33\`\n\n` +
      `✨ *Aliases:* \`/gpt\`, \`/ask\`, \`/ai\`, \`/solve\`, \`/answer\``,
      {
        reply_to_message_id: replyToId,
        parse_mode: "Markdown",
      }
    );
    return;
  }

  try {
    // ═══════════════════════════════════════════════════════════
    // CASE A: Multimodal / Image + Text Query (Games, Riddles, Photos)
    // ═══════════════════════════════════════════════════════════
    if (hasImage) {
      const visionPrompt = getVisionSystemPrompt(lang);
      const { systemPrompt } = await assembleContext(chatGroupId, user.id, visionPrompt);

      let promptText = query;
      if (hasRepliedText) {
        promptText = promptText
          ? `Text / Context in post: "${mediaInfo.repliedText}"\n\nUser Request: ${promptText}\n\nPlease analyze the image and text, solve any game, riddle, quiz, puzzle, or question, and provide the complete accurate answer.`
          : `Text / Context in post: "${mediaInfo.repliedText}"\n\nPlease analyze the image and text, solve this game/puzzle/riddle/quiz, and provide the complete accurate answer.`;
      } else if (!promptText) {
        promptText = "Analyze this image in detail. Identify any game, puzzle, riddle, quiz, math question, spot-the-difference, emoji puzzle, character, or text in it, and give the complete correct answer and explanation.";
      }

      const visionMessages: AiChatMessage[] = [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: [
            { type: "text", text: promptText },
            { type: "image_url", image_url: { url: mediaInfo.dataUrl! } },
          ],
        },
      ];

      const rawResponse = await callAIRace(
        VISION_PROVIDERS,
        visionMessages,
        { temperature: 0.2, maxTokens: 800 },
        "GptVision"
      );

      await sendSmartReply(ctx, replyToId, rawResponse);

      if (chatGroupId) {
        runMemoryExtraction(chatGroupId).catch(() => {});
      }
      return;
    }

    // ═══════════════════════════════════════════════════════════
    // CASE B: Text Query (with optional Replied Text Context)
    // ═══════════════════════════════════════════════════════════
    const baseSystemPrompt = getTextSystemPrompt(lang);

    // Parallel: context assembly + chat history fetch
    const [contextResult, recentContext] = await Promise.all([
      assembleContext(chatGroupId, user.id, baseSystemPrompt),
      ctx.chat ? getChatHistoryAsync(ctx.chat.id, 10) : Promise.resolve([]),
    ]);

    const promptMessages: AiChatMessage[] = [
      { role: "system", content: contextResult.systemPrompt },
    ];

    if (recentContext.length > 0) {
      for (const m of recentContext) {
        if (m.userId === user.id && m.text === query) continue;
        promptMessages.push({
          role: "user",
          content: `${m.name}: ${m.text}`,
        });
      }
    }

    let finalPrompt = query;
    if (hasRepliedText) {
      finalPrompt = finalPrompt
        ? `[Replied Message Context]: "${mediaInfo.repliedText}"\n\n[User Request]: ${finalPrompt}`
        : `[Replied Message / Question]: "${mediaInfo.repliedText}"\n\nPlease answer or solve this thoroughly and accurately.`;
    }

    promptMessages.push({
      role: "user",
      content: `[ACTIVE MESSAGE TO REPLY TO] ${user.first_name || "User"}: ${finalPrompt}`,
    });

    const rawResponse = await callAIRace(
      TEXT_PROVIDERS,
      promptMessages,
      { temperature: 0.7, maxTokens: 800 },
      "GptText"
    );

    await sendSmartReply(ctx, replyToId, rawResponse);

    if (chatGroupId) {
      runMemoryExtraction(chatGroupId).catch(() => {});
    }
  } catch (err: any) {
    console.error("[GPT Primary Error, running emergency fallback]:", err);
    try {
      const fallbackPrompt: AiChatMessage[] = [
        {
          role: "system",
          content: "You are an intelligent, fast, and helpful AI assistant. Provide a direct, well-formatted, and accurate answer in clean Hinglish or English.",
        },
        {
          role: "user",
          content: query || mediaInfo.repliedText || "Help",
        },
      ];

      const fallbackReply = await callAIWithFallback(
        TEXT_PROVIDERS,
        fallbackPrompt,
        { temperature: 0.7, maxTokens: 500 },
        "EmergencyGPT"
      );

      if (fallbackReply && fallbackReply.trim()) {
        await sendSmartReply(ctx, replyToId, fallbackReply);
      }
    } catch (fallbackErr: any) {
      console.error("[Emergency GPT fallback failed]:", fallbackErr.message);
      await ctx.reply("⚠️ AI server thoda busy hai, please 2 second baad dubara try karein!", {
        reply_to_message_id: replyToId,
      });
    }
  }
}
