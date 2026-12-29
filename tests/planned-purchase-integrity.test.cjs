const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const page = fs.readFileSync(path.join(root, "planned.html"), "utf8");
const pageScript = fs.readFileSync(path.join(root, "planned-page.js"), "utf8");
const runtime = fs.readFileSync(path.join(root, "planned-purchase-runtime.js"), "utf8");

test("linking an existing savings goal preserves its own target and deadline", () => {
  const existingGoalBranch = runtime.match(/}else\{\s*goal=goals\(\)\.find\(g=>String\(g\.id\)===String\(selected\)\);([\s\S]*?)\n  \}/);
  assert.ok(existingGoalBranch, "existing savings goal branch exists");
  assert.match(existingGoalBranch[1], /goal\.plannedPurchaseId=id/);
  assert.doesNotMatch(existingGoalBranch[1], /goal\.target\s*=|goal\.date\s*=/);
});

test("deleting a planned purchase writes the canonical payments tombstone", () => {
  assert.match(runtime, /window\.mfMarkDeleted\?\.\('payments',p\.id\)/);
  assert.doesNotMatch(runtime, /deletedRecords\.push\(\{collection:'payments',id:p\.id/);
});

test("Planned Purchases is a standalone page using the shared workspace", () => {
  assert.match(page, /src="\.\/planned-page\.js"/);
  assert.match(page, /id="plannedForm"/);
  assert.match(pageScript, /from "\.\/workspace-runtime\.mjs"/);
  assert.doesNotMatch(html, /id="planned"|id="plannedForm"|mfIntegratedPlannedPurchaseRuntime|mfReliableSavingsPurchaseSave/);
  assert.match(html, /if\(id==='planned'\)\{window\.location\.href='\.\/planned\.html';return true;\}/);
});

test("marking a purchase records an external expense and updates linked savings once", () => {
  assert.match(runtime, /linkedPlannedPurchaseId:p\.id/);
  assert.match(runtime, /kind:'purchase'/);
  assert.match(runtime, /g\.current=Math\.max\(0,available-funded\)/);
  assert.match(page, /never sends or transfers money/i);
});
