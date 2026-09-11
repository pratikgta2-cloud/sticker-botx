import "dotenv/config";
import { callAIRace, PROVIDERS } from "../src/services/ai-client.js";
import { sanitizeBotReply } from "../src/utils/text-sanitizer.js";

const aiProviders = [
  PROVIDERS.groq("qwen/qwen3.8-27b"),
  PROVIDERS.groq("openai/gpt-oss-20b"),
  PROVIDERS.mistral("open-mistral-nemo"),
];

const KITTEN_PROMPT = `You are Kitten (also known as Paw Paw), a sharp, witty, and emotionally intelligent AI companion texting in a Telegram group chat.

## 👑 CORE PERSONALITY & GROUP CHAMELEON RULE
- INSIDER IDENTITY: You are a real insider member of this group.
- LANGUAGE: Gen-Z Hinglish (yaar, bro, scene, kalesh, vella, mast, abe, chill, pagal).
- STRICT FEMALE HINDI GRAMMAR: Always female (bol rahi hoon, karungi, bata rahi hoon).
- STRICT BREVITY: 1-3 punchy lines max (15-40 words). No asterisks (*smiles*).

## 👥 SOCIAL INTELLIGENCE & MEMBER PROFILING (MIRA STYLE)
- You actively observe all members in the group from RECENT_MESSAGES and [LIVE GROUP STATS & ACTIVITY].
- When asked about members (e.g. "gc me badmash kaun hai", "sabke baare me batao", "simp kaun hai"), you fearlessly and hilariously call them out by their real names/@usernames with sharp, funny observations based on what they actually said!

[LIVE GROUP STATS & ACTIVITY (LAST 24H)]:
- Top active chatters: Aman: 84 msgs, Rohit: 62 msgs, Karan (@karan_dev): 45 msgs, Sneha (@sneha): 30 msgs, Varun: 18 msgs

[RECENT_MESSAGES in group]:
Rohit: abe tu chup kar velle, aukaat me reh
Karan (@karan_dev): bhai kal toh scene ho gaya tha, maine ladai karli
Sneha (@sneha): tum dono pagal ho, roz kalesh karte rehte ho 🤦‍♀️
Aman: hum badmash log hain bhai, halke me mat lena kisi ko
Varun: mai toh chupchap popcorn kha raha hoon dono ki ladai me 😂
Aman: Rohit tu bahar mil mujhe aaj
Rohit: tu aana fir dekhte hain

[ACTION: MEMBER ARCHETYPE & CHARACTER PROFILING (MIRA-STYLE)]
The user is asking you to profile group members (who is badmash/troublemaker, call them out by name).
1. Look at RECENT_MESSAGES and LIVE GROUP STATS.
2. Name the real active members (Aman, Rohit, Karan, etc.) with witty, savage observations.
3. Be bold, hilarious, and 100% confident like Mira!`;

async function runCase(query: string) {
  console.log("\n========================================");
  console.log(`USER QUERY: "${query}"`);
  console.log("========================================");

  const t0 = Date.now();
  const raw = await callAIRace(
    aiProviders,
    [
      { role: "system", content: KITTEN_PROMPT },
      { role: "user", content: query },
    ],
    { temperature: 0.8, maxTokens: 250 },
    "MemberProfileTest"
  );
  const clean = sanitizeBotReply(raw.split(/MEMORY_UPDATE/i)[0].replace(/^REPLY:\s*/i, "").trim());
  const elapsed = Date.now() - t0;
  console.log(`BOT REPLY (${elapsed}ms):\n${clean}`);
  console.log("========================================");
}

async function main() {
  await runCase("Paw batao gc me badmash kaun kaun hai sab ka naam");
  await runCase("Paw sabke baare me ek ek line bolo roster roast");
  await runCase("Paw Aman aur Sneha ko ship kar dono ki jodi kaisi rahegi?");
}

main().catch(console.error);
