const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("Alerts center presents a premium, data-backed summary", () => {
  const source = fs.readFileSync("notifications.js", "utf8");
  assert.doesNotThrow(() => new vm.Script(source, { filename: "notifications.js" }));
  assert.match(source, /<h2>Alerts<\/h2>/);
  assert.match(source, /<small>Active alerts<\/small>/);
  assert.match(source, /<small>Unread<\/small>/);
  assert.match(source, /<small>Important<\/small>/);
  assert.match(source, /n\.important\|\|\['high','critical'\]\.includes\(n\.priority\)/);
  assert.match(source, /shortcut\.innerHTML=.*<b>Alerts<\/b>/);
  assert.match(source, /function visible\(\)/);
  assert.match(source, /data-nfilter="important"/);
  assert.match(source, /data-ncat="budget"/);
  assert.match(source, /data-ncat="debts"/);
  assert.match(source, /data-ncat="goals"/);
  assert.match(source, /id="nprefs"/);
});
