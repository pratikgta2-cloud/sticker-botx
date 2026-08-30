import { Context, InputFile } from "grammy";
import type { Message } from "grammy/types";
import { getMediaBuffer, hasStaticMedia, isAnimatedMedia, mediaUniqueId } from "../utils/media-buffer.js";
import { AnimSpec } from "../services/anim-ir.js";
import { buildAnimSpec, describeSpec, surpriseSpec, extractQuotedText, getRandomAniFont } from "../services/anim-spec.js";
import { buildTimeline, STYLES } from "../services/anim-presets.js";
import { renderAnimation } from "../services/anim-render.js";
import { encodeStickerWebm } from "../services/anim-encode.js";
import { decodeSource, LottieUnsupportedError } from "../services/anim-source.js";
import { cacheKey, getCached, setCached, dropCached, consumeQuota, refundQuota } from "../services/anim-cache.js";
import { generateImage, downloadImage } from "../services/image-gen.js";
import { processStickerImage } from "../services/emoji-text-fallback.js";
import sharp from "sharp";

const OWNER_ID = 8703900525;

const HELP_TEXT =
  `🎬 *ANIMATED STICKER ENGINE* 🐾\n` +
  `━━━━━━━━━━━━━━━━━━━━━\n\n` +
  `Jo likhoge wahi animation banega.\n` +
  `Photo, static sticker — aur *animated sticker / GIF / video* par bhi chalta hai.\n\n` +
  `*Reply karke likho:*\n` +
  `• \`/ani spin fast with fire around it\`\n` +
  `• \`/ani jelly wobble slowly\`\n` +
  `• \`/ani sigma\` — ek word se poora edit\n` +
  `• \`/ani hearts flying + pink glow\`\n` +
  `• \`/ani ghumao ulta, speed lines, dhamaka\`\n` +
  `• \`/ani shake with text "OP" bottom neon\`\n` +
  `• \`/ani\` — surprise animation\n\n` +
  `*Bina reply* — image bhi bot banayega:\n` +
  `• \`/ani dancing cat neon cyberpunk\`\n\n` +
  `*Styles:* ${STYLES.map((s) => `\`${s.name}\``).join(" · ")}\n\n` +
  `*Move:* spin · zoom · shake · bounce · punch · drop · popin · slide · swing · sway · flip · float · orbit · heartbeat · vibrate · tumble\n` +
  `*Warp:* jelly · squash · wave · twist · 3d · liquid · bulge · ripple\n` +
  `*Look:* rainbow · glitch · vhs · flash · neon · fire · ice · gold · duotone · chrome · shadow · invert\n` +
  `*Background:* speedlines · radialburst · halftone · gradient · starfield · confetti · spotlight · grid · shockwave · vignette · rain\n` +
  `*Effects:* screenshake · flashframes · motionblur · chromatic · impactring · scanlines · zoomlines\n` +
  `*Particles:* hearts · stars · fire · sparkles · snow · money · diamonds · crown · bubbles · petals · leaves · lightning · skulls · bones · music · tears · clouds · kiss · zzz\n\n` +
  `_Speed:_ \`fast\` / \`slow\` / \`tez\` / \`dheere\` — banne ke baad sticker par reply karke \`/kang\` bhi kar sakte ho`;

/** Builds a base image from scratch when the user did not reply to any media. */
async function generateBaseImage(prompt: string): Promise<Buffer | null> {
  const styled =
    `${prompt}, cute glossy 3D sticker, vibrant colors, bold clean shapes, ` +
    `single centered subject, isolated on solid black background, 3D render`;
  try {
    const url = generateImage(styled);
    const raw = await downloadImage(url);
    try {
      // Chroma-keys the black background away so the subject animates cleanly.
      return await processStickerImage(raw);
    } catch (e) {
      console.warn("[Ani] Cutout failed, using raw generated image:", e);
      return raw;
    }
  } catch (err: any) {
    console.error("[Ani] Base image generation failed:", err?.message || err);
    return null;
  }
}

/**
 * Renders and sends the sticker — nothing else. No keyboard, no follow-up
 * message: the reply is just the animated sticker.
 *
 * Returns whether the result came from cache, so the caller can refund the
 * quota slot it reserved.
 */
async function renderAndSend(
  ctx: Context,
  chatId: number,
  replyToId: number | undefined,
  source: Buffer,
  animated: boolean,
  sourceId: string,
  spec: AnimSpec
): Promise<{ fromCache: boolean }> {
  const key = cacheKey(sourceId, spec);
  const cached = await getCached(key);

  if (cached) {
    try {
      await ctx.api.sendSticker(chatId, cached, { reply_to_message_id: replyToId });
      return { fromCache: true };
    } catch (err: any) {
      // stale file_id — fall through and re-render
      console.warn("[Ani] cached file_id rejected, re-rendering:", err?.message || err);
      await dropCached(key);
    }
  }

  const decoded = await decodeSource(source, { animated, crop: !animated });
  const timeline = buildTimeline(spec);
  const { frames, fps } = await renderAnimation(decoded, timeline);
  const webm = await encodeStickerWebm(frames, fps);

  const sent = await ctx.api.sendSticker(chatId, new InputFile(webm, "ani.webm"), {
    reply_to_message_id: replyToId,
  });

  const fileId = sent.sticker?.file_id;
  if (fileId) await setCached(key, fileId);
  return { fromCache: false };
}

export async function aniHandler(ctx: Context) {
  const msg = ctx.message;
  if (!msg) return;

  const chatId = ctx.chat!.id;
  const replyToId = msg.reply_to_message?.message_id || msg.message_id;
  const target: Message | undefined = msg.reply_to_message;
  const prompt = (msg.text || msg.caption || "")
    .replace(/^\/(ani|animate|anim)(@[\w_]+)?\s*/i, "")
    .trim();

  const animatedTarget = isAnimatedMedia(target) || isAnimatedMedia(msg);
  const staticTarget = hasStaticMedia(target) || hasStaticMedia(msg);
  const hasMedia = animatedTarget || staticTarget;

  if (!hasMedia && !prompt) {
    await ctx.reply(HELP_TEXT, { parse_mode: "Markdown", reply_to_message_id: replyToId });
    return;
  }

  // Lottie (.tgs) stickers cannot be decoded without a Lottie renderer.
  const lottie = target?.sticker?.is_animated === true || msg.sticker?.is_animated === true;
  if (lottie) {
    await ctx.reply(
      "🪄 Ye Telegram ka *Lottie* animated sticker hai (.tgs) — iska format vector JSON hai, " +
      "jise decode karne ke liye alag renderer chahiye jo free/serverless nahi chalta.\n\n" +
      "✅ Chalega: photo, static sticker, *video sticker* (.webm), GIF, video.",
      { parse_mode: "Markdown", reply_to_message_id: replyToId }
    );
    return;
  }

  const isOwner = ctx.from?.id === OWNER_ID;
  const quota = await consumeQuota(ctx.from?.id ?? 0, isOwner);
  if (!quota.allowed) {
    await ctx.reply(
      `⏳ Aaj ka /ani limit khatam (${quota.limit}/day). Kal phir try karo!`,
      { reply_to_message_id: replyToId }
    );
    return;
  }

  const quotedText = extractQuotedText(prompt);
  const isStandaloneText = !hasMedia && Boolean(
    quotedText ||
    /^["'“”‘’].+["'“”‘’]$/.test(prompt) ||
    /^(?:text|name|likho|likh|caption)\s*[:=]?\s*/i.test(prompt)
  );

  const statusMsg = await ctx.reply(
    hasMedia
      ? animatedTarget ? "🎞️ Animated source decode kar raha hoon..." : "🎬 Animation ban rahi hai..."
      : isStandaloneText ? "✨ Text animation ban rahi hai..." : "🎨 Pehle image banata hoon, phir animate...",
    { reply_to_message_id: replyToId }
  );

  const editStatus = async (text: string) => {
    try {
      await ctx.api.editMessageText(chatId, statusMsg.message_id, text);
    } catch {}
  };

  try {
    const [specResult, baseImage] = await Promise.all([
      prompt ? buildAnimSpec(prompt) : Promise.resolve({ spec: surpriseSpec(), source: "keyword" as const }),
      hasMedia
        ? getMediaBuffer(ctx, { includeAnimated: true })
        : isStandaloneText
          ? sharp({
              create: {
                width: 512,
                height: 512,
                channels: 4,
                background: { r: 0, g: 0, b: 0, alpha: 0 },
              },
            }).png().toBuffer()
          : generateBaseImage(prompt),
    ]);

    if (!baseImage) {
      await refundQuota(ctx.from?.id ?? 0, isOwner);
      await editStatus(
        hasMedia
          ? "❌ Media download nahi ho paya. Dobara try karo."
          : "❌ Image generate nahi ho payi. Thodi der baad try karo."
      );
      return;
    }

    const { spec } = specResult;

    // If standalone text, ensure text is placed prominently in center with clean animated motion
    if (isStandaloneText) {
      const targetText = quotedText || prompt.replace(/^["'“”‘’]|["'“”‘’]$/g, "").trim();
      const randomFont = getRandomAniFont();
      if (!spec.text && targetText) {
        spec.text = {
          value: targetText,
          position: "center",
          anim: "static",
          style: "sticker",
          hex: "#ffffff",
          hex2: "#ff9500",
          font: randomFont,
        };
      } else if (spec.text) {
        spec.text.position = "center";
        if (!spec.text.font || spec.text.font === "Anton") {
          spec.text.font = randomFont;
        }
      }

      // If user provided no specific motion (e.g. just `/ani "Parvesh"`), give it a lively pulse/bounce
      if (spec.motion.length === 0 || (spec.motion.length === 1 && spec.motion[0].type === "pulse")) {
        spec.motion = [{ type: "bounce", speed: 1.2, amount: 0.6, direction: "cw" }];
      }
    }

    console.log(`[Ani] source=${specResult.source} font=${spec.text?.font} standaloneText=${isStandaloneText} animated=${animatedTarget} spec=${describeSpec(spec)}`);
    await editStatus(`🎨 ${describeSpec(spec)}\n⏳ Render ho raha hai...`);

    const sourceId = mediaUniqueId(target) || mediaUniqueId(msg) || (isStandaloneText ? `text:${spec.text?.value || prompt}:${spec.text?.font || "f"}:${spec.style || "plain"}` : `gen:${prompt.slice(0, 60)}`);

    const outcome = await renderAndSend(
      ctx, chatId, replyToId, baseImage, animatedTarget, sourceId, spec
    );

    if (outcome.fromCache) await refundQuota(ctx.from?.id ?? 0, isOwner);

    try {
      await ctx.api.deleteMessage(chatId, statusMsg.message_id);
    } catch {}
  } catch (err: any) {
    await refundQuota(ctx.from?.id ?? 0, isOwner);
    console.error("[Ani] Error:", err?.message || err);

    let reason = "❌ Animation nahi ban payi! Chhota prompt ya doosri image try karo.";
    if (err instanceof LottieUnsupportedError) {
      reason = "❌ Is animated file ko decode nahi kar paya. Video sticker (.webm), GIF ya MP4 try karo.";
    } else if (err?.message === "FFMPEG_BINARY_NOT_FOUND") {
      reason = "❌ Video encoder available nahi hai.";
    }
    await editStatus(reason);
  }
}

/** `/anistyles` — catalog card. */
export async function aniStylesHandler(ctx: Context) {
  const lines = STYLES.map((s) => `• \`/ani ${s.name}\` — ${s.label}`).join("\n");
  await ctx.reply(
    `🎨 *ANI STYLES* 🐾\n━━━━━━━━━━━━━━━━━━━━━\n\n${lines}\n\n` +
    `Kisi bhi sticker/photo par reply karke ek style ka naam likh do — ` +
    `ya usme apne words bhi mila do:\n\`/ani rage with text "GG" top\``,
    { parse_mode: "Markdown" }
  );
}
