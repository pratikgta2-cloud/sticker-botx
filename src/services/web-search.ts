/**
 * Live Google & Real-Time Web Search Service.
 * Combines Google Real-Time Search with DuckDuckGo for high-speed, live 2026 factual accuracy.
 */

const REALTIME_TRIGGER_REGEX =
  /\b(today|aaj|current|latest|abhi|recently|taza|update|news|winner|ipl|score|match|election|pm|president|price|rate|release date|launch|upcoming|2024|2025|2026|newest|weather|championship|who won|who is the current|gold|silver|bitcoin|crypto|stock|market|google|search)\b/i;

export function shouldSearchWeb(query: string): boolean {
  if (!query || query.length < 3) return false;
  return REALTIME_TRIGGER_REGEX.test(query);
}

/**
 * Searches Google Real-Time News & Live Updates.
 * Zero-API-key, ultra-reliable, authentic Google source.
 */
export async function searchGoogle(query: string, maxResults = 3, timeoutMs = 2500): Promise<string[]> {
  const cleanQ = query
    .replace(/^\/?(gpt|ask|ai|solve|answer|search|google)\s*/i, "")
    .trim();

  if (!cleanQ) return [];

  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(cleanQ)}&hl=en-IN&gl=IN&ceid=IN:en`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return [];

    const xml = await res.text();
    const items = [...xml.matchAll(/<item>[\s\S]*?<title>(.*?)<\/title>[\s\S]*?<source[^>]*>(.*?)<\/source>[\s\S]*?<\/item>/gi)];

    const results: string[] = [];
    for (const match of items) {
      if (results.length >= maxResults) break;
      const title = match[1]
        .replace(/&amp;/g, "&")
        .replace(/&#39;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .trim();
      const source = match[2]
        .replace(/&amp;/g, "&")
        .replace(/&#39;/g, "'")
        .trim();

      if (title.length > 15) {
        results.push(`[Google / ${source}]: ${title}`);
      }
    }
    return results;
  } catch {
    return [];
  }
}

/**
 * DuckDuckGo HTML Search (Secondary fallback).
 */
export async function searchDuckDuckGo(query: string, maxResults = 3, timeoutMs = 2200): Promise<string[]> {
  const cleanQ = query
    .replace(/^\/?(gpt|ask|ai|solve|answer|search|google)\s*/i, "")
    .trim();

  if (!cleanQ) return [];

  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(cleanQ)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html",
      },
      signal: controller.signal,
    });

    if (!res.ok) return [];

    const html = await res.text();
    const snippets: string[] = [];
    const snippetRegex = /<a class="result__snippet[^>]*>([\s\S]*?)<\/a>/gi;

    let match;
    while ((match = snippetRegex.exec(html)) !== null && snippets.length < maxResults) {
      const clean = match[1]
        .replace(/<[^>]+>/g, "")
        .replace(/&amp;/g, "&")
        .replace(/&quot;/g, '"')
        .replace(/&#x27;/g, "'")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .trim();

      if (clean.length > 25 && !snippets.includes(clean)) {
        snippets.push(`[Web]: ${clean}`);
      }
    }

    return snippets;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches real-time search context using Google (primary) and DuckDuckGo (parallel).
 */
export async function fetchLiveWebContext(query: string): Promise<string> {
  if (!shouldSearchWeb(query)) return "";

  try {
    const [googleResults, ddgResults] = await Promise.allSettled([
      searchGoogle(query, 3, 2500),
      searchDuckDuckGo(query, 2, 2200),
    ]);

    const snippets: string[] = [];

    if (googleResults.status === "fulfilled" && googleResults.value.length > 0) {
      snippets.push(...googleResults.value);
    }

    if (ddgResults.status === "fulfilled" && ddgResults.value.length > 0) {
      for (const s of ddgResults.value) {
        if (snippets.length >= 5) break;
        if (!snippets.some((ex) => ex.includes(s.slice(0, 30)))) {
          snippets.push(s);
        }
      }
    }

    if (snippets.length === 0) return "";

    return (
      `\n[LIVE GOOGLE & REAL-TIME SEARCH CONTEXT]:\n` +
      snippets.map((s) => `• ${s}`).join("\n") +
      `\nUse the above live Google & real-time search information to deliver an accurate, up-to-date 2026 answer.\n`
    );
  } catch {
    return "";
  }
}
