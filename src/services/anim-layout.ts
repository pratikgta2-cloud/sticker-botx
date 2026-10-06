import sharp from "sharp";
import { callAIRace, PROVIDERS } from "./ai-client.js";

/**
 * Visual Layout & Alignment Intelligence Engine for /ani text overlays.
 *
 * Prevents text from colliding with or obscuring characters, faces, or subjects
 * by analyzing alpha transparency masks, subject bounding boxes, and vision AI.
 */

export interface LayoutAnalysis {
  recommendedPosition: "top" | "bottom" | "center" | "top_banner" | "bottom_badge";
  safeY: number;          // Safe Y coordinate (0-512)
  subjectBBox: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    width: number;
    height: number;
  } | null;
  topClearance: number;   // Pixels available above subject head
  bottomClearance: number;// Pixels available below subject feet
  isFullBleed: boolean;   // True if photo has no transparency
}

/**
 * Analyzes alpha channel geometry and subject bounding box in sub-millisecond time.
 */
export async function analyzeImageLayout(imageBuffer: Buffer): Promise<LayoutAnalysis> {
  try {
    const { data, info } = await sharp(imageBuffer)
      .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .raw()
      .toBuffer({ resolveWithObject: true });

    const width = info.width;
    const height = info.height;
    const channels = info.channels;

    if (channels < 4) {
      // Opaque photo (no alpha channel): default safe header placement
      return {
        recommendedPosition: "top",
        safeY: 65,
        subjectBBox: null,
        topClearance: 0,
        bottomClearance: 0,
        isFullBleed: true,
      };
    }

    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;
    let totalSubjectPixels = 0;
    let topPixels = 0;
    let bottomPixels = 0;

    for (let y = 0; y < height; y++) {
      const rowOffset = y * width * channels;
      for (let x = 0; x < width; x++) {
        const alpha = data[rowOffset + x * channels + 3];
        if (alpha > 40) {
          totalSubjectPixels++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;

          if (y < 160) topPixels++;
          else if (y > 352) bottomPixels++;
        }
      }
    }

    // Empty transparent image (standalone text)
    if (totalSubjectPixels === 0 || minX > maxX) {
      return {
        recommendedPosition: "center",
        safeY: 256,
        subjectBBox: null,
        topClearance: 256,
        bottomClearance: 256,
        isFullBleed: false,
      };
    }

    const topClearance = minY;
    const bottomClearance = height - maxY;

    const bbox = {
      minX, maxX, minY, maxY,
      width: maxX - minX,
      height: maxY - minY,
    };

    // Decision Logic:
    // 1. If subject has comfortable head clearance (>= 80px at top), top is ideal and protects the face
    if (topClearance >= 80) {
      return {
        recommendedPosition: "top",
        safeY: Math.max(48, Math.round(minY * 0.48)),
        subjectBBox: bbox,
        topClearance,
        bottomClearance,
        isFullBleed: false,
      };
    }

    // 2. If top is crowded (character head near the very top), but bottom has good clearance (>= 80px)
    if (bottomClearance >= 80) {
      return {
        recommendedPosition: "bottom",
        safeY: Math.min(465, Math.round(maxY + (height - maxY) * 0.52)),
        subjectBBox: bbox,
        topClearance,
        bottomClearance,
        isFullBleed: false,
      };
    }

    // 3. Character spans nearly top to bottom: pick whichever side has fewer pixels
    if (topPixels <= bottomPixels) {
      return {
        recommendedPosition: "top_banner",
        safeY: 55,
        subjectBBox: bbox,
        topClearance,
        bottomClearance,
        isFullBleed: false,
      };
    } else {
      return {
        recommendedPosition: "bottom_badge",
        safeY: 460,
        subjectBBox: bbox,
        topClearance,
        bottomClearance,
        isFullBleed: false,
      };
    }
  } catch (err) {
    // Fallback safe top alignment
    return {
      recommendedPosition: "top",
      safeY: 65,
      subjectBBox: null,
      topClearance: 65,
      bottomClearance: 65,
      isFullBleed: false,
    };
  }
}

export type SafeLayoutPosition = "top" | "bottom" | "center" | "top_banner" | "bottom_badge";

/**
 * Optional Vision AI analysis for complex photos/stickers to ensure the caption
 * never obstructs human faces, pet faces, or focal elements.
 */
export async function getVisionLayout(
  imageBuffer: Buffer,
  textValue: string
): Promise<SafeLayoutPosition> {
  try {
    const analysis = await analyzeImageLayout(imageBuffer);
    if (!analysis.isFullBleed) {
      return analysis.recommendedPosition;
    }

    // For full-bleed solid images, ask lightweight fast Vision AI
    const base64Jpg = (await sharp(imageBuffer).resize(256, 256).jpeg({ quality: 60 }).toBuffer()).toString("base64");
    const prompt = `You are a sticker graphic designer. We are overlaying the text "${textValue}" on this image.
Where is the empty background space where the text will NOT cover faces or the main subject?
Reply with ONLY ONE word: "top" or "bottom".`;

    const res = await Promise.race([
      callAIRace(
        [
          PROVIDERS.openrouter("google/gemini-2.0-flash-001"),
          PROVIDERS.openrouter("meta-llama/llama-3.2-11b-vision-instruct:free"),
        ],
        [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: `data:image/jpeg;base64,${base64Jpg}` } },
            ],
          },
        ],
        { temperature: 0.1, maxTokens: 10 }
      ),
      new Promise<null>((r) => setTimeout(() => r(null), 2000)),
    ]);

    if (res && typeof res === "string") {
      const lower = res.toLowerCase().trim();
      if (lower.includes("bottom")) return "bottom";
      if (lower.includes("top")) return "top";
    }

    return analysis.recommendedPosition;
  } catch {
    return "top";
  }
}
