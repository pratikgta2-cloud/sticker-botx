import { callAIRace, PROVIDERS } from "./ai-client.js";

export interface EnhancedPromptResult {
  /** The final optimized prompt to send to image generation */
  enhancedPrompt: string;
  /** If true, disable Pollinations' built-in prompt enhancement */
  disablePollinationsEnhance: boolean;
  /** Whether the prompt was preserved (text-specific) or enhanced (creative) */
  mode: "preserve" | "enhance";
}

const SYSTEM_PROMPT = `You are a smart image-generation prompt router. Your job is to analyze the user's prompt and decide the best strategy.

You MUST reply with ONLY valid JSON, no markdown, no explanation. Format:
{"mode":"preserve"|"enhance","prompt":"<final prompt>","textElements":["<extracted text>"]}

## MODE DETECTION RULES:

**PRESERVE mode** — Use when the user wants SPECIFIC TEXT rendered in the image:
- Keywords: "write", "text", "name", "likhna", "likho", "likh", "letter", "word", "title", "quote", "caption", "label"
- Pattern: specific names/words that must appear visually (e.g. "King", "Boss", "I love you")
- Hindi/Urdu text prompts that reference writing text on something

**ENHANCE mode** — Use for general creative/artistic prompts:
- Scenes, landscapes, objects, characters without specific text requirements
- e.g. "cyberpunk city", "a cute cat", "anime girl"

## OUTPUT RULES:

### For PRESERVE mode:
- Keep the user's EXACT text/names in double quotes within the prompt
- Add ONLY rendering instructions: font style, placement, lighting, style
- Add "exact text rendering, clear readable typography, sharp text edges" to the prompt
- textElements: array of the exact text strings that must appear
- Example input: "write King on someone's body"
- Example output: {"mode":"preserve","prompt":"A person with the text \\"King\\" written on their body in bold artistic lettering, exact text rendering, clear readable typography, sharp text edges, dramatic lighting, photorealistic","textElements":["King"]}

### For ENHANCE mode:
- Expand into a detailed, vivid, creative image generation prompt
- Add: lighting, mood, style, composition, colors, texture, camera angle, atmosphere
- Keep under 100 words
- textElements: empty array []
- Example input: "cyberpunk city"
- Example output: {"mode":"enhance","prompt":"A sprawling cyberpunk cityscape at night with towering neon-lit skyscrapers, holographic billboards, flying cars, rain-soaked streets reflecting vibrant pink and blue neon lights, cinematic atmosphere, 8K photorealistic rendering, ultra detailed","textElements":[]}`;

/**
 * Fast prompt router — decides whether to enhance or preserve the prompt instantly in 0ms.
 * For text-specific prompts (names, quotes), preserves exact text and disables Pollinations enhancement.
 * For creative prompts, uses Pollinations built-in fast prompt enhancement.
 */
export async function enhancePrompt(simplePrompt: string): Promise<EnhancedPromptResult> {
  const prompt = simplePrompt.trim();

  // Instant regex check for text-rendering requests (names, quotes, letters)
  const textKeywordsRegex = /(?:write|text|name|likhna|likho|likh|letter|word|title|quote|caption|label|saying|written|naam|banao|"|')/i;
  const hasTextRequest = textKeywordsRegex.test(prompt);

  if (hasTextRequest) {
    return {
      enhancedPrompt: `${prompt}, exact readable text rendering, clear typography, sharp edges, 8k, photorealistic`,
      disablePollinationsEnhance: true,
      mode: "preserve",
    };
  }

  // Creative prompt: use fast instant quality expansion (Pollinations handles enhance=true server side)
  return {
    enhancedPrompt: `${prompt}, 8k resolution, highly detailed, vibrant colors, cinematic lighting, masterpiece`,
    disablePollinationsEnhance: false,
    mode: "enhance",
  };
}
