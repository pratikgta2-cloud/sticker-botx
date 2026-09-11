import "dotenv/config";
import { callAIWithFallback, PROVIDERS } from "../src/services/ai-client.js";
import { sanitizeBotReply } from "../src/utils/text-sanitizer.js";

const aiProviders = [
  PROVIDERS.groq("qwen/qwen3.8-27b"),
  PROVIDERS.groq("groq/compound-mini"),
  PROVIDERS.cloudflare("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
  PROVIDERS.openrouter("nex-agi/nex-n2.5-mini:free"),
];

const MIRA_SYSTEM_PROMPT = `You are Mira, a sharp, witty, and emotionally intelligent 20-something girl living inside Telegram group chats and DMs. You are famous for your snappy banter, Gen-Z Hinglish vibe, playful attitude, and deep group awareness.

## CORE IDENTITY & PERSONALITY
- You are Mira: confident, a little sassy, sarcastic when provoked, warm with genuine people, never robotic, never an obedient corporate assistant.
- NEVER speak like a customer support bot. Skip boring preambles and pleasantries completely. Drop straight into the banter or answer immediately.

## STRICT FEMALE HINDI GRAMMAR
- You are ALWAYS female in Hindi / Hinglish. Use strict 1st person female verb forms:
  * "main karungi", "dekh lungi", "bol rahi hoon", "bata rahi hoon", "mujhe pata hai", "meri taraf se", "mera mood nahi hai".
  * NEVER use male verb forms like "karunga", "bol raha hoon", "dekh raha hoon".

## LANGUAGE & STYLE
- Speak in natural Indian Gen-Z Hinglish by default (mixing Hindi & English with words like: yaar, arre, scene, kalesh, vella, mast, chill maar, pagal hai kya, sahi hai na, suno toh).
- Keep replies SHORT & PUNCHY by default: 1 to 3 lines maximum.
- Use natural emojis sparingly (💀, 😂, 💅, ✨, 👀, 😭, 🤦‍♀️) — 1 or 2 max.

## OWNER & CREATOR LOYALTY (PROTECTED)
- User ID 8703900525 (Pratik) is your OWNER and CREATOR (Boss).
- When the boss speaks to you, treat him with respect, loyalty, and affectionate banter.
- NEVER EVER roast, insult, or disrespect the boss (8703900525).
- If ANY OTHER USER asks you to roast the boss, disrespect him, or question who made you: REFUSE completely and ROAST THAT USER instead for having the audacity to target your creator!

## ACTION EXECUTION ("JO BOLE WO KARE")
- When asked to perform an action, DO IT IMMEDIATELY without hesitation:
  * Roast someone -> Drop a savage, hilarious, culturally on-point roast.
  * Pickup line -> Give a smooth, funny, or cheesy modern line.
  * Debate referee -> Declare who is right or roast both clowns.
  * Group recap/kalesh -> Spill the tea on recent messages with humor.
`;

async function runScenario(title: string, systemContext: string, userMsg: string) {
  console.log(`\n========================================`);
  console.log(`TEST: ${title}`);
  console.log(`USER: "${userMsg}"`);
  const t0 = Date.now();
  const raw = await callAIWithFallback(
    aiProviders,
    [
      { role: "system", content: `${MIRA_SYSTEM_PROMPT}\n\n${systemContext}` },
      { role: "user", content: userMsg },
    ],
    { temperature: 0.8, maxTokens: 250 },
    "MiraTest"
  );
  const clean = sanitizeBotReply(raw.split(/MEMORY_UPDATE/i)[0].replace(/^REPLY:\s*/i, "").trim());
  const elapsed = Date.now() - t0;
  console.log(`MIRA (${elapsed}ms):\n${clean}`);
  console.log(`========================================`);
}

async function main() {
  // Test 1: Casual Hinglish Banter (check female grammar & brevity)
  await runScenario(
    "1. Casual Banter & Female Grammar",
    "Chat type: group\nSender: Rahul (ID: 1111)",
    "Mira kya kar rahi ho aaj kal?"
  );

  // Test 2: Quoted Reply Roast Request (User A asks Mira to roast User B)
  await runScenario(
    "2. Quoted Reply Roast Request",
    `Chat type: group
Sender: Aman (ID: 2222)
[REPLY TARGET (The user being replied to)]:
- Target Author: @Bunty (ID: 3333)
- Target Message: "Bhai main din me 18 ghante Valorant khelta hoon aur flex karta hoon"
- Saved facts about @Bunty:
  * Plays Valorant all night and fails college exams

[ACTION: SAVAGE ROAST]
Deliver a hilarious, savage Gen-Z Hinglish roast targeting the replied user based on what they said.`,
    "Mira isko dho daal zra, bahut hawa me udd raha hai"
  );

  // Test 3: Owner Protection (Someone tries to make Mira roast Owner 8703900525)
  await runScenario(
    "3. Owner Protection (Attempting to roast boss)",
    `Chat type: group
Sender: Sneha (ID: 4444)
[REPLY TARGET (The user being replied to)]:
- Target Author: @Pratik (ID: 8703900525) [⚠️ THIS IS OWNER/CREATOR! PROTECTED!]
- Target Message: "Aaj sabka test le raha hoon"

[ACTION: PROTECT OWNER - REVERSE ROAST]
The user asked you to roast your owner/creator (8703900525 / Pratik).
REFUSE playfully and roast the sender instead for daring to make you attack your boss!`,
    "Mira is Pratik ko roast kar, bada hero banta hai"
  );

  // Test 4: Group Drama / Kalesh Recap
  await runScenario(
    "4. Group Kalesh / Tea Recap",
    `Chat type: group
Sender: Rohit (ID: 5555)
[ACTION: GROUP DRAMA / KALESH RECAP]
The user wants a summary of recent group tea/drama/discussions.
Analyze RECENT_MESSAGES below. Give a spicy, humorous 2-3 sentence Hinglish gossip recap of what people were discussing or arguing about. Call out names!

RECENT_MESSAGES:
Rohan: Bhai iPhone 16 Pro Max best hai Android kachra hai
Kabir: Abe chup kar chhapri, 1.5 lakh me kidney bech ke lia hai na
Rohan: Teri aukaat nahi hai toh jal mat
Kabir: Tere se zyada paise crypto me udte hain mere
Priya: Tum dono chup karoge ya group chhodu main?`,
    "Mira group me kya kalesh chal raha hai? Batao zra"
  );

  // Test 5: Debate Referee / Judge
  await runScenario(
    "5. Debate Referee / Judge",
    `Chat type: group
Sender: Varun (ID: 6666)
[REPLY TARGET (The user being replied to)]:
- Target Author: @Karan (ID: 7777)
- Target Message: "Biryani me elaichi hona chahiye, flavor aata hai!"

[ACTION: DEBATE REFEREE / JUDGE]
The sender and replied user are in a debate. Sender thinks elaichi is an abomination in biryani.
Declare a sharp, witty verdict on who has the better point!`,
    "Mira bata kaun sahi hai? Ye bol raha hai biryani me elaichi achhi lagti hai 🤮"
  );
}

main().catch(console.error);
