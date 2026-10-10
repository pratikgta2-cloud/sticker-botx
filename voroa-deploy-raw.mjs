async function main() {
  const token = "voroa_cat_h6ffGFIbEVZHjR9ndYDbrUrTWJ8vZV95MhK0v5d4Vic";
  
  const rpc = {
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: {
      name: 'redeploy',
      arguments: {
        serviceId: '4fabrsw90m2ljnaeosux2cu8'
      }
    }
  };

  const res = await fetch('https://api.getvoroa.com/mcp', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(rpc)
  });
  
  console.log("Status:", res.status);
  console.log("Response:", await res.text());
}

main().catch(console.error);
