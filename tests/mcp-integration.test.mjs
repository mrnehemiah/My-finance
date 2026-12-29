import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const app = read("index.html");
const client = read("mcp-integration.js");
const callback = read("mcp-callback.html");
const metadata = JSON.parse(read("mcp-client.json"));
const server = read("backend/neon/functions/mfmcp/index.mjs");

test("My Finance loads the MCP integration in the main app", () => {
  assert.match(app, /src="\.\/mcp-integration\.js\?v=20261229-oauth-resource-token"/);
  assert.match(client, /#finance-assistant/);
  assert.match(client, /Connect secure data/);
});

test("OAuth client metadata uses the exact HTTPS client ID and callback", () => {
  assert.equal(metadata.client_id, "https://mrnehemiah.github.io/My-finance/mcp-client.json");
  assert.match(client, /get clientMetadataUrl\(\)\s*\{\s*return CLIENT_METADATA_URL;\s*\}/);
  assert.match(client, /clientInformation\(\)\s*\{[\s\S]*?client_id: CLIENT_METADATA_URL/);
  assert.match(callback, /get clientMetadataUrl\(\)\{return CLIENT_METADATA_URL\}/);
  assert.match(callback, /clientInformation\(\)\{const stored=read\(\)\.clientInformation;[\s\S]*?client_id:CLIENT_METADATA_URL/);
  assert.deepEqual(metadata.redirect_uris, ["https://mrnehemiah.github.io/My-finance/mcp-callback.html"]);
  assert.equal(metadata.token_endpoint_auth_method, "none");
  assert.deepEqual(metadata.grant_types, ["authorization_code", "refresh_token"]);
  assert.match(callback, /finishAuth\(params\.get\("code"\)\)/);
  assert.doesNotMatch(callback, /finishAuth\(params\)/);
  assert.match(callback, /params\.get\("state"\)!==read\(\)\.state/);
  assert.match(callback, /index\.html\?mcp=connected/);
});

test("OAuth provider seeds a URL-based client ID and never relies on DCR", () => {
  assert.match(client, /client_id: CLIENT_METADATA_URL/);
  assert.match(callback, /client_id:CLIENT_METADATA_URL/);
  assert.equal(metadata.client_id, "https://mrnehemiah.github.io/My-finance/mcp-client.json");
});

test("browser bundle pins a CIMD-capable MCP SDK version", () => {
  const workflow = read(".github/workflows/mcp-browser-sdk.yml");
  assert.match(workflow, /@modelcontextprotocol\/sdk@1\.32\.2/);
});

test("browser and OAuth callback load the locally bundled MCP SDK", () => {
  assert.ok(client.includes('import("./mcp-sdk.bundle.js?v=20261229-oauth-resource-token")'));
  assert.ok(callback.includes('import("./mcp-sdk.bundle.js?v=20261229-callback-diagnostics")'));
  assert.doesNotMatch(client + callback, /(?:esm\.sh|jsdelivr\.net)\/npm\/@modelcontextprotocol\/sdk/);
  assert.ok(read("mcp-sdk-entry.js").includes("@modelcontextprotocol/sdk/client/index.js"));
});

test("browser client loads the MCP SDK before constructing the client", () => {
  assert.match(client, /async function connectMcp\(\)\s*\{\s*\/\/ The SDK exports are loaded asynchronously; resolve constructors before instantiation\.\s*await loadSdk\(\);/);
  assert.ok(client.indexOf("await loadSdk();") < client.indexOf("const client = createClient();"));
});

test("browser client requires the four core tools and supports three extended read-only tools", () => {
  for (const name of ["get_finance_overview", "list_transactions", "list_budgets", "list_savings_goals", "list_debts", "list_planned_payments", "list_savings_contributions"]) {
    assert.ok(client.includes(name), "missing expected tool " + name);
    assert.ok(server.includes(name), "server does not expose " + name);
  }
  assert.match(client, /sessionStorage/);
  assert.doesNotMatch(client, /localStorage/);
  assert.match(client, /read-only access/);
});

test("MCP endpoint permits only the My Finance GitHub Pages origin", () => {
  assert.match(server, /origin:\s*"https:\/\/mrnehemiah\.github\.io"/);
  assert.match(server, /exposeHeaders:\s*\["Mcp-Session-Id", "MCP-Protocol-Version", "WWW-Authenticate"\]/);
  assert.match(server, /all_time_income/);
  assert.match(server, /current_month_income/);
  assert.equal((server.match(/readOnlyHint:\s*true/g) || []).length, 7);
  assert.doesNotMatch(server, /registerTool\("(?:create|update|delete|transfer|pay)_/i);
});

test("OAuth provider pins the exact MCP resource for authorization and token exchange", () => {
  assert.match(client, /async validateResourceURL\(serverUrl, resource\)/);
  assert.match(callback, /async validateResourceURL\(serverUrl, resource\)/);
  assert.match(client, /return expected;/);
  assert.match(callback, /return expected;/);
  assert.match(client, /Neon requires the MCP resource indicator on both authorization and token requests/);
  assert.match(callback, /Refusing an unexpected MCP authorization resource/);
});


test("OAuth callback reports each verification stage and fails fast on stalled requests", () => {
  assert.match(callback, /Loading secure connection library/);
  assert.match(callback, /Finishing secure authorization/);
  assert.match(callback, /Connecting to your read-only financial data/);
  assert.match(callback, /Checking the four approved read-only tools/);
  assert.match(callback, /withTimeout\(client\.listTools\(\), "Read-only tools verification"/);
  assert.match(callback, /Connection verified\. Returning to My Finance/);
});
