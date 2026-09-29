import * as fs from "fs";
import { execSync } from "child_process";

const TOKEN = process.env.VERCEL_TOKEN || "vcp_8fYJNjhrMmevb8T1LzQX8aUW6uLOAHIRsoHhUUzkXtR6WWWPyL2kpycw";
const PROJECT_NAME = "sticker-bot";

async function main() {
  console.log("=========================================");
  console.log("🚀 STARTING DEPLOYMENT TO NEW VERCEL ACCOUNT");
  console.log("=========================================\n");

  // Step 1: User & Team authentication
  console.log("Step 1: Authenticating with new Vercel account...");
  const userRes = await fetch("https://api.vercel.com/v2/user", {
    headers: { Authorization: `Bearer ${TOKEN}` },
  });
  const userData = await userRes.json() as any;
  if (!userData.user) {
    throw new Error("Failed to get user: " + JSON.stringify(userData));
  }
  const userId = userData.user.id;
  const teamId = userData.user.defaultTeamId;
  console.log(`✅ Logged in as: ${userData.user.email} (${userData.user.username})`);
  console.log(`   User ID: ${userId}, Team ID: ${teamId || 'Personal Account'}`);

  const teamQuery = teamId ? `?teamId=${teamId}` : "";

  // Step 2: Create or get project
  console.log(`\nStep 2: Creating or finding project '${PROJECT_NAME}'...`);
  let project: any = null;
  const getProjRes = await fetch(`https://api.vercel.com/v9/projects/${PROJECT_NAME}${teamQuery}`, {
    headers: { Authorization: `Bearer ${TOKEN}` },
  });

  if (getProjRes.ok) {
    project = await getProjRes.json();
    console.log(`✅ Project '${PROJECT_NAME}' already exists (ID: ${project.id})`);
  } else {
    const createProjRes = await fetch(`https://api.vercel.com/v9/projects${teamQuery}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: PROJECT_NAME,
        framework: null,
      }),
    });
    project = await createProjRes.json();
    if (!project.id) {
      throw new Error("Failed to create project: " + JSON.stringify(project));
    }
    console.log(`✅ Created project '${PROJECT_NAME}' (ID: ${project.id})`);
  }

  // Step 3: Environment Variables
  console.log("\nStep 3: Uploading Environment Variables...");
  const envContent = fs.readFileSync(".env.local", "utf-8");
  const lines = envContent.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith("#") && l.includes("="));

  const envsMap = new Map<string, string>();
  for (const line of lines) {
    const idx = line.indexOf("=");
    const key = line.slice(0, idx).trim();
    let val = line.slice(idx + 1).trim();
    if (val.startsWith('"') && val.endsWith('"')) {
      val = val.slice(1, -1);
    }
    if (key && val && key !== "VERCEL_OIDC_TOKEN") {
      envsMap.set(key, val);
    }
  }

  // Also include any missing keys from .env
  if (fs.existsSync(".env")) {
    const defaultEnv = fs.readFileSync(".env", "utf-8");
    for (const line of defaultEnv.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith("#") && l.includes("="))) {
      const idx = line.indexOf("=");
      const key = line.slice(0, idx).trim();
      let val = line.slice(idx + 1).trim();
      if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1);
      if (key && val && !envsMap.has(key)) {
        envsMap.set(key, val);
      }
    }
  }
  envsMap.set("VERCEL_TOKEN", TOKEN);

  console.log(`Uploading ${envsMap.size} environment variables...`);

  for (const [key, value] of envsMap.entries()) {
    try {
      const res = await fetch(`https://api.vercel.com/v10/projects/${project.id}/env${teamQuery}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          key,
          value,
          type: "encrypted",
          target: ["production", "preview", "development"],
        }),
      });
      const resData = await res.json() as any;
      if (res.ok) {
        console.log(`  ✅ Added ${key}`);
      } else if (resData.error && resData.error.code === "ENV_ALREADY_EXISTS") {
        console.log(`  ⚡ Already exists: ${key}`);
      } else {
        console.warn(`  ⚠️ Issue with ${key}:`, resData.error?.message || resData);
      }
    } catch (e: any) {
      console.warn(`  ⚠️ Error adding ${key}:`, e.message);
    }
  }

  // Step 4: Link local .vercel folder
  console.log("\nStep 4: Linking local project configuration...");
  fs.mkdirSync(".vercel", { recursive: true });
  fs.writeFileSync(
    ".vercel/project.json",
    JSON.stringify({
      projectId: project.id,
      orgId: teamId || userId,
      projectName: PROJECT_NAME,
    }, null, 2)
  );
  console.log("✅ Updated .vercel/project.json");

  // Step 5: Deploy with Vercel CLI
  console.log("\nStep 5: Deploying project to Vercel production...");
  const scopeArg = teamId ? `--scope ${teamId}` : "";
  const deployCmd = `npx vercel --prod --token ${TOKEN} ${scopeArg} --yes`;
  console.log(`Running: ${deployCmd}`);
  
  let deployOutput = "";
  try {
    deployOutput = execSync(deployCmd, { encoding: "utf-8", stdio: "pipe" });
  } catch (err: any) {
    deployOutput = (err.stdout ? err.stdout.toString() : "") + "\n" + (err.stderr ? err.stderr.toString() : "");
    if (!deployOutput.includes("https://")) {
      throw err;
    }
  }
  console.log(deployOutput);

  // Extract production URL
  const urls = deployOutput.match(/https:\/\/[a-zA-Z0-9\-\._]+\.vercel\.app/g);
  const prodUrl = urls && urls.length > 0 ? urls[urls.length - 1] : null;

  if (!prodUrl) {
    throw new Error("Could not parse production URL from deploy output.");
  }
  console.log(`\n🎉 Production Deployment Live at: ${prodUrl}`);

  // Step 6: Set Telegram Webhook
  const botToken = envsMap.get("BOT_TOKEN");
  if (!botToken) throw new Error("BOT_TOKEN is missing!");

  const primaryDomain = "https://sticker-bot-rose.vercel.app";
  const webhookUrl = `${primaryDomain}/api/webhook`;
  const secretToken = botToken.replace(":", "_");

  console.log("\nStep 6: Setting Telegram Webhook to:", webhookUrl);
  // First delete old webhook to drop stale pending requests
  await fetch(`https://api.telegram.org/bot${botToken}/deleteWebhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ drop_pending_updates: true }),
  });

  const setRes = await fetch(`https://api.telegram.org/bot${botToken}/setWebhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: webhookUrl,
      allowed_updates: ["message", "callback_query", "chat_member", "my_chat_member", "inline_query"],
      secret_token: secretToken,
      max_connections: 40,
    }),
  });
  const setResult = await setRes.json();
  console.log("Webhook Set Result:", setResult);

  // Step 7: Verify Webhook & Endpoint
  console.log("\nStep 7: Verifying status...");
  const infoRes = await fetch(`https://api.telegram.org/bot${botToken}/getWebhookInfo`);
  const info = await infoRes.json() as any;
  console.log("Telegram Webhook Info:", info.result);

  const testEndpoint = await fetch(webhookUrl);
  console.log(`Testing endpoint status: ${testEndpoint.status} ${testEndpoint.statusText}`);

  console.log("\n=========================================");
  console.log("✨ ALL DONE! BOT IS NOW 100% LIVE ON NEW VERCEL CLOUD! ✨");
  console.log("=========================================");
}

main().catch((err) => {
  console.error("❌ Deployment failed:", err);
  process.exit(1);
});
