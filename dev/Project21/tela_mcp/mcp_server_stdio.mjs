import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { createMcpServer } from "./mcp_core.mjs";
import { VERSION } from "./runner.mjs";

const server = createMcpServer();
const transport = new StdioServerTransport();

await server.connect(transport);
process.stderr.write(`[mcp] tela v${VERSION} stdio server started\n`);
