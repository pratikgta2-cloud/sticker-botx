import { Context } from "grammy";
import type { Message } from "grammy/types";

/**
 * Shared media resolver — downloads the media attached to a message (or its
 * reply target) as a raw Buffer.
 *
 * `/fx` only handles stills, so animated media is opt-in via
 * `includeAnimated`; `/ani` turns it on because it can animate a GIF or video
 * sticker too.
 */

export interface MediaOptions {
  /** Also resolve GIFs, videos and video stickers. Default false. */
  includeAnimated?: boolean;
}

async function downloadByFileId(ctx: Context, fileId: string, label: string): Promise<Buffer | null> {
  try {
    const file = await ctx.api.getFile(fileId);
    if (!file.file_path) return null;
    const url = `https://api.telegram.org/file/bot${ctx.api.token}/${file.file_path}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch (e) {
    console.error(`[MediaBuffer] Failed to download ${label} file:`, e);
    return null;
  }
}

function isImageDocument(msg: Message): boolean {
  const doc = msg.document;
  if (!doc) return false;
  return Boolean(
    doc.mime_type?.startsWith("image/") ||
    doc.file_name?.match(/\.(png|jpg|jpeg|webp)$/i)
  );
}

function isVideoDocument(msg: Message): boolean {
  const doc = msg.document;
  if (!doc) return false;
  return Boolean(
    doc.mime_type?.startsWith("video/") ||
    doc.mime_type === "image/gif" ||
    doc.file_name?.match(/\.(gif|mp4|webm|mov|mkv)$/i)
  );
}

/** True when the message holds moving media (GIF / video / animated video sticker). */
export function isAnimatedMedia(msg?: Message): boolean {
  if (!msg) return false;
  if (msg.animation || msg.video || msg.video_note) return true;
  if (msg.sticker?.is_video) return true;
  if (isVideoDocument(msg)) return true;
  return false;
}

/** True when the message holds a still image or raster-renderable sticker. */
export function hasStaticMedia(msg?: Message): boolean {
  if (!msg) return false;
  if (msg.sticker) return true;
  if (msg.photo && msg.photo.length > 0) return true;
  if (isAnimatedMedia(msg)) return false;
  return isImageDocument(msg);
}

/** The file_id of whatever media the message carries, largest photo size preferred. */
export function mediaFileId(msg?: Message): string | null {
  if (!msg) return null;
  if (msg.sticker) {
    if (msg.sticker.is_animated) {
      const thumbId = msg.sticker.thumbnail?.file_id || (msg.sticker as any).thumb?.file_id;
      if (thumbId) return thumbId;
    }
    return msg.sticker.file_id;
  }
  if (msg.animation) return msg.animation.file_id;
  if (msg.video) return msg.video.file_id;
  if (msg.video_note) return msg.video_note.file_id;
  if (msg.photo && msg.photo.length > 0) return msg.photo[msg.photo.length - 1].file_id;
  if (msg.document) return msg.document.file_id;
  return null;
}

/**
 * Stable identity for the media, independent of which bot fetched it —
 * the right thing to key a render cache on.
 */
export function mediaUniqueId(msg?: Message): string | null {
  if (!msg) return null;
  if (msg.sticker) {
    if (msg.sticker.is_animated) {
      const thumbUId = msg.sticker.thumbnail?.file_unique_id || (msg.sticker as any).thumb?.file_unique_id;
      if (thumbUId) return thumbUId;
    }
    return msg.sticker.file_unique_id;
  }
  if (msg.animation) return msg.animation.file_unique_id;
  if (msg.video) return msg.video.file_unique_id;
  if (msg.video_note) return msg.video_note.file_unique_id;
  if (msg.photo && msg.photo.length > 0) return msg.photo[msg.photo.length - 1].file_unique_id;
  if (msg.document) return msg.document.file_unique_id;
  return null;
}

/**
 * Resolves media from the replied-to message, falling back to the message itself
 * (so media sent *with* the command as a caption also works).
 */
export async function getMediaBuffer(ctx: Context, opts: MediaOptions = {}): Promise<Buffer | null> {
  const msg = ctx.message;
  if (!msg) return null;

  const targetMsg = msg.reply_to_message || msg;
  const allowAnimated = opts.includeAnimated === true;

  // Animated video media first when allowed — a video sticker also matches `sticker`.
  if (allowAnimated) {
    if (targetMsg.sticker?.is_video) {
      const buf = await downloadByFileId(ctx, targetMsg.sticker.file_id, "video sticker");
      if (buf) return buf;
    }
    if (targetMsg.animation) {
      const buf = await downloadByFileId(ctx, targetMsg.animation.file_id, "animation");
      if (buf) return buf;
    }
    if (targetMsg.video) {
      const buf = await downloadByFileId(ctx, targetMsg.video.file_id, "video");
      if (buf) return buf;
    }
    if (targetMsg.video_note) {
      const buf = await downloadByFileId(ctx, targetMsg.video_note.file_id, "video note");
      if (buf) return buf;
    }
    if (isVideoDocument(targetMsg)) {
      const buf = await downloadByFileId(ctx, targetMsg.document!.file_id, "video document");
      if (buf) return buf;
    }
  }

  // 1. Sticker (static, video, or animated Lottie .tgs with thumbnail fallback)
  if (targetMsg.sticker) {
    if (targetMsg.sticker.is_animated) {
      const thumbId = targetMsg.sticker.thumbnail?.file_id || (targetMsg.sticker as any).thumb?.file_id;
      if (thumbId) {
        const buf = await downloadByFileId(ctx, thumbId, "animated sticker thumbnail");
        if (buf) return buf;
      }
    }
    const buf = await downloadByFileId(ctx, targetMsg.sticker.file_id, "sticker");
    if (buf) return buf;
  }

  // 2. Photo (largest size)
  if (targetMsg.photo && targetMsg.photo.length > 0) {
    const photo = targetMsg.photo[targetMsg.photo.length - 1];
    const buf = await downloadByFileId(ctx, photo.file_id, "photo");
    if (buf) return buf;
  }

  // 3. Image sent as a file
  if (isImageDocument(targetMsg)) {
    const buf = await downloadByFileId(ctx, targetMsg.document!.file_id, "document");
    if (buf) return buf;
  }

  return null;
}
