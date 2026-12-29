const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../finance-integrity-core.js");
const fs = require("node:fs");
const path = require("node:path");

test("budget periods cover daily, weekly, monthly, quarterly, half-yearly and yearly ranges", () => {
  const anchor = new Date(2026, 11, 29, 12);
  assert.deepEqual(core.periodRange("daily", anchor), { start: "2026-12-29", end: "2026-12-29", period: "daily" });
  assert.deepEqual(core.periodRange("weekly", anchor), { start: "2026-12-28", end: "2027-01-03", period: "weekly" });
  assert.deepEqual(core.periodRange("monthly", anchor), { start: "2026-12-01", end: "2026-12-31", period: "monthly" });
  assert.deepEqual(core.periodRange("quarterly", anchor), { start: "2026-10-01", end: "2026-12-31", period: "quarterly" });
  assert.deepEqual(core.periodRange("half-yearly", anchor), { start: "2026-07-01", end: "2026-12-31", period: "half-yearly" });
  assert.deepEqual(core.periodRange("yearly", anchor), { start: "2026-01-01", end: "2026-12-31", period: "yearly" });
});

test("carry forward uses the previous period limit and never creates a negative carry", () => {
  assert.equal(core.carryForward(100000, 60000), 40000);
  assert.equal(core.carryForward(100000, 120000), 0);
  assert.equal(core.carryForward(null, 1000), null);
  assert.equal(core.carryForward(1000, -1), null);
});

test("cloud record merge keeps the newer record instead of stale local data", () => {
  const merged = core.mergeFinancialRecords(
    [{ id: "a", value: "stale local", updatedAt: "2026-12-28T10:00:00.000Z" }],
    [{ id: "a", value: "new cloud", updatedAt: "2026-12-28T11:00:00.000Z" }],
    item => item.id
  );
  assert.equal(merged[0].value, "new cloud");
});

test("cloud record merge keeps a genuinely newer local edit", () => {
  const merged = core.mergeFinancialRecords(
    [{ id: "a", value: "new local", updatedAt: "2026-12-28T12:00:00.000Z" }],
    [{ id: "a", value: "old cloud", updatedAt: "2026-12-28T11:00:00.000Z" }],
    item => item.id
  );
  assert.equal(merged[0].value, "new local");
});

test("concurrent savings contributions are unioned once and current balance is reconciled", () => {
  const cloud = { id: "goal-1", current: 110, updatedAt: "2026-12-28T11:00:00.000Z", contributions: [
    { id: "opening-1", amount: 100, kind: "opening" },
    { id: "contribution-cloud", amount: 10 }
  ] };
  const local = { id: "goal-1", current: 110, updatedAt: "2026-12-28T12:00:00.000Z", contributions: [
    { id: "opening-1", amount: 100, kind: "opening" },
    { id: "contribution-local", amount: 10 }
  ] };
  const merged = core.mergeFinancialRecords([local], [cloud], item => item.id);
  assert.equal(merged[0].current, 120);
  assert.equal(merged[0].contributions.length, 3);
});

test("legacy savings balance is retained when merging a newer contribution history", () => {
  const cloud = { id: "goal-2", current: 100, updatedAt: "2026-12-28T10:00:00.000Z", contributions: [] };
  const local = { id: "goal-2", current: 110, updatedAt: "2026-12-28T11:00:00.000Z", contributions: [
    { id: "new-contribution", amount: 10 }
  ] };
  const merged = core.mergeFinancialRecords([local], [cloud], item => item.id);
  assert.equal(merged[0].current, 110);
  assert.equal(merged[0].contributions.reduce((sum, item) => sum + item.amount, 0), 110);
});

test("payment record histories merge without dropping concurrent partial payments", () => {
  const cloud = { id: "plan-1", amount: 100, paymentRecords: [{ id: "p1", amount: 20 }] };
  const local = { id: "plan-1", amount: 100, paymentRecords: [{ id: "p2", amount: 30 }] };
  const merged = core.mergeFinancialRecords([local], [cloud], item => item.id);
  assert.deepEqual(merged[0].paymentRecords.map(item => item.id).sort(), ["p1", "p2"]);
});

test("deleted records remain excluded after merge", () => {
  const merged = core.mergeFinancialRecords(
    [{ id: "keep", value: 1 }, { id: "deleted", value: 2 }],
    [{ id: "deleted", value: 3 }],
    item => item.id,
    new Set(["deleted"])
  );
  assert.deepEqual(merged.map(item => item.id), ["keep"]);
});

test("planned purchase recurrence handles week, month-end and leap-year dates", () => {
  assert.equal(core.nextPurchaseDate("2026-12-29", "weekly"), "2027-01-05");
  assert.equal(core.nextPurchaseDate("2026-01-31", "monthly"), "2026-02-28");
  assert.equal(core.nextPurchaseDate("2024-02-29", "yearly"), "2025-02-28");
  assert.equal(core.nextPurchaseDate("2026-02-30", "monthly"), null);
  assert.equal(core.nextPurchaseDate("2026-12-29", "none"), null);
});

test("carry-forward baseline pauses when a budget began partway through the previous period", () => {
  assert.equal(core.carryForwardBaseline(undefined, "2026-12-10", "2026-12-01", "2026-12-31", 100000), null);
  assert.equal(core.carryForwardBaseline(undefined, "2026-11-20", "2026-12-01", "2026-12-31", 100000), 100000);
  assert.equal(core.carryForwardBaseline(undefined, "2027-01-02", "2026-12-01", "2026-12-31", 100000), 0);
  assert.equal(core.carryForwardBaseline(85000, "2026-12-10", "2026-12-01", "2026-12-31", 100000), 85000);
  assert.equal(core.carryForwardBaseline(undefined, "", "2026-12-01", "2026-12-31", 100000), null);
});


test("deleted savings contributions stay deleted when cloud and local goal histories merge", () => {
  const cloud = { id: "goal-delete", current: 150, updatedAt: "2026-12-28T11:00:00.000Z", contributions: [
    { id: "opening", amount: 100, kind: "opening" },
    { id: "keep", amount: 25 },
    { id: "remove-me", amount: 25 }
  ] };
  const local = { id: "goal-delete", current: 125, updatedAt: "2026-12-28T12:00:00.000Z", deletedContributionIds: ["remove-me"], contributions: [
    { id: "opening", amount: 100, kind: "opening" },
    { id: "keep", amount: 25 }
  ] };
  const merged = core.mergeFinancialRecords([local], [cloud], item => item.id);
  assert.deepEqual(merged[0].contributions.map(item => item.id), ["opening", "keep"]);
  assert.equal(merged[0].current, 125);
  assert.deepEqual(merged[0].deletedContributionIds, ["remove-me"]);
});

test("contribution deletion tombstones from both replicas are unioned", () => {
  const cloud = { id: "goal-delete-2", current: 10, deletedContributionIds: ["cloud-deleted"], contributions: [
    { id: "cloud-deleted", amount: 10 }, { id: "keep", amount: 10 }
  ] };
  const local = { id: "goal-delete-2", current: 10, deletedContributionIds: ["local-deleted"], contributions: [
    { id: "local-deleted", amount: 10 }, { id: "keep", amount: 10 }
  ] };
  const merged = core.mergeFinancialRecords([local], [cloud], item => item.id);
  assert.deepEqual(merged[0].deletedContributionIds.sort(), ["cloud-deleted", "local-deleted"]);
  assert.deepEqual(merged[0].contributions.map(item => item.id), ["keep"]);
});

test("transaction history records tombstones before removing synced records", () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "transaction-history.js"), "utf8");
  assert.match(source, /mfMarkDeleted\?\.\('transactions',x\.id\)/);
  assert.match(source, /mfMarkDeleted\?\.\('debts',id\)/);
  assert.match(source, /mfMarkDeleted\?\.\('payments',r\.sourceId\)/);
  assert.match(source, /deletedContributionIds\.push\(String\(r\.sourceId\)\)/);
});

const fs = require("node:fs");
const path = require("node:path");

test("Budget uses the shared workspace runtime rather than duplicating auth and sync", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "budget.html"), "utf8");
  assert.match(html, /import \{ initWorkspace \} from "\.\/workspace-runtime\.mjs"/);
  assert.match(html, /await initWorkspace\(/);
  assert.doesNotMatch(html, /createAuthClient|my_finance_user_data|function startCloudSync/);
});

test("shared workspace merge protects tombstoned records and retains user data", async () => {
  const runtime = await import("../workspace-runtime.mjs");
  const merged = runtime.mergeWorkspaceData(
    { transactions: [{ id: "keep", amount: 12 }], deletedRecords: [{ collection: "transactions", key: "gone", deletedAt: "2026-12-29T10:00:00.000Z" }] },
    { transactions: [{ id: "gone", amount: 50 }, { id: "keep", amount: 10 }], currency: "TZS" }
  );
  assert.deepEqual(merged.transactions.map(item => item.id), ["keep"]);
  assert.equal(merged.transactions[0].amount, 12);
  assert.equal(merged.currency, "TZS");
  assert.equal(merged.deletedRecords.length, 1);
});

test("shared workspace unions deletion records by collection and key", async () => {
  const runtime = await import("../workspace-runtime.mjs");
  const merged = runtime.mergeDeletionRecords(
    [{ collection: "transactions", key: "1", deletedAt: "2026-12-29T10:00:00.000Z" }],
    [{ collection: "transactions", key: "1", deletedAt: "2026-12-29T11:00:00.000Z" }, { collection: "debts", key: "2", deletedAt: "2026-12-29T09:00:00.000Z" }]
  );
  assert.equal(merged.length, 2);
  assert.equal(merged.find(item => item.key === "1").deletedAt, "2026-12-29T11:00:00.000Z");
});
