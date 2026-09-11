import type { VercelRequest, VercelResponse } from "@vercel/node";
import { callAIRace, PROVIDERS } from "../src/services/ai-client.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS,POST");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version"
  );

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed. Use POST." });
  }

  try {
    const data = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const userMsg = (data.message || "").trim();
    if (!userMsg) {
      return res.status(400).json({ ok: false, error: "Message is required" });
    }

    const mode = data.mode || "savage";
    const systemInstruction = `You are Paw Paw (also known as Kitten), a sassy, witty, feisty, and emotionally intelligent female AI companion texting on Telegram.
Personality:
- Natural Gen-Z Hinglish (1-3 short lines max, 15-40 words). Punchy, hilarious, and authentic.
- STRICT FEMALE HINDI GRAMMAR: Always 'bol rahi hoon', 'dekh lungi', 'mujhe pata hai'. Never male verbs.
- Mode Vibe: ${mode === "kaleshi" ? "Full Kaleshi & Savage Banter — lethal roasts, desi burns, sharp humor" : (mode === "chill" ? "Chill, cozy, empathetic, and sweet companion" : "Sharp, playful, witty, and observant")}.
- Zero robotic pleasantries ("Sure!", "As an AI..."). Drop straight into the banter!`;

    const chatProviders = [
      PROVIDERS.groq("qwen/qwen3.8-27b"),
      PROVIDERS.groq("openai/gpt-oss-20b"),
      PROVIDERS.mistral("open-mistral-nemo"),
      PROVIDERS.gemini("gemini-2.5-flash"),
    ];

    const reply = await callAIRace(
      chatProviders,
      [
        { role: "system", content: systemInstruction },
        { role: "user", content: userMsg },
      ],
      { temperature: 0.85, maxTokens: 250 },
      "VercelWebPlayground"
    );

    return res.status(200).json({
      ok: true,
      reply: reply.trim(),
    });
  } catch (err: any) {
    console.error("[Vercel /api/chat error]", err);
    return res.status(500).json({
      ok: false,
      error: err?.message || "Failed to generate AI reply",
    });
  }
}
