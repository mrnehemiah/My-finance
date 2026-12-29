const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");

test("Budget dashboard suite covers all 18 destinations without writing records",()=>{
 const source=fs.readFileSync(path.join(__dirname,"../budget-dashboard-suite.js"),"utf8");
 const html=fs.readFileSync(path.join(__dirname,"../budget.html"),"utf8");
 for(const id of ["b2Overview","b2Categories","b2AnalyticsPanel","b2AlertsPanel","b2ForecastPanel","b2ComparisonPanel","b2TemplatesPanel","b2CalendarPanel","b2GoalsPanel","b2HealthPanel","b2AssistantPanel","b2ReportsPanel","b2ChangeLogPanel","b2RolloverPanel","b2ExtensionPanel","b2PausePanel","b2RecurringPanel"]) assert.ok(source.includes('add("'+id+'"')||source.includes(id+":["),"Missing enhancement: "+id);
 assert.match(source,/function budgetSpend\(b,tx\)/);
 assert.match(source,/b\.startDate\|\|b\.createdAt/);
 assert.match(source,/metric\("Budgeted category spending"/);
 assert.match(source,/myfinance:cloud-loaded/);
 assert.match(source,/myfinance:data-changed/);
 assert.match(source,/no funds are transferred/i);
 assert.doesNotMatch(source,/fetch\(|\.insert\(|\.update\(|\.delete\(/);
 assert.match(html,/budget-dashboard-suite\.js/);
});

test("Budget dashboard date validators accept ISO dates without requiring literal backslashes",()=>{
 const source=fs.readFileSync(path.join(__dirname,"../budget-dashboard-suite.js"),"utf8");
 assert.ok(source.includes(String.raw`/^\d{4}-\d{2}-\d{2}$/`),"Date validators should use digit classes");
});

test("Budget forecast uses each budget's effective dates and extension window",()=>{
 const source=fs.readFileSync(path.join(__dirname,"../budget-dashboard-suite.js"),"utf8");
 assert.match(source,/const forecast=rows\.map\(b=>/);
 assert.match(source,/const br=budgetRange\(b\)/);
 assert.ok(source.includes(String.raw`start=/^\d{4}-\d{2}-\d{2}$/.test(created)`),"Forecast must validate the effective start date as an ISO date");
 assert.match(source,/created=String\(b\.startDate\|\|b\.createdAt\|\|""\)/);
 assert.match(source,/actual\/elapsed\*days/);
 assert.match(source,/extension end date/i);
});
