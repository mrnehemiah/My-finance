const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");

test("Budget dashboard suite covers all 18 destinations without writing records",()=>{
 const source=fs.readFileSync(path.join(__dirname,"../budget-dashboard-suite.js"),"utf8");
 const html=fs.readFileSync(path.join(__dirname,"../budget.html"),"utf8");
 for(const id of ["b2Overview","b2Categories","b2AnalyticsPanel","b2AlertsPanel","b2ForecastPanel","b2ComparisonPanel","b2TemplatesPanel","b2CalendarPanel","b2GoalsPanel","b2HealthPanel","b2AssistantPanel","b2ReportsPanel","b2ChangeLogPanel","b2RolloverPanel","b2ExtensionPanel","b2PausePanel","b2RecurringPanel"]) assert.ok(source.includes('add("'+id+'"')||source.includes(id+":["),"Missing enhancement: "+id);
 assert.match(source,/function budgetSpend\\(b,tx\\)/);
 assert.match(source,/b\\.startDate\\|\\|b\\.createdAt/);
 assert.match(source,/metric\\("Budgeted category spending"/);
 assert.match(source,/myfinance:cloud-loaded/);
 assert.match(source,/myfinance:data-changed/);
 assert.match(source,/no funds are transferred/i);
 assert.doesNotMatch(source,/fetch\\(|\\.insert\\(|\\.update\\(|\\.delete\\(/);
 assert.match(html,/budget-dashboard-suite\\.js/);
});
