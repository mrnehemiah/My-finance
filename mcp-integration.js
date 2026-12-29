let Client, StreamableHTTPClientTransport, UnauthorizedError;
async function loadSdk() {
  if (Client && StreamableHTTPClientTransport) return;
  // Load one locally hosted, fully bundled SDK so the browser uses a single Zod implementation.
  const sdkModule = await import("./mcp-sdk.bundle.js?v=20261229-oauth-resource-token");
  Client = sdkModule.Client;
  StreamableHTTPClientTransport = sdkModule.StreamableHTTPClientTransport;
  UnauthorizedError = sdkModule.UnauthorizedError;
  if (typeof Client !== "function" || typeof StreamableHTTPClientTransport !== "function") {
    throw new Error("The bundled MCP SDK is incomplete. Reload My Finance and try again.");
  }
}

const MCP_URL = "https://br-old-block-boxqidvy-mfmcp.compute.c-11.us-east-2.aws.neon.tech/mcp";
const CLIENT_METADATA_URL = "https://mrnehemiah.github.io/My-finance/mcp-client.json";
const CALLBACK_URL = "https://mrnehemiah.github.io/My-finance/mcp-callback.html";
const API = "https://my-finance-ai.myfinance-ai.workers.dev";
const STORAGE = "myfinance.mcp.oauth.v1";

function readStore() {
  try { return JSON.parse(sessionStorage.getItem(STORAGE) || "{}"); }
  catch { return {}; }
}
function writeStore(patch) {
  sessionStorage.setItem(STORAGE, JSON.stringify({ ...readStore(), ...patch }));
}
function removeStore() { sessionStorage.removeItem(STORAGE); }

class MyFinanceOAuthProvider {
  get redirectUrl() { return CALLBACK_URL; }
  get clientMetadata() {
    return {
      client_name: "My Finance",
      redirect_uris: [CALLBACK_URL],
      application_type: "web",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none"
    };
  }
  get clientMetadataUrl() { return CLIENT_METADATA_URL; }
  async validateResourceURL(serverUrl, resource) {
    // Neon requires the MCP resource indicator on both authorization and token requests.
    const expected = new URL(MCP_URL);
    expected.hash = "";
    const requestedServer = new URL(serverUrl);
    requestedServer.hash = "";
    if (requestedServer.href !== expected.href) {
      throw new Error("Refusing an unexpected MCP authorization resource.");
    }
    if (resource) {
      const advertised = new URL(resource);
      advertised.hash = "";
      if (advertised.href !== expected.href) {
        throw new Error("Neon advertised a different MCP resource. Reconnect safely.");
      }
    }
    return expected;
  }
  state() {
    const current = readStore().state;
    if (current) return current;
    const value = crypto.randomUUID();
    writeStore({ state: value });
    return value;
  }
  currentState() { return readStore().state || ""; }
  clientInformation() {
    const stored = readStore().clientInformation;
    // Neon has CIMD enabled but may omit the capability from discovery metadata.
    // Seed the HTTPS metadata URL as the pre-registered client ID to bypass DCR.
    if (stored?.client_id === CLIENT_METADATA_URL) return stored;
    const clientInformation = { client_id: CLIENT_METADATA_URL };
    writeStore({ clientInformation });
    return clientInformation;
  }
  saveClientInformation(value) { writeStore({ clientInformation: value }); }
  tokens() { return readStore().tokens; }
  saveTokens(value) { writeStore({ tokens: value }); }
  saveCodeVerifier(value) { writeStore({ codeVerifier: value }); }
  codeVerifier() {
    const value = readStore().codeVerifier;
    if (!value) throw new Error("OAuth PKCE verifier is missing. Reconnect My Finance.");
    return value;
  }
  saveDiscoveryState(value) { writeStore({ discoveryState: value }); }
  discoveryState() { return readStore().discoveryState; }
  redirectToAuthorization(url) {
    writeStore({ returnTo: window.location.pathname + window.location.search });
    window.location.assign(url.toString());
  }
  resetPendingFlow() {
    const current = readStore();
    delete current.state;
    delete current.codeVerifier;
    delete current.discoveryState;
    writeStore(current);
  }
}

const provider = new MyFinanceOAuthProvider();
let mcpClient = null;
let isConnected = false;
let availableMcpTools = new Set();
const $ = (id) => document.getElementById(id);

function status(message, connected = false) {
  const node = $("mfMcpStatus");
  const button = $("mfMcpConnect");
  if (node) {
    node.textContent = message;
    node.dataset.connected = String(connected);
  }
  if (button) {
    button.textContent = connected ? "Disconnect" : "Connect secure data";
    button.setAttribute("aria-pressed", String(connected));
  }
}
function createClient() {
  return new Client({ name: "my-finance-app", version: "1.0.0" });
}
function createTransport() {
  return new StreamableHTTPClientTransport(new URL(MCP_URL), { authProvider: provider });
}
async function connectMcp() {
  // The SDK exports are loaded asynchronously; resolve constructors before instantiation.
  await loadSdk();
  if (!provider.tokens()?.access_token) provider.resetPendingFlow();
  const client = createClient();
  try {
    await client.connect(createTransport());
    const result = await client.listTools();
    const names = new Set((result.tools || []).map((tool) => tool.name));
    const required = ["get_finance_overview", "list_transactions", "list_budgets", "list_savings_goals"];
    if (!required.every((name) => names.has(name))) throw new Error("MCP server tools did not match the expected read-only set.");
    mcpClient = client;
    availableMcpTools = names;
    isConnected = true;
    status("Connected · read-only access", true);
    window.dispatchEvent(new CustomEvent("myfinance:mcp-connected"));
    return true;
  } catch (error) {
    if (error instanceof UnauthorizedError || error?.name === "UnauthorizedError") return false;
    throw error;
  }
}

function parseToolResult(result) {
  const textBlock = (result?.content || []).find((item) => item.type === "text");
  if (!textBlock?.text) return {};
  try { return JSON.parse(textBlock.text); }
  catch { throw new Error("MCP returned an unreadable data response."); }
}
async function loadMcpContext() {
  if (!mcpClient || !isConnected) throw new Error("Connect My Finance secure data first.");
  const baseCalls = await Promise.all([
    mcpClient.callTool({ name: "get_finance_overview", arguments: { month: new Date().getFullYear() + "-" + String(new Date().getMonth() + 1).padStart(2, "0") } }),
    mcpClient.callTool({ name: "list_transactions", arguments: { limit: 100 } }),
    mcpClient.callTool({ name: "list_budgets", arguments: { limit: 100 } }),
    mcpClient.callTool({ name: "list_savings_goals", arguments: { limit: 100 } })
  ]);
  const optionalNames = ["list_debts", "list_planned_payments", "list_savings_contributions"];
  const optionalResults = await Promise.all(optionalNames.map(async (name) => {
    if (!availableMcpTools.has(name)) return null;
    try { return await mcpClient.callTool({ name, arguments: { limit: 100 } }); } catch { return null; }
  }));
  const overview = parseToolResult(baseCalls[0]);
  const transactionsPayload = parseToolResult(baseCalls[1]);
  const budgetsPayload = parseToolResult(baseCalls[2]);
  const goalsPayload = parseToolResult(baseCalls[3]);
  const optionalPayloads = optionalResults.map((result) => result ? parseToolResult(result) : {});
  const transactions = Array.isArray(transactionsPayload.transactions) ? transactionsPayload.transactions : [];
  const budgetsRaw = Array.isArray(budgetsPayload.budgets) ? budgetsPayload.budgets : [];
  const goalsRaw = Array.isArray(goalsPayload.savings_goals) ? goalsPayload.savings_goals : [];
  const debts = Array.isArray(optionalPayloads[0]?.debts) ? optionalPayloads[0].debts : [];
  const plannedPayments = Array.isArray(optionalPayloads[1]?.planned_payments) ? optionalPayloads[1].planned_payments : [];
  const savingsContributions = Array.isArray(optionalPayloads[2]?.savings_contributions) ? optionalPayloads[2].savings_contributions : [];
  const now = new Date();
  const month = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
  const amount = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
  const current = transactions.filter((item) => String(item.date || "").slice(0, 7) === month);
  const sum = (rows, type) => rows.filter((item) => item.type === type).reduce((total, item) => total + amount(item.amount), 0);
  const income = Number.isFinite(Number(overview.current_month_income)) ? Number(overview.current_month_income) : sum(current, "income");
  const expenses = Number.isFinite(Number(overview.current_month_expenses)) ? Number(overview.current_month_expenses) : sum(current, "expense");
  const allIncome = Number.isFinite(Number(overview.all_time_income)) ? Number(overview.all_time_income) : sum(transactions, "income");
  const allExpenses = Number.isFinite(Number(overview.all_time_expenses)) ? Number(overview.all_time_expenses) : sum(transactions, "expense");
  const monthMap = new Map();
  transactions.forEach((item) => {
    const key = String(item.date || "").slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(key)) return;
    const row = monthMap.get(key) || { month: key, income: 0, expenses: 0, transactionCount: 0 };
    if (item.type === "income") row.income += amount(item.amount);
    if (item.type === "expense") row.expenses += amount(item.amount);
    row.transactionCount += 1;
    monthMap.set(key, row);
  });
  const monthHistory = [...monthMap.values()].sort((a, b) => a.month.localeCompare(b.month)).slice(-12);
  const budgets = budgetsRaw.map((item) => ({
    ...item,
    spent: current.filter((tx) => String(tx.category || "").toLowerCase() === String(item.category || "").toLowerCase() && tx.type === "expense").reduce((total, tx) => total + amount(tx.amount), 0)
  }));
  const goals = goalsRaw.map((item) => ({
    ...item,
    name: item.name || item.title || "Savings goal",
    target: amount(item.target ?? item.targetAmount),
    current: amount(item.current ?? item.saved ?? item.currentAmount),
    dueDate: item.dueDate || item.targetDate || item.date || ""
  }));
  return {
    currency: overview.currency || "TZS",
    period: month,
    income,
    expenses,
    balance: income - expenses,
    transactionCount: Number(overview.transaction_count || transactions.length),
    allTime: { income: allIncome, expenses: allExpenses, balance: allIncome - allExpenses, transactionCount: Number(overview.transaction_count || transactions.length) },
    budgets,
    goals,
    debts,
    plannedPayments,
    savingsContributions,
    monthHistory,
    recentTransactions: transactions.slice(0, 40).map((item) => ({
      date: item.date, type: item.type, category: item.category, amount: amount(item.amount)
    })),
    categories: Object.entries(current.filter((item) => item.type === "expense").reduce((acc, item) => {
      const key = String(item.category || "Other");
      acc[key] = (acc[key] || 0) + amount(item.amount);
      return acc;
    }, {})).map(([category, value]) => ({ name: category, amount: value })).sort((a, b) => b.amount - a.amount),
    dataSections: ["MCP secure records", "Transactions (up to 100 returned)", "Budgets", "Savings goals", ...(availableMcpTools.has("list_debts") ? ["Debts & loans"] : []), ...(availableMcpTools.has("list_planned_payments") ? ["Planned payments"] : []), ...(availableMcpTools.has("list_savings_contributions") ? ["Savings contributions"] : [])],
    generatedAt: new Date().toISOString()
  };
}

function bubble(role, value) {
  const messages = $("mfAiMessages");
  const welcome = $("mfAiWelcome");
  if (welcome) welcome.remove();
  const wrapper = document.createElement("div");
  wrapper.className = "mf-ai-message " + role;
  const author = document.createElement("span");
  author.className = "mf-ai-message-author";
  author.textContent = role === "user" ? "You" : "My Finance AI · Secure data";
  const content = document.createElement("div");
  content.className = "mf-ai-message-content";
  content.textContent = value;
  wrapper.append(author, content);
  messages.appendChild(wrapper);
  messages.scrollTop = messages.scrollHeight;
  return content;
}
function isReadOnlyQuestion(question) {
  return !/(\b(add|create|edit|change|update|delete|remove|save|record|transfer|pay|payment|approve|execute)\b|ongeza|tengeneza|hariri|badili|futa|ondoa|hifadhi|sajili|hamisha|lipa|malipo|idhinisha)/i.test(question);
}
async function sendWithMcp(question, input, sendButton) {
  sendButton.disabled = true;
  bubble("user", question);
  const pending = bubble("assistant", "Ninasoma taarifa salama kutoka My Finance…");
  try {
    const context = await loadMcpContext();
    if (context.transactionCount > 100) {
      context.dataSections.push("Zaidi ya miamala 100 ipo; orodha iliyotolewa kwa AI ina hadi rekodi 100 za mwanzo pekee.");
    }
    const token = await window.myFinanceGetToken();
    if (!token) throw new Error("Kikao cha My Finance kimeisha. Ingia tena.");
    const response = await fetch(API + "/chat", {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({
        question,
        context,
        aiPreferences: { responseLanguage: "auto", responseStyle: "coach", responseLength: "standard", creativity: 0.2, allowDocumentAnalysis: true }
      }),
      cache: "no-store"
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "Finance Assistant haikuweza kujibu. Jaribu tena.");
    pending.textContent = (payload.answer || "Samahani, AI haikurudisha jibu.") +
      (payload.toolLabel && payload.tool !== "general_conversation" && payload.tool !== "app_help" ? "\n\nZana: " + payload.toolLabel : "") +
      "\n\nChanzo: My Finance MCP · kusoma pekee";
  } catch (error) {
    pending.textContent = error?.message || "Imeshindikana kusoma taarifa salama.";
  } finally {
    sendButton.disabled = !input.value.trim();
    input.focus();
  }
}

function installUi() {
  const header = document.querySelector("#finance-assistant .mf-ai-topbar");
  if (!header || $("mfMcpConnect")) return;
  const panel = document.createElement("div");
  panel.className = "mf-mcp-controls";
  panel.innerHTML = '<span id="mfMcpStatus" role="status">Secure data not connected</span><button id="mfMcpConnect" type="button">Connect secure data</button>';
  header.appendChild(panel);
  const style = document.createElement("style");
  style.textContent = [
    ".mf-mcp-controls{display:flex;align-items:center;gap:9px;min-width:0}",
    "#mfMcpStatus{font-size:10px;color:var(--muted);white-space:nowrap}",
    "#mfMcpStatus[data-connected=true]{color:#21865b;font-weight:800}",
    "#mfMcpConnect{border:1px solid var(--line);border-radius:11px;padding:9px 12px;background:linear-gradient(110deg,#e83e9b,#7438c8);color:#fff;font-size:11px;font-weight:800;white-space:nowrap}",
    "#mfMcpConnect:focus-visible{outline:3px solid var(--purple);outline-offset:3px}",
    "@media(max-width:650px){.mf-mcp-controls{width:100%;justify-content:space-between;margin-top:8px}.mf-ai-topbar{flex-wrap:wrap}#mfMcpStatus{font-size:9px}}"
  ].join("");
  document.head.appendChild(style);
  $("mfMcpConnect").addEventListener("click", async () => {
    if (isConnected) {
      if (!window.confirm("Disconnect My Finance secure data on this device?")) return;
      try { await mcpClient?.close(); } catch {}
      mcpClient = null;
      isConnected = false;
      availableMcpTools = new Set();
      removeStore();
      status("Secure data disconnected", false);
      return;
    }
    status("Connecting securely…", false);
    $("mfMcpConnect").disabled = true;
    try {
      await connectMcp();
      if (!isConnected) status("Complete sign-in and approve access to continue.", false);
    } catch (error) {
      status(error?.message || "Connection failed. Try again.", false);
    } finally {
      $("mfMcpConnect").disabled = false;
    }
  });
  if (provider.tokens()?.access_token) {
    status("Verifying saved secure connection…", false);
    connectMcp().then((connected) => {
      if (!connected) status("Session expired. Reconnect secure data.", false);
    }).catch((error) => {
      status(error?.message || "Could not verify saved connection. Reconnect.", false);
    });
  } else {
    status("Secure data not connected", false);
  }
  if (new URLSearchParams(location.search).get("mcp") === "connected") {
    window.showPage?.("finance-assistant");
    history.replaceState(null, "", location.pathname);
  }
}

document.addEventListener("submit", (event) => {
  const form = event.target;
  if (!isConnected || form?.id !== "mfAiComposer") return;
  const input = $("mfAiInput");
  const send = $("mfAiSend");
  const question = String(input?.value || "").trim();
  if (!question || !isReadOnlyQuestion(question)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  input.value = "";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  sendWithMcp(question, input, send);
}, true);

window.addEventListener("DOMContentLoaded", installUi);
if (document.readyState !== "loading") installUi();
