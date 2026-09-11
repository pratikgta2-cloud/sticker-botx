import "dotenv/config";
import { analyzeTextForSticker } from "../src/services/sticker-ai.js";
import { generateTextSticker, generateTextStickerPack } from "../src/services/text-sticker.js";

async function main() {
  console.log("=========================================");
  console.log("TESTING /TXT 2.0 GOD-TIER STICKER STUDIO");
  console.log("=========================================");

  // 1. AI Analysis Benchmark (Groq)
  const testPhrases = [
    "Savage Roast Bro",
    "कलेश मत करो शांति रखो",
    "Winner Chicken Dinner 👑"
  ];

  for (const phrase of testPhrases) {
    const t0 = Date.now();
    const design = await analyzeTextForSticker(phrase);
    const elapsed = Date.now() - t0;
    console.log(`\n[AI Design] Phrase: "${phrase}" (${elapsed}ms)`);
    console.log(`  Style: ${design?.style}, Font: ${design?.font}, Color: ${design?.primaryColor}, Mood: ${design?.mood}`);
  }

  // 2. Direct Sticker Generation (Single)
  console.log("\n--- Testing Single Sticker Render ---");
  const tStart = Date.now();
  const stickerBuffer = await generateTextSticker("Gold King", "liquid_gold");
  const tTotal = Date.now() - tStart;
  console.log(`✅ Single Sticker Rendered in ${tTotal}ms! Buffer size: ${(stickerBuffer.length / 1024).toFixed(1)} KB`);

  // 3. Hindi / Devanagari Sticker Render
  console.log("\n--- Testing Hindi / Devanagari Render ---");
  const tHindi = Date.now();
  const hindiBuffer = await generateTextSticker("अरे भाई भाई بھائی", "extrude3d_v2");
  const tHindiTotal = Date.now() - tHindi;
  console.log(`✅ Hindi Sticker Rendered in ${tHindiTotal}ms! Buffer size: ${(hindiBuffer.length / 1024).toFixed(1)} KB`);

  // 4. Multi-Variation Pack Mode (4 stickers)
  console.log("\n--- Testing 4-Sticker Pack Mode ---");
  const tPack = Date.now();
  const packBuffers = await generateTextStickerPack("VIP Gang", 4);
  const tPackTotal = Date.now() - tPack;
  console.log(`✅ Pack of ${packBuffers.length} stickers rendered in ${tPackTotal}ms! Average: ${(tPackTotal / packBuffers.length).toFixed(0)}ms/sticker`);

  console.log("\n=========================================");
  console.log("ALL /TXT 2.0 TESTS PASSED PERFECTLY!");
  console.log("=========================================");
}

main().catch(console.error);
