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

async function run() {
  const res = await fetch("https://api.groq.com/openai/v1/models", {
    headers: { Authorization: "Bearer " + key }
  });
  const data = await res.json();
  const ids = (data.data || []).map(m => m.id);
  console.log(`Groq has ${ids.length} models:`, ids);
}
run();
