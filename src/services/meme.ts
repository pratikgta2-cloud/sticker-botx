import { callAIRace, PROVIDERS } from "./ai-client.js";
import { type Lang } from "../utils/i18n.js";

function getMemePrompt(lang: Lang): string {
  if (lang === "en") {
    return `You are an expert meme creator and a witty, funny member in a Telegram group. 
The user wants to make a meme out of an image, but they didn't provide the text. 
Your job is to read the recent chat history and generate a hilarious, relatable Top Text and Bottom Text for the meme.

Rules:
1. Language: English only (clean English + Gen-Z meme slang). No Hindi words.
2. Keep it short. Maximum 4-5 words per line so it fits on a sticker.
3. It should playfully roast someone from the chat or make fun of the current conversation.
4. Output MUST be in this exact format, separated by a pipe symbol (|): 
   TOP TEXT | BOTTOM TEXT
5. Do not add any quotes, explanations, or extra text.`;
  }

  return `You are an expert meme creator and a toxic, funny member in an Indian Telegram group. 
The user wants to make a meme out of an image, but they didn't provide the text. 
Your job is to read the recent chat history and generate a hilarious, relatable Top Text and Bottom Text for the meme.

Rules:
1. Language: Hinglish (Hindi + English) with Indian Gen-Z and slang.
2. Keep it short. Maximum 4-5 words per line so it fits on a sticker.
3. It should roast someone from the chat or make fun of the current conversation (e.g., laziness, dumb logic).
4. Output MUST be in this exact format, separated by a pipe symbol (|): 
   TOP TEXT | BOTTOM TEXT
5. Do not add any quotes, explanations, or extra text.`;
}

interface ChatMessage {
  name: string;
  text: string;
}

export interface MemeText {
  top: string;
  bottom: string;
}

const providers = [
  PROVIDERS.mistral(),
  PROVIDERS.groq(),
  PROVIDERS.cloudflare(),
  PROVIDERS.cerebras(),
];

export async function generateMemeText(messages: ChatMessage[], lang: Lang = "hi"): Promise<MemeText> {
  const formattedMessages = messages
    .map((m) => `${m.name}: ${m.text}`)
    .join("\n");

  const userPrompt = `Recent Chat History:\n${formattedMessages}\n\nGenerate Meme Text:`;

  const result = await callAIRace(
    providers,
    [
      { role: "system", content: getMemePrompt(lang) },
      { role: "user", content: userPrompt },
    ],
    { temperature: 0.9, maxTokens: 50 },
    "Meme"
  );

  // Parse the response - format: TOP TEXT | BOTTOM TEXT
  const parts = result.split("|").map((p) => p.trim());
  if (parts.length === 2) {
    return {
      top: parts[0].replace(/^["']|["']$/g, ""),
      bottom: parts[1].replace(/^["']|["']$/g, ""),
    };
  }

  // Fallback if format is wrong
  return {
    top: result.substring(0, 30),
    bottom: "GG WP",
  };
}
