import { callAIPrioritized, PROVIDERS, ChatMessage as AiChatMessage } from "./ai-client.js";
import { sanitizeBotReply } from "../utils/text-sanitizer.js";

export interface JudgeCaseInput {
  topic?: string;
  partyA: {
    name: string;
    username?: string;
    userId?: number;
    statement?: string;
  };
  partyB?: {
    name: string;
    username?: string;
    userId?: number;
    statement?: string;
  };
  recentContext: {
    name: string;
    username?: string;
    userId?: number;
    text: string;
  }[];
}

const primaryProvider = PROVIDERS.groq("groq/compound-mini");
const fallbackProviders = [
  PROVIDERS.groq("qwen/qwen3.8-27b"),
  PROVIDERS.cloudflare("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
  PROVIDERS.openrouter("nex-agi/nex-n2.5-mini:free"),
  PROVIDERS.gemini("gemini-3.1-flash-lite"),
  PROVIDERS.omniroute("claude-opus-5-thinking"),
];

const JUDGE_SYSTEM = `Tu Telegram group ka sabse SAVAGE, UNBIASED aur WITTY "Supreme Kalesh Judge" 👨‍⚖️ hai.
Tera kaam hai group me chal rahe jhagde, debate ya argument ko sunna aur ek DARDNAK, HILARIOUS aur FACTUAL courtroom faisla sunana.

CRITICAL RULES:
1. UNBIASED LEKIN MERCILESS:
   - Dono parties ki baatein sun aur jo galat hai, uski logic ki dhajjiya uda de.
   - Winner ko witty credit de, aur Loser (gunehgar) ko savage roast kar.
2. EVIDENCE BASED:
   - Unke messages me se exact baat quote kar jisse prove ho ki kaun feku hai ya kaun galat hai.
3. HINGLISH DESI COURT STYLE:
   - Language: Clean, entertaining Hinglish (filmy court dialogues + Gen-Z humor + desi slang).
   - Zero boring essays. Har section crisp aur punchy hona chahiye.
4. ZERO GAALI:
   - Koi vulgar slurs ya gaali nahi. Wit aur sarcastic logic se destroy kar.
5. HILARIOUS SAZAA (PUNISHMENT):
   - Sazaa aisi honi chahiye jo unke debate se related ho aur poora group has pade (jaise: "Agli baar cricket pe bola toh 24 ghante tak sirf meow meow likhna padega").

OUTPUT FORMAT (STRICT HTML):
⚖️ <b>COURT OF KALESH — FINAL FAISLA</b> 👨‍⚖️
━━━━━━━━━━━━━━━━━━━━━━━━━

🏛️ <b>MUKADMA (CASE):</b>
<i>[1-2 line entertaining summary of the debate/topic]</i>

📜 <b>SABOOT (EVIDENCE):</b>
💬 <b>[Party 1 Name]:</b> "[Quoted words]"
💬 <b>[Party 2 Name]:</b> "[Quoted words]"

🏆 <b>BA-IZZAT BARI (WINNER):</b>
<b>[Winner Name/Tag]</b> — <i>[Witty reason why they win in 1-2 lines]</i>

🤡 <b>GUNEHGAR (GUILTY AS CHARGED):</b>
<b>[Loser Name/Tag]</b> — <i>[Brutal roast of their failed argument in 2-3 lines]</i>

⚖️ <b>ADALAT KA ADESH:</b>
<i>[1 line final court declaration]</i>

🔨 <b>SAZAA (COURT PENALTY):</b>
<i>[Hilarious desi punishment for the loser]</i>
━━━━━━━━━━━━━━━━━━━━━━━━━
⚡ <i>Presided over by Paw Paw Supreme Adalat</i>`;

export async function generateNewJudgeVerdict(
  caseInput: JudgeCaseInput,
  contextBlock = ""
): Promise<string> {
  const partyATag = caseInput.partyA.username
    ? `@${caseInput.partyA.username}`
    : caseInput.partyA.name;
  const partyBTag = caseInput.partyB?.username
    ? `@${caseInput.partyB?.username}`
    : caseInput.partyB?.name || "The Rest of the Group";

  const contextLines = caseInput.recentContext
    .slice(-30)
    .map((m) => {
      const tag = m.username ? `@${m.username}` : m.name;
      return `${tag}: ${m.text}`;
    })
    .join("\n");

  const prompt = `CASE PARTICIPANTS:
Party A (Complainant / Disputant): ${partyATag}
${caseInput.partyA.statement ? `Party A Statement: "${caseInput.partyA.statement}"` : ""}

Party B (Defendant / Opponent): ${partyBTag}
${caseInput.partyB?.statement ? `Party B Statement: "${caseInput.partyB.statement}"` : ""}

${caseInput.topic ? `CASE TOPIC / CONFLICT: "${caseInput.topic}"` : ""}

RECENT CHAT EVIDENCE LOGS:
${contextLines || "Recent chat argument"}

TASK:
Judge this dispute like the ultimate Supreme Court Judge in Hinglish. Follow the strict HTML layout with MUKADMA, SABOOT, BA-IZZAT BARI, GUNEHGAR, and funny SAZAA.`;

  const messages: AiChatMessage[] = [
    { role: "system", content: JUDGE_SYSTEM + (contextBlock ? `\n${contextBlock}` : "") },
    { role: "user", content: prompt },
  ];

  const raw = await callAIPrioritized(
    primaryProvider,
    fallbackProviders,
    messages,
    { temperature: 0.85, maxTokens: 450 },
    "Judge",
    15000
  );

  return sanitizeBotReply(raw) || raw;
}
