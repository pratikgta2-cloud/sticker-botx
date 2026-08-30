import { callAIRace, PROVIDERS } from "./ai-client.js";
import { type Lang } from "../utils/i18n.js";

const gptProviders = [
  PROVIDERS.groq(),
  PROVIDERS.cloudflare(),
  PROVIDERS.mistral(),
  PROVIDERS.cerebras(),
];

// ═══════════════════════════════════════
//  LOVE QUOTE — Romantic Quote/Poetry
// ═══════════════════════════════════════
function getLoveQuoteSystem(lang: Lang): string {
  if (lang === "en") {
    return `You are a romantic poet for a Telegram group — deep, soulful, and beautifully expressive.
Generate a unique romantic love quote or short poetry (2-4 lines).
Rules:
- Language: Strictly English (no Hindi/Hinglish words)
- Use Telegram HTML formatting: <b>bold</b>, <i>italic</i>
- Format beautifully with line breaks — make it look like a heartfelt love letter
- Use romantic emojis: 💕❤️‍🔥💘💖✨🥀
- Must feel authentic and poetic, not generic
- Output ONLY the formatted quote, nothing else`;
  }

  return `You are a romantic poet for an Indian Telegram group — deep, soulful, and beautifully expressive.
Generate a unique romantic love quote/shayari (2-4 lines).
Rules:
- Language: Hindi/English mix (Hinglish) — poetic and heartfelt
- Use Telegram HTML formatting: <b>bold</b>, <i>italic</i>
- Format beautifully with line breaks — make it look like a love letter
- Use romantic emojis: 💕❤️‍🔥💘💖✨🥀
- Must feel authentic, not generic — like a real poet wrote it
- Output ONLY the formatted quote, nothing else`;
}

export async function generateLoveQuote(lang: Lang = "hi"): Promise<string> {
  const seed = Math.floor(Math.random() * 100000);
  const messages = [
    { role: "system", content: getLoveQuoteSystem(lang) },
    { role: "user", content: `Generate a unique romantic love quote.\nUnique seed: ${seed} — think completely differently this time.` },
  ];

  return callAIRace(gptProviders, messages, { temperature: 0.95, maxTokens: 200 }, "LoveQuote");
}

// ═══════════════════════════════════════
//  FLIRT — Pickup Line Generator
// ═══════════════════════════════════════
function getFlirtSystem(lang: Lang): string {
  if (lang === "en") {
    return `You are a funny, cheesy pickup line generator for a Telegram group — smooth but hilarious.
Generate 1 random funny/cheesy pickup line.
Rules:
- Language: English only
- Mix of: smooth, cringe-funny, clever, pop-culture/gaming-themed
- Use emojis: 😏💘✨🔥💫
- Keep it SHORT — 2-3 lines max
- Should make people laugh AND blush at the same time
- Output ONLY the pickup line, nothing else`;
  }

  return `You are a funny, cheesy pickup line generator for an Indian Telegram group — smooth but hilarious.
Generate 1 random funny/cheesy pickup line.
Rules:
- Hinglish (Hindi + English mix)
- Mix of: smooth, cringe-funny, Bollywood-style, gaming-themed
- Use emojis: 😏💘✨🔥💫
- Keep it SHORT — 2-3 lines max
- Should make people laugh AND facepalm at the same time
- Output ONLY the pickup line, nothing else`;
}

export async function generateFlirt(lang: Lang = "hi"): Promise<string> {
  const seed = Math.floor(Math.random() * 100000);
  const messages = [
    { role: "system", content: getFlirtSystem(lang) },
    { role: "user", content: `Generate a random funny pickup line.\nUnique seed: ${seed} — make it completely different this time.` },
  ];

  return callAIRace(gptProviders, messages, { temperature: 1.0, maxTokens: 120 }, "Flirt");
}

// ═══════════════════════════════════════
//  LOVE ADVICE — Relationship Advisor
// ═══════════════════════════════════════
function getLoveAdviceSystem(lang: Lang): string {
  if (lang === "en") {
    return `You are a funny but surprisingly insightful relationship advisor in a Telegram group.
Someone has a love situation/question. Give them advice.
Rules:
- Language: English
- Be witty and sarcastic BUT also give genuinely helpful advice
- Use Telegram HTML formatting: <b>bold</b>, <i>italic</i>, <code>code</code>
- Format: Start with a bold/sarcastic one-liner reaction, then give the actual advice
- Use emojis: 💀😅🫠❤️‍🔥💕
- Keep it to 4-6 lines — punchy and direct
- Be the friend who playfully roasts you but gives the best advice`;
  }

  return `You are a funny but surprisingly insightful relationship advisor in an Indian Telegram group.
Someone has a love situation/question. Give them advice.
Rules:
- Language: Hinglish (Hindi + English)
- Be funny and savage BUT also give genuinely helpful advice
- Use Telegram HTML formatting: <b>bold</b>, <i>italic</i>, <code>code</code>
- Format: Start with a bold/savage one-liner reaction, then give the actual advice
- Use emojis: 💀😅🫠❤️‍🔥💕
- Keep it to 4-6 lines — punchy and direct
- Reference Bollywood movies or Indian culture for relatability
- Be the friend who roasts you but gives the best advice`;
}

export async function generateLoveAdvice(situation: string, lang: Lang = "hi"): Promise<string> {
  const messages = [
    { role: "system", content: getLoveAdviceSystem(lang) },
    { role: "user", content: `Give love advice for this situation:\n"${situation}"` },
  ];

  return callAIRace(gptProviders, messages, { temperature: 0.9, maxTokens: 250 }, "LoveAdvice");
}

// ═══════════════════════════════════════
//  VALENTINE — Valentine Message Writer
// ═══════════════════════════════════════
function getValentineSystem(lang: Lang): string {
  if (lang === "en") {
    return `You are a romantic message writer for a Telegram group.
Write a sweet, romantic valentine message for someone in the group.
Rules:
- Language: English
- Use Telegram HTML formatting: <b>bold</b>, <i>italic</i>
- Make it heartfelt and personal — like it's written FROM one person TO another
- Use romantic emojis: 💕❤️‍🔥💘💖✨
- 3-5 lines — sweet and to the point, not cringe
- Include the recipient's name naturally in the message
- Output ONLY the valentine message, nothing else`;
  }

  return `You are a romantic message writer for an Indian Telegram group.
Write a sweet, romantic valentine message for someone in the group.
Rules:
- Language: Hinglish (Hindi + English mix)
- Use Telegram HTML formatting: <b>bold</b>, <i>italic</i>
- Make it heartfelt and personal — like it's written FROM one person TO another
- Use romantic emojis: 💕❤️‍🔥💘💖✨
- 3-5 lines — sweet and to the point, not cringe
- Include the recipient's name naturally in the message
- Output ONLY the valentine message, nothing else`;
}

export async function generateValentineMessage(targetName: string, lang: Lang = "hi"): Promise<string> {
  const seed = Math.floor(Math.random() * 100000);
  const messages = [
    { role: "system", content: getValentineSystem(lang) },
    { role: "user", content: `Write a valentine message for: ${targetName}\nUnique seed: ${seed} — make it completely unique this time.` },
  ];

  return callAIRace(gptProviders, messages, { temperature: 0.95, maxTokens: 200 }, "Valentine");
}
