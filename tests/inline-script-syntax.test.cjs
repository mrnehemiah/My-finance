const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("all inline JavaScript in index.html parses", () => {
  const html = fs.readFileSync("index.html", "utf8");
  const scripts = [...html.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script\\s*>/gi)];
  const executable = scripts.filter((match) => {
    const attributes = match[1] || "";
    if (/\\bsrc\\s*=/i.test(attributes)) return false;
    const type = (attributes.match(/\\btype\\s*=\\s*["']?([^"'\\s>]+)/i) || [])[1] || "";
    return !type || /^(text|application)\\/(java|ecma)script$/i.test(type);
  });
  assert.ok(executable.length > 0, "Expected at least one inline JavaScript block");
  executable.forEach((match, index) => {
    assert.doesNotThrow(
      () => new vm.Script(match[2], { filename: "index.html:inline-script-" + (index + 1) }),
      "Inline script " + (index + 1) + " should parse"
    );
  });
});

test("Savings goals and contributions use dedicated submit handlers", () => {
  const html = fs.readFileSync("index.html", "utf8");
  // The shared capture handler must leave Savings forms to their dedicated handlers.
  assert.match(html, /if\\(!form\\|\\|form\\.id!=='plannedForm'\\)return;/);
  assert.match(html, /goalForm\\.onsubmit\\s*=\\s*e=>/);
  assert.match(html, /contributionForm\\.onsubmit\\s*=\\s*e=>/);
  // Planned purchases continue to use their own form listener.
  assert.match(html, /document\\.getElementById\\('plannedForm'\\)\\.addEventListener\\('submit'/);
});

test("Plan for Payment only records externally completed payments", () => {
  const script = fs.readFileSync("payment-plans.js", "utf8");
  assert.doesNotMatch(script, /ppRecordSource/);
  assert.doesNotMatch(script, /payment-expense-/);
  assert.doesNotMatch(script, /source==="main"\\s*&&\\s*amount/);
  assert.match(script, /source:"external"/);
  assert.match(script, /recordOnly:true/);
  assert.match(script, /does not send or move money/i);
});

test("Financial Intelligence centre JavaScript parses and stays record-only", () => {
  const source = fs.readFileSync("financial-intelligence.js", "utf8");
  assert.doesNotThrow(() => new vm.Script(source, { filename: "financial-intelligence.js" }));
  assert.match(source, /state\\.assets/);
  assert.match(source, /state\\.investments/);
  assert.match(source, /function monthlyAverage/);
  assert.match(source, /function calculateScenario/);
  assert.match(source, /Savings goals and planned purchases are not added again as assets/);
  assert.doesNotMatch(source, /payment gateway|initiatePayment|transferMoney|sendMoney/i);
});

test("Data Studio import, backup, currency and document register stay informational", () => {
  const source = fs.readFileSync("data-studio.js", "utf8");
  assert.doesNotThrow(() => new vm.Script(source, { filename: "data-studio.js" }));
  assert.match(source, /function parseCSV/);
  assert.match(source, /function classifyCSV/);
  assert.match(source, /duplicate/);
  assert.match(source, /format: "my-finance-backup"/);
  assert.match(source, /function restoreMerge/);
  assert.match(source, /currencyRecords/);
  assert.match(source, /documents/);
  assert.match(source, /metadata only/);
  assert.match(source, /does not connect to banks, initiate or execute payments/);
  assert.doesNotMatch(source, /initiatePayment|transferMoney|sendMoney|paymentGateway/i);
});
