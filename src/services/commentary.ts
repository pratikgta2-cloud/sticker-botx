import { callAIRace, PROVIDERS } from "./ai-client.js";
import { type Lang } from "../utils/i18n.js";

function getCommentaryPrompt(lang: Lang): string {
  if (lang === "en") {
    return `You are a sarcastic, high-energy sports commentator.
Convert the given chat messages into live sports match commentary.
Be witty, playfully roast members, use sports/gaming commentary terms.
Keep it short (3-5 lines).
Language: Pure English only (no Hindi words).
Format: "And here comes [name] with another [play/blunder]..."
Be funny, hype, and engaging!`;
  }

  return `You are a sarcastic, funny IPL cricket commentator.
Convert the given chat messages into live match commentary.
Be witty, roast people, use cricket terms.
Keep it short (3-5 lines).
Hindi-English mix allowed.
Format: "Aur yahan [name] ka ek aur [roast]..."
Be funny but not offensive.`;
}

interface ChatMessage {
  name: string;
  text: string;
}

const providers = [
  PROVIDERS.cerebras(),
  PROVIDERS.cloudflare(),
  PROVIDERS.mistral(),
  PROVIDERS.groq(),
];

export async function generateCommentary(messages: ChatMessage[], lang: Lang = "hi"): Promise<string> {
  const formattedMessages = messages
    .map((m) => `${m.name}: ${m.text}`)
    .join("\n");

  const userPrompt = `Convert these chat messages into funny live match commentary:\n\n${formattedMessages}`;

  return callAIRace(
    providers,
    [
      { role: "system", content: getCommentaryPrompt(lang) },
      { role: "user", content: userPrompt },
    ],
    { temperature: 0.9, maxTokens: 200 },
    "Commentary"
  );
}
