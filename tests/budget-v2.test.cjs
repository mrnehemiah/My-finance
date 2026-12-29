const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { getRange, getPreviousRange, sumExpensesInRange, sumExpensesForCategories } = require("../budget-v2.js");

test("monthly budget range covers the full calendar month", () => {
  assert.deepEqual(getRange("monthly", new Date(2026, 1, 12)), { start: "2026-02-01", end: "2026-02-28" });
});
test("weekly budget range starts Monday and ends Sunday", () => {
  assert.deepEqual(getRange("weekly", new Date(2026, 11, 29)), { start: "2026-12-28", end: "2027-01-03" });
});
test("daily budget range contains only the selected date", () => {
  assert.deepEqual(getRange("daily", new Date(2026, 11, 29)), { start: "2026-12-29", end: "2026-12-29" });
});
test("quarterly budget range follows calendar quarters", () => {
  assert.deepEqual(getRange("quarterly", new Date(2026, 4, 18)), { start: "2026-04-01", end: "2026-06-30" });
});
test("half-yearly budget range follows Jan-Jun and Jul-Dec", () => {
  assert.deepEqual(getRange("half-yearly", new Date(2026, 8, 2)), { start: "2026-07-01", end: "2026-12-31" });
});
test("yearly budget range follows the calendar year", () => {
  assert.deepEqual(getRange("yearly", new Date(2026, 11, 29)), { start: "2026-01-01", end: "2026-12-31" });
});
test("previous period range is the immediately preceding complete period", () => {
  assert.deepEqual(getPreviousRange("monthly", new Date(2026, 11, 29)), { start: "2026-11-01", end: "2026-11-30" });
  assert.deepEqual(getPreviousRange("weekly", new Date(2026, 11, 29)), { start: "2026-12-21", end: "2026-12-27" });
  assert.deepEqual(getPreviousRange("quarterly", new Date(2026, 4, 18)), { start: "2026-01-01", end: "2026-03-31" });
});
test("budget spending is filtered by category and period start date", () => {
  const transactions = [
    { type: "expense", category: "Food", amount: 100, date: "2026-12-01" },
    { type: "expense", category: "Food", amount: 50, date: "2026-12-10" },
    { type: "expense", category: "Transport", amount: 80, date: "2026-12-10" },
    { type: "income", category: "Food", amount: 900, date: "2026-12-10" },
    { type: "expense", category: "Food", amount: 70, date: "2027-01-01" }
  ];
  assert.equal(sumExpensesInRange(transactions, { start: "2026-12-01", end: "2026-12-31" }, "Food", "2026-12-05"), 50);
});
test("expense totals ignore malformed dates and negative values", () => {
  const transactions = [
    { type: "expense", category: "Food", amount: 25, date: "2026-12-05" },
    { type: "expense", category: "Food", amount: -10, date: "2026-12-06" },
    { type: "expense", category: "Food", amount: 100, date: "not-a-date" }
  ];
  assert.equal(sumExpensesInRange(transactions, { start: "2026-12-01", end: "2026-12-31" }, "Food"), 25);
});

test("previous-period comparison includes only categories with budgets", () => {
  const transactions = [
    { type: "expense", category: "Food", amount: 40, date: "2026-11-10" },
    { type: "expense", category: "Transport", amount: 30, date: "2026-11-11" },
    { type: "expense", category: "Shopping", amount: 100, date: "2026-11-12" }
  ];
  assert.equal(sumExpensesForCategories(transactions, { start: "2026-11-01", end: "2026-11-30" }, ["Food", "Transport"]), 70);
});

test("Budget cloud sync uses the authenticated workspace API contract", () => {
  const source = fs.readFileSync(require.resolve("../budget-v2.js"), "utf8");
  assert.match(source, /api\.getToken\?\.\(\)/);
  assert.match(source, /api\.dataApiUrl/);
  assert.match(source, /api\.userId/);
  assert.doesNotMatch(source, /window\.myFinanceGetToken|window\.myFinanceDataApiUrl/);
  assert.match(source, /Saving Budget records securely/);
  assert.match(source, /Budget records synced with your account/);
});

test("Budget navigation and controls remain usable on narrow screens", () => {
  const source = fs.readFileSync(require.resolve("../budget-v2.js"), "utf8");
  assert.match(source, /overflow-x:auto/);
  assert.match(source, /scrollbar-width:thin/);
  assert.match(source, /button:focus-visible/);
  assert.match(source, /prefers-reduced-motion:reduce/);
});

test("Budget no longer injects legacy purple theme overrides over the approved navy and teal stylesheet", () => {
  const source = fs.readFileSync(require.resolve("../budget-v2.js"), "utf8");
  const css = fs.readFileSync(require.resolve("../budget-redesign.css"), "utf8");
  assert.doesNotMatch(source, /Approved Budget visual refresh: premium pink-purple dashboard/);
  assert.doesNotMatch(source, /#24182f/);
  assert.match(css, /body #budgets \.b2-head/);
  assert.match(css, /body #budgets \.b2-hero/);
  assert.match(css, /#087f8c/);
});

test("Budget v3 visual system is scoped to the Budget page and orders key tasks first", () => {
  const html = fs.readFileSync(require.resolve("../budget.html"), "utf8");
  const css = fs.readFileSync(require.resolve("../budget-redesign.css"), "utf8");
  assert.match(html, /budget-redesign\.css/);
  assert.match(css, /#budgets \.b2-hero/);
  assert.match(css, /#budgets #b2Categories/);
  assert.match(css, /#budgets #b2FormPanel/);
  assert.match(css, /#14283f|#14243a/);
  assert.match(css, /#087f8c/);
  assert.match(css, /prefers-reduced-motion:reduce/);
});


test("Budget categories show spent, budget, remaining and accessible progress", () => {
  const source = fs.readFileSync(require.resolve("../budget-v2.js"), "utf8");
  const css = fs.readFileSync(require.resolve("../budget-redesign.css"), "utf8");
  assert.match(source, /b2-category-values/);
  assert.ok(source.includes("<small>Spent</small>"));
  assert.ok(source.includes("<small>Budget</small>"));
  assert.ok(source.includes("<small>Remaining</small>"));
  assert.match(source, /role="progressbar"/);
  assert.match(source, /aria-valuenow=/);
  assert.match(css, /\.b2-category-values/);
  assert.match(css, /\.b2-progress-meta/);
});

test("Every Budget section navigation label points to an existing section and scrolls it into view", () => {
  const source = fs.readFileSync(require.resolve("../budget-v2.js"), "utf8");
  const targets = ["b2Overview", "b2Categories", "b2AnalyticsPanel", "b2HistoryPanel", "b2RecurringPanel", "b2CalendarPanel", "b2GoalsPanel", "b2HealthPanel", "b2AssistantPanel", "b2ReportsPanel", "b2ChangeLogPanel"];
  for (const id of targets) {
    assert.ok(source.includes('id="' + id + '"') || source.includes('id=\\\"' + id + '\\\"'), "Missing Budget section: " + id);
    assert.ok(source.includes('href="#' + id + '"'), "Missing navigation link for: " + id);
  }
  assert.match(source, /target\.scrollIntoView\(/);
  assert.match(source, /target\.focus\(\{preventScroll:true\}\)/);
  assert.match(source, /aria-current/);
  assert.match(source, /History Analytics/);
});


test("Budget navigation opens dedicated page views with independent URL routes", () => {
  const source = fs.readFileSync(require.resolve("../budget-v2.js"), "utf8");
  const routes = ["overview", "categories", "analytics", "history", "recurring", "calendar", "goals", "health", "assistant", "reports", "changelog"];
  for (const route of routes) {
    assert.ok(source.includes(route + ":{title:"), "Missing dedicated Budget page route: " + route);
  }
  assert.match(source, /activateBudgetPage\(route\)/);
  assert.match(source, /searchParams\.set\("view",key\)/);
  assert.match(source, /addEventListener\("popstate"/);
  assert.match(source, /b2-page-hidden/);
  assert.match(source, /b2BackOverview/);
});
