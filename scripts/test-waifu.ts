import {
  fetchWaifuReaction,
  fetchRandomWaifuArtwork,
  REACTION_CATEGORIES,
  REACTION_TITLES,
} from "../src/services/waifu.js";

async function testReactions() {
  console.log(`--- 1. Testing Anime Reaction Engine (${REACTION_CATEGORIES.length} Categories) ---`);
  if (REACTION_CATEGORIES.length < 30) throw new Error("Expected at least 30 reaction categories");

  // Sample tests from different groups: Affection, Playful, Social, Action, Mood
  const sampleCats = ["hug", "feed", "tickle", "cheers", "punch", "stare", "nom", "run"];
  for (const cat of sampleCats) {
    const res = await fetchWaifuReaction(cat);
    if (!res || !res.url) throw new Error(`Reaction failed for ${cat}`);
    const meta = REACTION_TITLES[cat as any];
    console.log(`✅ [${meta.emoji} /${cat}] (${meta.category}): ${res.url.slice(0, 50)}...`);
  }
}

async function testRandomArtwork() {
  console.log("\n--- 2. Testing Random Waifu Artwork Multi-Source ---");
  const waifu = await fetchRandomWaifuArtwork();
  if (!waifu || !waifu.url) throw new Error("Random waifu artwork fetch failed");
  console.log(`✅ Artwork URL: ${waifu.url.slice(0, 50)}... (Artist: ${waifu.artist || "Anime Artist"}, Source: ${waifu.source || "N/A"})`);
}

async function main() {
  await testReactions();
  await testRandomArtwork();
  console.log("\n🎉 ALL MULTI-SOURCE WAIFU REACTION TESTS PASSED! 🎉\n");
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ Test failed:", err);
  process.exit(1);
});
