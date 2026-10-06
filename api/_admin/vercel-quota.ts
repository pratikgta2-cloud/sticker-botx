import { VercelRequest, VercelResponse } from "@vercel/node";
import { VERCEL_TOKEN } from "../../src/config.js";

const PROJECT_NAME = "sticker-bot";
const TEAM_ID = "team_A9m6GGCDcPPDxgkvnDl8lDSx";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const key = req.query.key;
  if (key !== "Pratik8901" && key !== "Pratik6252") {
    return res.status(401).json({ error: "Unauthorized. Key parameter required (?key=Pratik8901)" });
  }

  if (!VERCEL_TOKEN) {
    return res.status(500).json({ error: "VERCEL_TOKEN not configured" });
  }

  try {
    const headers = { Authorization: `Bearer ${VERCEL_TOKEN}` };

    // 1. Fetch User Info
    const userRes = await fetch("https://api.vercel.com/v2/user", { headers });
    const userData = await userRes.json();

    // 2. Fetch Project Info
    const projRes = await fetch(`https://api.vercel.com/v9/projects/${PROJECT_NAME}?teamId=${TEAM_ID}`, { headers });
    const proj = await projRes.json();

    // 3. Fetch Domains
    const domRes = await fetch(`https://api.vercel.com/v9/projects/${PROJECT_NAME}/domains?teamId=${TEAM_ID}`, { headers });
    const domData = await domRes.json();

    // 4. Fetch Deployments
    const depRes = await fetch(`https://api.vercel.com/v6/deployments?projectId=${proj.id}&teamId=${TEAM_ID}&limit=5`, { headers });
    const depData = await depRes.json();

    return res.status(200).json({
      status: "ok",
      user: {
        id: userData.user?.id,
        email: userData.user?.email,
        username: userData.user?.username,
        billing: userData.user?.billing,
        softBlock: userData.user?.softBlock,
      },
      project: {
        id: proj.id,
        name: proj.name,
        domains: (domData.domains || []).map((d: any) => d.name),
        framework: proj.framework,
        nodeVersion: proj.nodeVersion,
        region: proj.serverlessFunctionRegion,
      },
      latestDeployments: depData.deployments || [],
      checkedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error("Vercel quota API error:", err);
    return res.status(500).json({ error: err.message || String(err) });
  }
}
