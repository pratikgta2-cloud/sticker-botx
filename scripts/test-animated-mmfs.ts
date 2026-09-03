import zlib from "zlib";
import sharp from "sharp";
import { renderTgsMeme, isTgsBuffer, decodeTgsFrames } from "../src/services/tgs-renderer.js";
import { encodeStickerWebm, resolveFfmpegPath } from "../src/services/anim-encode.js";
import { createMemeOverlay } from "../src/services/meme-maker.js";
import { execFile } from "child_process";
import fs from "fs";
import { join } from "path";
import { tmpdir } from "os";

function runExec(cmd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { maxBuffer: 1024 * 1024 * 16 }, (error, stdout, stderr) => {
      if (error) {
        (error as any).stderr = stderr;
        reject(error);
        return;
      }
      resolve(stdout);
    });
  });
}

// Sample valid Lottie JSON
const sampleLottie = {
  v: "5.5.7",
  fr: 30,
  ip: 0,
  op: 30,
  w: 512,
  h: 512,
  nm: "AnimatedStickerTest",
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: "Shape Layer 1",
      sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        r: { a: 0, k: 0 },
        p: { a: 0, k: [256, 256, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 0, k: [100, 100, 100] }
      },
      ao: 0,
      shapes: [
        {
          ty: "el",
          d: 1,
          p: { a: 0, k: [0, 0] },
          s: { a: 0, k: [120, 120] },
          nm: "Circle"
        },
        {
          ty: "fl",
          c: { a: 0, k: [0.2, 0.6, 1, 1] },
          o: { a: 0, k: 100 },
          r: 1,
          bm: 0,
          nm: "Fill"
        }
      ],
      ip: 0,
      op: 30,
      st: 0,
      bm: 0
    }
  ]
};

async function testTgsWorkflow() {
  console.log("--- 1. Testing TGS (Lottie) Animated Sticker Workflow ---");
  const tgsBuffer = zlib.gzipSync(JSON.stringify(sampleLottie));
  console.log("TGS buffer created. Size:", tgsBuffer.length, "bytes. isTgsBuffer:", isTgsBuffer(tgsBuffer));

  const start1 = Date.now();
  const initial = await renderTgsMeme(tgsBuffer, "BHAI YE KYA DEKH LIYA", "MERI AANKHEIN", {
    style: "neon",
    color: "#00FFFF",
    font: "Bangers",
  });
  const dur1 = Date.now() - start1;
  console.log(`✅ Initial TGS render completed in ${dur1}ms!`);
  console.log(`   WebM size: ${(initial.buffer.length / 1024).toFixed(1)} KB (Safe limit: 250 KB)`);
  console.log(`   Frames count: ${initial.frames.length}, FPS: ${initial.fps}`);

  if (initial.buffer.length > 250 * 1024) {
    throw new Error("WebM size exceeds 250 KB limit!");
  }

  // Test caching for live wizard tweak
  console.log("\n--- 2. Testing Interactive Wizard Fast Tweaks (Using cachedFrames) ---");
  const start2 = Date.now();
  const tweak = await renderTgsMeme(
    tgsBuffer,
    "CHANGED TO RETRO",
    "INSTANT UPDATE",
    { style: "retro", color: "#FF0055", font: "Anton" },
    initial.frames,
    initial.fps
  );
  const dur2 = Date.now() - start2;
  console.log(`✅ Wizard tweak completed in ${dur2}ms (Fast cached frames path)!`);
  console.log(`   Updated WebM size: ${(tweak.buffer.length / 1024).toFixed(1)} KB`);
}

async function testVideoStickerWorkflow() {
  console.log("\n--- 3. Testing Video Sticker (.webm) Overlay Workflow ---");
  const bin = resolveFfmpegPath();
  const dir = join(tmpdir(), `test_voverlay_${Date.now()}`);
  fs.mkdirSync(dir, { recursive: true });

  try {
    // Generate a transparent 2-frame WebM video sticker
    const f1 = await sharp({ create: { width: 512, height: 512, channels: 4, background: { r: 255, g: 100, b: 0, alpha: 0.8 } } }).png().toBuffer();
    const f2 = await sharp({ create: { width: 512, height: 512, channels: 4, background: { r: 0, g: 200, b: 100, alpha: 0.8 } } }).png().toBuffer();
    const videoBuffer = await encodeStickerWebm([f1, f2], 10);
    console.log("Source video sticker generated. Size:", videoBuffer.length, "bytes");

    const overlay = await createMemeOverlay(512, 512, "TOP MEME", "BOTTOM TEXT", { style: "cyberpunk" });
    console.log("Meme overlay generated. Size:", overlay.length, "bytes");

    const inPath = join(dir, "input.bin");
    const overlayPath = join(dir, "overlay.png");
    const outPath = join(dir, "output.webm");
    fs.writeFileSync(inPath, videoBuffer);
    fs.writeFileSync(overlayPath, overlay);

    const filterComplex =
      `[0:v]scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000[base];` +
      `[1:v]scale=512:512[over];` +
      `[base][over]overlay=0:0:format=auto[v]`;

    await runExec(bin, [
      "-y",
      "-c:v", "libvpx-vp9",
      "-i", inPath,
      "-i", overlayPath,
      "-filter_complex", filterComplex,
      "-map", "[v]",
      "-c:v", "libvpx-vp9",
      "-pix_fmt", "yuva420p",
      "-b:v", "0",
      "-crf", "32",
      "-an",
      "-auto-alt-ref", "0",
      "-lag-in-frames", "0",
      "-deadline", "realtime",
      "-cpu-used", "5",
      "-r", "15",
      "-t", "3",
      outPath,
    ]);

    const result = fs.readFileSync(outPath);
    console.log(`✅ Video sticker overlay success! WebM size: ${(result.length / 1024).toFixed(1)} KB`);
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
}

async function main() {
  await testTgsWorkflow();
  await testVideoStickerWorkflow();
  console.log("\n🎉 ALL ANIMATED STICKER WORKFLOW TESTS PASSED SUCCESSFULLY! 🎉\n");
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ Test failed:", err);
  process.exit(1);
});
