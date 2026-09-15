// Enhanced regex matching all IG video formats (reel, reels, p, tv, share)
const INSTAGRAM_RE = /https?:\/\/(?:www\.)?(?:instagram\.com\/(?:reel|reels|p|tv|share\/reel)\/[a-zA-Z0-9_-]+|instagr\.am\/[a-zA-Z0-9_-]+)/i;

export function extractInstagramUrl(text: string): string | null {
  if (!text) return null;
  const match = text.match(INSTAGRAM_RE);
  return match ? cleanInstagramUrl(match[0]) : null;
}

export function cleanInstagramUrl(url: string): string {
  try {
    const u = new URL(url);
    let pathname = u.pathname;
    if (pathname.startsWith("/reels/")) {
      pathname = pathname.replace("/reels/", "/reel/");
    }
    return `${u.protocol}//${u.host}${pathname}`;
  } catch {
    return url.split("?")[0];
  }
}

async function fetchVideoBuffer(videoUrl: string, customHeaders?: Record<string, string>, timeoutMs: number = 25000): Promise<Buffer> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(videoUrl, {
      signal: controller.signal,
      headers: {
        "User-Agent": "TelegramBot (like TwitterBot)",
        "Accept": "*/*",
        "Accept-Encoding": "gzip, deflate, br",
        "Connection": "keep-alive",
        ...customHeaders,
      },
    });

    if (!res.ok) throw new Error(`HTTP ${res.status} fetching video content`);
    const arrayBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    if (buf.length < 1000) throw new Error("Downloaded file too small to be valid video");
    return buf;
  } finally {
    clearTimeout(timer);
  }
}

export async function downloadInstagramReel(url: string): Promise<Buffer> {
  const cleanedUrl = cleanInstagramUrl(url);

  // Engine 1: Btch Downloader (lazy loaded)
  try {
    const { igdl } = await import("btch-downloader");
    const result: any = await igdl(cleanedUrl);
    if (result?.status && Array.isArray(result.result) && result.result.length > 0) {
      const videoItem = result.result.find((r: any) => r.url && r.url.length > 0) || result.result[0];
      if (videoItem?.url && videoItem.url.startsWith("http")) {
        const headers = (videoItem as any).headers || { "User-Agent": "TelegramBot (like TwitterBot)" };
        return await fetchVideoBuffer(videoItem.url, headers, 25000);
      }
    }

    // Fallback with original URL if cleanedUrl failed
    if (cleanedUrl !== url) {
      try {
        const fallbackRes: any = await igdl(url);
        if (fallbackRes?.status && Array.isArray(fallbackRes.result) && fallbackRes.result.length > 0) {
          const videoItem = fallbackRes.result.find((r: any) => r.url && r.url.length > 0) || fallbackRes.result[0];
          if (videoItem?.url && videoItem.url.startsWith("http")) {
            const headers = (videoItem as any).headers || { "User-Agent": "TelegramBot (like TwitterBot)" };
            return await fetchVideoBuffer(videoItem.url, headers, 25000);
          }
        }
      } catch (err: any) {
        console.warn("[Insta] igdl original URL fallback failed:", err.message);
      }
    }
  } catch (err: any) {
    console.warn("[Insta] igdl primary engine failed:", err.message);
  }

  // Engine 2: SnapSave Downloader (snapsave-media-downloader)
  try {
    const { snapsave } = await import("snapsave-media-downloader");
    const snapRes: any = await snapsave(cleanedUrl);
    if (snapRes?.success && snapRes.data?.media && Array.isArray(snapRes.data.media) && snapRes.data.media.length > 0) {
      const videoItem = snapRes.data.media.find((m: any) => m.type === "video" || m.url?.includes(".mp4")) || snapRes.data.media[0];
      if (videoItem?.url && videoItem.url.startsWith("http")) {
        return await fetchVideoBuffer(videoItem.url, undefined, 25000);
      }
    }
    if (cleanedUrl !== url) {
      try {
        const snapFallback: any = await snapsave(url);
        if (snapFallback?.success && snapFallback.data?.media && Array.isArray(snapFallback.data.media) && snapFallback.data.media.length > 0) {
          const videoItem = snapFallback.data.media.find((m: any) => m.type === "video" || m.url?.includes(".mp4")) || snapFallback.data.media[0];
          if (videoItem?.url && videoItem.url.startsWith("http")) {
            return await fetchVideoBuffer(videoItem.url, undefined, 25000);
          }
        }
      } catch (err: any) {
        console.warn("[Insta] snapsave original URL fallback failed:", err.message);
      }
    }
  } catch (err: any) {
    console.warn("[Insta] snapsave engine failed:", err.message);
  }

  throw new Error("Could not extract video media from Instagram URL. Link may be private or invalid.");
}

export const downloadReel = downloadInstagramReel;

