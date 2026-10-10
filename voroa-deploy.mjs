import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";

async function main() {
  const token = "voroa_cat_ZAMk6Ha4pB5eYaoQbbSv8DnM2qa4tasuQwSZYGz6zfc";
  const url = new URL("https://api.getvoroa.com/mcp");
  
  console.log("Connecting...");
  const transport = new SSEClientTransport(url, {
    headers: {
      "Authorization": `Bearer ${token}`
    }
  });

  const client = new Client(
    { name: "voroa-cli", version: "1.0.0" },
    { capabilities: {} }
  );

  await client.connect(transport);
  console.log("Connected!");
  
  const tools = await client.listTools();
  console.log("Available tools:", tools.tools.map(t => t.name).join(", "));
  
  const res = await client.callTool({
    name: "list_projects",
    arguments: {}
  });
  console.log("Projects:", res);

  process.exit(0);
}

main().catch(console.error);
