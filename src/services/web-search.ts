/**
 * Live Web Search Service for Real-Time Context.
 * Zero-dependency, ultra-fast DuckDuckGo HTML snippet extractor.
 */

const REALTIME_TRIGGER_REGEX =
  /\b(today|aaj|current|latest|abhi|recently|taza|update|news|winner|ipl|score|match|election|pm|president|price|rate|release date|launch|upcoming|2024|2025|2026|newest|weather|championship|who won|who is the current)\b/i;

export function shouldSearchWeb(query: string): boolean {
  if (!query || query.length < 4) return false;
  return REALTIME_TRIGGER_REGEX.test(query);
}

export async function searchDuckDuckGo(query: string, maxResults = 3, timeoutMs = 2500): Promise<string[]> {
  const cleanQ = query
    .replace(/^\/?(gpt|ask|ai|solve|answer)\s*/i, "")
    .trim();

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
        snippets.push(clean);
      }
    }

    return snippets;
  } catch (err: any) {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchLiveWebContext(query: string): Promise<string> {
  if (!shouldSearchWeb(query)) return "";

  try {
    const snippets = await searchDuckDuckGo(query, 3, 2200);
    if (snippets.length === 0) return "";

    return `\n[LIVE REAL-TIME WEB CONTEXT (Fresh Search Results)]:\n` +
      snippets.map((s) => `• ${s}`).join("\n") +
      `\nUse the above live real-time information to deliver an up-to-date answer.\n`;
  } catch {
    return "";
  }
}
