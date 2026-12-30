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

test("Budget alerts evaluate the approved 50, 75, 90 and 100 percent milestones", () => {
  const source = fs.readFileSync("notifications.js", "utf8");
  for (const threshold of [50, 75, 90, 100]) assert.ok(source.includes(threshold + ","));
  assert.match(source, /Budget Exceeded Alert/);
  assert.match(source, /budgetAlertEnabled\(pref\)/);
  assert.match(source, /budgetOverviewSettings/);
});
test("Budget reminders are deduplicated and respect pause, archive and alert preferences", () => {
  const source = fs.readFileSync("notifications.js", "utf8");
  assert.match(source, /b\.isPaused\|\|b\.archived/);
  assert.match(source, /Budget Expiry Reminder/);
  assert.match(source, /Budget Completed Notification/);
  assert.match(source, /budget-daily-summary-/);
  assert.match(source, /budget-weekly-summary-/);
  assert.match(source, /budget-monthly-summary-/);
});

test("Budget Overview email and push preferences control Budget notification delivery", () => {
  const source = fs.readFileSync("notifications.js", "utf8");
  assert.match(source, /state\.budgetOverviewSettings\?\.channels/);
  assert.match(source, /isBudget&&typeof budgetChannels\.push==='boolean'\?budgetChannels\.push:prefs\.push/);
  assert.match(source, /isBudget&&typeof budgetChannels\.email==='boolean'\?budgetChannels\.email:prefs\.email/);
  assert.match(source, /deliveryConfig\?\.pushEnabled/);
  assert.match(source, /deliveryConfig\?\.emailEnabled/);
});

test("Daily budget summary refreshes its existing alert when more expenses are recorded", () => {
  const source = fs.readFileSync("notifications.js", "utf8");
  assert.match(source, /id\.startsWith\('budget-daily-summary-'\)&&existing\.body!==body/);
  assert.match(source, /existing\.body=body;existing\.date=new Date\(\)\.toISOString\(\);return true/);
});

test("Budget in-app preference controls the notification center independently from push delivery", () => {
  const source = fs.readFileSync("notifications.js", "utf8");
  assert.match(source, /list\(\)\.filter\(n=>!\(n\.type==='budget'&&channels\.inApp===false\)\)/);
  assert.match(source, /const channels=state\.budgetOverviewSettings\?\.channels\|\|\{\},a=list\(\)\.filter/);
  assert.match(source, /budgetPushAllowed=typeof channels\.push==='boolean'\?channels\.push:settings\(\)\.push/);
  assert.match(source, /if\(n\.type==='budget'&&!budgetPushAllowed\)return/);
  assert.match(source, /\(!isBudget&&!settings\(\)\.push\)/);
  assert.doesNotMatch(source, /if\(n\.type==='budget'&&channels\.inApp===false\)return/);
});
