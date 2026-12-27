const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../payment-plans-core.js");

test("remaining balance subtracts every partial payment", () => {
  const plan = { amount: 500000, paymentRecords: [{ amount: 100000 }, { amount: 125000 }] };
  assert.equal(core.paidTotal(plan), 225000);
  assert.equal(core.remaining(plan), 275000);
});

test("status distinguishes upcoming, due, overdue, partial and paid", () => {
  assert.equal(core.status({ amount: 100, dueDate: "2026-12-28" }, "2026-12-27"), "upcoming");
  assert.equal(core.status({ amount: 100, dueDate: "2026-12-27" }, "2026-12-27"), "due");
  assert.equal(core.status({ amount: 100, dueDate: "2026-12-26" }, "2026-12-27"), "overdue");
  assert.equal(core.status({ amount: 100, dueDate: "2026-12-26", paymentRecords: [{ amount: 20 }] }, "2026-12-27"), "overdue");
  assert.equal(core.status({ amount: 100, dueDate: "2026-12-26", paymentRecords: [{ amount: 100 }] }, "2026-12-27"), "paid");
  assert.equal(core.status({ amount: 100, dueDate: "2026-12-28", paymentRecords: [{ amount: 20 }] }, "2026-12-27"), "partial");
  assert.equal(core.status({ amount: 100, status: "cancelled" }, "2026-12-27"), "cancelled");
});

test("payment validation rejects zero, excess and settled amounts", () => {
  assert.equal(core.validatePayment(0, 100).valid, false);
  assert.equal(core.validatePayment(101, 100).valid, false);
  assert.equal(core.validatePayment(1, 0).valid, false);
  assert.equal(core.validatePayment(40, 100).valid, true);
});

test("monthly recurrence clamps to the last valid day", () => {
  assert.equal(core.addInterval("2027-01-31", 1, "monthly"), "2027-02-28");
  assert.equal(core.addInterval("2028-01-31", 1, "monthly"), "2028-02-29");
});

test("custom recurrence and yearly leap-day recurrence are calculated safely", () => {
  assert.equal(core.addInterval("2026-12-27", 2, "week"), "2027-01-10");
  assert.equal(core.addInterval("2024-02-29", 1, "yearly"), "2025-02-28");
  assert.equal(core.nextDueDate({ dueDate: "2026-12-27", recurrence: "custom", customInterval: 3, customUnit: "day" }), "2026-12-30");
  assert.equal(core.nextDueDate({ dueDate: "2026-12-27", recurrence: "none" }), null);
});
test("legacy completed payment plans remain completed and have no outstanding balance", () => {
  const plan = { amount: 25000, status: "paid" };
  assert.equal(core.paidTotal(plan), 25000);
  assert.equal(core.remaining(plan), 0);
  assert.equal(core.status(plan, "2026-12-27"), "paid");
});

test("recurrence preserves the original month-end anchor across short months", () => {
  const february = { dueDate: "2027-01-31", recurrence: "monthly", recurrenceAnchorDate: "2027-01-31", recurrenceIndex: 0 };
  assert.equal(core.nextDueDate(february), "2027-02-28");
  assert.equal(core.nextDueDate({ ...february, dueDate: "2027-02-28", recurrenceIndex: 1 }), "2027-03-31");
});
test("invalid calendar dates and invalid recurrence intervals are rejected", () => {
  assert.equal(core.addInterval("2027-02-29", 1, "monthly"), null);
  assert.equal(core.addInterval("2027-13-01", 1, "monthly"), null);
  assert.equal(core.addInterval("2027-01-01", Infinity, "daily"), null);
  assert.equal(core.addInterval("2027-01-01", 0, "daily"), null);
});

test("anchored custom recurrence advances by the interval for each occurrence", () => {
  const plan = { dueDate: "2026-12-27", recurrence: "custom", recurrenceAnchorDate: "2026-12-27", recurrenceIndex: 1, customInterval: 3, customUnit: "day" };
  assert.equal(core.nextDueDate(plan), "2027-01-02");
});
