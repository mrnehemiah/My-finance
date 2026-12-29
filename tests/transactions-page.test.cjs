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
test("Dashboard keeps only the hidden transaction form required by Quick Actions", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.match(html, /id="activityLegacyEntry" hidden/);
  assert.match(html, /id="activityFormPanel"/);
  assert.match(html, /id="txForm"/);
  assert.match(html, /id="mfQuickModal"/);
  assert.match(html, /id='activityFormPanel'/);
});

test("Dashboard render does not reference the removed Activity table", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.doesNotMatch(html, /allTable/);
  assert.match(html, /recentTable\.innerHTML=table\(newest\.slice\(0,5\)\)/);
  assert.match(html, /function render\(\)\{[^]*recentTable\.innerHTML=table\(newest\.slice\(0,5\)\)/);
});
