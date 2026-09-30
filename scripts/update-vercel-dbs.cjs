const TOKEN = "vcp_8fYJNjhrMmevb8T1LzQX8aUW6uLOAHIRsoHhUUzkXtR6WWWPyL2kpycw";
const PROJECT_NAME = "sticker-bot";

const NEW_DB_URL = "postgresql://pratik:PXj4ql8IF-S12WwuFuGYgw@leaner-buffalo-34862.j77.aws-ap-south-1.cockroachlabs.cloud:26257/defaultdb?sslmode=verify-full";
const OLD_DB_URL = "postgresql://pratik:jQ7lqw_txLEvozse7WEivw@chief-loach-32861.j77.aws-ap-south-1.cockroachlabs.cloud:26257/defaultdb?sslmode=verify-full";

async function updateVercelEnv() {
  console.log("Fetching project...");
  const projRes = await fetch(`https://api.vercel.com/v9/projects/${PROJECT_NAME}`, {
    headers: { Authorization: `Bearer ${TOKEN}` }
  });
  const proj = await projRes.json();
  if (!proj.id) throw new Error("Project not found: " + JSON.stringify(proj));
  console.log(`Found project: ${proj.name} (${proj.id})`);

  // Get current envs
  const envRes = await fetch(`https://api.vercel.com/v9/projects/${proj.id}/env`, {
    headers: { Authorization: `Bearer ${TOKEN}` }
  });
  const envData = await envRes.json();
  const envs = envData.envs || [];

  async function setOrUpdateEnv(key, value) {
    const existing = envs.find(e => e.key === key);
    if (existing) {
      console.log(`Updating existing env ${key} (ID: ${existing.id})...`);
      const editRes = await fetch(`https://api.vercel.com/v9/projects/${proj.id}/env/${existing.id}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          value,
          target: ["production", "preview", "development"]
        })
      });
      console.log(`Updated ${key}:`, editRes.status);
    } else {
      console.log(`Creating new env ${key}...`);
      const createRes = await fetch(`https://api.vercel.com/v10/projects/${proj.id}/env`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          key,
          value,
          type: "encrypted",
          target: ["production", "preview", "development"]
        })
      });
      console.log(`Created ${key}:`, createRes.status);
    }
  }

  await setOrUpdateEnv("DATABASE_URL", NEW_DB_URL);
  await setOrUpdateEnv("OLD_COCKROACH_DATABASE_URL", OLD_DB_URL);

  console.log("Vercel environment variables updated successfully!");
}

updateVercelEnv().catch(console.error);
