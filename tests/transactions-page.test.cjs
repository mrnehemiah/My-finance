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
