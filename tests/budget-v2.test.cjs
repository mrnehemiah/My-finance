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

test("Budget uses the approved white, teal and soft-gray visual system", () => {
  const html = fs.readFileSync(require.resolve("../budget.html"), "utf8");
  const css = fs.readFileSync(require.resolve("../budget-redesign.css"), "utf8");
  assert.match(html, /family=Inter/);
  assert.match(css, /--ink:#233746/);
  assert.match(css, /--bg:#F2F5F5/);
  assert.match(css, /#0D9488/);
  assert.match(css, /prefers-reduced-motion:reduce/);
});

test("Budget v3 visual system is scoped to the Budget page and orders key tasks first", () => {
  const html = fs.readFileSync(require.resolve("../budget.html"), "utf8");
  const css = fs.readFileSync(require.resolve("../budget-redesign.css"), "utf8");
  assert.match(html, /budget-redesign\.css/);
  assert.match(css, /#budgets \.b2-hero/);
  assert.match(css, /#budgets #b2Categories/);
  assert.match(css, /#budgets #b2FormPanel/);
  assert.match(css, /#0D9488/);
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

test("All 18 approved Budget tabs have icons and dedicated destinations", () => {
  const source = fs.readFileSync(require.resolve("../budget-v2.js"), "utf8");
  const routes = ["overview","categories","analytics","alerts","forecast","comparison","templates","calendar","goals","health","assistant","reports","changelog","rollover","extension","pause","shared","recurring"];
  for (const route of routes) {
    assert.ok(source.includes('data-route="' + route + '"'), "Missing Budget tab: " + route);
  }
  for (const id of ["b2AlertsPanel","b2ComparisonPanel"]) {
    assert.ok(source.includes('id="' + id + '"') || source.includes('id=\\\"' + id + '\\\"'), "Missing Budget panel: " + id);
  }
  assert.match(source, /b2-tab-icon/);
  assert.match(source, /data-route/);
  assert.match(source, /scrollTo\(\{left:targetLeft/);
  assert.match(source, /b2-page-enter/);
  assert.match(source, /searchParams\.set\("view",key\)/);
  assert.match(source, /aria-current/);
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


test("Budget navigation respects compact glossy icon design and smooth 350ms page transitions", () => {
  const css = fs.readFileSync(require.resolve("../budget-redesign.css"), "utf8");
  const source = fs.readFileSync(require.resolve("../budget-v2.js"), "utf8");
  assert.match(css, /b2-tab-icon/);
  assert.match(css, /b2PremiumSlideIn/);
  assert.match(css, /\.35s/);
  assert.match(css, /scroll-behavior:smooth/);
  assert.match(source, /scrollTo\(\{left:targetLeft/);
  assert.match(source, /mfSharedBudgetPanel/);
});


test("Rollover, extension and pause/lock tabs have dedicated management dashboards", () => {
  const source = fs.readFileSync(require.resolve("../budget-v2.js"), "utf8");
  const css = fs.readFileSync(require.resolve("../budget-redesign.css"), "utf8");
  for (const id of ["b2RolloverPanel","b2ExtensionPanel","b2PausePanel"]) {
    assert.ok(source.includes('id="' + id + '"') || source.includes('id=\\\"' + id + '\\\"'), "Missing management dashboard: " + id);
  }
  assert.match(source, /function renderBudgetManagementPanels/);
  assert.match(source, /data-b2-rollover/);
  assert.match(source, /data-b2-extension-settings/);
  assert.match(source, /data-b2-pause/);
  assert.match(source, /page\.addEventListener\("click"/);
  assert.match(source, /activateBudgetPage\("overview"\)/);
  assert.match(css, /b2-management-summary/);
  assert.match(css, /b2-management-row/);
});

test("Automatic extensions cannot be triggered manually or change the selected mode", () => {
  const source = fs.readFileSync(require.resolve("../budget-v2.js"), "utf8");
  assert.match(source, /function extendBudget\(b,mode\)\{if\(mode!=="manual"\|\|b\.extensionMode!=="manual"\)/);
  assert.match(source, /const canExtend=mode==="manual"/);
  assert.match(source, /target\.extensionMode!=="manual"/);
  assert.match(source, /Automatic extensions run at the end of the period/);
  assert.match(source, /function applyAutomaticExtensions\(\)/);
});

test("Manual extension validates the configured allowance and day bounds", () => {
  const source = fs.readFileSync(require.resolve("../budget-v2.js"), "utf8");
  assert.match(source, /Number\.isInteger\(max\).*max<1\|\|count>=max/);
  assert.match(source, /!Number\.isInteger\(days\)\|\|days<1\|\|days>30/);
  assert.match(source, /recordBudgetExtension\(b,"Manual extension approved",from,to,days,"manual"\)/);
});

test("New recurring budgets apply to the current period immediately when their start date is reached", () => {
  const source = fs.readFileSync(require.resolve("../budget-v2.js"), "utf8");
  assert.match(source, /b2RecurringForm"[\s\S]*?saveBudgetState\(\);applyRecurring\(\);render\(\)/);
  assert.ok(source.includes('today<String(item.start||"")'));
  assert.match(source, /if\(item\.lastAppliedKey===periodKey\)return/);
});

test("Rollover baseline includes the previous period's carried-forward allocation", () => {
  const source = fs.readFileSync(require.resolve("../budget-v2.js"), "utf8");
  assert.match(source, /previousAllocation=snapshot\?Math\.max\(0,Number\(snapshot\.limit\)\|\|0\)\+Math\.max\(0,Number\(snapshot\.carryForwardAmount\)\|\|0\):undefined/);
  assert.match(source, /carryForwardBaseline\(previousAllocation,b\.createdAt,previous\.start,previous\.end,b\.limit\)/);
});

test("Locked budgets cannot be changed through the create-or-update duplicate category path", () => {
  const source = fs.readFileSync(require.resolve("../budget-v2.js"), "utf8");
  assert.match(source, /if\(existing\?\.isLocked\)\{MFPopup\.alert\("This budget is locked\. Unlock it before saving changes\."\);return;\}/);
  assert.doesNotMatch(source, /if\(editing&&existing\?\.isLocked\)/);
  assert.match(source, /form\.addEventListener\("submit",async e=>/);
  assert.match(source, /await MFPopup\.confirm\("A budget already exists for this category and period\. Update its limit\?/);
});

test("Budget change log snapshots and displays pause, lock, rollover and extension state",()=>{
 const source=fs.readFileSync(require.resolve("../budget-v2.js"),"utf8");
 for(const field of ["isPaused","isLocked","carryForwardAmount","carryForwardSourcePeriod","carryForwardAppliedKey","extensionCount","extensionStartDate","extensionEndDate"]) assert.match(source,new RegExp(field));
 assert.match(source,/function renderBudgetChangeLog\(\)/);
 assert.match(source,/Rollover amount/);
 assert.match(source,/Extension mode/);
});
