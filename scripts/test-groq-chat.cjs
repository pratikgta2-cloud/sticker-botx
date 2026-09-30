const fs = require("fs");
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

const key = getEnv("GROQ_API_KEY");

async function testModel(m) {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: m,
      messages: [{ role: "user", content: "Say hello in 1 word" }],
      max_tokens: 100
    })
  });
  const data = await res.json();
  console.log(`Model ${m}: status ${res.status}`);
  console.log(data.choices?.[0]?.message);
}

async function run() {
  await testModel("qwen/qwen3.8-27b");
  await testModel("openai/gpt-oss-120b");
  await testModel("openai/gpt-oss-20b");
}
run();
