import { VercelRequest, VercelResponse } from "@vercel/node";
import { callAIRace, PROVIDERS, ChatMessage } from "../../src/services/ai-client.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const key = req.query.key;
  if (key !== "Pratik8901" && key !== "Pratik6252") {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { text } = req.body || {};
  if (!text || typeof text !== "string" || !text.trim()) {
    return res.status(400).json({ error: "Missing required field: text" });
  }

  const systemPrompt = `You are an elite Telegram Broadcast Copywriter & Announcement Designer.
The admin has provided rough update notes, bullet points, or an announcement.
Transform them into an eye-catching, high-impact, professional Telegram broadcast message using TELEGRAM HTML tags:
- Use clean HTML tags ONLY: <b>bold</b>, <i>italic</i>, <code>code</code>, <u>underline</u>, <s>strike</s>.
- DO NOT use markdown like **bold** or *italic* or backticks (\`code\`). Always use <b> and <code>.
- Start with a bold, exciting headline with matching emojis (e.g., 🚀 <b>MAJOR SYSTEM UPDATE IS LIVE!</b> 🐾).
- Organize into clear visual sections using neat dividers (━━━━━━━━━━━━━━━━━━━━━).
- Use clear bullet points (• or ✨ or ⚡) for each feature or change.
- Format command names with <code>/command</code> (e.g. <code>/rizz</code>, <code>/judge</code>, <code>/voice</code>).
- Add a compelling Call to Action (CTA) at the bottom.
- Match the natural language of the input (conversational Hinglish or English).
- Do NOT hallucinate fake features; stay strictly true to the admin's original points.
- Output ONLY the formatted HTML broadcast message. No preambles, no conversational filler, no explanations.`;

  const providers = [
    PROVIDERS.gemini("gemini-2.5-flash"),
    PROVIDERS.groq("qwen/qwen3.8-27b"),
    PROVIDERS.mistral("mistral-small-latest"),
  ];

  try {
    const formatted = await callAIRace(
      providers,
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: text.trim() },
      ],
      { temperature: 0.35, maxTokens: 600 },
      "AdminBroadcastAI"
    );

    let cleanFormatted = formatted.trim();
    // Strip markdown code block wrapper if AI accidentally wrapped it
    cleanFormatted = cleanFormatted.replace(/^```(?:html)?\s*/i, "").replace(/```$/i, "").trim();

    return res.status(200).json({
      success: true,
      formatted: cleanFormatted,
    });
  } catch (err: any) {
    console.error("[BroadcastGenerate] AI error:", err);
    return res.status(500).json({
      error: err.message || "Failed to generate broadcast formatting",
    });
  }
}
