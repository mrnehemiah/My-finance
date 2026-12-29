const test = require("node:test");
const assert = require("node:assert/strict");
const { getRange } = require("../budget-v2.js");

test("monthly budget range covers the full calendar month", () => {
  assert.deepEqual(getRange("monthly", new Date(2026, 1, 12)), { start: "2026-02-01", end: "2026-02-28" });
});
test("weekly budget range starts Monday and ends Sunday", () => {
  assert.deepEqual(getRange("weekly", new Date(2026, 11, 29)), { start: "2026-12-28", end: "2027-01-03" });
});
test("daily budget range contains only the selected date", () => {
  assert.deepEqual(getRange("daily", new Date(2026, 11, 29)), { start: "2026-12-29", end: "2026-12-29" });
});
test("quarterly budget range follows calendar quarters", () => {
  assert.deepEqual(getRange("quarterly", new Date(2026, 4, 18)), { start: "2026-04-01", end: "2026-06-30" });
});
test("half-yearly budget range follows Jan-Jun and Jul-Dec", () => {
  assert.deepEqual(getRange("half-yearly", new Date(2026, 8, 2)), { start: "2026-07-01", end: "2026-12-31" });
});
test("yearly budget range follows the calendar year", () => {
  assert.deepEqual(getRange("yearly", new Date(2026, 11, 29)), { start: "2026-01-01", end: "2026-12-31" });
});