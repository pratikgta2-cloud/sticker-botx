export type TextRun = { type: "emoji" | "text"; value: string };

export const EMOJI_MATCH_RE =
  /^((?:[\u{1F1E6}-\u{1F1FF}\u{1F300}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{FE00}-\u{FE0F}\u{200D}\u{20E3}\u{231A}-\u{231B}\u{23E9}-\u{23F3}\u{23F8}-\u{23FA}\u{25AA}-\u{25AB}\u{25B6}\u{25C0}\u{25FB}-\u{25FE}\u{2614}-\u{2615}\u{2648}-\u{2653}\u{267F}\u{2693}\u{26A1}\u{26AA}-\u{26AB}\u{26BD}-\u{26BE}\u{26C4}-\u{26C5}\u{26CE}\u{26D4}\u{26EA}\u{26F2}-\u{26F3}\u{26F5}\u{26FA}\u{26FD}\u{2702}\u{2705}\u{2708}-\u{270D}\u{270F}\u{2712}\u{2714}\u{2716}\u{271D}\u{2721}\u{2728}\u{2733}-\u{2734}\u{2744}\u{2747}\u{274C}\u{274E}\u{2753}-\u{2755}\u{2757}\u{2763}-\u{2764}\u{2795}-\u{2797}\u{27A1}\u{27B0}\u{27BF}\u{2934}-\u{2935}\u{2B05}-\u{2B07}\u{2B1B}-\u{2B1C}\u{2B50}\u{2B55}\u{3030}\u{303D}\u{3297}\u{3299}\u{23F0}\u{23F3}\u{267E}\u{267B}\u{2692}-\u{269C}\u{26A0}\u{26B0}-\u{26B1}\u{26C8}\u{26CF}\u{26D1}\u{26D3}\u{26E9}-\u{26EA}\u{26F0}-\u{26F1}\u{26F7}-\u{26F8}\u{26F9}\u{2702}\u{2708}-\u{2709}\u{270C}\u{270D}\u{270F}\u{2712}\u{2714}\u{2716}\u{271D}\u{2721}\u{2728}\u{2733}-\u{2734}\u{2744}\u{2747}\u{274C}\u{274E}\u{2753}-\u{2755}\u{2757}\u{2763}-\u{2764}\u{2795}-\u{2797}\u{27A1}\u{27B0}\u{27BF}\u{2934}-\u{2935}\u{2B05}-\u{2B07}\u{2B1B}-\u{2B1C}\u{2B50}\u{2B55}\u{3030}\u{303D}\u{3297}\u{3299}\u{00A9}\u{00AE}\u{200D}\u{203C}\u{2049}\u{2122}\u{2139}\u{2194}-\u{2199}\u{21A9}\u{21AA}\u{231A}\u{231B}\u{23CF}\u{23E9}-\u{23F3}\u{23F8}-\u{23FA}\u{24C2}\u{25AA}-\u{25AB}\u{25B6}\u{25C0}\u{25FB}-\u{25FE}\u{2600}-\u{27BF}\u{2934}-\u{2935}\u{2B05}-\u{2B07}\u{2B1B}-\u{2B1C}\u{2B50}\u{2B55}\u{3030}\u{303D}\u{3297}\u{3299}\u{FE0F}])+)$/u;

export function isEmojiOnly(text: string): boolean {
  const stripped = text.replace(/\s+/g, "");
  if (!stripped) return false;
  return EMOJI_MATCH_RE.test(stripped);
}

/**
 * Split text into grapheme runs, classifying each as "emoji" or "text".
 * Consecutive text graphemes merge into a single run; each emoji grapheme
 * stays its own run so it maps 1:1 to a Twemoji PNG.
 */
export function splitRuns(text: string): TextRun[] {
  const runs: TextRun[] = [];
  let segs: string[] = [];
  try {
    const splitter = new Intl.Segmenter("en", { granularity: "grapheme" });
    for (const { segment } of splitter.segment(text)) segs.push(segment);
  } catch {
    segs = [text];
  }
  for (const seg of segs) {
    const type: "emoji" | "text" = isEmojiOnly(seg) ? "emoji" : "text";
    const last = runs[runs.length - 1];
    // Merge consecutive text graphemes; keep each emoji grapheme as its own
    // run so Twemoji can fetch exactly one emoji per PNG.
    if (last && type === "text" && last.type === "text") {
      last.value += seg;
    } else {
      runs.push({ type, value: seg });
    }
  }
  return runs;
}