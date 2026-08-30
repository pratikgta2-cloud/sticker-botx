import { callAIRace, PROVIDERS, VISION_PROVIDERS } from "../src/services/ai-client.js";

async function testGpt() {
  console.log("=== 1. Testing Text GPT Question ===");
  const textPrompt = [
    { role: "system", content: "You are Paw Paw's Master AI. Answer concisely with clear markdown formatting and emojis." },
    { role: "user", content: "What are the 3 laws of motion by Isaac Newton?" }
  ];

  const textProviders = [
    PROVIDERS.groq("llama-3.3-70b-versatile"),
    PROVIDERS.mistral("mistral-small-latest"),
    PROVIDERS.cerebras("llama-3.3-70b"),
    PROVIDERS.gemini("gemini-2.0-flash"),
    PROVIDERS.pollinations("openai"),
  ];

  const textRes = await callAIRace(textProviders, textPrompt, { temperature: 0.7, maxTokens: 400 }, "TestTextGPT");
  console.log("Text GPT Response:\n", textRes);

  console.log("\n=== 2. Testing Multimodal / Vision AI ===");
  // Test simple 1x1 transparent PNG dataUrl to verify vision API pipeline
  const test1x1Png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const visionPrompt = [
    { role: "system", content: "You are Paw Paw's Master AI Game & Riddle Solver. Answer clearly." },
    {
      role: "user",
      content: [
        { type: "text", text: "Solve this riddle: I speak without a mouth and hear without ears. I have no body, but I come alive with wind. What am I?" },
        { type: "image_url", image_url: { url: test1x1Png } }
      ]
    }
  ];

  const visionRes = await callAIRace(VISION_PROVIDERS, visionPrompt as any, { temperature: 0.2, maxTokens: 300 }, "TestVisionGPT");
  console.log("Vision GPT Response:\n", visionRes);

  console.log("\n✅ All GPT & Vision tests passed!");
}

testGpt().catch(err => {
  console.error("Test failed:", err);
});
