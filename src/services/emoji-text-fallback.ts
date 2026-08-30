import sharp from "sharp";
import { downloadImage } from "./image-gen.js";
import { callAIRace, PROVIDERS } from "./ai-client.js";

const SYSTEM_PROMPT = `You are a smart 3D emoji sticker prompt designer. Your job is to analyze the user's text and output a JSON object containing the mode and the final prompt.

You MUST reply with ONLY valid JSON, no markdown, no explanation. Format:
{"mode":"preserve"|"enhance","prompt":"<final prompt>"}

## MODE DETECTION RULES:

**PRESERVE mode** — Use when the user wants SPECIFIC TEXT/WORDS rendered on the 3D sticker (e.g. "write Boss on shield", "name Alex on tag", "King text"):
- Keep the user's EXACT text/names in double quotes within the prompt.
- Describe a cute glossy 3D cartoon/claymation character or object showing this text.
- Add "exact text rendering, clear readable typography, sharp text edges" to the prompt.
- Always end with: isolated on solid black background, 3D render, claymation style.
- Example input: "write Boss on shield"
- Example output: {"mode":"preserve","prompt":"A cute glossy 3D claymation shield with the text \\"Boss\\" written on it, exact text rendering, clear readable typography, sharp text edges, vibrant colors, isolated on solid black background, 3D render, claymation style"}

**ENHANCE mode** — Use for general objects/emotions (e.g. "angry cat", "police car", "superman"):
- Expand into a detailed, vivid, creative 3D cartoon/claymation description.
- Use words like: cute, 3D glossy sticker, shiny plastic/clay textures, vibrant colors.
- Keep the description short (between 15 to 25 words).
- Always end with: isolated on solid black background, 3D render, claymation style.
- Example input: "angry cat"
- Example output: {"mode":"enhance","prompt":"A cute angry fluffy cat mascot sticker with big expressive eyes, shiny plastic textures, vibrant colors, isolated on solid black background, 3D render, claymation style"}`;

interface EmojiPromptResult {
  prompt: string;
  disableEnhance: boolean;
}

async function generateEmojiPrompt(userInput: string): Promise<EmojiPromptResult> {
  try {
    const response = await callAIRace(
      [PROVIDERS.mistral(), PROVIDERS.groq(), PROVIDERS.cerebras()],
      [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userInput },
      ],
      { temperature: 0.4, maxTokens: 200 },
      "EmojiTextRouter"
    );

    // Parse JSON
    let jsonStr = response.trim();
    if (jsonStr.startsWith("```")) {
      jsonStr = jsonStr.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "");
    }

    const parsed = JSON.parse(jsonStr);
    const mode = parsed.mode === "preserve" ? "preserve" : "enhance";
    const prompt = (parsed.prompt || userInput).replace(/^["']|["']$/g, "");

    console.log(`[EmojiTextRouter] Mode: ${mode} | Prompt: "${prompt.substring(0, 80)}..."`);

    return {
      prompt,
      disableEnhance: mode === "preserve",
    };
  } catch (err: any) {
    console.error("[EmojiTextRouter] LLM translation failed, falling back to raw prompt:", err.message);
    return {
      prompt: `A cute glossy 3D cartoon ${userInput}, vibrant colors, big expressive eyes, isolated on solid black background, 3D render, claymation style`,
      disableEnhance: false,
    };
  }
}

async function generateImageFromPollinations(prompt: string, disableEnhance: boolean): Promise<Buffer> {
  const seed = Math.floor(Math.random() * 2147483647);
  const enhanceParam = disableEnhance ? "&enhance=false" : "";
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?model=flux&width=512&height=512&nologo=true&seed=${seed}${enhanceParam}`;
  const buf = await downloadImage(url);
  if (!buf || buf.length < 100) throw new Error("POLLINATIONS_FAILED");
  return buf;
}

export async function processStickerImage(imageBuffer: Buffer): Promise<Buffer> {
  const W = 512;
  const H = 512;

  const { data, info } = await sharp(imageBuffer)
    .resize(W, H, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 1 } })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const pixels = Buffer.from(data);

  // Chroma key: make near-black pixels transparent
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i] < 40 && pixels[i + 1] < 40 && pixels[i + 2] < 40) {
      pixels[i + 3] = 0;
    }
  }

  const keyed = sharp(pixels, { raw: { width: W, height: H, channels: 4 } });

  // Add black outline using morphology dilation
  try {
    const mask = Buffer.alloc(pixels.length);
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] > 0) {
        mask[i + 3] = 255;
      }
    }

    const maskPng = await sharp(mask, { raw: { width: W, height: H, channels: 4 } })
      .png()
      .toBuffer();

    const dilated = await (sharp(maskPng) as any)
      .morphology("dilate", {
        kernel: {
          width: 7,
          height: 7,
          kernel: [
            0, 0, 1, 1, 1, 0, 0,
            0, 1, 1, 1, 1, 1, 0,
            1, 1, 1, 1, 1, 1, 1,
            1, 1, 1, 1, 1, 1, 1,
            1, 1, 1, 1, 1, 1, 1,
            0, 1, 1, 1, 1, 1, 0,
            0, 0, 1, 1, 1, 0, 0,
          ],
          scale: 1,
        },
      })
      .webp({ quality: 95, effort: 0 })
      .toBuffer();

    const result = await sharp(dilated)
      .composite([
        {
          input: await keyed.webp({ quality: 95, effort: 0 }).toBuffer(),
          top: 0,
          left: 0,
        },
      ])
      .webp({ quality: 95, effort: 0 })
      .toBuffer();

    return result;
  } catch {
    // Fallback: return keyed image without outline
    return keyed
      .webp({ quality: 95, effort: 0 })
      .toBuffer();
  }
}

export default async function generateEmojiFromText(text: string): Promise<Buffer> {
  const { prompt, disableEnhance } = await generateEmojiPrompt(text);
  const imageBuffer = await generateImageFromPollinations(prompt, disableEnhance);
  return processStickerImage(imageBuffer);
}
