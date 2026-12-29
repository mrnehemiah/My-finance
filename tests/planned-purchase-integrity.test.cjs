const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const purchaseRuntimeStart = html.indexOf('<script id="mfIntegratedPlannedPurchaseRuntime">');
const purchaseRuntimeEnd = html.indexOf("</script>", purchaseRuntimeStart);
assert.notEqual(purchaseRuntimeStart, -1, "planned purchase runtime exists");
assert.notEqual(purchaseRuntimeEnd, -1, "planned purchase runtime closes");
const runtime = html.slice(purchaseRuntimeStart, purchaseRuntimeEnd);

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
