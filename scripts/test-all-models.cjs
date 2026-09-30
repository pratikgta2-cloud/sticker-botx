const fs = require("fs");

// Read .env
const envContent = fs.readFileSync(".env", "utf-8");
function getEnv(key) {
  const line = envContent.split("\n").find((l) => l.trim().startsWith(key + "="));
  if (!line) return "";
  let val = line.trim().substring(key.length + 1).trim();
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    val = val.slice(1, -1);
  }
  return val.trim();
}

const GROQ_KEY = getEnv("GROQ_API_KEY");
const MISTRAL_KEY = getEnv("MISTRAL_API_KEY");
const CEREBRAS_KEY = getEnv("CEREBRAS_API_KEY");
const GEMINI_KEY = getEnv("GEMINI_API_KEY");
const CLOUDFLARE_KEY = getEnv("CLOUDFLARE_API_KEY");
const CLOUDFLARE_ACCOUNT = getEnv("CLOUDFLARE_ACCOUNT_ID");
const OPENROUTER_KEY = getEnv("OPENROUTER_API_KEY");
const SAMBANOVA_KEY = getEnv("SAMBANOVA_API_KEY");
const APINEX_KEY = getEnv("APINEX_API_KEY");
const OMNIROUTE_KEY = getEnv("OMNIROUTE_API_KEY");

const testMsg = [{ role: "user", content: "Say hello in one word" }];

async function testOpenAI(name, url, key, model, timeout = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages: testMsg, max_tokens: 10, temperature: 0 }),
      signal: controller.signal,
    });
    const data = await res.json();
    if (res.ok && data.choices?.[0]?.message?.content) {
      return { name, model, status: "✅ WORKING", response: data.choices[0].message.content.slice(0, 30) };
    }
    return { name, model, status: "❌ FAILED", error: `${res.status}: ${data.error?.message || JSON.stringify(data).slice(0, 100)}` };
  } catch (e) {
    return { name, model, status: "❌ FAILED", error: e.name === "AbortError" ? "TIMEOUT" : e.message.slice(0, 80) };
  } finally {
    clearTimeout(timer);
  }
}

async function testGemini(model, timeout = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_KEY}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: "Say hello in one word" }] }],
        generationConfig: { temperature: 0, maxOutputTokens: 10 },
      }),
      signal: controller.signal,
    });
    const data = await res.json();
    if (res.ok && data.candidates?.[0]?.content?.parts?.[0]?.text) {
      return { name: "Gemini", model, status: "✅ WORKING", response: data.candidates[0].content.parts[0].text.slice(0, 30) };
    }
    return { name: "Gemini", model, status: "❌ FAILED", error: `${res.status}: ${data.error?.message || JSON.stringify(data).slice(0, 100)}` };
  } catch (e) {
    return { name: "Gemini", model, status: "❌ FAILED", error: e.name === "AbortError" ? "TIMEOUT" : e.message.slice(0, 80) };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  console.log("🔍 Testing ALL AI models used in the bot...\n");

  const tests = [
    // Groq models
    testOpenAI("Groq", "https://api.groq.com/openai/v1/chat/completions", GROQ_KEY, "qwen/qwen3.8-27b"),
    testOpenAI("Groq", "https://api.groq.com/openai/v1/chat/completions", GROQ_KEY, "openai/gpt-oss-20b"),
    testOpenAI("Groq", "https://api.groq.com/openai/v1/chat/completions", GROQ_KEY, "openai/gpt-oss-120b"),
    testOpenAI("Groq", "https://api.groq.com/openai/v1/chat/completions", GROQ_KEY, "llama-3.3-70b-versatile"),
    testOpenAI("Groq", "https://api.groq.com/openai/v1/chat/completions", GROQ_KEY, "llama-3.1-8b-instant"),
    testOpenAI("Groq", "https://api.groq.com/openai/v1/chat/completions", GROQ_KEY, "groq/compound-mini"),
    testOpenAI("Groq", "https://api.groq.com/openai/v1/chat/completions", GROQ_KEY, "open-mistral-nemo"),

    // Gemini models
    testGemini("gemini-2.5-flash"),
    testGemini("gemini-2.0-flash"),

    // Mistral models
    testOpenAI("Mistral", "https://api.mistral.ai/v1/chat/completions", MISTRAL_KEY, "mistral-small-latest"),
    testOpenAI("Mistral", "https://api.mistral.ai/v1/chat/completions", MISTRAL_KEY, "open-mistral-nemo"),

    // Cerebras
    testOpenAI("Cerebras", "https://api.cerebras.ai/v1/chat/completions", CEREBRAS_KEY, "gpt-oss-120b"),
    testOpenAI("Cerebras", "https://api.cerebras.ai/v1/chat/completions", CEREBRAS_KEY, "llama-3.3-70b"),

    // Cloudflare
    testOpenAI("Cloudflare", `https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT}/ai/v1/chat/completions`, CLOUDFLARE_KEY, "@cf/meta/llama-3.3-70b-instruct-fp8-fast"),

    // OpenRouter
    testOpenAI("OpenRouter", "https://openrouter.ai/api/v1/chat/completions", OPENROUTER_KEY, "nex-agi/nex-n2.5-mini:free"),
    testOpenAI("OpenRouter", "https://openrouter.ai/api/v1/chat/completions", OPENROUTER_KEY, "nvidia/nemotron-3-super-120b-a12b:free"),

    // SambaNova
    testOpenAI("SambaNova", "https://api.sambanova.ai/v1/chat/completions", SAMBANOVA_KEY, "Meta-Llama-3.3-70B-Instruct"),
    testOpenAI("SambaNova", "https://api.sambanova.ai/v1/chat/completions", SAMBANOVA_KEY, "Meta-Llama-3.1-8B-Instruct"),

    // Apinex
    testOpenAI("Apinex", "https://api.apinex.bond/v1/chat/completions", APINEX_KEY, "free/claude-sonnet-4.6", 15000),
    testOpenAI("Apinex", "https://api.apinex.bond/v1/chat/completions", APINEX_KEY, "free/gemini-3.8-flash", 15000),

    // OmniRoute
    testOpenAI("OmniRoute", "https://omniroute.nubcoders.com/v1/chat/completions", OMNIROUTE_KEY, "claude-opus-5-thinking", 18000),

    // Pollinations (no key)
    testOpenAI("Pollinations", "https://text.pollinations.ai/openai", "none", "openai"),
  ];

  const results = await Promise.all(tests);

  console.log("=" .repeat(120));
  console.log("PROVIDER".padEnd(14) + "MODEL".padEnd(50) + "STATUS".padEnd(15) + "DETAILS");
  console.log("=" .repeat(120));

  const failed = [];
  for (const r of results) {
    const line = r.name.padEnd(14) + r.model.padEnd(50) + r.status.padEnd(15) + (r.response || r.error || "");
    console.log(line);
    if (r.status.includes("FAILED")) failed.push(r);
  }

  console.log("\n" + "=" .repeat(120));
  console.log(`\n📊 Summary: ${results.length - failed.length}/${results.length} WORKING, ${failed.length} FAILED\n`);

  if (failed.length > 0) {
    console.log("❌ FAILED MODELS:");
    for (const f of failed) {
      console.log(`  - ${f.name} / ${f.model}: ${f.error}`);
    }
  }
}

main();
