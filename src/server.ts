import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { MaviapiClient } from "./client.js";
import { VERSION, type Config } from "./config.js";
import { Toolset } from "./tools.js";

const INSTRUCTIONS = `maviapi is the unofficial API for any website: live, structured JSON from websites that have no official API (travel, e-commerce, news, events, finance and more).
Workflow: search_apis to find an API for a site or topic, get_api to read its endpoints and parameters, then call_api to fetch data.
If no API covers the site you need, create_api builds one (most finish in under 10 minutes). Follow every build you start with get_build_status (wait_seconds) in the same turn until it is ready or stopped, then tell the user what it built: never leave the checking to the user or schedule a later check.
If an API exists but lacks an endpoint, or you need one to behave differently, request_endpoint adds one: preview it, let the user agree, start it with confirm: true, follow it with get_build_status (wait_seconds) until it is ready, try it with call_draft, and publish_request when the user wants it live.
If an endpoint is simply broken (it fails, comes back empty, or repeats the same page), report_endpoint_issue with the params of the failing call: maviapi replays it and checks the endpoint itself. A fault its own check confirms is repaired in place; the rest are read by a person, who answers it: list_reports shows each report's status and the team's reply.
The request tools need a key of your own with permissions: request_endpoint, send_request_message, cancel_request and report_endpoint_issue need "Start and manage builds" (requests:write), list_requests, list_reports and call_draft either permission, and publish_request "Publish builds" (requests:publish). Without them, the user publishes a finished build on its page in the dashboard (https://maviapi.com/dashboard/requests), and creates a key with permissions at https://maviapi.com/dashboard/keys. get_key_info shows what the configured key may do, its credits and its limits.
Starting a build and publishing change things for the user: do them when the user asked, not on your own.`;

type ListedTool = { title?: string; annotations?: Record<string, unknown> };

/**
 * App directories (Claude's among them) read a tool's display name from
 * annotations.title, so each tool carries its title there too.
 */
export function withAnnotationTitles<T extends ListedTool>(tools: T[]): T[] {
  return tools.map((tool) =>
    tool.title && !tool.annotations?.title ? { ...tool, annotations: { title: tool.title, ...tool.annotations } } : tool,
  );
}

/**
 * The tool list is computed at request time (MAVIAPI_TOOLS adds one typed tool
 * per endpoint, read from the live catalog), so the handlers are registered on
 * the underlying protocol server rather than through McpServer.registerTool,
 * which wants a static zod schema per tool.
 */
export function createServer(config: Config, fetchImpl?: typeof fetch): McpServer {
  const toolset = new Toolset(new MaviapiClient(config, fetchImpl));
  const mcp = new McpServer(
    { name: "maviapi", title: "maviapi", version: VERSION, websiteUrl: "https://maviapi.com" },
    { capabilities: { tools: {} }, instructions: INSTRUCTIONS },
  );
  mcp.server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: withAnnotationTitles(await toolset.list()) }));
  mcp.server.setRequestHandler(CallToolRequestSchema, (request) =>
    toolset.call(request.params.name, request.params.arguments ?? {}),
  );
  return mcp;
}
