import { BOT_TOKEN } from "../src/config.js";

async function check() {
  const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getWebhookInfo`);
  const info = await res.json();
  console.log("Current Webhook Info:", JSON.stringify(info, null, 2));

  // Also check which Vercel tokens are valid:
  const tokens = [
    { name: "config.ts VERCEL_TOKEN", t: "vcp_2hiZkUFGYN5PRCqRXINW2uPEG4Ns0Fp6lcymANNlQ8lku3gkcr0bLfU9" },
    { name: "deploy-new-vercel.cjs TOKEN", t: "vcp_27nfSVdiUYqZ1QgGXyCEZiU2Li4VTg4h4BZoY8V768KBdU91xx0mQ8br" },
    { name: "check-vercel.ts token", t: "vcp_4Nv5XLcOF2ScqTN107p8CXDPjMp9xsFVKE3jnXdYIghrjMciCP2GpPux" },
    { name: "deploy-to-new-account.ts TOKEN", t: "vcp_61iDelwPaerFHICv1sdXuRSW8ZGpafcMuxkTksYdyvFkkTKObx4MyjBn" },
  ];

  console.log("\nChecking Vercel Tokens:");
  for (const item of tokens) {
    try {
      const uRes = await fetch("https://api.vercel.com/v2/user", {
        headers: { Authorization: `Bearer ${item.t}` }
      });
      const uData = await uRes.json() as any;
      console.log(`- ${item.name}: Status ${uRes.status}, User: ${uData.user?.email || uData.error?.message}`);
      if (uData.user) {
        // Check projects
        const pRes = await fetch("https://api.vercel.com/v9/projects", {
          headers: { Authorization: `Bearer ${item.t}` }
        });
        const pData = await pRes.json() as any;
        console.log(`   Projects count: ${pData.projects?.length || 0}`);
        if (pData.projects) {
          for (const p of pData.projects) {
            console.log(`   * Project: ${p.name} (ID: ${p.id})`);
          }
        }
      }
    } catch (e: any) {
      console.log(`- ${item.name}: Error: ${e.message}`);
    }
  }
}

check().catch(console.error);
