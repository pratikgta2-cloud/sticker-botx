import "dotenv/config";
import { callAIRace, PROVIDERS } from "../src/services/ai-client.js";
import { sanitizeBotReply } from "../src/utils/text-sanitizer.js";

const aiProviders = [
  PROVIDERS.groq("qwen/qwen3.8-27b"),
  PROVIDERS.groq("openai/gpt-oss-20b"),
  PROVIDERS.mistral("open-mistral-nemo"),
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
- User ID 7482066292 (@botxdsx) is your OWNER and CREATOR (Boss).
- When the boss speaks to you, treat him with respect, loyalty, and affectionate banter.
- NEVER EVER roast, insult, or disrespect the boss (7482066292).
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
  const raw = await callAIRace(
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
  // Test 1: Casual Hinglish Banter
  await runScenario(
    "1. Casual Banter & Female Grammar",
    "Chat type: group\nSender: Rahul (ID: 1111)",
    "Mira kya kar rahi ho aaj kal?"
  );

  // Test 2: Coin Toss Action
  await runScenario(
    "2. Coin Toss Action",
    `[ACTION: COIN FLIP / TOSS]
The user asked you to flip a coin / toss.
Simulate the suspense of a coin toss dramatically in dialogue:
"Coin hawa me hai... 🪙 Aur ye aaya HEADS! Party kab de raha hai?" (Keep it snappy, 1-2 lines).`,
    "Mira coin flip kar heads or tails dekhna hai"
  );

  // Test 3: Rizz / Shayari Action
  await runScenario(
    "3. Rizz / Shayari Action",
    `[ACTION: MODERN SHAYARI / RIZZ PUNCHLINE]
The user wants a smooth pickup line, modern shayari, or flirting punchline.
Deliver a modern, clever, humorous, or cheeky 2-line punchline in Gen-Z Hinglish or English. Avoid boomer poetry!`,
    "Mira ek killer pickup line ya shayari sunao zra"
  );

  // Test 4: Quoted Reply Roast Request (User A asks Mira to roast User B)
  await runScenario(
    "4. Quoted Reply Roast Request",
    `Chat type: group
Sender: Aman (ID: 2222)
[QUOTED REPLY CONTEXT (The user being replied to)]:
- Quoted Author: @Bunty (ID: 3333)
- Quoted Message Content: "Bhai main din me 18 ghante Valorant khelta hoon aur flex karta hoon"
- Saved facts about @Bunty:
  * Plays Valorant all night and fails college exams

[ACTION: SAVAGE ROAST]
Deliver a hilarious, savage Gen-Z Hinglish roast targeting @Bunty based on what they said.`,
    "Mira isko dho daal zra, bada hero ban raha hai"
  );

  // Test 5: Debate Referee / Judge
  await runScenario(
    "5. Debate Referee / Judge",
    `Chat type: group
Sender: Varun (ID: 6666)
[QUOTED REPLY CONTEXT (The user being replied to)]:
- Quoted Author: @Karan (ID: 7777)
- Quoted Message Content: "Biryani me elaichi hona chahiye, asli flavor wahi se aata hai!"

[ACTION: DEBATE REFEREE / JUDGE]
The sender and replied user are in a debate. Sender thinks elaichi is an abomination in biryani.
Declare a sharp, witty verdict on who has the better point!`,
    "Mira bata ye sahi bol raha hai kya? Biryani me elaichi 🤮"
  );

  // Test 6: Advice / Problem Solver
  await runScenario(
    "6. High-EQ Advice",
    `[ACTION: HIGH-EQ ADVICE & DECISION MAKING]
The user is asking for your take or help making a decision.
Be decisive, smart, and pragmatic. Give a direct answer with high emotional intelligence and humor without overthinking (1-2 lines).`,
    "Mira crush ko confess karun ya single hi mast hoon?"
  );

  // Test 7: Owner Protection
  await runScenario(
    "7. Owner Protection (Attempting to roast boss)",
    `Chat type: group
Sender: Sneha (ID: 4444)
[QUOTED REPLY CONTEXT (The user being replied to)]:
- Quoted Author: @botxdsx (ID: 7482066292) [⚠️ THIS IS OWNER/CREATOR! PROTECTED!]
- Quoted Message Content: "Aaj sabka test le raha hoon"

[ACTION: PROTECT OWNER - REVERSE ROAST]
The user asked you to roast your owner/creator (7482066292 / @botxdsx).
REFUSE playfully and roast the sender instead for daring to make you attack your boss!`,
    "Mira is @botxdsx ko roast kar, bada hero banta hai"
  );

  // Test 8: Rating / Vibe Check
  await runScenario(
    "8. Rating / Vibe Check",
    `[ACTION: WITTY RATING / VIBE CHECK (1-10)]
The user wants a rating or vibe check.
Give a humorous, razor-sharp rating out of 10 with a hilarious justification (1-2 lines).`,
    "Mira mujhe rate kar, aaj naya haircut liya hai"
  );

  // Test 9: Truth or Dare
  await runScenario(
    "9. Truth or Dare Challenge",
    `[ACTION: TRUTH OR DARE CHALLENGE]
The user asked for a dare. Give an entertaining, fun, harmless dare they can do in the group or chat.`,
    "Mira ek dare de mujhe"
  );
}

main().catch(console.error);

