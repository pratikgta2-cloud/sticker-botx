async function checkTeamAndProject() {
  const token = "vcp_4Nv5XLcOF2ScqTN107p8CXDPjMp9xsFVKE3jnXdYIghrjMciCP2GpPux";
  const teamId = "team_A9m6GGCDcPPDxgkvnDl8lDSx";
  const projId = "prj_5Ix9HKelSGPaqGRjysWVcfllnja6";

  const teamRes = await fetch(`https://api.vercel.com/v2/teams/${teamId}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const team = await teamRes.json();
  console.log("Team Billing:", JSON.stringify(team.billing, null, 2));
  console.log("Team SoftBlock:", JSON.stringify(team.softBlock, null, 2));
  console.log("Team Blocked:", JSON.stringify(team.blocked, null, 2));

  const projRes = await fetch(`https://api.vercel.com/v9/projects/${projId}?teamId=${teamId}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const proj = await projRes.json();
  console.log("Project info:", {
    name: proj.name,
    paused: proj.paused,
    disabled: proj.disabled,
    status: proj.status,
    resourceConfig: proj.resourceConfig,
    softBlock: proj.softBlock,
  });
  console.log("All project keys:", Object.keys(proj));
  if (proj.paused !== undefined) console.log("proj.paused:", proj.paused);

  // Check if unpause endpoint exists or how to unpause
  // Vercel API for unpausing project: PATCH /v9/projects/{idOrName}/pause (or unpause)
}

checkTeamAndProject();
