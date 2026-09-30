import { BOT_TOKEN } from "../src/config.js";

async function main() {
  console.log("--- 1. Testing https://sticker-bot-nu.vercel.app/api/webhook ---");
  try {
    const res = await fetch("https://sticker-bot-nu.vercel.app/api/webhook");
    console.log("Status:", res.status, res.statusText);
    const headers = Object.fromEntries(res.headers.entries());
    console.log("Headers:", headers);
    const body = await res.text();
    console.log("Body preview:", body.slice(0, 500));
  } catch (e: any) {
    console.error("Fetch error:", e.message);
  }

  console.log("\n--- 2. Checking Vercel Project Info via Vercel API ---");
  const token = process.env.VERCEL_TOKEN || "vcp_8fYJNjhrMmevb8T1LzQX8aUW6uLOAHIRsoHhUUzkXtR6WWWPyL2kpycw";
  try {
    const userRes = await fetch("https://api.vercel.com/v2/user", {
      headers: { Authorization: `Bearer ${token}` }
    });
    const userData = await userRes.json();
    console.log("User:", userData);

    const teamId = userData.user?.defaultTeamId;
    const teamQuery = teamId ? `?teamId=${teamId}` : "";
    
    // Check teams
    const teamsRes = await fetch("https://api.vercel.com/v2/teams", {
      headers: { Authorization: `Bearer ${token}` }
    });
    console.log("Teams:", await teamsRes.json());

    // Check projects
    const projRes = await fetch(`https://api.vercel.com/v9/projects${teamQuery}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const projs = await projRes.json();
    console.log("Projects:", JSON.stringify(projs, null, 2));

    // Check deployments
    const depRes = await fetch(`https://api.vercel.com/v6/deployments${teamQuery}&limit=5`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const deps = await depRes.json();
    console.log("Deployments:", JSON.stringify(deps, null, 2));

  } catch (e: any) {
    console.error("Vercel API error:", e);
  }
}

main();
