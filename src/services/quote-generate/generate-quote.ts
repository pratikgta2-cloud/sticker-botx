import { createCanvas, loadImage } from "canvas";
import sharp from "sharp";
import { QuoteGenerate } from "./index.js";
import { parseBackgroundColor } from "./color.js";
import { loadBrand } from "../emoji-image.js";

const ALLOWED_EMOJI_BRANDS = new Set(["apple", "google", "twitter", "joypixels", "blob"]);

export interface QuoteMessage {
  text?: string;
  name?: string;
  chatId?: number;
  from?: {
    id?: number;
    name?: any;
    first_name?: string;
    last_name?: string;
    username?: string;
    photo?: any;
    emoji_status?: string;
  };
  entities?: any[];
  replyMessage?: any;
  media?: any;
  mediaType?: string;
  mediaCrop?: boolean;
  mediaDuration?: number;
  voice?: any;
  document?: any;
  audio?: any;
  avatar?: boolean;
  forward?: any;
  senderTag?: string;
  viaBot?: string;
  isQuote?: boolean;
}

export interface GenerateOptions {
  messages: QuoteMessage[];
  botToken: string;
  scale?: number;
  emojiBrand?: string;
  backgroundColor?: string;
  width?: number;
  height?: number;
  type?: string;
  format?: string;
  ext?: string;
}

function normalizeMessage(message: QuoteMessage): void {
  if (!message.from) message.from = { id: 0 };
  if (!message.from.photo) message.from.photo = {};
  if (message.from.name !== false && !message.from.name && (message.from.first_name || message.from.last_name)) {
    message.from.name = [message.from.first_name, message.from.last_name].filter(Boolean).join(" ");
  }
  if (message.replyMessage) {
    if (!message.replyMessage.chatId) message.replyMessage.chatId = message.from.id || 0;
    if (!message.replyMessage.entities) message.replyMessage.entities = [];
    if (!message.replyMessage.from) {
      message.replyMessage.from = { name: message.replyMessage.name, photo: {} };
    } else if (!message.replyMessage.from.photo) {
      message.replyMessage.from.photo = {};
    }
  }
}

export async function generateQuoteImage(options: GenerateOptions): Promise<{ image: Buffer; type: string; width: number; height: number }> {
  const { messages, botToken, scale: rawScale = 2, emojiBrand: rawBrand = "apple", backgroundColor, width: paramWidth, height: paramHeight, type, format, ext } = options;

  if (!messages || messages.length < 1) throw new Error("messages_empty");

  const quoteGenerate = new QuoteGenerate(botToken);
  const scale = Math.min(20, Math.max(1, Number.isFinite(rawScale) ? rawScale : 2));
  const emojiBrand = ALLOWED_EMOJI_BRANDS.has(rawBrand) ? rawBrand : "apple";

  const background = parseBackgroundColor(backgroundColor as any);

  const validMessages = messages.filter(Boolean);
  for (const message of validMessages) {
    normalizeMessage(message);
  }

  for (let i = 0; i < validMessages.length; i++) {
    const prevSame = i > 0 && validMessages[i - 1].chatId === validMessages[i].chatId;
    const nextSame = i < validMessages.length - 1 && validMessages[i + 1].chatId === validMessages[i].chatId;
    (validMessages[i] as any).groupPos = prevSame && nextSame ? "middle" : prevSame ? "last" : nextSame ? "first" : "single";
    if (nextSame) validMessages[i].avatar = false;
  }

  const CONCURRENCY = 3;
  const quoteImages: any[] = new Array(validMessages.length).fill(null);
  let running = 0;
  let nextIndex = 0;

  await new Promise<void>((resolve) => {
    function runNext() {
      while (running < CONCURRENCY && nextIndex < validMessages.length) {
        const index = nextIndex++;
        running++;
        quoteGenerate
          .generate(background.colorOne, background.colorTwo, validMessages[index], paramWidth || 512, paramHeight || 512, scale, emojiBrand)
          .then((canvas: any) => {
            if (canvas) quoteImages[index] = canvas;
            else console.warn("Failed to generate quote for message, skipping");
          })
          .catch((error: any) => {
            console.error("Error generating quote for message:", error.message);
          })
          .finally(() => {
            running--;
            if (nextIndex >= validMessages.length && running === 0) resolve();
            else runNext();
          });
      }
      if (validMessages.length === 0) resolve();
    }
    runNext();
  });

  const pairs = validMessages.map((message, i) => ({ message, image: quoteImages[i] })).filter((p) => p.image);
  const filteredImages = pairs.map((p) => p.image);

  if (filteredImages.length === 0) throw new Error("empty_messages");

  let canvasQuote: any;

  if (filteredImages.length > 1) {
    let width = 0;
    let height = 0;
    for (const img of filteredImages) {
      if (img.width > width) width = img.width;
      height += img.height;
    }

    const margins: number[] = [];
    let totalMargin = 0;
    for (let index = 0; index < pairs.length - 1; index++) {
      const grouped = pairs[index].message.chatId === pairs[index + 1].message.chatId;
      const m = (grouped ? 2 : 6) * scale;
      margins.push(m);
      totalMargin += m;
    }

    const canvas = createCanvas(width, height + totalMargin);
    const canvasCtx = canvas.getContext("2d");

    let imageY = 0;
    for (let index = 0; index < filteredImages.length; index++) {
      canvasCtx.drawImage(filteredImages[index], 0, imageY);
      imageY += filteredImages[index].height + (margins[index] || 0);
    }
    canvasQuote = canvas;
  } else {
    canvasQuote = filteredImages[0];
  }

  let quoteImage: Buffer;

  if (type === "quote") {
    const downPadding = 75;
    const maxWidth = 512;
    const maxHeight = 512;

    const imageQuoteSharp = sharp(canvasQuote.toBuffer());
    if (canvasQuote.height > canvasQuote.width) imageQuoteSharp.resize({ height: maxHeight });
    else imageQuoteSharp.resize({ width: maxWidth });
    const canvasImage = await loadImage(await imageQuoteSharp.toBuffer());

    const canvasPadding = createCanvas(canvasImage.width, canvasImage.height + downPadding);
    const canvasPaddingCtx = canvasPadding.getContext("2d");
    canvasPaddingCtx.drawImage(canvasImage, 0, 0);

    const imageSharp = sharp(canvasPadding.toBuffer());
    if (canvasPadding.height >= canvasPadding.width) imageSharp.resize({ height: maxHeight });
    else imageSharp.resize({ width: maxWidth });

    if (format === "png") quoteImage = await imageSharp.png().toBuffer();
    else quoteImage = await imageSharp.webp({ lossless: true, force: true }).toBuffer();
  } else {
    quoteImage = canvasQuote.toBuffer();
  }

  let width: number, height: number;
  if (type === "quote") {
    const meta = await sharp(quoteImage).metadata();
    width = meta.width || 0;
    height = meta.height || 0;
  } else {
    width = canvasQuote.width;
    height = canvasQuote.height;
  }

  return { image: quoteImage, type: type || "png", width, height };
}
