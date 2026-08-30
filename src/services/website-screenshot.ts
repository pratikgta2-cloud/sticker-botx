import crypto from "crypto";

export interface ScreenshotOptions {
  fullPage?: boolean;
  isMobile?: boolean;
  darkMode?: boolean;
  width?: number;
  height?: number;
}

export interface ScreenshotResult {
  buffer: Buffer;
  title?: string;
  description?: string;
  url: string;
  domain: string;
  fullPage: boolean;
  isMobile: boolean;
  darkMode: boolean;
  engine: "microlink" | "wordpress" | "thum";
  contentType: "image/png" | "image/jpeg";
  renderDurationMs: number;
}

// Memory cache for session state (URL + options) by short 8-char ID
interface SessionState {
  url: string;
  fullPage: boolean;
  isMobile: boolean;
  darkMode: boolean;
  createdAt: number;
}

const stateCache = new Map<string, SessionState>();
const MAX_CACHE_ENTRIES = 500;

export function saveScreenshotSession(url: string, options: ScreenshotOptions): string {
  const id = crypto.randomBytes(4).toString("hex");
  
  if (stateCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = stateCache.keys().next().value;
    if (oldestKey) stateCache.delete(oldestKey);
  }

  stateCache.set(id, {
    url,
    fullPage: Boolean(options.fullPage),
    isMobile: Boolean(options.isMobile),
    darkMode: Boolean(options.darkMode),
    createdAt: Date.now(),
  });

  return id;
}

export function getScreenshotSession(id: string): SessionState | undefined {
  return stateCache.get(id);
}

// Regex to extract URLs from text
const URL_REGEX = /(?:https?:\/\/|www\.)[^\s<>"'`]+|[a-zA-Z0-9][-a-zA-Z0-9]{0,62}\.[a-zA-Z]{2,}(?:\/[^\s<>"'`]*)?/i;

// SSRF prevention: Check for local / private / loopback IP or hostnames
function isPrivateHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal") ||
    lower === "0.0.0.0" ||
    lower === "127.0.0.1" ||
    lower === "::1"
  ) {
    return true;
  }

  // Private IPv4 ranges
  if (/^127\.\d+\.\d+\.\d+$/.test(lower)) return true;
  if (/^10\.\d+\.\d+\.\d+$/.test(lower)) return true;
  if (/^192\.168\.\d+\.\d+$/.test(lower)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(lower)) return true;
  if (/^169\.254\.\d+\.\d+$/.test(lower)) return true; // Link-local / AWS metadata

  return false;
}

export function extractTargetUrl(text?: string | null): string | null {
  if (!text) return null;
  const match = text.match(URL_REGEX);
  if (!match) return null;

  let raw = match[0].trim();
  if (!/^https?:\/\//i.test(raw)) {
    raw = "https://" + raw;
  }

  try {
    const parsed = new URL(raw);
    if (!["http:", "https:"].includes(parsed.protocol)) return null;
    if (isPrivateHost(parsed.hostname)) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export function parseScreenshotFlags(rawText: string): { cleanUrl: string | null; options: ScreenshotOptions } {
  let text = rawText.trim();
  const options: ScreenshotOptions = {
    fullPage: false,
    isMobile: false,
    darkMode: false,
  };

  // Check for flags in text
  if (/\b(?:full|fullpage|fp|all|scroll)\b/i.test(text)) {
    options.fullPage = true;
    text = text.replace(/\b(?:full|fullpage|fp|all|scroll)\b/gi, "").trim();
  }

  if (/\b(?:mobile|phone|m|android|ios)\b/i.test(text)) {
    options.isMobile = true;
    text = text.replace(/\b(?:mobile|phone|m|android|ios)\b/gi, "").trim();
  }

  if (/\b(?:dark|night|black|darkmode)\b/i.test(text)) {
    options.darkMode = true;
    text = text.replace(/\b(?:dark|night|black|darkmode)\b/gi, "").trim();
  }

  const cleanUrl = extractTargetUrl(text);
  return { cleanUrl, options };
}

async function fetchBufferWithTimeout(url: string, timeoutMs = 25000): Promise<Buffer> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        "Accept": "image/webp,image/apng,image/png,image/*,*/*;q=0.8",
      },
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }

    const arrayBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    if (buf.length < 500) {
      throw new Error("Received empty or invalid image buffer");
    }
    return buf;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Capture a website screenshot using pure serverless APIs with fallback cascade:
 * 1. Microlink HQ Engine (Full Page, Mobile, Dark Mode, Metadata)
 * 2. WordPress mshots CDN Engine (Fast & reliable fallback)
 * 3. Thum.io Engine (Secondary fallback)
 */
export async function captureWebsiteScreenshot(
  targetUrl: string,
  options: ScreenshotOptions = {}
): Promise<ScreenshotResult> {
  const startTime = Date.now();
  let domain = "webpage";
  try {
    domain = new URL(targetUrl).hostname.replace(/^www\./, "");
  } catch {}

  const fullPage = Boolean(options.fullPage);
  const isMobile = Boolean(options.isMobile);
  const darkMode = Boolean(options.darkMode);

  // ═══════════════════════════════════════
  // Engine 1: Microlink API (HQ Edge Browser)
  // ═══════════════════════════════════════
  try {
    const params = new URLSearchParams();
    params.set("url", targetUrl);
    params.set("screenshot", "true");
    params.set("meta", "true");

    if (fullPage) {
      params.set("screenshot.fullPage", "true");
    }

    if (isMobile) {
      params.set("viewport.isMobile", "true");
      params.set("viewport.width", "390");
      params.set("viewport.height", "844");
      params.set("viewport.deviceScaleFactor", "2");
    } else {
      params.set("viewport.width", "1280");
      params.set("viewport.height", "800");
    }

    if (darkMode) {
      params.set("colorScheme", "dark");
    }

    const apiUrl = `https://api.microlink.io/?${params.toString()}`;
    const apiRes = await fetch(apiUrl, {
      signal: AbortSignal.timeout(18000),
      headers: { "User-Agent": "PawPawBot/1.0" },
    });

    if (apiRes.ok) {
      const data: any = await apiRes.json();
      const screenshotUrl = data?.data?.screenshot?.url;
      const title = data?.data?.title || undefined;
      const description = data?.data?.description || undefined;

      if (screenshotUrl && typeof screenshotUrl === "string") {
        const buffer = await fetchBufferWithTimeout(screenshotUrl, 15000);
        return {
          buffer,
          title,
          description,
          url: targetUrl,
          domain,
          fullPage,
          isMobile,
          darkMode,
          engine: "microlink",
          contentType: "image/png",
          renderDurationMs: Date.now() - startTime,
        };
      }
    }
  } catch (err: any) {
    console.warn(`[Screenshot] Engine 1 (Microlink) failed for ${targetUrl}:`, err.message);
  }

  // ═══════════════════════════════════════
  // Engine 2: WordPress mshots CDN Engine
  // ═══════════════════════════════════════
  try {
    const w = isMobile ? 480 : 1280;
    const h = isMobile ? 800 : 800;
    const wpUrl = `https://s.wordpress.com/mshots/v1/${encodeURIComponent(targetUrl)}?w=${w}&h=${h}`;
    const buffer = await fetchBufferWithTimeout(wpUrl, 15000);

    return {
      buffer,
      url: targetUrl,
      domain,
      fullPage: false, // mshots only captures viewport
      isMobile,
      darkMode,
      engine: "wordpress",
      contentType: "image/jpeg",
      renderDurationMs: Date.now() - startTime,
    };
  } catch (err: any) {
    console.warn(`[Screenshot] Engine 2 (WordPress) failed for ${targetUrl}:`, err.message);
  }

  // ═══════════════════════════════════════
  // Engine 3: Thum.io Engine
  // ═══════════════════════════════════════
  try {
    let thumUrl = "https://image.thum.io/get/";
    if (fullPage) {
      thumUrl += "fullpage/";
    } else {
      thumUrl += isMobile ? "width/480/crop/800/" : "width/1280/crop/800/";
    }
    thumUrl += targetUrl;

    const buffer = await fetchBufferWithTimeout(thumUrl, 15000);

    return {
      buffer,
      url: targetUrl,
      domain,
      fullPage,
      isMobile,
      darkMode,
      engine: "thum",
      contentType: "image/png",
      renderDurationMs: Date.now() - startTime,
    };
  } catch (err: any) {
    console.warn(`[Screenshot] Engine 3 (Thum.io) failed for ${targetUrl}:`, err.message);
  }

  throw new Error("Unable to capture website preview. The website might be unreachable, blocking automated requests, or offline.");
}
