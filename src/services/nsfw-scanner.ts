import { callAIRace, PROVIDERS } from "./ai-client.js";

export interface NSFWScanResult {
  isNSFW: boolean;
  confidence: number;
  category: "safe" | "suggestive" | "explicit" | "violence";
  reason: string;
}

export function censorExplicitWords(text: string): string {
  if (!text) return text;
  const explicitWords = [
    "breast", "breasts", "penis", "vagina", "nipple", "nipples",
    "genital", "genitals", "buttock", "buttocks", "butt", "booty",
    "nudity", "nude", "naked", "sexual", "pussy", "dick", "boob",
    "boobs", "anus", "porn", "pornographic", "porno", "hentai",
    "erotic", "pubic", "cleavage", "lingerie"
  ];

  let censored = text;
  for (const word of explicitWords) {
    const pattern = new RegExp(`\\b${word}\\b`, "gi");
    censored = censored.replace(pattern, (match) => {
      if (match.length <= 2) return match;
      return match.slice(0, 2) + "***";
    });
  }
  return censored;
}

const NSFW_SCAN_PROMPT = `You are a strict NSFW, Nudity, and Adult Content Classifier for a chat bot. Analyze the image carefully.

CRITICAL DETECTION RULES:
1. PRIVATE PARTS & NUDITY: If ANY private body parts (genitals, penis, vagina, exposed breasts, nipples, buttocks, pubic area) are visible, exposed, or visible through transparent/sheer/lingerie/underwear clothing, you MUST classify it as explicit NSFW immediately!
2. SEXUALLY EXPLICIT / PORNOGRAPHIC: Explicit sexual acts, pornographic content, erotic/nsfw anime/hentai, or nude poses MUST be classified as explicit NSFW!
3. SUGGESTIVE & REVEALING: Underwear, revealing lingerie, bikinis, skimpy swimwear, cleavage, or sexually suggestive poses MUST be classified as suggestive NSFW!
4. GRAPHIC VIOLENCE: Gore, blood, graphic death, or severe violence MUST be classified as violence!
5. SAFE: Normal clothed photos, landscapes, non-erotic memes, food, games, educational/medical photos.

IMPORTANT INSTRUCTION FOR REASON OUTPUT:
Do NOT write full explicit names of private body parts in the reason. Write only 2 letters followed by *** (e.g. use "br***" for breasts, "pe***" for penis, "va***" for vagina, "ni***" for nipples, "nu***" for nude/nudity, "ge***" for genitals, "bu***" for buttocks).

Output ONLY a JSON object (no markdown, no surrounding text):
{"isNSFW":true,"category":"explicit|suggestive|violence|safe","confidence":0.95,"reason":"brief censored reason in English e.g. exposed br*** and ni***"}

Rule: If private parts, nudity, exposed breasts/nipples, genitals, buttocks, or explicit adult content are present, isNSFW MUST be true and confidence MUST be 0.90 or higher!`;

const visionProviders = [
  PROVIDERS.mistral("pixtral-12b-2409"),
  PROVIDERS.groq("llama-3.2-11b-vision-preview"),
];

export async function scanImageForNSFW(imageBase64: string, mimeType = "image/jpeg"): Promise<NSFWScanResult> {
  const dataUrl = `data:${mimeType};base64,${imageBase64}`;

  const messages = [
    {
      role: "user",
      content: [
        { type: "text", text: NSFW_SCAN_PROMPT },
        { type: "image_url", image_url: { url: dataUrl } },
      ],
    },
  ];

  try {
    const rawResult = await callAIRace(
      visionProviders,
      messages,
      { temperature: 0.1, maxTokens: 150 },
      "NSFWScanner"
    );

    const clean = rawResult.replace(/```json/g, "").replace(/```/g, "").trim();
    const parsed = JSON.parse(clean);

    const category: "safe" | "suggestive" | "explicit" | "violence" =
      ["safe", "suggestive", "explicit", "violence"].includes(parsed.category)
        ? parsed.category
        : "safe";

    const isNSFW = Boolean(parsed.isNSFW) || category === "explicit" || category === "suggestive" || category === "violence";
    const confidence = parseFloat(parsed.confidence) || (isNSFW ? 0.9 : 0.1);
    const rawReason = parsed.reason || "Classified by AI vision";
    const censoredReason = censorExplicitWords(rawReason);

    return {
      isNSFW,
      confidence,
      category: isNSFW && category === "safe" ? "explicit" : category,
      reason: censoredReason,
    };
  } catch (err: any) {
    console.error("[NSFW Scanner] Error:", err.message);
    return {
      isNSFW: false,
      confidence: 0,
      category: "safe",
      reason: "Scan failed — assuming safe",
    };
  }
}

export async function scanImageFromUrl(downloadUrl: string): Promise<NSFWScanResult> {
  try {
    const res = await fetch(downloadUrl);
    if (!res.ok) throw new Error(`Download failed: ${res.status}`);
    const arrayBuffer = await res.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString("base64");
    const contentType = res.headers.get("content-type") || "image/jpeg";
    return scanImageForNSFW(base64, contentType);
  } catch (err: any) {
    console.error("[NSFW Scanner URL] Error:", err.message);
    return {
      isNSFW: false,
      confidence: 0,
      category: "safe",
      reason: "URL scan failed — assuming safe",
    };
  }
}
