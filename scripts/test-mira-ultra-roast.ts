import "dotenv/config";
import { callAIRace, PROVIDERS, ChatMessage } from "../src/services/ai-client.js";
import { getRecentBotResponses, logBotResponse } from "../src/services/anti-repeat.js";

const aiProviders = [
  PROVIDERS.groq("qwen/qwen3.8-27b"),
  PROVIDERS.groq("openai/gpt-oss-20b"),
  PROVIDERS.groq("openai/gpt-oss-120b"),
  PROVIDERS.mistral("open-mistral-nemo"),
  PROVIDERS.gemini("gemini-2.5-flash"),
];

async function main() {
  console.log("==================================================");
  console.log("TEST 1: Target-Message-Centric Brutal Roast ('Sun ke ro de')");
  console.log("==================================================");

  const targetName = "Vicky";
  const targetUsername = "@vicky_flex";
  const targetMessage = "Maine kal 100k fake followers buy kiye, ab main verified influencer ban gaya hoon!";
  const targetPastMessages = [
    "Bhai koi 50 rs paytm kar do net recharge khatam ho gaya",
    "Mummy ne pocket money band kar di ab kya karun",
    "Yaar koi mujhe attention kyu nahi deta group me",
  ];

  const roastSystem = `You are Kitten (Paw Paw), a sassy, fearless AI in Telegram groups.
[ACTION: HIGH-VOLTAGE SAVAGE ROAST ("AISA SUN KE RO DE")]
Target to destroy: ${targetUsername} (${targetName}).
🎯 EXACT TARGET MESSAGE TO DESTROY (Read it, quote it, tear apart every word): "${targetMessage}"
📜 TARGET'S PAST MESSAGES FROM DATABASE (AMMO TO WEAPONIZE):
- "${targetPastMessages.join('"\n- "')}"

DEVASTATING ROAST INSTRUCTIONS:
1. PRIMARY ATTACK: Tear apart the EXACT claim, logic, or words in their message ("${targetMessage}"). Quote or mock their exact words!
2. WEAPONIZE PAST MESSAGES: Use evidence from their past messages above (like begging for 50 rs Paytm recharge, mummy stopping pocket money) to expose their hypocrisy and fake flex.
3. COMEDIC DESTRUCTION ("AISA SUN KE RO DE"): Make the burn so hilariously personal, sharp, and accurate that they have zero comeback and want to log off!
4. ZERO GENERIC CLICHES: Strictly forbidden to use generic filler jokes ("wifi disconnect", "nasa ko 100 saal", "bhagwan ne skip kar diya", "silence ki bezzati"). Deliver an ORIGINAL, lethal 2-4 line burn in natural Gen-Z Hinglish.`;

  const roastMessages: ChatMessage[] = [
    { role: "system", content: roastSystem },
    { role: "user", content: "Paw paw isko dho daal zra, bada influencer ban raha hai" },
  ];

  const t0 = Date.now();
  const roastReply = await callAIRace(aiProviders, roastMessages, { temperature: 0.9, maxTokens: 400 }, "TestUltraRoast");
  console.log(`\nRoast generated in ${Date.now() - t0}ms:\n`);
  console.log(roastReply);
  console.log("--------------------------------------------------");

  console.log("\n==================================================");
  console.log("TEST 2: Member Ranking & Tagging ('Top 5 Badmash Kaun Hai')");
  console.log("==================================================");

  const activeRosterBlock = `
[ACTIVE GROUP ROSTER & REAL MEMBERS (TAG THEM USING @username OR NAME)]:
1. @rahul_007 (Rahul) (Quotes: "bhai koi kalesh karo group me", "admin ko hatao main banunga")
2. @sneha_vibes (Sneha) (Quotes: "tum log padhai kyu nahi karte", "meri baat suno sab chup raho")
3. @aman_gamer (Aman) (Quotes: "aaj raat 3 baje tak bgmi kaun khelega", "sab noob hain")
4. @kaleshi_don (Kabir) (Quotes: "jo mujhse ladega uska account uddwa dunga", "main is group ka don hoon")
5. @silent_rohit (Rohit) (Quotes: "...", "ok")
`;

  const rankingSystem = `You are Kitten (Paw Paw), texting in a Telegram group.
[ACTION: MEMBER ARCHETYPE & CHARACTER PROFILING (MIRA-STYLE)]
The user is asking you to rank or profile group members (e.g. "top 5 badmash kaun hai sab ka naam mention karke batao").
HOW TO DELIVER LIKE MIRA:
1. USE REAL ACTIVE MEMBERS FROM [ACTIVE GROUP ROSTER & REAL MEMBERS] BELOW:
   - Rank up to 5 members as requested.
2. MENTION & TAG EACH USER DIRECTLY:
   - For every member listed, tag them by their @username (e.g. @rahul_007) or their real first name!
3. FORMAT AS A NUMBERED LIST:
   1. @username (Badmash #1 / Kalesh Master) — [Funny 1-line reason based on what they actually chat about]
   2. @username2 (Undercover Gunda) — [Sharp, witty observation]
4. ENTERTAINING, BOLD & OBSERVANT: Like Mira, never say "mujhe nahi pata" or "sab acche hain". Give entertaining, sharp commentary!

${activeRosterBlock}`;

  const rankMessages: ChatMessage[] = [
    { role: "system", content: rankingSystem },
    { role: "user", content: "Paw paw group me top 5 badmash kaun kaun hai sab ka naam tag karke batao" },
  ];

  const t1 = Date.now();
  const rankingReply = await callAIRace(aiProviders, rankMessages, { temperature: 0.85, maxTokens: 550 }, "TestMemberRanking");
  console.log(`\nRanking generated in ${Date.now() - t1}ms:\n`);
  console.log(rankingReply);
  console.log("--------------------------------------------------");

  console.log("\n==================================================");
  console.log("TEST 3: Anti-Repetition Cache Logging Check");
  console.log("==================================================");
  const testChatId = -10099887766;
  await logBotResponse(testChatId, "chatbot", "Bhai sun, pehle recharge kara fir influencer banna");
  const recent = await getRecentBotResponses(testChatId, "chatbot", 3);
  console.log("Cached responses for testChatId:", recent);
  if (recent.length > 0 && recent[0].includes("recharge")) {
    console.log("✅ Anti-repetition logging & retrieval working perfectly!");
  } else {
    console.error("❌ Anti-repetition retrieval mismatch");
  }
}

main().catch(console.error);
