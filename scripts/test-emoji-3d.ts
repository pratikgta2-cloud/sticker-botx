import { renderEmojiStudio, parseEmojiStudioInput } from "../src/services/emoji-studio.js";
import sharp from "sharp";

async function runTests() {
  console.log("=== TEST 1: Command Parsing ===");
  const p1 = parseEmojiStudioInput("🔥");
  console.log("p1:", p1.emojis, p1.requestedStyle);
  const p2 = parseEmojiStudioInput("🤡🔥");
  console.log("p2:", p2.emojis, p2.requestedStyle);
  const p3 = parseEmojiStudioInput("🤡 Oye Bhai");
  console.log("p3:", p3.emojis, "overlay:", p3.overlayText);
  const p4 = parseEmojiStudioInput("baby dragon -style godmode");
  console.log("p4:", p4.keywords, "style:", p4.requestedStyle);
  const p5 = parseEmojiStudioInput("🤡🔥 -kitchen");
  console.log("p5:", p5.emojis, "style:", p5.requestedStyle);

  console.log("\n=== TEST 2: Single 3D Emoji ===");
  const tSingle = Date.now();
  const resSingle = await renderEmojiStudio("🔥");
  console.log(
    "Single Fire:",
    resSingle.mode,
    resSingle.sourceLabel,
    resSingle.buffer.length,
    "bytes in",
    Date.now() - tSingle,
    "ms"
  );
  const metaSingle = await sharp(resSingle.buffer).metadata();
  console.log("Meta:", metaSingle.width, "x", metaSingle.height, metaSingle.format, metaSingle.channels);

  console.log("\n=== TEST 3: Dual 3D Emoji Fusion ===");
  const tDual = Date.now();
  const resDual = await renderEmojiStudio("🤡🔥");
  console.log(
    "Dual Clown Fire:",
    resDual.mode,
    resDual.sourceLabel,
    resDual.buffer.length,
    "bytes in",
    Date.now() - tDual,
    "ms"
  );
  const metaDual = await sharp(resDual.buffer).metadata();
  console.log("Meta:", metaDual.width, "x", metaDual.height, metaDual.format, metaDual.channels);

  console.log("\n=== TEST 4: Trio 3D Emoji Fusion ===");
  const tTrio = Date.now();
  const resTrio = await renderEmojiStudio("👑🦁⚡");
  console.log(
    "Trio Crown Lion Lightning:",
    resTrio.mode,
    resTrio.sourceLabel,
    resTrio.buffer.length,
    "bytes in",
    Date.now() - tTrio,
    "ms"
  );
  const metaTrio = await sharp(resTrio.buffer).metadata();
  console.log("Meta:", metaTrio.width, "x", metaTrio.height, metaTrio.format, metaTrio.channels);

  console.log("\n=== TEST 5: 3D Emoji + Text Overlay ===");
  const tText = Date.now();
  const resText = await renderEmojiStudio("🤡 Oye Bhai");
  console.log(
    "Text Overlay:",
    resText.mode,
    resText.sourceLabel,
    resText.buffer.length,
    "bytes in",
    Date.now() - tText,
    "ms"
  );
  const metaText = await sharp(resText.buffer).metadata();
  console.log("Meta:", metaText.width, "x", metaText.height, metaText.format, metaText.channels);

  console.log("\n=== TEST 6: generateEmojiSticker delegation ===");
  const { generateEmojiSticker } = await import("../src/services/emoji-sticker.js");
  const genBuf = await generateEmojiSticker("🤡");
  console.log("generateEmojiSticker Clown:", genBuf.length, "bytes");

  console.log("\n=== ALL TESTS PASSED SUCCESSFULLY! ===");
  process.exit(0);
}

runTests().catch((e) => {
  console.error("Test Error:", e);
  process.exit(1);
});
