const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");

test("Transactions has a standalone page using the existing workspace session", () => {
  const html = fs.readFileSync(path.join(root, "transactions.html"), "utf8");
  assert.match(html, /import \{ initWorkspace \} from "\.\/workspace-runtime\.mjs"/);
  assert.match(html, /await initWorkspace\(/);
  assert.match(html, /if \(workspace\.authenticated\)/);
  assert.match(html, /script\.src = "\.\/transaction-history\.js"/);
  assert.match(html, /href="\.\/index\.html"/);
  assert.doesNotMatch(html, /createAuthClient|my_finance_user_data/);
});

test("Dashboard navigation opens the standalone Transactions page", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.match(html, /window\.location\.href='\.\/transactions\.html'/);
  assert.match(html, /nav-label">Transactions<\/span>/);
  assert.doesNotMatch(html, /<script src=['"]\.\/transaction-history\.js/);
});

test("Transaction History script parses and retains deletion and undo support", () => {
  const source = fs.readFileSync(path.join(root, "transaction-history.js"), "utf8");
  assert.doesNotThrow(() => new vm.Script(source, { filename: "transaction-history.js" }));
  assert.match(source, /function requestDelete\(/);
  assert.match(source, /function undoDelete\(/);
  assert.match(source, /mfMarkDeleted\?\./);
  assert.match(source, /myfinance:data-changed/);
});

test("Transactions page remains informational and does not initiate payments", () => {
  const html = fs.readFileSync(path.join(root, "transactions.html"), "utf8");
  const source = fs.readFileSync(path.join(root, "transaction-history.js"), "utf8");
  assert.doesNotMatch(html + source, /paymentGateway|initiatePayment|transferMoney|sendMoney/i);
});

test("Transaction entry waits until the history runtime has initialized", () => {
  const html = fs.readFileSync(path.join(root, "transactions.html"), "utf8");
  const history = fs.readFileSync(path.join(root, "transaction-history.js"), "utf8");
  assert.match(history, /__mfTransactionHistoryReady=true/);
  assert.match(history, /myfinance:transaction-history-ready/);
  assert.match(html, /if \(window\.__mfTransactionHistoryReady\) loadEntryScript\(\)/);
  assert.match(html, /addEventListener\("myfinance:transaction-history-ready"/);
});

test("Legacy Dashboard Activity route redirects to standalone Transactions", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.match(html, /function showPage\(id\)\s*\{\s*if\(id==='transactions'\)\{window\.location\.href='\.\/transactions\.html';return true;\}/);
  assert.match(html, /quickAdd\.onclick=\(\)=>showPage\('transactions'\)/);
});

test("Financial records runtime remains available as a standalone script", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const runtime = fs.readFileSync(path.join(root, "financial-records-runtime.js"), "utf8");
  assert.doesNotMatch(html, /financial-records-runtime\.js/);
  assert.doesNotThrow(() => new vm.Script(runtime, { filename: "financial-records-runtime.js" }));
  assert.match(runtime, /function records\(\)/);
  assert.match(runtime, /function openDetails\(id\)/);
  assert.match(runtime, /window\.renderActivity=render/);
});

test("Dashboard no longer defines a duplicate legacy Activity renderer", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.doesNotMatch(html, /function renderActivity\(\)\s*\{\s*const transactions=Array\.isArray\(state\.transactions\)/);
  assert.match(html, /drawChart\(\);renderAdvancedDashboard\(\);renderWorkspacePages\(\)/);
  assert.doesNotMatch(html, /financial-records-runtime\.js/);
  assert.doesNotMatch(html, /data-tx-filter/);
});
test("Read-only financial records runtime owns Activity search and date filters", () => {
  const runtime = fs.readFileSync(path.join(root, "financial-records-runtime.js"), "utf8");
  assert.match(runtime, /activitySearch.*addEventListener\('input'/);
  assert.match(runtime, /activityPeriod.*addEventListener\('change'/);
  assert.match(runtime, /data-activity-id/);
});

test("Dashboard no longer embeds the retired Activity page or history runtime", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.doesNotMatch(html, /<section class="page" id="transactions">/);
  assert.doesNotMatch(html, /financial-records-runtime\.js/);
  assert.doesNotMatch(html, /renderActivity\(\)/);
  assert.doesNotMatch(html, /activityDetailBackdrop/);
});
test("Dashboard Quick Actions use an independent transaction form inside the modal", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.doesNotMatch(html, /activityLegacyEntry|activityFormPanel|txForm|txAmount|txCategory|txDate|txNote/);
  assert.match(html, /id="mfQuickTransactionForm"/);
  assert.match(html, /id="mfQuickTxAmount"/);
  assert.match(html, /does not send, receive or transfer money/);
  assert.match(html, /window\.mfQuickActionsApi=\{get state\(\)\{return state;\},save\}/);
});

test("Dashboard render does not reference the removed Activity table", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.doesNotMatch(html, /allTable/);
  assert.match(html, /recentTable\.innerHTML=table\(newest\.slice\(0,5\)\)/);
  assert.match(html, /function render\(\)\{[^]*recentTable\.innerHTML=table\(newest\.slice\(0,5\)\)/);
});

test("Dashboard Quick Actions no longer depend on legacy transaction preview or edit helpers", () => {
 const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
 assert.doesNotMatch(html,/updateTransactionPreview|resetTransactionForm|beginEditTransaction|editingTxId/);
 assert.doesNotMatch(html,/txForm\.onsubmit|txAmount\.addEventListener/);
 assert.match(html,/function openTransaction\(detail\)/);
 assert.match(html,/mfQuickTransactionForm/);
});

test("Dashboard no longer embeds or renders the retired Budget page", () => {
 const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
 assert.doesNotMatch(html,/id="budgets"|budgetPeriodLabel|budgetForm|budgetCategory|budgetViewPeriod|budgetList|renderBudgets\(\)|resetBudgetForm|editBudget\(/);
 assert.match(html,/if\(id==='budgets'\)\{window\.location\.href='\.\/budget\.html';return true;\}/);
 assert.match(html,/function budgetSpentFor\(b,now=new Date\(\)\)/);
 assert.match(html,/goalPreview\.innerHTML=state\.goals\.length/);
 assert.doesNotMatch(html,/function renderSavings\(|newGoalBtn|id="goalForm"|id="contributionForm"|if\(form\.id==='goalForm'\)|if\(form\.id==='contributionForm'\)/);
 assert.match(html,/if\(id==='savings'\)\{window\.location\.href='\.\/savings\.html';return true;\}/);
});
test("Dashboard retains budget analytics without legacy Budget page DOM", () => {
 const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
 assert.match(html,/const budgetRows=budgets\.map\(b=>\{const spent=budgetSpentFor\(b,now\)/);
 assert.match(html,/const tx=state\.transactions\|\|\[\],budgets=state\.budgets\|\|\[\]/);
 assert.doesNotMatch(html,/document\.getElementById\('budget[A-Z]/);
});

test("Dashboard removes obsolete hidden Budget summary widgets", () => {
 const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
 assert.doesNotMatch(html,/monthSpent|monthBudgetText|monthBudgetFill|monthBudgetHint|homeBudgetPreview/);
 assert.match(html,/renderMonthlyCashFlow\(\);let t=totals\(\);document\.getElementById\('welcomeHeading'\)/);
 assert.match(html,/const budgetRows=budgets\.map\(b=>\{const spent=budgetSpentFor\(b,now\)/);
});
test("Financial Reports runs on its own page with the shared workspace session", () => {
 const html=fs.readFileSync(path.join(root,"reports.html"),"utf8");
 const dashboard=fs.readFileSync(path.join(root,"index.html"),"utf8");
 assert.match(html,/import \{ initWorkspace \} from "\.\/workspace-runtime\.mjs"/);
 assert.match(html,/await initWorkspace\(/);
 assert.match(html,/script\.src = "\.\/financial-reports\.js"/);
 assert.match(dashboard,/if\(id==='reports'\)\{window\.location\.href='\.\/reports\.html';return true;\}/);
 assert.doesNotMatch(dashboard,/<section class="page" id="reports">|financial-reports\.js/);
});
test("Planned Purchases runs on a standalone page with the shared workspace", () => {
 const dashboard=fs.readFileSync(path.join(root,"index.html"),"utf8");
 const page=fs.readFileSync(path.join(root,"planned.html"),"utf8");
 const runtime=fs.readFileSync(path.join(root,"planned-page.js"),"utf8");
 assert.doesNotMatch(dashboard,/id="planned"|id="plannedForm"|plannedEditor|plannedRecords|mfIntegratedPlannedPurchaseRuntime|mfReliableSavingsPurchaseSave/);
 assert.match(dashboard,/if\(id==='planned'\)\{window\.location\.href='\.\/planned\.html';return true;\}/);
 assert.match(page,/src="\.\/planned-page\.js"/);
 assert.match(runtime,/from "\.\/workspace-runtime\.mjs"/);
 assert.match(runtime,/myfinance:data-changed/);
});
test("Debit and Loan use separate pages with the shared workspace", () => {
 const dashboard=fs.readFileSync(path.join(root,"index.html"),"utf8");
 const debit=fs.readFileSync(path.join(root,"debit.html"),"utf8");
 const loan=fs.readFileSync(path.join(root,"loan.html"),"utf8");
 const debitRuntime=fs.readFileSync(path.join(root,"debit-page.js"),"utf8");
 const loanRuntime=fs.readFileSync(path.join(root,"loan-page.js"),"utf8");
 assert.doesNotMatch(dashboard,/id="debit"|id="loan"|id="mfDebitForm"|id="mfLoanForm"/);
 assert.match(dashboard,/window\.location\.href='\.\/debit\.html'/);
 assert.match(dashboard,/window\.location\.href='\.\/loan\.html'/);
 assert.match(debit,/src="\.\/debit-page\.js"/);
 assert.match(loan,/src="\.\/loan-page\.js"/);
 assert.match(debitRuntime,/from "\.\/workspace-runtime\.mjs"/);
 assert.match(loanRuntime,/from "\.\/workspace-runtime\.mjs"/);
 assert.match(debitRuntime,/repayments\.push/);
 assert.match(loanRuntime,/repayments\.push/);
});

test("Activity includes completed debt and loan repayments without duplicating saved purchase amounts", () => {
 const runtime=fs.readFileSync(path.join(root,"financial-records-runtime.js"),"utf8");
 assert.match(runtime,/source:'Repayment'/);
 assert.match(runtime,/repayments\.filter\(x=>x\.type==='income'\)/);
 assert.match(runtime,/repayments\.filter\(x=>x\.type==='expense'\)/);
 assert.match(runtime,/direction:used\?'outflow':'inflow'/);
 assert.match(runtime,/x\.direction==='outflow'/);
});
test("Plan for Payment runs on a standalone page using the shared workspace", () => {
 const dashboard=fs.readFileSync(path.join(root,"index.html"),"utf8");
 const page=fs.readFileSync(path.join(root,"payment-plans.html"),"utf8");
 const pageScript=fs.readFileSync(path.join(root,"payment-plans-page.js"),"utf8");
 assert.doesNotMatch(dashboard,/id="payment-plans"|payment-plans\.js|payment-plans-core\.js/);
 assert.match(dashboard,/window\.location\.href='\.\/payment-plans\.html'/);
 assert.match(dashboard,/data-page="payment-plans"/);
 assert.match(page,/src="\.\/payment-plans-core\.js"/);
 assert.match(page,/src="\.\/payment-plans-page\.js"/);
 assert.match(pageScript,/from "\.\/workspace-runtime\.mjs"/);
 assert.match(pageScript,/script\.src="\.\/payment-plans\.js"/);
});

test("Activity lists externally completed Plan for Payment records", () => {
 const runtime=fs.readFileSync(path.join(root,"financial-records-runtime.js"),"utf8");
 assert.match(runtime,/x\.paymentRecords/);
 assert.match(runtime,/source:'Plan for Payment'/);
 assert.match(runtime,/completedPayments\.reduce/);
});
test("Categories is a standalone page using the shared workspace", () => {
 const dashboard=fs.readFileSync(path.join(root,"index.html"),"utf8");
 const page=fs.readFileSync(path.join(root,"categories.html"),"utf8");
 const runtime=fs.readFileSync(path.join(root,"categories-page.js"),"utf8");
 assert.doesNotMatch(dashboard,/id="categories"|id="categoryForm"|id="categoryRecords"/);
 assert.match(dashboard,/window\.location\.href='\.\/categories\.html'/);
 assert.match(dashboard,/data-open-page="categories"/);
 assert.match(page,/src="\.\/categories-page\.js"/);
 assert.match(runtime,/from "\.\/workspace-runtime\.mjs"/);
 assert.match(runtime,/state\(\)\.transactions\.forEach/);
 assert.match(runtime,/state\(\)\.budgets\.forEach/);
 assert.match(runtime,/state\(\)\.payments\.forEach/);
 assert.match(runtime,/api\.markDeleted\("categories"/);
});
test("About, Help and Developer Profile are standalone pages", () => {
 const dashboard=fs.readFileSync(path.join(root,"index.html"),"utf8");
 const about=fs.readFileSync(path.join(root,"about.html"),"utf8");
 const profile=fs.readFileSync(path.join(root,"developer-profile.html"),"utf8");
 const help=fs.readFileSync(path.join(root,"help.html"),"utf8");
 const aboutRuntime=fs.readFileSync(path.join(root,"about-page.js"),"utf8");
 const profileRuntime=fs.readFileSync(path.join(root,"developer-profile-page.js"),"utf8");
 assert.doesNotMatch(dashboard,/id="about"|id="help"|id="developer-profile"/);
 assert.match(dashboard,/window\.location\.href='\.\/about\.html'/);
 assert.match(dashboard,/window\.location\.href='\.\/help\.html'/);
 assert.match(dashboard,/window\.location\.href='\.\/developer-profile\.html'/);
 assert.match(about,/href="\.\/about-profile\.css"/);
 assert.match(about,/data-about-language/);
 assert.match(profile,/src="assets\/mr-nehemiah-profile\.webp"/);
 assert.match(profile,/data-profile-language/);
 assert.match(help,/id="helpContactBtn"/);
 assert.match(aboutRuntime,/data-open-page/);
 assert.match(profileRuntime,/developerProfileBack/);
});
test("Settings is a standalone shared-workspace page and data reset stays disabled", () => {
 const dashboard=fs.readFileSync(path.join(root,"index.html"),"utf8");
 const page=fs.readFileSync(path.join(root,"settings.html"),"utf8");
 const runtime=fs.readFileSync(path.join(root,"settings-page.js"),"utf8");
 assert.doesNotMatch(dashboard,/id="settings"|saveSettings\.onclick|clearData\.onclick/);
 assert.match(dashboard,/window\.location\.href='\.\/settings\.html'/);
 assert.match(page,/id="currency"/);
 assert.match(page,/id="language"/);
 assert.match(page,/id="themeMode"/);
 assert.match(page,/id="clearData" type="button" disabled/);
 assert.match(runtime,/from "\.\/workspace-runtime\.mjs"/);
 assert.match(runtime,/api\.save\(\)/);
});
test("Net Balance Breakdown is a standalone page and Dashboard summary remains live", () => {
 const dashboard=fs.readFileSync(path.join(root,"index.html"),"utf8");
 const page=fs.readFileSync(path.join(root,"net-breakdown.html"),"utf8");
 const runtime=fs.readFileSync(path.join(root,"net-breakdown-page.js"),"utf8");
 assert.doesNotMatch(dashboard,/id="net-breakdown"|addPage\('net-breakdown'/);
 assert.match(dashboard,/window\.location\.href='\.\/net-breakdown\.html'/);
 assert.match(dashboard,/function renderNetCard\(\)/);
 assert.match(page,/href="\.\/net-breakdown\.css"/);
 assert.match(page,/id="mfBreakdownNet"/);
 assert.match(runtime,/from "\.\/workspace-runtime\.mjs"/);
 assert.match(runtime,/main\+receivable-payable-loans/);
 assert.match(runtime,/mfBreakdownHistory/);
});
