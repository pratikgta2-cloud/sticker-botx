const fs = require("fs");
const path = require("path");

const envContent = fs.readFileSync(path.resolve(__dirname, "../.env"), "utf-8");
const envVars = {};
for (const line of envContent.split("\n")) {
  const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)?\s*$/);
  if (match) {
    let val = (match[2] || "").trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    envVars[match[1]] = val;
  }
}
const keys = (envVars["APINEX_API_KEYS"] || "").split(",").map(k => k.trim()).filter(Boolean);

async function checkKeys() {
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    try {
      const res = await fetch("https://api.apinex.bond/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + k },
        body: JSON.stringify({
          model: "free/glm-5.3-flash",
          messages: [{ role: "user", content: "Say hello in 1 word" }],
          max_tokens: 10
        })
      });
      const txt = await res.text();
      console.log(`Key ${i} (${k.slice(0, 15)}...): status ${res.status} -> ${txt.slice(0, 160)}`);
    } catch (e) {
      console.log(`Key ${i} err: ${e.message}`);
    }
  }
}

checkKeys();
