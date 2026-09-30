const fs = require("fs");
const path = require("path");

async function checkProvider(name, url, key) {
  try {
    const res = await fetch(`${url}/models`, {
      headers: { "Authorization": `Bearer ${key}` }
    });
    if (!res.ok) {
      console.log(`${name} (${url}) /models returned ${res.status}`);
      return;
    }
    const data = await res.json();
    const ids = (data.data || []).map(m => m.id);
    console.log(`${name} has ${ids.length} models:`, ids.slice(0, 10));
  } catch (err) {
    console.log(`${name} err: ${err.message}`);
  }
}

async function run() {
  await checkProvider("OmniRoute", "https://omniroute.nubcoders.com/v1", "sk-309ce9032024e94b-45904c-0305300e");
  await checkProvider("TokenForge", "https://tokenforge.ai.studio/v1", "tf_live_YT54ENMxnQafVvwjqPv4YrN3DqrEFoyXUBcBeqABoa0");
  await checkProvider("TabiToken", "https://tabitoken.com/v1", "sk-jdT1txspJ1XLof4sX922zpm8Afh8TBY1ccbGeaqeeZiGfKWF");
}

run();
