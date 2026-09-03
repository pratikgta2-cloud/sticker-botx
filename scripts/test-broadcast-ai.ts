import { formatBroadcastWithAI } from "../src/handlers/admin.js";

async function main() {
  console.log("--- Testing Compact AI Broadcast Generation ---");
  const testDraft = "Maine bot me 30 anime waifu reactions add kiye hain aur inline mode bhi add kiya hai jisse kisi bhi chat me @bot waifu karke reaction bhej sakte ho.";

  const formatted = await formatBroadcastWithAI(testDraft);
  console.log("Output:\n------------------------");
  console.log(formatted);
  console.log("------------------------");
  console.log(`Length: ${formatted.length} chars, Lines: ${formatted.split("\n").length}`);
}

main().catch(console.error);
