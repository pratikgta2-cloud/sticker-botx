import dotenv from "dotenv";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, "..", ".env") });
dotenv.config({ path: join(__dirname, "..", ".env.local"), override: true });

export const BOT_TOKEN = (process.env.BOT_TOKEN || "").trim();
export const BOT_ID = parseInt(BOT_TOKEN.split(":")[0] || "0", 10);
export const DATABASE_URL = (process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_URL_NON_POOLING || "postgresql://pratik:PXj4ql8IF-S12WwuFuGYgw@leaner-buffalo-34862.j77.aws-ap-south-1.cockroachlabs.cloud:26257/defaultdb?sslmode=verify-full").trim();
export const DATABASE_URL_2 = (process.env.DATABASE_URL_2 || "postgresql://postgres.wzzkhoonadvmrnucmpfr:Pratik%408310@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres").trim();
export const ARCHIVE_DATABASE_URL = (process.env.ARCHIVE_DATABASE_URL || "postgresql://neondb_owner:npg_XaO0zni4tWMV@ep-lively-cell-axlb1vw5-pooler.c-4.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require").trim();
export const OLD_COCKROACH_DATABASE_URL = (process.env.OLD_COCKROACH_DATABASE_URL || "postgresql://pratik:jQ7lqw_txLEvozse7WEivw@chief-loach-32861.j77.aws-ap-south-1.cockroachlabs.cloud:26257/defaultdb?sslmode=verify-full").trim();

export const GROQ_API_KEY = (process.env.GROQ_API_KEY || "").trim();
export const GROQ_API_KEY_BACKUP = (process.env.GROQ_API_KEY_BACKUP || "").trim();
export const GROQ_API_KEY_BACKUP2 = (process.env.GROQ_API_KEY_BACKUP2 || "").trim();
export const GROQ_API_KEY_BACKUP3 = (process.env.GROQ_API_KEY_BACKUP3 || "").trim();
export const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";

export const NVIDIA_NIM_API_KEY = (process.env.NVIDIA_NIM_API_KEY || "").trim();
export const NVIDIA_NIM_URL = "https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.1-dev";
export const CEREBRAS_API_KEY = (process.env.CEREBRAS_API_KEY || "").trim();
export const MISTRAL_API_KEY = (process.env.MISTRAL_API_KEY || "").trim();
export const POLLINATIONS_IMAGE = (process.env.POLLINATIONS_IMAGE || "https://image.pollinations.ai/prompt").trim();
export const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || "").trim();
export const HF_API_KEY = (process.env.HF_API_KEY || "").trim();
export const OPENROUTER_API_KEY = (process.env.OPENROUTER_API_KEY || "").trim();
export const CLOUDFLARE_API_KEY = (process.env.CLOUDFLARE_API_KEY || "").trim();
export const CLOUDFLARE_ACCOUNT_ID = (process.env.CLOUDFLARE_ACCOUNT_ID || "").trim();
export const SAMBANOVA_API_KEY = (process.env.SAMBANOVA_API_KEY || "6616565d-3cc8-47ad-8f78-07a58b9534dc").trim();
export const OMNIROUTE_API_KEY = (process.env.OMNIROUTE_API_KEY || "sk-309ce9032024e94b-45904c-0305300e").trim();
export const OMNIROUTE_BASE_URL = (process.env.OMNIROUTE_BASE_URL || "https://omniroute.nubcoders.com/v1").trim();
export const VERCEL_TOKEN = (process.env.VERCEL_TOKEN || "vcp_4afL94LX7S2g6z9MzwZMYCiIiqJRICJegNO4yEkzzrOWiqS3w94Pq54J").trim();

// Multi-account TTS Configurations
function parseKeyList(envValue?: string, individualKeys: (string | undefined)[] = []): string[] {
  const list: string[] = [];
  if (envValue) {
    const split = envValue.split(",").map((k) => k.trim()).filter(Boolean);
    list.push(...split);
  }
  for (const k of individualKeys) {
    if (k && k.trim() && !list.includes(k.trim())) {
      list.push(k.trim());
    }
  }
  return list;
}

export const PUTER_AUTH_TOKENS = parseKeyList(process.env.PUTER_AUTH_TOKENS, [
  process.env.PUTER_AUTH_TOKEN,
  process.env.PUTER_AUTH_TOKEN_BACKUP,
  process.env.PUTER_AUTH_TOKEN_BACKUP2,
  process.env.PUTER_AUTH_TOKEN_BACKUP3,
]);

export const SARVAM_API_KEYS = parseKeyList(process.env.SARVAM_API_KEYS, [
  process.env.SARVAM_API_KEY,
  process.env.SARVAM_API_KEY_BACKUP,
  process.env.SARVAM_API_KEY_BACKUP2,
  process.env.SARVAM_API_KEY_BACKUP3,
]);

export const ELEVENLABS_API_KEYS = parseKeyList(process.env.ELEVENLABS_API_KEYS, [
  process.env.ELEVENLABS_API_KEY,
  process.env.ELEVENLABS_API_KEY_BACKUP,
]);

export const TOKENFORGE_API_KEY = (process.env.TOKENFORGE_API_KEY || "").trim();
export const TOKENFORGE_BASE_URL = (process.env.TOKENFORGE_BASE_URL || "https://tokenforge.ai.studio/v1").trim();
export const TABITOKEN_API_KEY = (process.env.TABITOKEN_API_KEY || "").trim();
export const TABITOKEN_BASE_URL = (process.env.TABITOKEN_BASE_URL || "https://tabitoken.com/v1").trim();

export const APINEX_API_KEY = (process.env.APINEX_API_KEY || "sk-apx89b1fc6a9089850e6a17fea635abc7cff558eb49e9ef0ea").trim();
export const APINEX_BASE_URL = (process.env.APINEX_BASE_URL || "https://api.apinex.bond/v1").trim();
export const APINEX_API_KEYS = parseKeyList(process.env.APINEX_API_KEYS, [
  process.env.APINEX_API_KEY,
  process.env.APINEX_API_KEY_BACKUP,
  process.env.APINEX_API_KEY_BACKUP2,
  process.env.APINEX_API_KEY_BACKUP3,
  "sk-apx89b1fc6a9089850e6a17fea635abc7cff558eb49e9ef0ea",
  "sk-apxac21aeb6db0defee5c64616cd0cfa66028793ab70ffebfd",
  "sk-apxb0d6c4f72ddd280165d709fc36b5dc51aac3ee6d47b55aa",
  "sk-apxc59b4627d09cdcbeefec65c2572cefb6292d65c3d399229",
  "sk-apx465cfbb9f54fec7514a6b9dd2631f686e6ad2783510d139",
  "sk-apxc69761090e590bc541353f44251fc520e2b1cf6fb73e990",
]);

export const BLOCKED_UNREG_USER_IDS = [8203674624];
export function isUnregBlocked(userId?: number): boolean {
  if (!userId) return false;
  return BLOCKED_UNREG_USER_IDS.includes(userId);
}

export const OWNER_ID = Number(process.env.OWNER_ID || "7482066292");
export const OWNER_IDS = process.env.OWNER_IDS
  ? process.env.OWNER_IDS.split(",").map((s) => Number(s.trim())).filter(Boolean)
  : [7482066292];
export function isOwner(userId?: number): boolean {
  if (!userId) return false;
  return OWNER_IDS.includes(userId);
}

// SangMata Official Userbot Bridge Configurations
export const SANGMATA_API_ID = Number(process.env.SANGMATA_API_ID || process.env.TELEGRAM_API_ID || "6");
export const SANGMATA_API_HASH = (process.env.SANGMATA_API_HASH || process.env.TELEGRAM_API_HASH || "eb06d4abfb49dc3eeb1aeb98ae0f581e").trim();
export const SANGMATA_SESSION = (process.env.SANGMATA_SESSION || process.env.TELEGRAM_SESSION || "").trim();

