import { createCanvas, Canvas } from "canvas";
import { drawRoundRect, drawGradientRoundRect, roundImage, drawQuoteIcon, drawLabel, drawForwardLabel } from "./canvas-utils.js";
import { paintMediaBadges } from "./attachments.js";
import { leaf, box, measure, place, render, LayoutNode } from "./layout-box.js";

const SP = {
  padX: 16,
  padY: 12,
  gap: 5,
  headerGap: 8,
  maxHeader: 300,
  radius: 25,
  radiusGrouped: 7,
  replyThumb: 34,
  shadowPad: 12,
  shadowPadTop: 4,
  glass: 1.25,
  tail: 14,
  minWidth: 100,
  avatar: 50,
  avatarGap: 10,
  mediaRound: 12,
  block: { padY: 6, padL: 10, padR: 10, padRIcon: 22, bar: 3.5, icon: 15, iconInset: 5, radius: 7, tint: 0.14, gap: 3 }
};

interface DrawQuoteOptions {
  scale?: number;
  background: { colorOne: string; colorTwo: string; textColor: string };
  avatar?: Canvas | null;
  reply?: any;
  name?: Canvas | null;
  text?: Canvas | null;
  textBlocks?: Array<{ canvas: Canvas; quote: boolean }> | null;
  media?: { canvas: Canvas; type: string | null; maxSize: number; badge: any } | null;
  attachment?: { canvas: Canvas } | null;
  isForward?: boolean;
  forwardLabel?: string | null;
  nameColor?: string;
  senderTag?: string | null;
  viaBot?: Canvas | null;
  groupPos?: string;
  isQuote?: boolean;
}

function coverSquare(img: Canvas): Canvas {
  const side = Math.min(img.width, img.height);
  if (img.width === img.height) return img;
  const out = createCanvas(side, side);
  const ctx = out.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  (ctx as any).imageSmoothingQuality = "high";
  ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, side, side);
  return out;
}

function accentBlock(s: (v: number) => number, accent: string, { icon = false, children }: { icon?: boolean; children: any[] }): LayoutNode {
  const b = SP.block;
  return box({
    gap: s(b.gap),
    pad: { t: s(b.padY), r: s(icon ? b.padRIcon : b.padR), b: s(b.padY), l: s(b.padL) },
    bg: (ctx: any, n: any) => {
      const solid = drawRoundRect(accent, n.w, n.h, s(b.radius), 0);
      ctx.save();
      ctx.globalAlpha = b.tint;
      ctx.drawImage(solid, n.x, n.y);
      ctx.restore();
      (ctx as any)._targetCanvas = (ctx as any)._targetCanvas || n;
      ctx.drawImage(solid, 0, 0, s(b.bar), n.h, n.x, n.y, s(b.bar), n.h);
      if (icon) ctx.drawImage(drawQuoteIcon(s(b.icon), accent, 1), n.x + n.w - s(b.icon) - s(b.iconInset), n.y + s(b.iconInset));
    },
    children
  });
}

function drawQuote(options: DrawQuoteOptions): Canvas {
  const {
    scale = 1,
    background,
    avatar,
    reply,
    name,
    text,
    textBlocks,
    media,
    attachment,
    isForward = false,
    forwardLabel,
    nameColor,
    senderTag,
    viaBot,
    groupPos = "single",
    isQuote = false
  } = options;

  const s = (v: number) => v * scale;
  const accent = nameColor || background.textColor || "#fff";
  const mediaType = media ? media.type : null;
  const mediaCanvas = media ? media.canvas : null;
  const isSticker = mediaType === "sticker";
  const nameCanvas = isSticker ? null : name;

  let headerNode: LayoutNode | null = null;
  if (nameCanvas) {
    let tagLeaf: LayoutNode | null = null;
    if (senderTag) {
      tagLeaf = leaf(drawLabel(senderTag, s(13), background.textColor || "#fff", { alpha: 0.45 }));
    }
    const viaLeaf = viaBot ? leaf(viaBot) : null;
    let nameMax = s(SP.maxHeader);
    if (viaLeaf) nameMax -= (viaLeaf as any).w + s(6);
    if (tagLeaf) nameMax -= (tagLeaf as any).w + s(SP.headerGap);
    const nameLeaf = leaf(nameCanvas, { maxW: Math.max(s(40), nameMax) } as any);
    const nameSide = viaLeaf
      ? box({ dir: "row" as const, align: "center" as const, gap: s(6), children: [nameLeaf, viaLeaf] })
      : nameLeaf;
    headerNode = tagLeaf
      ? box({ dir: "row" as const, justify: "between" as const, align: "center" as const, gap: s(SP.headerGap), stretch: true, children: [nameSide, tagLeaf] })
      : nameSide;
  }

  let forwardNode: LayoutNode | null = null;
  if (isForward && forwardLabel) {
    forwardNode = leaf(drawForwardLabel(forwardLabel, s(13), accent), { maxW: s(SP.maxHeader) } as any);
  }

  let replyNode: LayoutNode | null = null;
  if (reply) {
    const replyTexts = box({ dir: "col" as const, gap: s(SP.block.gap), children: [leaf(reply.name), leaf(reply.text)] });
    const inner = reply.thumb
      ? box({
          dir: "row" as const,
          gap: s(7),
          align: "center" as const,
          children: [
            leaf(reply.thumb, {
              trim: false,
              w: s(SP.replyThumb),
              h: s(SP.replyThumb),
              paint: (ctx: any, n: any) => ctx.drawImage(roundImage(coverSquare(n.canvas), s(4)), n.x, n.y, n.w, n.h)
            } as any),
            replyTexts
          ]
        })
      : replyTexts;
    replyNode = accentBlock(s, reply.nameColor, { children: [inner] });
  }

  const mediaOnly = !!mediaCanvas && !nameCanvas && !text && !reply && !forwardLabel && !attachment;
  const R = s(SP.radius);
  const rSmall = s(SP.radiusGrouped);
  const radii = {
    tl: groupPos === "middle" || groupPos === "last" ? rSmall : R,
    tr: R,
    br: R,
    bl: groupPos === "first" || groupPos === "middle" ? rSmall : R
  };

  const isRound = mediaType === "video_note";
  const hasCaption = Boolean(text) || (Array.isArray(textBlocks) && textBlocks.length > 0) || Boolean(attachment);
  const flushable = !!mediaCanvas && !mediaOnly && !isSticker && !isRound;
  const flushBottom = flushable && !hasCaption;
  const flushTop = flushable && !nameCanvas && !(isForward && forwardLabel) && !reply;

  let mediaNode: LayoutNode | null = null;
  if (mediaCanvas && media) {
    const maxMediaSize = media.maxSize;
    let mediaWidth = mediaCanvas.width * (maxMediaSize / mediaCanvas.height);
    let mediaHeight = maxMediaSize;
    if (mediaWidth >= maxMediaSize) {
      mediaWidth = maxMediaSize;
      mediaHeight = mediaCanvas.height * (maxMediaSize / mediaCanvas.width);
    }
    const mr = s(SP.mediaRound);
    const mediaRadius = mediaOnly || isSticker
      ? s(SP.radius * 0.6)
      : { tl: flushTop ? radii.tl : mr, tr: flushTop ? radii.tr : mr, br: flushBottom ? radii.br : mr, bl: flushBottom ? radii.bl : mr };
    mediaNode = leaf(mediaCanvas, {
      trim: false,
      bleed: !isRound,
      w: isRound ? Math.min(mediaWidth, mediaHeight) : mediaWidth,
      h: isRound ? Math.min(mediaWidth, mediaHeight) : mediaHeight,
      paint: (ctx: any, n: any) => {
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        (ctx as any).imageSmoothingQuality = "high";
        if (isRound) {
          ctx.beginPath();
          ctx.arc(n.x + n.w / 2, n.y + n.h / 2, n.w / 2, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(coverSquare(n.canvas), n.x, n.y, n.w, n.h);
        } else {
          const k = n.canvas.width / n.w;
          const rSrc = typeof mediaRadius === "number"
            ? mediaRadius * k
            : { tl: (mediaRadius as any).tl * k, tr: (mediaRadius as any).tr * k, br: (mediaRadius as any).br * k, bl: (mediaRadius as any).bl * k };
          ctx.drawImage(roundImage(n.canvas, rSrc), n.x, n.y, n.w, n.h);
        }
        if (media.badge) paintMediaBadges(ctx, n.x, n.y, n.w, n.h, media.badge, scale);
        ctx.restore();
      }
    } as any);
  }

  const attachmentNode = attachment ? leaf(attachment.canvas) : null;

  let textNode: LayoutNode | null = null;
  if (Array.isArray(textBlocks) && textBlocks.length > 0 && !isQuote) {
    const parts = textBlocks.map((b: any) => {
      if (b.quote) return accentBlock(s, accent, { icon: true, children: [leaf(b.canvas)] });
      const l = leaf(b.canvas);
      if (l) (l as any).mt = s(2);
      return l;
    });
    textNode = box({ dir: "col" as const, gap: s(5), children: parts });
  } else if (text) {
    textNode = isQuote
      ? accentBlock(s, accent, { icon: true, children: [leaf(text)] })
      : leaf(text);
  }
  if (textNode && !isQuote) (textNode as any).mt = 0;

  const bubblePad = {
    t: flushTop ? 0 : s(SP.padY),
    r: s(SP.padX),
    b: flushBottom ? 0 : s(SP.padY),
    l: s(SP.padX)
  };
  const tailSize = avatar ? s(SP.tail) : 0;

  const bubbleBg = (ctx: any, n: any) => {
    const one = background.colorOne;
    const two = background.colorTwo;
    const glassLw = s(SP.glass);
    const rect = one === two
      ? drawRoundRect(one, n.w, n.h, radii, tailSize, glassLw)
      : drawGradientRoundRect(one, two, n.w, n.h, radii, tailSize, glassLw);
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.24)";
    ctx.shadowBlur = s(6);
    ctx.shadowOffsetY = s(2);
    ctx.drawImage(rect, n.x - ((rect as any)._tailOffset || 0), n.y);
    ctx.restore();
  };

  let root: LayoutNode | null;
  if (isSticker) {
    const chip = replyNode
      ? box({
          pad: bubblePad,
          bg: (ctx: any, n: any) => ctx.drawImage(drawRoundRect("rgba(0, 0, 0, 0.5)", n.w, n.h, s(SP.radius), 0), n.x, n.y),
          children: [replyNode]
        })
      : null;
    root = box({ dir: "col" as const, gap: s(SP.gap), children: [chip, mediaNode].filter(Boolean) as LayoutNode[] });
  } else {
    const children = [headerNode, forwardNode, replyNode, mediaNode, attachmentNode, textNode].filter(Boolean) as LayoutNode[];
    root = box({
      dir: "col" as const,
      gap: s(SP.gap),
      pad: mediaOnly ? 0 : bubblePad,
      minW: mediaOnly ? 0 : s(SP.minWidth),
      bg: bubbleBg,
      children
    });
  }

  measure(root);

  const shadowPad = s(SP.shadowPad);
  const shadowPadTop = s(SP.shadowPadTop);
  const bubblePosX = s(SP.avatar) + s(SP.avatarGap);
  const width = bubblePosX + root.w + shadowPad;
  const height = shadowPadTop + Math.max(root.h, avatar ? s(SP.avatar) + s(2) : 0) + shadowPad;

  place(root, bubblePosX, shadowPadTop);

  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  render(ctx, root);

  if (avatar) {
    const avatarY = Math.max(0, height - shadowPad - s(SP.avatar) - s(2));
    ctx.imageSmoothingEnabled = true;
    (ctx as any).imageSmoothingQuality = "high";
    ctx.drawImage(avatar, 0, avatarY, s(SP.avatar), s(SP.avatar));
  }

  return canvas;
}

export { drawQuote, SP };
