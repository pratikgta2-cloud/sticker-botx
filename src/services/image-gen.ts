import { POLLINATIONS_IMAGE } from "../config.js";

/**
 * Generate a Pollinations image URL.
 * @param model - Pollinations model to use
 */
export function generateImage(prompt: string, disableEnhance = false, model = "turbo"): string {
  const encoded = encodeURIComponent(prompt);
  const seed = Date.now() % 2147483647;
  return `${POLLINATIONS_IMAGE}/${encoded}?model=${model}&width=512&height=512&nologo=true&seed=${seed}&enhance=false&safe=true`;
}

const TURBO_TIMEOUT_MS = 12000;  // fast path: single turbo request (~4s when not queued)
const RACE_TIMEOUT_MS = 12000;   // per-model wait while racing (avoids 429s from parallel burst)
const FALLBACK_TIMEOUT_MS = 15000; // slower solo attempts when everything raced fails

/**
 * Ultra-fast image downloader.
 * Strategy (to beat Pollinations queueing + rate limits):
 *  1. Single `turbo` request first — fast (~4s), no parallel burst so no 429.
 *  2. If that fails/times out, race the remaining models with Promise.any and
 *     abort all losers the moment one succeeds.
 *  3. Solo fallback on the primary URL, then flux-pro.
 * Returns the first successful buffer.
 */
export async function downloadImage(url: string, prompt?: string, disableEnhance = false): Promise<Buffer> {
  const userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

  const controllers = new Set<AbortController>();

  const fetchWithTimeout = async (targetUrl: string, label: string, timeoutMs: number): Promise<Buffer> => {
    const controller = new AbortController();
    controllers.add(controller);
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(targetUrl, {
        headers: { "User-Agent": userAgent },
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`[${label}] Status ${res.status}`);
      const arrayBuffer = await res.arrayBuffer();
      const buf = Buffer.from(arrayBuffer);
      if (buf.length < 1000) throw new Error(`[${label}] Buffer too small (${buf.length} bytes)`);
      return buf;
    } finally {
      clearTimeout(timer);
      controllers.delete(controller);
    }
  };

  // Abort every in-flight request once the race has a winner.
  const abortAll = () => {
    for (const c of controllers) c.abort();
    controllers.clear();
  };

  if (prompt) {
    // Fast path: single turbo request with a short backoff retry on transient 429s.
    // No parallel burst, so it avoids Pollinations rate-limit 429s.
    const fastUrl = generateImage(prompt, disableEnhance, "turbo");
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt > 0) await new Promise((r) => setTimeout(r, 1500));
      try {
        const buf = await fetchWithTimeout(fastUrl, "TURBO", TURBO_TIMEOUT_MS);
        console.log(`[Image-Gen] Fast turbo path succeeded, buffer: ${buf.length} bytes`);
        return buf;
      } catch (turboErr: any) {
        console.warn(`[Image-Gen] Fast turbo attempt ${attempt + 1} failed:`, turboErr.message);
      }
    }

    // Fallback race — first SUCCESS wins, losers are aborted
    const models = ["flux-realism", "flux", "sana"];
    const racePromises = models.map((model) => {
      const modelUrl = generateImage(prompt, disableEnhance, model);
      return fetchWithTimeout(modelUrl, model.toUpperCase(), RACE_TIMEOUT_MS);
    });

    try {
      const buffer = await Promise.any(racePromises);
      abortAll();
      console.log(`[Image-Gen] Promise.any race succeeded, buffer: ${buffer.length} bytes`);
      return buffer;
    } catch (aggregateErr: any) {
      abortAll();
      console.error("[Image-Gen] All parallel models failed:", aggregateErr?.errors?.map((e: any) => e.message));
    }
  }

  // Fallback: try primary URL directly
  try {
    const buf = await fetchWithTimeout(url, "Fallback-Primary", FALLBACK_TIMEOUT_MS);
    return buf;
  } catch (fallbackErr: any) {
    console.error("[Image-Gen] Primary fallback failed:", fallbackErr.message);
  }

  // Last resort: flux-pro model
  if (prompt) {
    try {
      const lastUrl = generateImage(prompt, disableEnhance, "flux-pro");
      const buf = await fetchWithTimeout(lastUrl, "Fallback-FluxPro", FALLBACK_TIMEOUT_MS);
      return buf;
    } catch (e: any) {
      console.error("[Image-Gen] flux-pro fallback failed:", e.message);
    }
  }

  throw new Error("Image generation failed after all attempts. Try again!");
}

import { callAIWithFallback, VISION_PROVIDERS } from "./ai-client.js";

/**
 * Checks if a generated image buffer contains NSFW content using Vision AI.
 * Returns true if the image is detected as NSFW.
 */
export async function checkImageNSFW(buffer: Buffer): Promise<boolean> {
  try {
    const base64 = buffer.toString("base64");
    
    const messages = [
      { 
        role: "system", 
        content: "You are a strict NSFW detector. Analyze the image and reply with ONLY 'YES' if the image contains nudity, explicit sexual content, gore, or highly inappropriate material. Reply with ONLY 'NO' if it is safe. Do not include any other text." 
      },
      { 
        role: "user", 
        content: [
          { type: "text", text: "Is this image NSFW?" },
          { type: "image_url", image_url: { url: `data:image/jpeg;base64,${base64}` } }
        ]
      }
    ];

    const result = await callAIWithFallback(VISION_PROVIDERS, messages, { temperature: 0.1, maxTokens: 10 }, "NSFW-Check", 12000);
    const text = result.trim().toUpperCase();
    return text.includes("YES") || text.startsWith("YES");
  } catch (err) {
    console.error("[NSFW-Check] Failed to check image:", err);
    return false; // Fail open to not block users if AI APIs are down
  }
}
