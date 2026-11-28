import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createDesignnerMcpServer } from "./create-mcp-server";

async function main() {
  const server = createDesignnerMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Designner MCP stdio server listening.");
}

main().catch((err) => {
  console.error("Fatal MCP server error:", err);
  process.exit(1);
});
