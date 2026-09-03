import sharp from "sharp";
import {
  renderEmojiStudio,
  parseEmojiStudioInput,
  fetchEmojiKitchen,
  fetchBrandEmoji,
} from "../src/services/emoji-studio.js";

async function testInputParser() {
  console.log("--- 1. Testing Input Parser ---");
  const p1 = parseEmojiStudioInput("🤡🔥");
  console.log("p1 (2 emojis):", p1);
  if (p1.emojis.length !== 2) throw new Error("Parser failed to detect 2 emojis");

  const p2 = parseEmojiStudioInput("cat -style anime");
  console.log("p2 (anime style):", p2);
  if (p2.requestedStyle !== "anime" || p2.keywords !== "cat") throw new Error("Parser failed style flag");

  const p3 = parseEmojiStudioInput("🤡 Oye Bhai -apple");
  console.log("p3 (apple brand with overlay text):", p3);
  if (p3.requestedStyle !== "apple" || p3.overlayText !== "Oye Bhai") throw new Error("Parser failed brand overlay");
  console.log("✅ Parser tests passed!\n");
}

async function testEmojiKitchen() {
  console.log("--- 2. Testing Official Google Emoji Kitchen ---");
  const buf = await fetchEmojiKitchen("🤡", "🔥");
  if (!buf) throw new Error("Emoji Kitchen returned null");
  const meta = await sharp(buf).metadata();
  console.log(`✅ Kitchen sticker size: ${(buf.length / 1024).toFixed(1)} KB, dimensions: ${meta.width}x${meta.height}, format: ${meta.format}`);
  if (meta.width !== 512 || meta.height !== 512) throw new Error("Invalid sticker dimensions");
}

async function testBrandEmojis() {
  console.log("\n--- 3. Testing Official Apple & Google Brand Emojis ---");
  const appleBuf = await fetchBrandEmoji("🤡", "apple");
  if (!appleBuf) throw new Error("Apple emoji returned null");
  console.log(`✅ Apple iOS emoji size: ${(appleBuf.length / 1024).toFixed(1)} KB`);

  const googleBuf = await fetchBrandEmoji("👑", "google");
  if (!googleBuf) throw new Error("Google emoji returned null");
  console.log(`✅ Google Noto emoji size: ${(googleBuf.length / 1024).toFixed(1)} KB`);
}

async function testStudioPipeline() {
  console.log("\n--- 4. Testing Full Studio Pipeline ---");
  // Single emoji default pipeline
  const res0 = await renderEmojiStudio("🔥");
  console.log(`✅ Pipeline (Single Emoji 🔥): mode=${res0.mode}, label=${res0.sourceLabel}, size=${(res0.buffer.length / 1024).toFixed(1)} KB`);

  // Kitchen pipeline
  const res1 = await renderEmojiStudio("🐱🚀");
  console.log(`✅ Pipeline (Kitchen): mode=${res1.mode}, label=${res1.sourceLabel}, size=${(res1.buffer.length / 1024).toFixed(1)} KB`);

  // Brand pipeline
  const res2 = await renderEmojiStudio("🤡 -apple");
  console.log(`✅ Pipeline (Apple Brand): mode=${res2.mode}, label=${res2.sourceLabel}, size=${(res2.buffer.length / 1024).toFixed(1)} KB`);

  // AI Mascot pipeline
  const res3 = await renderEmojiStudio("cute robot -style 3d");
  console.log(`✅ Pipeline (AI 3D Mascot): mode=${res3.mode}, label=${res3.sourceLabel}, size=${(res3.buffer.length / 1024).toFixed(1)} KB`);
}

async function main() {
  await testInputParser();
  await testEmojiKitchen();
  await testBrandEmojis();
  await testStudioPipeline();
  console.log("\n🎉 ALL EMOJI STUDIO 2.0 TESTS COMPLETED SUCCESSFULLY! 🎉\n");
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ Test failed:", err);
  process.exit(1);
});
