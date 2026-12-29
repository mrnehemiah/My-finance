const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

test("Budget Forecast renders a premium projection from live budget totals", () => {
  const source = fs.readFileSync(require.resolve("../budget-v2.js"), "utf8");
  const html = fs.readFileSync(require.resolve("../budget.html"), "utf8");
  const css = fs.readFileSync(require.resolve("../budget-forecast.css"), "utf8");
  assert.match(source, /EXPECTED END-OF-PERIOD SPENDING/);
  assert.match(source, /const projected=elapsedDays>0\?used\/elapsedDays\*totalDays:0/);
  assert.match(source, /Projected budget usage/);
  assert.match(source, /Spending trend/);
  assert.match(source, /recorded expenses and the current spending pace/);
  assert.match(source, /b2-forecast-chart/);
  assert.match(source, /data-route="forecast"/);
  assert.match(html, /budget-forecast\.css/);
  assert.match(css, /\.b2-forecast-hero/);
  assert.match(css, /\.b2-forecast-stats/);
  assert.match(css, /\.b2-forecast-insight/);
  assert.match(css, /@media\(max-width:620px\)/);
  assert.match(css, /prefers-reduced-motion:reduce/);
});

test("Forecast keeps all six supported Budget periods", () => {
  const source = fs.readFileSync(require.resolve("../budget-v2.js"), "utf8");
  for (const period of ["daily", "weekly", "monthly", "quarterly", "half-yearly", "yearly"]) {
    assert.ok(source.includes(period), "Missing period " + period);
  }
});
