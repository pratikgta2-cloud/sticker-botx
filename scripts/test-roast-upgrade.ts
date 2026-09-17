import "dotenv/config";
import { qualityProviders } from "../src/services/fun-ai.js";
import { generateAntiRepeatResponse } from "../src/services/anti-repeat.js";
import { pickRoastGenre, describeGenre } from "../src/services/roast-genres.js";
import { callAIRace } from "../src/services/ai-client.js";
import { sanitizeBotReply } from "../src/utils/text-sanitizer.js";

async function testCommandRoast() {
  console.log("\n========================================");
  console.log("TEST 1: /roast Command Pipeline (Anti-Repeat + Combinatorial Genre)");
  console.log("========================================");

  const chatId = -100123456789;
  const genre = pickRoastGenre(chatId);
  const genreInstruction = describeGenre(genre, "hi");
  console.log(`[Genre Picked]: ${genre.key}`);
  console.log(genreInstruction);

  const targetName = "Rahul";
  const repliedText = "Bhai main toh gym me 150kg bench press karta hoon aur ladkiya mujhpe marti hain";

  const prompt = `TARGET: ${targetName}
🎯 TARGET MESSAGE (they said THIS — read it, quote it, destroy every word):
"${repliedText}"

[GENRE DIRECTIVE & STYLE]:
${genreInstruction}

  Deliver a devastatingly witty, hilarious, and savage comedy roast in Gen-Z Hinglish according to the GENRE DIRECTIVE above.
Expose their fake flex, mock their 150kg bench press claim, and destroy their logic with sharp comedic punchlines that make the whole group laugh.
Direct hits only, zero filler, zero generic jokes. Deliver 3-5 lethal punchlines. Maximum 300 words total. Absolutely NO stories or fairytale narratives.`;

  const t0 = Date.now();
  const roast = await generateAntiRepeatResponse(
    chatId,
    "roast",
    [
      { role: "system", content: "You are the most savage, witty, and hilarious standup comedy roaster in a Telegram group. You deliver brilliant, personalized comedy roasts in Gen-Z Hinglish that completely destroy the target's fake flexes. STRICT: NO stories. Maximum 300 words total. Deliver 3-5 lethal punchlines." },
      { role: "user", content: prompt }
    ],
    { temperature: 0.85, maxTokens: 480 },
    qualityProviders
  );
  const elapsed = Date.now() - t0;

  console.log(`\nROAST OUTPUT (${elapsed}ms):\n${roast}`);
  console.log("========================================");
}

async function testChatbotRoast() {
  console.log("\n========================================");
  console.log("TEST 2: Natural Chat Roast ('Paw isko roast kar')");
  console.log("========================================");

  const KITTEN_SYSTEM = `You are Kitten (Paw Paw), a sharp, witty AI companion.
[ACTION: HIGH-VOLTAGE SAVAGE ROAST (ZERO GENERIC JOKES)]
Target to destroy: Bunty based on what they said: "Main gaming me esports star banunga, padhai me kuch nahi rakha".
Attack the exact words, attitude, or logic. Expose their cringe. Zero generic filler jokes. 2-3 punchy lines.`;

  const t0 = Date.now();
  const raw = await callAIRace(
    qualityProviders,
    [
      { role: "system", content: KITTEN_SYSTEM },
      { role: "user", content: "Paw is Bunty ko dho daal zra, bada hero ban raha hai" }
    ],
    { temperature: 0.8, maxTokens: 200 },
    "ChatbotRoast"
  );
  const clean = sanitizeBotReply(raw.replace(/^REPLY:\s*/i, "").trim());
  const elapsed = Date.now() - t0;

  console.log(`\nCHATBOT ROAST (${elapsed}ms):\n${clean}`);
  console.log("========================================\n");
}

async function main() {
  await testCommandRoast();
  await testChatbotRoast();
}

main().catch(console.error);
