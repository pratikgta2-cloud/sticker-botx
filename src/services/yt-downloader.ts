const YOUTUBE_RE = /https?:\/\/(?:www\.)?(?:youtube\.com\/(?:shorts\/|watch\?v=)|youtu\.be\/)[a-zA-Z0-9_-]+/i;

export function extractYoutubeUrl(text: string): string | null {
  if (!text) return null;
  const match = text.match(YOUTUBE_RE);
  return match ? match[0] : null;
}

async function fetchVideoBuffer(videoUrl: string, timeoutMs: number = 30000): Promise<Buffer> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(videoUrl, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "*/*",
      },
    });

    if (!res.ok) throw new Error(`HTTP ${res.status} fetching YouTube video content`);
    const arrayBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    if (buf.length < 1000) throw new Error("Downloaded file too small to be valid video");
    return buf;
  } finally {
    clearTimeout(timer);
  }
}

export interface YoutubeDownloadResult {
  buffer: Buffer;
  title?: string;
  author?: string;
}

export async function downloadYoutubeShort(url: string): Promise<YoutubeDownloadResult> {
  // Engine 1: Btch Downloader (lazy loaded)
  try {
    const { youtube } = await import("btch-downloader");
    const res: any = await youtube(url);
    if (res && (res.mp4 || res.result || res.video)) {
      const videoUrl = res.mp4 || res.video || (typeof res.result === "string" ? res.result : undefined);
      if (videoUrl && videoUrl.startsWith("http")) {
        const buffer = await fetchVideoBuffer(videoUrl, 30000);
        return {
          buffer,
          title: res.title || "YouTube Short",
          author: res.author || res.channel || undefined,
        };
      }
    }
  } catch (err: any) {
    console.warn("[Youtube] Engine 1 (btch) failed:", err.message);
  }

  // Engine 2: Rapid API fallback
  try {
    const apiRes = await fetch(`https://api.vreden.my.id/api/ytmp4?url=${encodeURIComponent(url)}`);
    if (apiRes.ok) {
      const data: any = await apiRes.json();
      const downloadUrl = data?.result?.download?.url || data?.result?.url;
      if (downloadUrl && downloadUrl.startsWith("http")) {
        const buffer = await fetchVideoBuffer(downloadUrl, 30000);
        return {
          buffer,
          title: data?.result?.title || "YouTube Short",
          author: data?.result?.author || undefined,
        };
      }
    }
  } catch (err: any) {
    console.warn("[Youtube] Engine 2 fallback failed:", err.message);
  }

  throw new Error("Could not download YouTube Short/video. Link may be private or restricted.");
}
