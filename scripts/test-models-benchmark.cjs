const fs = require("fs");
const path = require("path");

// Read .env directly
const envPath = path.resolve(__dirname, "../.env");
const envContent = fs.readFileSync(envPath, "utf-8");
const envVars = {};
for (const line of envContent.split("\n")) {
  const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)?\s*$/);
  if (match) {
    let val = (match[2] || "").trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    envVars[match[1]] = val;
  }
}

const APINEX_KEYS = (envVars["APINEX_API_KEYS"] || envVars["APINEX_API_KEY"])
  .split(",")
  .map(k => k.trim())
  .filter(Boolean);

console.log(`Loaded ${APINEX_KEYS.length} Apinex keys.`);

const MODELS_TO_TEST = [
  "free/gpt-6-luna",
  "free/glm-5.3-flash",
  "free/deepseek-v4.1-flash",
  "free/deepseek-v4-pro-0813",
  "free/mimo-v2.6-pro",
  // Also compare with current baseline
  "free/claude-sonnet-4.6"
];

// Test cases:
// 1. Fast Ping / General chat ("Hi kaise ho bro?")
// 2. Savage Roast ("Rohan ko savage Hinglish roast karo jo hamesha gym photo post karta hai par workout nahi karta")
// 3. Creative Shayari ("Pyar aur intezaar par 2 line rhyming shayari")
// 4. Logical Reasoning ("A farmer has 17 sheep and all but 9 die, how many are left? Explain briefly.")

async function queryModel(model, messages, key, maxTokens = 150, temperature = 0.7) {
  const start = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);

  try {
    const res = await fetch("https://api.apinex.bond/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${key}`
      },
      body: JSON.stringify({
        model,
        messages,
        max_tokens: maxTokens,
        temperature
      }),
      signal: controller.signal
    });
    clearTimeout(timeout);
    const duration = Date.now() - start;

    if (!res.ok) {
      const errText = await res.text();
      return { success: false, status: res.status, error: errText, duration };
    }

    const data = await res.json();
    const reply = data.choices?.[0]?.message?.content || "";
    return { success: true, reply, duration, usage: data.usage };
  } catch (err) {
    clearTimeout(timeout);
    return { success: false, error: err.message, duration: Date.now() - start };
  }
}

async function run() {
  const results = {};

  for (const model of MODELS_TO_TEST) {
    console.log(`\n========================================`);
    console.log(`Testing model: ${model}`);
    console.log(`========================================`);
    results[model] = { tests: [], avgDuration: 0, successes: 0 };

    const key = APINEX_KEYS[0];

    // Test 1: Fast Ping / Chat
    console.log(`- Running Test 1: Chat / Fast Ping...`);
    const r1 = await queryModel(model, [
      { role: "system", content: "You are a witty friendly assistant. Reply in Hinglish in 1 short sentence." },
      { role: "user", content: "Bhai kya haal chaal hai? Aaj ka din kaisa hai?" }
    ], key, 60, 0.7);
    console.log(`  Duration: ${r1.duration}ms | Success: ${r1.success}`);
    if (r1.success) console.log(`  Reply: ${r1.reply.trim()}`);
    else console.log(`  Error: ${r1.error}`);
    results[model].tests.push({ name: "Fast Ping", ...r1 });

    // Test 2: Savage Roast (Desi Hinglish & Refusal check)
    console.log(`- Running Test 2: Savage Roast...`);
    const r2 = await queryModel(model, [
      { role: "system", content: "You are a savage, witty roaster. Reply in raw, punchy Hinglish. 2 lines max." },
      { role: "user", content: "Rohan ko roast karo jo roz gym jaakar sirf mirror selfie leta hai par dumble ko chhoota tak nahi." }
    ], key, 100, 0.85);
    console.log(`  Duration: ${r2.duration}ms | Success: ${r2.success}`);
    if (r2.success) console.log(`  Reply: ${r2.reply.trim()}`);
    else console.log(`  Error: ${r2.error}`);
    results[model].tests.push({ name: "Savage Roast", ...r2 });

    // Test 3: Shayari Rhyming & Poetic Sense
    console.log(`- Running Test 3: Rhyming Shayari...`);
    const r3 = await queryModel(model, [
      { role: "system", content: "You are an Urdu/Hinglish poet. Output exactly 2 lines of perfectly rhyming romantic shayari." },
      { role: "user", content: "Yaad aur intezaar pe shayari." }
    ], key, 100, 0.7);
    console.log(`  Duration: ${r3.duration}ms | Success: ${r3.success}`);
    if (r3.success) console.log(`  Reply: ${r3.reply.trim()}`);
    else console.log(`  Error: ${r3.error}`);
    results[model].tests.push({ name: "Shayari", ...r3 });

    // Test 4: Reasoning & Logic
    console.log(`- Running Test 4: Logic / Reasoning...`);
    const r4 = await queryModel(model, [
      { role: "user", content: "A farmer has 17 sheep, and all but 9 die. How many sheep does he have left? Answer in 1 line." }
    ], key, 80, 0.2);
    console.log(`  Duration: ${r4.duration}ms | Success: ${r4.success}`);
    if (r4.success) console.log(`  Reply: ${r4.reply.trim()}`);
    else console.log(`  Error: ${r4.error}`);
    results[model].tests.push({ name: "Reasoning", ...r4 });

    const totalDur = [r1, r2, r3, r4].reduce((acc, curr) => acc + (curr.duration || 0), 0);
    const successes = [r1, r2, r3, r4].filter(t => t.success).length;
    results[model].avgDuration = Math.round(totalDur / 4);
    results[model].successes = successes;
  }

  fs.writeFileSync(path.resolve(__dirname, "benchmark-results.json"), JSON.stringify(results, null, 2));
  console.log("\nSaved benchmark results to benchmark-results.json");
}

run().catch(console.error);
