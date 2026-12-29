import { Hono } from "hono";
import { cors } from "hono/cors";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createMcpAuth } from "@neon/oauth/mcp";
import { honoMcp } from "@neon/oauth/mcp/hono";
import { attachDatabasePool } from "@neon/functions";
import { Pool } from "pg";
import { z } from "zod";

function databaseUrl() {
  const value = process.env.DATABASE_URL;
  if (!value) throw new Error("DATABASE_URL is not configured.");
  const url = new URL(value);
  if (url.searchParams.get("sslmode") === "require") url.searchParams.set("sslmode", "verify-full");
  return url.toString();
}

const pool = new Pool({ connectionString: databaseUrl(), max: 5 });
attachDatabasePool(pool);

const resource = process.env.MCP_RESOURCE;
const authBase = process.env.NEON_AUTH_BASE_URL;
if (!resource || !authBase) throw new Error("MCP_RESOURCE and NEON_AUTH_BASE_URL are required.");
const mcpAuth = createMcpAuth({ baseUrl: authBase, resource });

const asText = (value) => ({
  content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
});

async function loadUserData(userId) {
  const { rows } = await pool.query(
    "SELECT data, updated_at FROM public.my_finance_user_data WHERE user_id = $1 LIMIT 1",
    [userId],
  );
  return rows[0] ?? { data: {}, updated_at: null };
}

function createServer(userId) {
  const server = new McpServer({ name: "my-finance", version: "1.0.0" });

  server.registerTool("get_finance_overview", {
    title: "Get My Finance overview",
    description: "Read the signed-in user's My Finance data overview: currency, record counts, and last saved time. This tool never changes data.",
    inputSchema: {
      month: z.string().regex(/^\\d{4}-\\d{2}$/).optional().describe("Calendar month in YYYY-MM format for the current-month summary."),
    },
    annotations: { readOnlyHint: true },
  }, async ({ month }) => {
    const row = await loadUserData(userId);
    const data = row.data && typeof row.data === "object" && !Array.isArray(row.data) ? row.data : {};
    const count = (key) => Array.isArray(data[key]) ? data[key].length : 0;
    const transactions = Array.isArray(data.transactions) ? data.transactions : [];
    const selectedMonth = month || new Date().toISOString().slice(0, 7);
    const total = (records, type) => records.filter((item) => item && item.type === type).reduce((sum, item) => sum + (Number.isFinite(Number(item.amount)) ? Number(item.amount) : 0), 0);
    const currentMonth = transactions.filter((item) => String(item?.date || "").slice(0, 7) === selectedMonth);
    const result = {
      currency: typeof data.currency === "string" ? data.currency : null,
      transaction_count: count("transactions"),
      budget_count: count("budgets"),
      savings_goal_count: count("goals"),
      all_time_income: total(transactions, "income"),
      all_time_expenses: total(transactions, "expense"),
      current_month: selectedMonth,
      current_month_income: total(currentMonth, "income"),
      current_month_expenses: total(currentMonth, "expense"),
      last_updated_at: row.updated_at,
      available_sections: ["transactions", "budgets", "goals", "currency"].filter((key) => Object.hasOwn(data, key)),
    };
    console.info(JSON.stringify({ event: "mcp_tool_read", user_id: userId, tool: "get_finance_overview", at: new Date().toISOString() }));
    return asText(result);
  });

  server.registerTool("list_transactions", {
    title: "List transactions",
    description: "Read up to 100 of the signed-in user's manually recorded income and expense transactions. Does not create, edit, or delete records.",
    inputSchema: {
      limit: z.number().int().min(1).max(100).optional().describe("Maximum records to return; defaults to 50."),
      type: z.enum(["income", "expense"]).optional().describe("Optionally filter by transaction type."),
    },
    annotations: { readOnlyHint: true },
  }, async ({ limit = 50, type }) => {
    const row = await loadUserData(userId);
    const data = row.data && typeof row.data === "object" && !Array.isArray(row.data) ? row.data : {};
    let records = Array.isArray(data.transactions) ? data.transactions : [];
    if (type) records = records.filter((item) => item && item.type === type);
    const result = records.slice(0, limit);
    console.info(JSON.stringify({ event: "mcp_tool_read", user_id: userId, tool: "list_transactions", returned: result.length, at: new Date().toISOString() }));
    return asText({ count: result.length, transactions: result });
  });

  server.registerTool("list_budgets", {
    title: "List budgets",
    description: "Read the signed-in user's saved budget records. This tool never changes data.",
    inputSchema: { limit: z.number().int().min(1).max(100).optional().describe("Maximum records to return; defaults to 50.") },
    annotations: { readOnlyHint: true },
  }, async ({ limit = 50 }) => {
    const row = await loadUserData(userId);
    const data = row.data && typeof row.data === "object" && !Array.isArray(row.data) ? row.data : {};
    const records = Array.isArray(data.budgets) ? data.budgets.slice(0, limit) : [];
    console.info(JSON.stringify({ event: "mcp_tool_read", user_id: userId, tool: "list_budgets", returned: records.length, at: new Date().toISOString() }));
    return asText({ count: records.length, budgets: records });
  });

  server.registerTool("list_savings_goals", {
    title: "List savings goals",
    description: "Read the signed-in user's saved savings goals. This tool never changes data.",
    inputSchema: { limit: z.number().int().min(1).max(100).optional().describe("Maximum records to return; defaults to 50.") },
    annotations: { readOnlyHint: true },
  }, async ({ limit = 50 }) => {
    const row = await loadUserData(userId);
    const data = row.data && typeof row.data === "object" && !Array.isArray(row.data) ? row.data : {};
    const records = Array.isArray(data.goals) ? data.goals.slice(0, limit) : [];
    console.info(JSON.stringify({ event: "mcp_tool_read", user_id: userId, tool: "list_savings_goals", returned: records.length, at: new Date().toISOString() }));
    return asText({ count: records.length, savings_goals: records });
  });

  return server;
}

const app = new Hono();
app.use("*", cors({
  origin: "https://mrnehemiah.github.io",
  allowMethods: ["GET", "POST", "DELETE", "OPTIONS"],
  allowHeaders: ["Authorization", "Content-Type", "Mcp-Session-Id", "MCP-Protocol-Version", "Last-Event-ID"],
  exposeHeaders: ["Mcp-Session-Id", "MCP-Protocol-Version", "WWW-Authenticate"],
  maxAge: 86400,
}));
app.use(honoMcp(mcpAuth, { path: "/mcp" }));
app.all("/mcp", async (c) => {
  const userId = c.get("auth").sub;
  const server = createServer(userId);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  await server.connect(transport);
  return transport.handleRequest(c.req.raw, { authInfo: c.get("authInfo") });
});
app.get("/health", (c) => c.json({ ok: true, service: "my-finance-mcp", version: "1.0.0" }));
export default app;
