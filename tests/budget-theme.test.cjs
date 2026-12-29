const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");

test("Budget branding and dashboard hero use the approved teal palette",()=>{
 const html=fs.readFileSync(path.join(__dirname,"../budget.html"),"utf8");
 const css=fs.readFileSync(path.join(__dirname,"../budget-redesign.css"),"utf8");
 assert.ok(html.includes("linear-gradient(135deg,#0D9488,#0F766E)"),"Brand mark should use teal");
 assert.ok(html.includes("#C8EEE8")&&html.includes("#DDEFEF"),"Sign-in backdrop should use pale teal tones");
 assert.ok(html.includes("linear-gradient(110deg,#0D9488,#0F766E)"),"Sign-in button should use teal");
 assert.ok(css.includes("linear-gradient(120deg,#0D9488 0%,#0F766E 100%)"),"Budget hero should use teal");
 assert.ok(css.includes("#B9F3EA"),"Hero highlights should use pale teal");
});
