/**
 * Sanitizes and cleans up bot responses across all AI chat modes.
 * Eliminates roleplay asterisks (*smiles*, *sighs*, *purrs*, etc.),
 * cleans unparsed markdown stars, removes accidental persona/bot prefixes,
 * removes toxic slurs/abuses (gaali filter), and fixes spacing/punctuation.
 */

// List of toxic/profane regex patterns and their polite/funny replacements
const PROFANITY_FILTERS: Array<{ pattern: RegExp; replacement: string }> = [
  // 1. Lund / Lauda / Loda / Lwda / Lodu / Laude
  { pattern: /\b(l+[uouaw]+[nnd]+[dht]+[aeiou]*|l+a+u+d+[aeiou]*|l+o+d+[aeiou]*|l+w+d+[aeiou]*)\b/gi, replacement: "dhakkan" },
  
  // 2. Chutiya / Chutya / Chootiya / Chutiye / Choot / Chut
  { pattern: /\b(c+h+o*u+t+i+y+[aeo]+[sn]*|c+h+u+t+y+[aeo]+|c+h+o*u+t+i+y+a+p+a+|c+h+o+o+t+|c+h+u+t+)\b/gi, replacement: "namoona" },
  
  // 3. Bhosad / Bhosdike / Bsdk / Bhosadi / Bhosada
  { pattern: /\b(b+h+o+s+[a-z]*|b+s+d+k+|b+h+o+s+d+i+k+[ae]|b+h+o+s+d+i)\b/gi, replacement: "bhai" },
  
  // 4. Gand / Gaand / Gandu / Gaandu / Gandfat / Gandmasti
  { pattern: /\b(g+a+a*n+d+u*|g+a+a*n+d+f+a+t+|g+a+a*n+d+m+a+s+t+i+)\b/gi, replacement: "dimaag" },
  
  // 5. Bhenchod / Behenchod / BC / BKC
  { pattern: /\b(b+e*h+e*n+c+h+o+d+|b+h+e+n+c+h+o+d+|b+e+h+n+c+h+o+d+|b+h+e+n+k+e+l+o+d+[ae]|b+c+|b+k+c+)\b/gi, replacement: "bhai" },
  
  // 6. Madarchod / MC / MKC
  { pattern: /\b(m+a+d+a+r+c+h+o+d+|m+a+t+a+r+c+h+o+d+|m+c+|m+k+c+)\b/gi, replacement: "bhai" },
  
  // 7. Randi / Raand
  { pattern: /\b(r+a+a*n+d+i*|r+a+n+d+i+y+a+|r+a+a*n+d+)\b/gi, replacement: "drama queen" },
  
  // 8. Harami / Haramzada
  { pattern: /\b(h+a+r+a+m+i+|h+a+r+a+m+k+h+o+r+|h+a+r+a+m+z+a+d+[ae])\b/gi, replacement: "shaitaan" },
  
  // 9. Kutte ke pille / Chinal
  { pattern: /\b(k+u+t+t+e+\s+k+e+\s+p+i+l+l+[ae]|c+h+i+n+a+l+)\b/gi, replacement: "champu" },
  
  // 10. English Slurs: Fuck / Fucking / Fucker / Motherfucker
  { pattern: /\b(m+o+t+h+e+r+f+u+c+k+e*r*|f+u+c+k+i+n+g*|f+u+c+k+e+r+|f+u+c+k+e*d*|f+u+c+k+)\b/gi, replacement: "flip" },
  
  // 11. Bitch / Bastard / Asshole / Dick / Pussy / Cunt / Whore / Slut
  { pattern: /\b(b+i+t+c+h+e*s*|b+a+s+t+a+r+d+s*|a+s+s+h+o+l+e*s*|d+i+c+k+s*|p+u+s+s+y+|c+u+n+t+s*|w+h+o+r+e*s*|s+l+u+t+s*)\b/gi, replacement: "clown" }
];

/**
 * Strips or replaces toxic profanity and curse words (Hinglish/English gaali)
 * into safe, witty alternatives.
 */
export function filterProfanityAndToxicity(input: string): string {
  if (!input || typeof input !== "string") return "";
  let text = input;
  for (const filter of PROFANITY_FILTERS) {
    text = text.replace(filter.pattern, filter.replacement);
  }
  return text;
}

/**
 * Strips any leaked tool calls, function calls, reasoning blocks,
 * and stray tokens like ,tool_call>, <tool_call>, </tool_call>, [TOOL_CALLS], etc.
 */
export function stripToolCallsAndReasoning(input: string): string {
  if (!input || typeof input !== "string") return "";
  let text = input;

  // 1. Reasoning / Thought blocks
  text = text.replace(/<think>[\s\S]*?<\/think>/gi, "");
  text = text.replace(/<thought>[\s\S]*?<\/thought>/gi, "");
  text = text.replace(/<\|thought\|>[\s\S]*?<\|\/thought\|>/gi, "");

  // 2. Paired tool / function blocks
  text = text.replace(/<tool_calls?[\s>][\s\S]*?<\/tool_calls?>/gi, "");
  text = text.replace(/<function_calls?[\s>][\s\S]*?<\/function_calls?>/gi, "");
  text = text.replace(/\[TOOL_CALLS?\][\s\S]*?\[\/TOOL_CALLS?\]/gi, "");
  text = text.replace(/<\|tool_calls?\|>[\s\S]*?<\|\/tool_calls?\|>/gi, "");
  text = text.replace(/<\|im_start\|>[\s\S]*?<\|im_end\|>/gi, "");

  // 3. Tool / function calls with JSON payloads (e.g. ,tool_call> {...} or <tool_call> {...} or tool_call: {...})
  text = text.replace(/(?:,\s*|<?\/?)tool_calls?>?\s*\{[\s\S]*?\}/gi, "");
  text = text.replace(/(?:,\s*|<?\/?)function_calls?>?\s*\{[\s\S]*?\}/gi, "");

  // 4. Standalone JSON function/tool call objects (e.g. {"name": "...", "arguments": {...}})
  text = text.replace(/\{[\s\n]*["'](?:name|function|tool_name|action)["']\s*:\s*["'][^"']+["']\s*,\s*["'](?:arguments|parameters)["']\s*:[\s\S]*?\}/gi, "");

  // 5. Stray tags or tokens anywhere
  // e.g. ,tool_call> | <tool_call> | </tool_call> | tool_call> | ,tool_calls> | <tool_calls> | </tool_calls>
  text = text.replace(/(?:,\s*|<?\/?)\btool_calls?\s*>/gi, "");
  text = text.replace(/(?:,\s*|<?\/?)\bfunction_calls?\s*>/gi, "");
  text = text.replace(/(?:^|\n)\s*,\s*tool_calls?\b[>:]?\s*/gim, "\n");
  text = text.replace(/\[\/?TOOL_CALLS?\]/gi, "");
  text = text.replace(/<\|[a-z0-9_-]+\|>/gi, "");

  // 6. Unclosed trailing tool blocks or unclosed tool JSON cut off by token limit
  text = text.replace(/(?:<think>|<thought>|<tool_calls?|<function_calls?|,\s*tool_calls?>)[\s\S]*$/gi, "");
  text = text.replace(/\{[\s\n]*["'](?:name|function|tool_name|action|arguments|parameters)["'][\s\S]*$/gi, "");

  // 7. Strip leftover leading orphan punctuation (like commas, colons, hyphens)
  text = text.replace(/^[,\s;:\-]+/, "").trim();
  return text;
}

export function sanitizeBotReply(raw: string): string {
  if (!raw || typeof raw !== "string") return "";

  // 0. Strip reasoning and hallucinated tool calls / tokens
  let text = stripToolCallsAndReasoning(raw);

  // 1. Remove [MOOD: xxx] tag if present
  text = text.replace(/\[MOOD:\s*\w+\]/gi, "");

  // 2. Remove roleplay asterisks action patterns (e.g. *smiles*, *sighs*, *purrs*, *laughs*, *winks*)
  text = text.replace(/\*(?:smiles|sighs|purrs|laughs|giggles|winks|chuckles|grins|yawns|looks\s+at\s+you|stares|facepalms|screams|cries|nod[s]?|shakes\s+head|rolls\s+eyes|action)[^*]*\*/gi, "");
  text = text.replace(/_(?:smiles|sighs|purrs|laughs|giggles|winks|chuckles|grins|yawns|looks\s+at\s+you|stares|facepalms|screams|cries|nod[s]?|shakes\s+head|rolls\s+eyes|action)[^_]*_/gi, "");

  // 3. Strip markdown bold/italic syntax symbols while PRESERVING the inner words
  text = text.replace(/\*\*([^*]+)\*\*/g, "$1");
  text = text.replace(/__([^_]+)__/g, "$1");
  text = text.replace(/(^|[^\w*])\*([^*\n]+)\*([^\w*]|$)/g, "$1$2$3");
  text = text.replace(/(^|[^\w_])_([^_\n]+)_([^\w_]|$)/g, "$1$2$3");

  // 4. Remove any remaining stray asterisks
  text = text.replace(/\*/g, "");

  // 5. Remove accidental prefixes like "Paw Paw:", "Bot:", "AI:", "Assistant:", "Model:", "@username:"
  text = text.replace(/^(?:(?:Paw\s*Paw|Bot|Assistant|AI|Cat|Kitten|Model|Meow)\s*:\s*)+/i, "");
  text = text.replace(/^@?[a-zA-Z0-9_]{3,32}\s*:\s*/i, "");

  // 6. Clean and filter out toxic profanity / abuses / gaali
  text = filterProfanityAndToxicity(text);

  // 7. Clean up multiple spaces, excessive newlines, and trailing broken punctuation
  text = text
    .split("\n")
    .map((line) => line.replace(/[ \t]{2,}/g, " ").trim())
    .filter((line, i, arr) => {
      // Keep empty line between paragraphs but collapse multiple
      if (line === "") {
        return i > 0 && arr[i - 1] !== "";
      }
      return true;
    })
    .join("\n")
    .trim();

  // 8. Remove orphaned leading/trailing punctuation left over from removed actions
  text = text.replace(/^[,;:\-\s]+/, "").replace(/[\s\-,;]+$/, "").trim();

  return text;
}
