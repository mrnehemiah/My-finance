"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.join(__dirname,"..");
const source=fs.readFileSync(path.join(root,"budget-overview.js"),"utf8");
const html=fs.readFileSync(path.join(root,"budget.html"),"utf8");
const budget=fs.readFileSync(path.join(root,"budget-v2.js"),"utf8");
test("Budget Overview runtime is valid JavaScript",()=>{assert.doesNotThrow(()=>new Function(source));});
test("Budget page loads the dedicated Overview runtime and styles",()=>{assert.match(html,/budget-overview\.css/);assert.match(html,/budget-overview\.js/);});
test("Overview has a dedicated route-visible panel",()=>{assert.match(budget,/id="b2OverviewDetails"/);assert.match(budget,/ids:\["b2OverviewDetails","b2GuidePanel","b2FormPanel","b2TemplatesPanel"\]/);});
test("Overview defaults to All time and includes all eight summary metrics",()=>{assert.match(source,/s\.period\|\|"all-time"/);for(const label of ["Total Budget","Total Spent","Remaining Budget","Total Budgets Created","Active Budgets","Completed Budgets","Overdue Budgets","Average Spending"])assert.ok(source.includes(label),label);});
test("Overview includes approved analytics, insights, alerts and reports",()=>{for(const label of ["Spending Trend","Spending by Category","Budget vs Actual","Monthly Comparison","Yearly Comparison","Highest Spending Categories","Spending Forecast","Budget Utilization","Spending Patterns","Overspending Detection","Saving Opportunities","Budget Performance","Unusual Spending","Future Spending Predictions","AI Recommendations","Financial Health Score","Personalized Budget Tips"])assert.ok(source.includes(label),label);for(const label of ["50% Budget Used Alert","75% Budget Used Alert","90% Budget Used Alert","100% Budget Used Alert","Budget Exceeded Alert","Unusual Spending Alert","Daily Spending Summary","Weekly Budget Summary","Monthly Budget Summary","Budget Expiry Reminder","Budget Completed Notification","AI Insight Notifications","Saving Opportunity Notifications"])assert.ok(source.includes(label),label);for(const label of ["Overall Budget Report","Individual Budget Report","Monthly Budget Report","Yearly Budget Report","All-Time Budget Report","Category Spending Report","Budget vs Actual Report","Overspending Report","Savings Report","Budget Performance Report","AI Insights Report","Budget History Report","Custom Date Range Report"])assert.ok(source.includes(label),label);});
test("Overview reads existing records and does not add payment or transfer execution",()=>{assert.match(source,/mfQuickActionsApi/);assert.match(source,/transactions/);assert.match(source,/budgetChangeLog/);assert.doesNotMatch(source,/payment.?gateway|wallet.?transfer|bill.?pay|initiate.?payment/i);});
test("Overview settings save only after explicit interaction",()=>{assert.match(source,/function persist\(patch\)/);assert.match(source,/addEventListener\("change"/);assert.match(source,/data-action="reset"/);});

test("Completed budget count is treated as a number throughout the dashboard",()=>{
 assert.match(source,/metric\("Completed Budgets",String\(d\.completed\)/);
 assert.match(source,/if\(d\.completed>0\)/);
 assert.match(source,/Math\.round\(d\.completed\/d\.allBudgets\.length\*100\)/);
 assert.doesNotMatch(source,/d\.completed\.length/);
});
test("Transaction search renders the full recorded expense history, not only ten rows",()=>{
 assert.match(source,/const recent=d\.tx\.slice\(\)\.sort\(\(a,b\)=>b\.date\.localeCompare\(a\.date\)\);/);
 assert.doesNotMatch(source,/const recent=d\.tx\.slice\(\)\.sort\(\(a,b\)=>b\.date\.localeCompare\(a\.date\)\)\.slice\(0,10\)/);
});
