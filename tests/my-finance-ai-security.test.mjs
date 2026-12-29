import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { webcrypto } from "node:crypto";
import worker, {
  verify,
  readJsonLimited,
  safeContext,
  filterActionProposals,
  chooseTool
} from "../cloudflare/my-finance-ai/worker.js";

if (!globalThis.crypto) globalThis.crypto = webcrypto;

const ISSUER = "https://ep-delicate-dust-bodukisl.neonauth.c-11.us-east-2.aws.neon.tech";
const AUDIENCE = "my-finance-test";
const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
let keyPair;
let publicJwk;

async function signedToken(overrides = {}) {
  if (!keyPair) {
    keyPair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
    publicJwk = await crypto.subtle.exportKey("jwk", keyPair.publicKey);
    publicJwk.kid = "mf-test-key";
    publicJwk.use = "sig";
    publicJwk.alg = "EdDSA";
  }
  const header = encode({ alg: "EdDSA", typ: "JWT", kid: "mf-test-key" });
  const claims = encode({
    iss: ISSUER,
    sub: "test-user-123",
    aud: AUDIENCE,
    exp: Math.floor(Date.now() / 1000) + 300,
    ...overrides
  });
  const signingInput = header + "." + claims;
  const signature = await crypto.subtle.sign(
    { name: "Ed25519" },
    keyPair.privateKey,
    new TextEncoder().encode(signingInput)
  );
  return signingInput + "." + Buffer.from(signature).toString("base64url");
}

test("JWT verification accepts a correctly signed token with the configured audience", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ keys: [publicJwk] }), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });
  try {
    const claims = await verify(await signedToken(), AUDIENCE);
    assert.equal(claims.sub, "test-user-123");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("JWT verification rejects missing or mismatched audience before key lookup", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("JWKS must not be requested for rejected claims"); };
  try {
    const token = await signedToken();
    assert.equal(await verify(token, ""), null);
    assert.equal(await verify(token, "another-audience"), null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("JWT verification rejects expired, wrong-issuer and malformed claims", async () => {
  assert.equal(await verify(await signedToken({ exp: 1 }), AUDIENCE), null);
  assert.equal(await verify(await signedToken({ iss: "https://attacker.invalid" }), AUDIENCE), null);
  assert.equal(await verify("not.a.jwt", AUDIENCE), null);
  assert.equal(await verify(await signedToken({ sub: "" }), AUDIENCE), null);
});

test("request JSON size limit catches streamed bodies without Content-Length", async () => {
  const body = text => new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text));
      controller.close();
    }
  });
  const request = text => ({ headers: new Headers(), body: body(text) });
  assert.deepEqual(await readJsonLimited(request('{"ok":true}'), 32), { ok: true });
  await assert.rejects(readJsonLimited(request('{"payload":"too large"}'), 8), /Request too large/);
});

test("AI proposal filtering permits only bounded scalar edits to allowlisted fields", () => {
  const accepted = filterActionProposals([
    { target: "transactions", recordId: "txn-1", field: "amount", oldValue: 100, newValue: 125, reason: "correction" },
    { target: "settings", recordId: "settings", field: "currency", oldValue: "TZS", newValue: "USD" },
    { target: "transactions", recordId: "txn-2", field: "owner_id", oldValue: "a", newValue: "b" },
    { target: "budgets", recordId: "b".repeat(161), field: "limit", oldValue: 10, newValue: 20 },
    { target: "debts", recordId: "debt-1", field: "amount", oldValue: 10, newValue: { "$gt": 0 } }
  ]);
  assert.equal(accepted.length, 1);
  assert.equal(accepted[0].recordId, "txn-1");
});

test("context sanitization bounds untrusted collections and values", () => {
  const context = safeContext({
    currency: "TZS",
    budgets: Array.from({ length: 60 }, (_, i) => ({ category: "c" + i, limit: i, spent: i })),
    recentTransactions: Array.from({ length: 50 }, (_, i) => ({ date: "2026-01-01", amount: i }))
  });
  assert.equal(context.budgets.length, 50);
  assert.equal(context.recentTransactions.length, 40);
  assert.equal(context.currency, "TZS");
});

test("assistant routes unrelated knowledge questions to general conversation", () => {
  for (const question of [
    "Explain photosynthesis in simple terms",
    "Translate this sentence into French",
    "Who invented the telephone?",
    "How does a computer processor work?",
    "Nieleze historia ya Tanzania"
  ]) {
    assert.equal(chooseTool(question, false), "general_conversation");
  }
});

test("assistant routes greetings and general questions without forcing finance reports", () => {
  assert.equal(chooseTool("Habari za asubuhi?", false), "general_conversation");
  assert.equal(chooseTool("Who founded My Finance?", false), "app_help");
});

test("Worker rejects cross-origin requests and unauthenticated chat", async () => {
  const crossOrigin = await worker.fetch(new Request("https://worker.test/chat", {
    method: "POST",
    headers: { Origin: "https://evil.invalid", Authorization: "Bearer invalid" },
    body: JSON.stringify({ question: "hello" })
  }), {});
  assert.equal(crossOrigin.status, 403);

  const unauthenticated = await worker.fetch(new Request("https://worker.test/chat", {
    method: "POST",
    headers: { Origin: "https://mrnehemiah.github.io", "Content-Type": "application/json" },
    body: JSON.stringify({ question: "hello" })
  }), {});
  assert.equal(unauthenticated.status, 401);
});

test("Worker fails closed without rate-limit binding and returns 429 when user limit is exceeded", async () => {
  const token = await signedToken();
  const makeRequest = () => new Request("https://worker.test/chat", {
    method: "POST",
    headers: { Origin: "https://mrnehemiah.github.io", Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ question: "Habari?" })
  });
  const missingBinding = await worker.fetch(makeRequest(), { AUTH_AUDIENCE: AUDIENCE });
  assert.equal(missingBinding.status, 503);

  let limitedUser = "";
  const overLimit = await worker.fetch(makeRequest(), {
    AUTH_AUDIENCE: AUDIENCE,
    AI_RATE_LIMIT: { limit: async ({ key }) => { limitedUser = key; return { success: false }; } }
  });
  assert.equal(overLimit.status, 429);
  assert.equal(limitedUser, "test-user-123");
});

test("action approval migration rejects inserts, deletes, identity changes and multi-field edits", async () => {
  const sql = await readFile(new URL("../migrations/20261227_harden_ai_action_proposals.sql", import.meta.url), "utf8");
  assert.match(sql, /mf_ai_validate_workspace_edit/);
  assert.match(sql, /jsonb_typeof\(p_before\) IS DISTINCT FROM 'object'/);
  assert.match(sql, /jsonb_typeof\(p_after\) IS DISTINCT FROM 'object'/);
  assert.match(sql, /v_old_len<>v_new_len/);
  assert.match(sql, /v_old_item->'id'\) IS DISTINCT FROM \(v_new_item->'id'/);
  assert.match(sql, /IF NOT \(v_old_item\?v_key\) OR NOT \(v_new_item\?v_key\) OR NOT \(v_key=ANY\(v_allowed\)\) THEN RETURN false/);
  assert.match(sql, /v_changed_count>1 THEN RETURN false/);
  assert.match(sql, /RETURN v_changed_count=1/);
  assert.match(sql, /jsonb_typeof\(v_value\) IS DISTINCT FROM 'number'/);
  assert.match(sql, /length\(v_text\)>240/);
  assert.match(sql, /p_expected_updated_at<>v_updated/);
  assert.match(sql, /Only one allowlisted field on one existing record may change/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.mf_ai_validate_workspace_edit\(jsonb,jsonb\) FROM PUBLIC,anonymous,authenticated/);
  assert.doesNotMatch(sql, /ALTER TABLE|CREATE TABLE|DROP TABLE/i);
});

test("AI edit UI requires a user confirmation before invoking secure execution", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const confirmation = html.indexOf("if(!window.confirm(prompt))return;");
  const execution = html.indexOf("window.myFinanceAIActionAPI.execute(");
  assert.notEqual(confirmation, -1, "AI edits must display the exact before/after proposal for confirmation.");
  assert.notEqual(execution, -1, "AI edits must use the secure approval API.");
  assert.ok(confirmation < execution, "Secure execution must remain after the user's confirmation.");
});

test("AI routes financial health and anomaly questions to dedicated tools", () => {
  assert.equal(chooseTool("Nipe financial health check ya mwezi huu", false), "financial_health_check");
  assert.equal(chooseTool("Angalia matumizi yasiyo ya kawaida", false), "spending_anomaly_detection");
});

test("financial health tool reports rule-based risks from debts, budgets and overdue payments", async () => {
  const { runFinancialTool } = await import("../cloudflare/my-finance-ai/worker.js");
  const result = runFinancialTool("financial_health_check", {
    currency: "TZS", period: "2026-12", income: 100000, expenses: 120000,
    budgets: [{ category: "Food", limit: 50000, spent: 60000 }],
    debts: [{ direction: "owe", remaining: 30000, status: "open" }],
    plannedPayments: [{ status: "planned", dueDate: "2020-01-01" }],
    goals: [{ name: "Emergency", target: 100000, saved: 25000 }],
    savingsContributions: []
  });
  assert.equal(result.netCashFlow.amount, -20000);
  assert.equal(result.overduePlannedPaymentCount, 1);
  assert.equal(result.categoryOverruns.length, 1);
  assert.equal(result.categoryOverruns[0].category, "Food");
  assert.ok(result.flags.some(flag => flag.area === "budget_category" && flag.category === "Food"));
  assert.ok(result.flags.some(flag => flag.area === "cash_flow"));

});

test("anomaly detection labels possible duplicates and large expenses as review flags, not fraud", async () => {
  const { runFinancialTool } = await import("../cloudflare/my-finance-ai/worker.js");
  const result = runFinancialTool("spending_anomaly_detection", {
    period: "2026-12", currency: "TZS", categories: [],
    monthHistory: [
      { month: "2026-08", expenses: 100000, income: 150000 },
      { month: "2026-09", expenses: 100000, income: 150000 },
      { month: "2026-10", expenses: 100000, income: 150000 },
      { month: "2026-11", expenses: 100000, income: 150000 },
      { month: "2026-12", expenses: 180000, income: 150000 }
    ],
    recentTransactions: [
      { date: "2026-11-02", type: "expense", category: "Travel", amount: 50000 },
      { date: "2026-11-02", type: "expense", category: "Travel", amount: 50000 }
    ]
  });
  assert.equal(result.possibleDuplicateGroups.length, 1);
  assert.equal(result.previousCompletedMonth.month, "2026-11");
  assert.equal(result.baselineMonthsUsed, 3);
  assert.match(result.limitations, /current period is excluded/i);
  assert.match(result.limitations, /do not prove fraud/i);
});

test("MCP exposes scoped read-only tools for debts, planned payments and savings contributions", async () => {
  const source = await readFile(new URL("../backend/neon/functions/mfmcp/index.mjs", import.meta.url), "utf8");
  for (const name of ["list_debts", "list_planned_payments", "list_savings_contributions"]) {
    assert.match(source, new RegExp('registerTool\\("' + name + '"'));
  }
  assert.match(source, /annotations: \{ readOnlyHint: true \}/);
  assert.match(source, /WHERE user_id = \$1 LIMIT 1/);
});

test("secure AI context derives remaining debt from amount and repayments when no remaining field exists", () => {
  const context = safeContext({
    debts: [{ id: "debt-1", amount: 100000, repaid: 25000, direction: "owe" }]
  });
  assert.equal(context.debts[0].remaining, 75000);
});

test("AI approval center is a read-only authenticated history view", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /data-ai-view="approvals"/);
  assert.match(html, /data-ai-panel="approvals"/);
  assert.match(html, /ai_action_proposals\?select=/);
  assert.match(html, /ai_action_audit\?select=/);
  assert.match(html, /Authorization:'Bearer '\+token/);
  assert.match(html, /No records were changed/);
  const runtime = html.slice(html.indexOf('id="mfAiApprovalCenterRuntime"'));
  assert.doesNotMatch(runtime, /method:\s*['"]POST['"]|\.rpc\(|approve_ai_action_proposal|cancel_ai_action_proposal|undo_ai_action_proposal/);
});


test("AI routes data quality questions to a dedicated read-only tool", () => {
  assert.equal(chooseTool("Fanya ukaguzi wa data zangu", false), "data_quality_check");
  assert.equal(chooseTool("Check financial data integrity", false), "data_quality_check");
});

test("financial data quality reports inconsistent records without modifying them", async () => {
  const { runFinancialTool } = await import("../cloudflare/my-finance-ai/worker.js");
  const result = runFinancialTool("data_quality_check", {
    period: "2026-12", currency: "TZS",
    recentTransactions: [
      { date: "not-a-date", type: "expense", category: "", amount: -10 },
      { date: "2026-12-01", type: "transfer", category: "Other", amount: 20 }
    ],
    budgets: [
      { category: "Food", period: "monthly", limit: 100, spent: 20 },
      { category: "food", period: "monthly", limit: 80, spent: 10 }
    ],
    debts: [
      { direction: "owe", amount: 100, repaid: 120, remaining: 0 },
      { direction: "unknown", amount: 50, repaid: 0, remaining: 50 }
    ],
    goals: [{ name: "Emergency", target: 100, saved: 120 }],
    plannedPayments: [{ amount: 20, dueDate: "2026-02-30" }]
  });
  assert.ok(result.issues.some(issue => issue.code === "invalid_amount"));
  assert.ok(result.issues.some(issue => issue.code === "invalid_date"));
  assert.ok(!result.issues.some(issue => issue.code === "invalid_date" && issue.recordIndex === 1), "A valid calendar date must not be flagged.");
  assert.ok(result.issues.some(issue => issue.code === "duplicate_budget_scope"));
  assert.ok(result.issues.some(issue => issue.code === "repayments_exceed_principal"));
  assert.ok(result.issues.some(issue => issue.code === "goal_above_target"));
  assert.ok(result.issues.some(issue => issue.code === "invalid_due_date"));
  assert.equal(result.truncated, false);
  assert.match(result.limitations, /does not change or delete records/i);
});


test("cash flow forecast uses completed months, weighted averages and known planned payments", async () => {
  const { runFinancialTool, chooseTool } = await import("../cloudflare/my-finance-ai/worker.js");
  assert.equal(chooseTool("Nitabirie cash flow yangu", false), "financial_forecasting");
  const result = runFinancialTool("financial_forecasting", {
    period: "2026-12", currency: "TZS",
    monthHistory: [
      { month: "2026-07", income: 100000, expenses: 60000 },
      { month: "2026-08", income: 110000, expenses: 70000 },
      { month: "2026-09", income: 120000, expenses: 80000 },
      { month: "2026-10", income: 130000, expenses: 90000 },
      { month: "2026-11", income: 140000, expenses: 100000 },
      { month: "2026-12", income: 900000, expenses: 800000 }
    ],
    plannedPayments: [
      { amount: 15000, dueDate: "2027-01-15", status: "planned" },
      { amount: 5000, dueDate: "2027-02-01", status: "paid" },
      { amount: 7000, dueDate: "2027-03-10", status: "planned" }
    ]
  });
  assert.deepEqual(result.historyMonthsUsed, ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]);
  assert.equal(result.monthsWithData, 5);
  assert.equal(result.forecasts.length, 3);
  assert.equal(result.forecasts[0].month, "2027-01");
  assert.equal(result.forecasts[0].knownPlannedPayments.amount, 15000);
  assert.equal(result.forecasts[0].netAfterKnownPayments.amount, result.forecasts[0].operatingNet.amount - 15000);
  assert.equal(result.forecasts[1].knownPlannedPayments.amount, 0);
  assert.equal(result.forecasts[2].knownPlannedPayments.amount, 7000);
  assert.match(result.limitations, /not included/i);
});

test("cash flow forecast returns an explicit low-confidence result with insufficient history", async () => {
  const { runFinancialTool } = await import("../cloudflare/my-finance-ai/worker.js");
  const result = runFinancialTool("financial_forecasting", {
    period: "2026-12", currency: "TZS",
    monthHistory: [{ month: "2026-11", income: 50000, expenses: 30000 }]
  });
  assert.equal(result.confidence, "low");
  assert.equal(result.forecasts.length, 3);
  assert.match(result.warning, /Too little completed-month history/i);
  assert.equal(result.forecasts[0].operatingNet.amount, 20000);
});


test("financial scenario simulator compares independent shocks without mutating context", async () => {
  const { runFinancialTool, chooseTool } = await import("../cloudflare/my-finance-ai/worker.js");
  assert.equal(chooseTool("Show me a what-if scenario", false), "financial_scenario_simulator");
  assert.equal(chooseTool("Nini kitatokea nikiongeza matumizi?", false), "financial_scenario_simulator");
  const context = { period: "2026-12", currency: "TZS", income: 1000000, expenses: 700000 };
  const before = structuredClone(context);
  const result = runFinancialTool("financial_scenario_simulator", context);
  assert.equal(result.available, true);
  assert.equal(result.baseline.net.amount, 300000);
  assert.equal(result.scenarios.length, 6);
  assert.equal(result.scenarios.find(x => x.id === "income_down_10").projectedNet.amount, 200000);
  assert.equal(result.scenarios.find(x => x.id === "expenses_up_10").projectedNet.amount, 230000);
  assert.equal(result.scenarios.find(x => x.id === "combined_stress").projectedNet.amount, 130000);
  assert.deepEqual(context, before);
  assert.match(result.limitations, /not saved/i);
});

test("financial scenario simulator refuses to estimate when current totals are missing", async () => {
  const { runFinancialTool } = await import("../cloudflare/my-finance-ai/worker.js");
  const result = runFinancialTool("financial_scenario_simulator", { currency: "TZS" });
  assert.equal(result.available, false);
  assert.equal(result.scenarios.length, 0);
});


test("AI routes financial recommendation requests to a dedicated tool", () => {
  assert.equal(chooseTool("Nipe mapendekezo ya fedha", false), "financial_recommendations");
  assert.equal(chooseTool("What should I do with my budget?", false), "financial_recommendations");
});

test("financial recommendations explain evidence and remain read-only", async () => {
  const { runFinancialTool } = await import("../cloudflare/my-finance-ai/worker.js");
  const context = {
    period: "2026-12", currency: "TZS", income: 500000, expenses: 620000,
    transactionCount: 18,
    budgets: [{ category: "Food", limit: 100000, spent: 130000 }],
    debts: [{ direction: "owe", amount: 200000, remaining: 150000, repaid: 50000, status: "open" }],
    goals: [{ name: "Emergency", target: 500000, current: 100000 }],
    plannedPayments: [{ title: "Rent", amount: 250000, dueDate: "2026-12-31", status: "planned" }],
    monthHistory: []
  };
  const before = structuredClone(context);
  const result = runFinancialTool("financial_recommendations", context);
  assert.ok(result.recommendations.some(x => x.area === "cash_flow" && x.priority === "high"));
  assert.ok(result.recommendations.some(x => x.area === "budget" && x.title.includes("Food")));
  assert.ok(result.recommendations.some(x => x.area === "debt"));
  assert.ok(result.recommendations.some(x => x.area === "planned_payments"));
  assert.ok(result.recommendations.every(x => x.evidence && x.action));
  assert.deepEqual(context, before);
  assert.match(result.limitations, /does not edit records, initiate payments or transfer money/i);
});

test("financial recommendations avoid inventing a savings contribution when cash flow is negative", async () => {
  const { runFinancialTool } = await import("../cloudflare/my-finance-ai/worker.js");
  const result = runFinancialTool("financial_recommendations", {
    period: "2026-12", currency: "TZS", income: 100000, expenses: 120000,
    goals: [{ name: "Emergency", target: 100000, saved: 0 }]
  });
  assert.ok(!result.recommendations.some(x => x.area === "savings"));
});


test("AI routes early warning requests to a dedicated tool", async () => {
  const { chooseTool } = await import("../cloudflare/my-finance-ai/worker.js");
  assert.equal(chooseTool("Nipe tahadhari za fedha", false), "financial_early_warning");
  assert.equal(chooseTool("Show my financial early warning system", false), "financial_early_warning");
});

test("financial early warning detects cash-flow, budget and due-date risks without mutation", async () => {
  const { runFinancialTool } = await import("../cloudflare/my-finance-ai/worker.js");
  const context = {
    asOfDate: "2026-12-29", period: "2026-12", currency: "TZS",
    income: 400000, expenses: 450000, transactionCount: 20,
    budgets: [
      { category: "Food", limit: 100000, spent: 105000 },
      { category: "Transport", limit: 50000, spent: 42000 }
    ],
    debts: [{ direction: "owe", amount: 200000, repaid: 50000, remaining: 150000, dueDate: "2026-12-31", status: "open" }],
    plannedPayments: [{ amount: 80000, dueDate: "2026-12-20", status: "planned" }],
    monthHistory: [
      { month: "2026-09", income: 300000, expenses: 320000 },
      { month: "2026-10", income: 310000, expenses: 330000 },
      { month: "2026-11", income: 320000, expenses: 340000 }
    ]
  };
  const before = structuredClone(context);
  const result = runFinancialTool("financial_early_warning", context);
  assert.ok(result.alerts.some(x => x.code === "negative_current_net"));
  assert.ok(result.alerts.some(x => x.code === "budget_over_limit" && x.title.includes("Food")));
  assert.ok(result.alerts.some(x => x.code === "budget_near_limit"));
  assert.ok(result.alerts.some(x => x.code === "commitment_overdue"));
  assert.ok(result.alerts.some(x => x.code === "commitment_due_soon"));
  assert.ok(result.alerts.some(x => x.code === "repeated_monthly_deficit"));
  assert.ok(result.alerts.every(x => x.evidence && x.action));
  assert.deepEqual(context, before);
  assert.match(result.limitations, /does not edit records, initiate payments or transfer money/i);
});

test("financial early warning does not flag goals without due dates or missing financial totals", async () => {
  const { runFinancialTool } = await import("../cloudflare/my-finance-ai/worker.js");
  const result = runFinancialTool("financial_early_warning", {
    asOfDate: "2026-12-29", currency: "TZS",
    goals: [{ name: "Emergency", target: 1000000, saved: 0 }],
    plannedPayments: [{ amount: 50000, status: "planned" }]
  });
  assert.equal(result.alertCount, 0);
  assert.equal(result.severityCounts.critical, 0);
});
