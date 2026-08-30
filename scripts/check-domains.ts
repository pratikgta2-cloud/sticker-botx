async function verify() {
  const token = "vcp_61iDelwPaerFHICv1sdXuRSW8ZGpafcMuxkTksYdyvFkkTKObx4MyjBn";
  const teamId = "team_zkvNlRy8tnNJ2LWYTHGQkJjV";
  const projId = "prj_bPus6gRDuGbYVPS6qej6tEp6YLea";

  const domainsRes = await fetch(`https://api.vercel.com/v9/projects/${projId}/domains?teamId=${teamId}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const domains = await domainsRes.json();
  console.log("Domains:", domains);
}
verify();
