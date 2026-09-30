const fs = require("fs");
const path = require("path");

const key = "sk-apxac21aeb6db0defee5c64616cd0cfa66028793ab70ffebfd";
const sleep = ms => new Promise(r => setTimeout(r, ms));

const models = [
  "free/gpt-6-luna",
  "free/glm-5.3-flash",
  "free/deepseek-v4.1-flash",
  "free/deepseek-v4-pro-0813",
  "free/mimo-v2.6-pro"
];

async function testSingleModel(model) {
  console.log(`\nTesting ${model}...`);
  const start = Date.now();
  try {
    const res = await fetch("https://api.apinex.bond/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + key
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: "You are a witty, savage AI roaster. Reply in Hindi/Hinglish in 1-2 punchy lines." },
          { role: "user", content: "Gym me mirror selfie lene walo ko roast karo jo exercise bilkul nahi karte." }
        ],
        max_tokens: 120,
        temperature: 0.8
      })
    });
    const dur = Date.now() - start;
    const txt = await res.text();
    if (!res.ok) {
      console.log(`❌ ${model} failed (${dur}ms): status ${res.status} -> ${txt}`);
      return { model, success: false, dur, error: txt };
    }
    const data = JSON.parse(txt);
    const content = data.choices?.[0]?.message?.content || "";
    console.log(`✅ ${model} SUCCESS in ${dur}ms:`);
    console.log(`"${content.trim()}"`);
    return { model, success: true, dur, content };
  } catch (err) {
    console.log(`❌ ${model} Exception: ${err.message}`);
    return { model, success: false, dur: Date.now() - start, error: err.message };
  }
}

async function runAll() {
  console.log("Waiting 15s first to ensure rate-limit window is clean...");
  await sleep(15000);

  const results = [];
  for (const m of models) {
    const r = await testSingleModel(m);
    results.push(r);
    console.log("Sleeping 13s to stay safely under 5 req/min...");
    await sleep(13000);
  }

  fs.writeFileSync(path.resolve(__dirname, "model-test-results.json"), JSON.stringify(results, null, 2));
  console.log("\nAll tests finished and written to model-test-results.json");
}

runAll();
