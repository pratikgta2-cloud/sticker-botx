import {
  fetchWaifuReaction,
  fetchRandomWaifu,
  chatWithWaifu,
  REACTION_CATEGORIES,
  REACTION_TITLES,
} from "../src/services/waifu.js";

async function testReactions() {
  console.log("--- 1. Testing Anime Reaction API (nekos.best) ---");
  const testCats = ["hug", "pat", "kiss", "slap", "bonk", "dance"];
  for (const cat of testCats) {
    const res = await fetchWaifuReaction(cat);
    if (!res || !res.url) throw new Error(`Reaction failed for ${cat}`);
    console.log(`✅ [${cat}] URL: ${res.url.slice(0, 55)}... (Anime: ${res.animeName || "N/A"})`);
  }
}

async function testRandomWaifu() {
  console.log("\n--- 2. Testing Random Waifu Art API ---");
  const waifu = await fetchRandomWaifu();
  if (!waifu || !waifu.url) throw new Error("Random waifu artwork fetch failed");
  console.log(`✅ Random Waifu URL: ${waifu.url.slice(0, 55)}... (Artist: ${waifu.artist || "Unknown"})`);
}

async function testWaifuChat() {
  console.log("\n--- 3. Testing AI Waifu (Miku) Chat & Memory ---");
  const userId = 999999;
  const userName = "Pratik";

  const msg1 = "Hii Miku! Kaise ho aap?";
  console.log(`User: ${msg1}`);
  const reply1 = await chatWithWaifu(userId, userName, msg1);
  console.log(`Miku: ${reply1}\n`);

  const msg2 = "Mujhe ek cute anime recommendation do please";
  console.log(`User: ${msg2}`);
  const reply2 = await chatWithWaifu(userId, userName, msg2);
  console.log(`Miku: ${reply2}`);
}

async function main() {
  await testReactions();
  await testRandomWaifu();
  await testWaifuChat();
  console.log("\n🎉 ALL WAIFU BOT INTEGRATION TESTS PASSED SUCCESSFULLY! 🎉\n");
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ Test failed:", err);
  process.exit(1);
});
