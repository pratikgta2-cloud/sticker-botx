const fs = require("fs");
const { execSync } = require("child_process");

const TOKEN = process.env.VERCEL_TOKEN || "vcp_8fYJNjhrMmevb8T1LzQX8aUW6uLOAHIRsoHhUUzkXtR6WWWPyL2kpycw";
const PROJECT_NAME = "sticker-bot";

async function run() {
  console.log("1. Authenticating with new Vercel account...");
  const userRes = await fetch("https://api.vercel.com/v2/user", {
    headers: { Authorization: `Bearer ${TOKEN}` },
  });
  const userData = await userRes.json();
  if (!userData.user) {
    throw new Error("Failed to get user: " + JSON.stringify(userData));
  }
  const userId = userData.user.id;
  const teamId = userData.user.defaultTeamId;
  console.log(`✅ Logged in as: ${userData.user.email} (${userData.user.username})`);
  console.log(`   User ID: ${userId}, Team ID: ${teamId || 'Personal'}`);

  // Query parameter for team if applicable
  const teamQuery = teamId ? `?teamId=${teamId}` : "";

  console.log(`\n2. Creating or finding project '${PROJECT_NAME}'...`);
  let project = null;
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

  console.log("\n3. Setting up Environment Variables...");
  const envContent = fs.readFileSync("ALL_ENV_VARS_BACKUP.env", "utf-8");
  const envLines = envContent.split(/\r?\n/).filter((l) => l.includes("="));

  const envsToAdd = [];
  for (const line of envLines) {
    const idx = line.indexOf("=");
    const key = line.slice(0, idx).trim();
    let val = line.slice(idx + 1).trim();
    if (val.startsWith('"') && val.endsWith('"')) {
      val = val.slice(1, -1);
    }
    if (key && val) {
      envsToAdd.push({
        key,
        value: val,
        type: "encrypted",
        target: ["production", "preview", "development"],
      });
    }
  }

  console.log(`Found ${envsToAdd.length} environment variables to upload.`);

  // Upload environment variables
  for (const envVar of envsToAdd) {
    try {
      const res = await fetch(`https://api.vercel.com/v10/projects/${project.id}/env${teamQuery}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(envVar),
      });
      const resData = await res.json();
      if (res.ok) {
        console.log(`  ✅ Added ${envVar.key}`);
      } else if (resData.error && resData.error.code === "ENV_ALREADY_EXISTS") {
        console.log(`  ⚡ Already exists: ${envVar.key}`);
      } else {
        console.warn(`  ⚠️ Failed to add ${envVar.key}:`, resData.error?.message || resData);
      }
    } catch (e) {
      console.warn(`  ⚠️ Error adding ${envVar.key}:`, e.message);
    }
  }

  console.log("\n4. Linking local project configuration...");
  fs.mkdirSync(".vercel", { recursive: true });
  fs.writeFileSync(
    ".vercel/project.json",
    JSON.stringify({
      projectId: project.id,
      orgId: teamId || userId,
      projectName: PROJECT_NAME,
    }, null, 2)
  );
  console.log("✅ Written .vercel/project.json");

  console.log("\n5. Deploying project to Vercel production...");
  const scopeArg = teamId ? `--scope ${teamId}` : "";
  const deployCmd = `npx vercel --prod --token ${TOKEN} ${scopeArg} --yes`;
  console.log(`Running: ${deployCmd}`);
  
  const deployOutput = execSync(deployCmd, { encoding: "utf-8", stdio: "pipe" });
  console.log(deployOutput);

  // Find deployment URL from output
  const urls = deployOutput.match(/https:\/\/[a-zA-Z0-9\-\._]+\.vercel\.app/g);
  const prodUrl = urls && urls.length > 0 ? urls[urls.length - 1] : null;

  if (!prodUrl) {
    throw new Error("Could not parse production URL from deploy output.");
  }

  console.log(`\n🎉 Production Deployment Ready: ${prodUrl}`);

  console.log("\n6. Disabling SSO Protection (Vercel Authentication)...");
  try {
    const patchRes = await fetch(`https://api.vercel.com/v9/projects/${project.id}${teamQuery}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ ssoProtection: null })
    });
    if (patchRes.ok) {
      console.log(`  ✅ SSO Protection Disabled`);
    }
  } catch (e) {
    console.warn(`  ⚠️ Failed to disable SSO Protection:`, e.message);
  }

  // Get project details to find the default production domain
  console.log("\n7. Fetching production domain...");
  let publicDomain = prodUrl;
  try {
    const getProjRes2 = await fetch(`https://api.vercel.com/v9/projects/${project.id}${teamQuery}`, {
      headers: { Authorization: `Bearer ${TOKEN}` },
    });
    if (getProjRes2.ok) {
      const p = await getProjRes2.json();
      const alias = p.targets?.production?.alias;
      if (alias && alias.length > 0) {
        publicDomain = `https://${alias[0]}`;
        console.log(`  ✅ Found primary domain: ${publicDomain}`);
      }
    }
  } catch (e) {
    console.log("  ⚠️ Could not fetch alias, falling back to deployment URL");
  }

  console.log("\n8. Setting Telegram Webhook to public domain...");
  const webhookCmd = `npm run set-webhook ${publicDomain}`;
  console.log(`Running: ${webhookCmd}`);
  const webhookOutput = execSync(webhookCmd, { encoding: "utf-8", stdio: "pipe" });
  console.log(webhookOutput);

  console.log("\n9. Verifying Webhook health...");
  const verifyRes = await fetch(`${publicDomain}/api/webhook`);
  const verifyData = await verifyRes.json();
  console.log("Webhook verification status:", verifyData);

  console.log("\n✨ DEPLOYMENT FULLY COMPLETED SUCCESSFULLY! ✨");
}

run().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
