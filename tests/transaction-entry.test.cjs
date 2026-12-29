const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");

test("Transactions page loads transaction entry after the history UI", () => {
  const html = fs.readFileSync(path.join(root, "transactions.html"), "utf8");
  assert.match(html, /entryScript\.src = "\.\/transaction-entry\.js"/);
  assert.match(html, /window\.showPage\("transaction-history"\)/);
});

test("transaction entry validates and records locally without processing payments", () => {
  const source = fs.readFileSync(path.join(root, "transaction-entry.js"), "utf8");
  assert.doesNotThrow(() => new vm.Script(source, { filename: "transaction-entry.js" }));
  assert.match(source, /Number\(values\.amount\)/);
  assert.match(source, /window\.state\.transactions\.push/);
  assert.match(source, /window\.save\(\)/);
  assert.match(source, /does not send, receive or transfer money/i);
  assert.doesNotMatch(source, /paymentGateway|initiatePayment|transferMoney|sendMoney/i);
});
