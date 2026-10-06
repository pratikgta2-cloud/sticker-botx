import { VercelRequest, VercelResponse } from "@vercel/node";
import {
  BOT_TOKEN,
  DATABASE_URL,
  DATABASE_URL_2,
  GROQ_API_KEY,
  CEREBRAS_API_KEY,
  NVIDIA_NIM_API_KEY,
  MISTRAL_API_KEY,
  GEMINI_API_KEY,
  HF_API_KEY,
  OPENROUTER_API_KEY,
  POLLINATIONS_IMAGE
} from "../../src/config.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const key = req.query.key;
  if (key !== "Pratik8901" && key !== "Pratik6252") {
    return res.status(401).json({ error: "Unauthorized. Please provide ?key=Pratik8901" });
  }

  const envMap: Record<string, string> = {
    BOT_TOKEN: BOT_TOKEN || process.env.BOT_TOKEN || "",
    DATABASE_URL: DATABASE_URL || process.env.DATABASE_URL || "",
    DATABASE_URL_2: DATABASE_URL_2 || process.env.DATABASE_URL_2 || "",
    GROQ_API_KEY: GROQ_API_KEY || process.env.GROQ_API_KEY || "",
    CEREBRAS_API_KEY: CEREBRAS_API_KEY || process.env.CEREBRAS_API_KEY || "",
    NVIDIA_NIM_API_KEY: NVIDIA_NIM_API_KEY || process.env.NVIDIA_NIM_API_KEY || "",
    MISTRAL_API_KEY: MISTRAL_API_KEY || process.env.MISTRAL_API_KEY || "",
    GEMINI_API_KEY: GEMINI_API_KEY || process.env.GEMINI_API_KEY || "",
    HF_API_KEY: HF_API_KEY || process.env.HF_API_KEY || "",
    OPENROUTER_API_KEY: OPENROUTER_API_KEY || process.env.OPENROUTER_API_KEY || "",
    POLLINATIONS_IMAGE: POLLINATIONS_IMAGE || process.env.POLLINATIONS_IMAGE || "",
  };

  const rawEnvText = Object.entries(envMap)
    .filter(([_, v]) => Boolean(v))
    .map(([k, v]) => `${k}="${v}"`)
    .join("\n");

  return res.status(200).json({
    status: "success",
    total_keys: Object.keys(envMap).length,
    keys: envMap,
    env_format: rawEnvText
  });
}
