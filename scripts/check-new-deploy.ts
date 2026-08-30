async function check() {
  const token = "vcp_61iDelwPaerFHICv1sdXuRSW8ZGpafcMuxkTksYdyvFkkTKObx4MyjBn";
  const teamId = "team_zkvNlRy8tnNJ2LWYTHGQkJjV";
  const res = await fetch(`https://api.vercel.com/v6/deployments?teamId=${teamId}&limit=3`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await res.json();
  console.log("Deployments on new account:", JSON.stringify(data, null, 2));
}
check();
