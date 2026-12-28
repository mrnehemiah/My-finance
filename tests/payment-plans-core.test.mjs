import test from "node:test";
import assert from "node:assert/strict";
import core from "../payment-plans-core.js";

test("partial payments sum and reduce the remaining balance", () => {
  const plan = { amount: 100, paymentRecords: [{ amount: 30 }, { amount: 20 }] };
  assert.equal(core.paidTotal(plan), 50);
  assert.equal(core.remaining(plan), 50);
});

test("a fully paid legacy plan without payment records has zero remaining", () => {
  assert.equal(core.paidTotal({ amount: 75, status: "paid", paymentRecords: [] }), 75);
  assert.equal(core.remaining({ amount: 75, status: "paid", paymentRecords: [] }), 0);
});

test("partially paid overdue plans remain overdue", () => {
  assert.equal(core.status({ amount: 100, dueDate: "2026-12-01", paymentRecords: [{ amount: 20 }] }, "2026-12-28"), "overdue");
});

test("due-today, upcoming, paid and cancelled statuses are distinguished", () => {
  assert.equal(core.status({ amount: 100, dueDate: "2026-12-28" }, "2026-12-28"), "due");
  assert.equal(core.status({ amount: 100, dueDate: "2027-01-10" }, "2026-12-28"), "upcoming");
  assert.equal(core.status({ amount: 100, paymentRecords: [{ amount: 100 }] }, "2026-12-28"), "paid");
  assert.equal(core.status({ amount: 100, status: "cancelled" }, "2026-12-28"), "cancelled");
});

test("payment validation rejects zero, negative, non-finite and over-balance values", () => {
  for (const amount of [0, -1, Infinity, NaN, 101]) {
    assert.equal(core.validatePayment(amount, 100).valid, false);
  }
  assert.equal(core.validatePayment(40, 100).valid, true);
});

test("monthly recurrence clamps month-end dates safely", () => {
  assert.equal(core.addInterval("2026-01-31", 1, "month"), "2026-02-28");
});

test("yearly recurrence clamps leap-day dates safely", () => {
  assert.equal(core.addInterval("2024-02-29", 1, "year"), "2025-02-28");
});

test("weekly recurrence advances by seven days", () => {
  assert.equal(core.nextDueDate({ dueDate: "2026-12-28", recurrence: "weekly" }), "2027-01-04");
});

test("invalid dates and recurrence rules are rejected", () => {
  assert.equal(core.addInterval("2026-02-30", 1, "month"), null);
  assert.equal(core.addInterval("2026-12-28", 1, "fortnight"), null);
  assert.equal(core.nextDueDate({ dueDate: "2026-12-28", recurrence: "none" }), null);
});
