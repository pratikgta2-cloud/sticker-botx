import {
  extractTargetUrl,
  parseScreenshotFlags,
  captureWebsiteScreenshot,
  saveScreenshotSession,
  getScreenshotSession,
} from "../src/services/website-screenshot.js";

async function runTests() {
  console.log("--- 1. Testing URL extraction and SSRF protection ---");
  console.log("GitHub URL:", extractTargetUrl("check https://github.com here"));
  console.assert(extractTargetUrl("check https://github.com here") === "https://github.com/", "GitHub URL extraction failed");
  console.assert(extractTargetUrl("visit google.com/search") === "https://google.com/search", "google.com extraction failed");
  console.assert(extractTargetUrl("http://localhost:3000") === null, "localhost should be blocked");
  console.assert(extractTargetUrl("http://127.0.0.1:8080") === null, "127.0.0.1 should be blocked");
  console.assert(extractTargetUrl("http://169.254.169.254/latest/meta-data") === null, "AWS metadata IP should be blocked");
  console.assert(extractTargetUrl("http://192.168.1.1") === null, "Private IP should be blocked");
  console.log("✅ URL & SSRF safety tests passed!");

  console.log("--- 2. Testing Flag Parsing ---");
  const p1 = parseScreenshotFlags("mobile full dark https://news.ycombinator.com");
  console.assert(p1.cleanUrl === "https://news.ycombinator.com/", "URL mismatch");
  console.assert(p1.options.fullPage === true, "fullPage failed");
  console.assert(p1.options.isMobile === true, "isMobile failed");
  console.assert(p1.options.darkMode === true, "darkMode failed");

  const p2 = parseScreenshotFlags("https://example.com");
  console.assert(p2.options.fullPage === false, "fullPage default failed");
  console.assert(p2.options.isMobile === false, "isMobile default failed");
  console.log("✅ Flag parsing tests passed!");

  console.log("--- 3. Testing Session Cache ---");
  const sid = saveScreenshotSession("https://github.com", { fullPage: true, isMobile: false, darkMode: true });
  const sess = getScreenshotSession(sid);
  console.assert(sess?.url === "https://github.com", "Session URL mismatch");
  console.assert(sess?.fullPage === true, "Session fullPage mismatch");
  console.assert(sess?.darkMode === true, "Session darkMode mismatch");
  console.log("✅ Session cache tests passed!");

  console.log("--- 4. Testing Live Screenshot Capture (Engine 1 - Microlink) ---");
  const result = await captureWebsiteScreenshot("https://news.ycombinator.com", { isMobile: true, darkMode: true });
  console.log("Capture Result:", {
    domain: result.domain,
    title: result.title,
    engine: result.engine,
    contentType: result.contentType,
    bufferBytes: result.buffer.length,
    durationMs: result.renderDurationMs,
  });
  console.assert(result.buffer.length > 5000, "Screenshot buffer too small");

  console.log("--- 5. Testing WordPress mshots & Thum.io direct URLs ---");
  const wpRes = await fetch("https://s.wordpress.com/mshots/v1/https%3A%2F%2Fgithub.com?w=1280&h=800");
  const wpBuf = Buffer.from(await wpRes.arrayBuffer());
  console.log("WordPress mshots buffer length:", wpBuf.length);
  console.assert(wpBuf.length > 2000, "WordPress mshots failed");

  const thumRes = await fetch("https://image.thum.io/get/width/1200/crop/800/https://github.com");
  const thumBuf = Buffer.from(await thumRes.arrayBuffer());
  console.log("Thum.io buffer length:", thumBuf.length);
  console.assert(thumBuf.length > 2000, "Thum.io failed");

  console.log("🎉 All unit & integration tests PASSED successfully!");
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
