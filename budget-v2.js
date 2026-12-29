(function(){
"use strict";
const periods=["daily","weekly","monthly","quarterly","half-yearly","yearly"],labels={daily:"Daily",weekly:"Weekly",monthly:"Monthly",quarterly:"Quarterly","half-yearly":"Half-yearly",yearly:"Yearly"},defaults=["Food","Transport","Bills","Shopping","Education","Rent","Health","Internet","Personal","Business","Other"];
const $=id=>document.getElementById(id),esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dayKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
function range(p,anchor=new Date()){const d=new Date(anchor.getFullYear(),anchor.getMonth(),anchor.getDate());let a,b;if(p==="daily")a=b=d;else if(p==="weekly"){a=new Date(d);a.setDate(d.getDate()-((d.getDay()+6)%7));b=new Date(a);b.setDate(a.getDate()+6);}else if(p==="quarterly"){const m=Math.floor(d.getMonth()/3)*3;a=new Date(d.getFullYear(),m,1);b=new Date(d.getFullYear(),m+3,0);}else if(p==="half-yearly"){const m=d.getMonth()<6?0:6;a=new Date(d.getFullYear(),m,1);b=new Date(d.getFullYear(),m+6,0);}else if(p==="yearly"){a=new Date(d.getFullYear(),0,1);b=new Date(d.getFullYear(),11,31);}else{a=new Date(d.getFullYear(),d.getMonth(),1);b=new Date(d.getFullYear(),d.getMonth()+1,0);}return{start:dayKey(a),end:dayKey(b)};}
function previousRange(p,anchor=new Date()){const current=range(p,anchor),d=new Date(current.start+"T12:00:00");if(p==="daily")d.setDate(d.getDate()-1);else if(p==="weekly")d.setDate(d.getDate()-7);else if(p==="monthly")d.setMonth(d.getMonth()-1);else if(p==="quarterly")d.setMonth(d.getMonth()-3);else if(p==="half-yearly")d.setMonth(d.getMonth()-6);else d.setFullYear(d.getFullYear()-1);return range(p,d);}
function sumExpensesInRange(transactions,r,category=null,startDate=""){const from=startDate&&startDate>r.start?startDate:r.start;return(Array.isArray(transactions)?transactions:[]).filter(t=>t&&t.type==="expense"&&(!category||String(t.category||"")===String(category))&&/^\d{4}-\d{2}-\d{2}$/.test(String(t.date||""))&&t.date>=from&&t.date<=r.end).reduce((sum,t)=>sum+Math.max(0,Number(t.amount)||0),0);}
function sumExpensesForCategories(transactions,r,categories=[]){const allowed=new Set((Array.isArray(categories)?categories:[]).map(String));return(Array.isArray(transactions)?transactions:[]).filter(t=>t&&t.type==="expense"&&allowed.has(String(t.category||""))&&/^\d{4}-\d{2}-\d{2}$/.test(String(t.date||""))&&t.date>=r.start&&t.date<=r.end).reduce((sum,t)=>sum+Math.max(0,Number(t.amount)||0),0);}
function boot(){
 const page=$("budgets");if(!page)return;
 const api=window.mfQuickActionsApi;
 if(!api){window.addEventListener("myfinance:api-ready",boot,{once:true});return;}
 const style=document.createElement("style");style.id="mf-budget-v2-style";
 style.textContent=""+
 "#budgets.mf-budget-v2{display:block}"+
 "#budgets .b2-head{display:flex;justify-content:space-between;align-items:flex-start;gap:14px;margin:2px 0 18px}"+
 "#budgets .b2-kicker{font-size:10px;font-weight:850;letter-spacing:1.4px;color:var(--purple);text-transform:uppercase}"+
 "#budgets .b2-head h2{font-size:26px;letter-spacing:-.9px;margin:5px 0}#budgets .b2-head p{margin:0;color:var(--muted);font-size:12px;line-height:1.6}"+
 "#budgets .b2-period{height:40px;max-width:170px;padding:0 12px;border:1px solid var(--line);border-radius:12px;background:var(--panel);color:var(--ink);font:inherit;font-size:12px}"+
 "#budgets .b2-hero{position:relative;overflow:hidden;padding:21px;border-radius:22px;color:#fff;background:linear-gradient(125deg,#e94c9d,#b34bc1 52%,#7542cb);box-shadow:0 13px 30px #9b45b52b;margin-bottom:12px}"+
 "#budgets .b2-hero:after{content:'';position:absolute;width:190px;height:190px;border:1px solid #ffffff55;border-radius:50%;right:-65px;top:-110px;box-shadow:0 0 0 20px #ffffff12,0 0 0 42px #ffffff0c;pointer-events:none}"+
 "#budgets .b2-top,#budgets .b2-foot,#budgets .b2-progress-label{display:flex;justify-content:space-between;align-items:center;gap:10px;position:relative;z-index:1}"+
 "#budgets .b2-top{font-size:11px;font-weight:800;letter-spacing:.8px;color:#ffffffdc}#budgets .b2-total{display:block;font-size:clamp(27px,5vw,36px);font-weight:850;letter-spacing:-1.1px;margin:9px 0 5px;overflow-wrap:anywhere}"+
 "#budgets .b2-caption{font-size:11px;color:#ffffffdc}#budgets .b2-progress-label{font-size:11px;margin-top:19px}"+
 "#budgets .b2-track{height:9px;border-radius:99px;background:#ffffff55;overflow:hidden;margin:8px 0 10px;position:relative;z-index:1}#budgets .b2-track span{display:block;height:100%;border-radius:99px;background:#fff;transition:width .25s ease}#budgets .b2-foot{font-size:10px;color:#ffffffd9}"+
 "#budgets .b2-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:0 0 17px}#budgets .b2-stat{padding:15px;border:1px solid var(--line);border-radius:16px;background:var(--panel);box-shadow:var(--shadow);min-width:0}"+
 "#budgets .b2-stat span,#budgets .b2-stat small{display:block;color:var(--muted);font-size:11px}#budgets .b2-stat strong{display:block;font-size:clamp(17px,3vw,22px);letter-spacing:-.6px;margin:7px 0 3px;overflow-wrap:anywhere}#budgets .b2-stat:nth-child(1) strong{color:#c34b98}#budgets .b2-stat:nth-child(2) strong{color:#8052c8}"+
 "#budgets .b2-panel{padding:17px;border:1px solid var(--line);border-radius:18px;background:var(--panel);box-shadow:var(--shadow);margin:0 0 14px;min-width:0}#budgets .b2-panel-head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:13px}#budgets .b2-panel-head h3{font-size:15px;margin:0 0 3px;letter-spacing:-.3px}#budgets .b2-panel-head p{font-size:11px;color:var(--muted);margin:0;line-height:1.5}"+
 "#budgets .b2-btn{border:0;border-radius:12px;padding:11px 15px;background:linear-gradient(110deg,#e84b9d,#7946c9);color:white;font-weight:800;font-size:12px;cursor:pointer}#budgets .b2-btn.secondary{background:var(--soft-purple);color:var(--ink);border:1px solid var(--line)}"+
 "#budgets .b2-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px}#budgets .b2-field{display:grid;gap:6px;min-width:0}#budgets .b2-field.full{grid-column:1/-1}#budgets .b2-field label{font-size:11px;color:var(--muted);font-weight:700}"+
 "#budgets .b2-field input,#budgets .b2-field select{width:100%;min-width:0;padding:11px 12px;border:1px solid var(--line);border-radius:11px;background:var(--bg);color:var(--ink);font:inherit;font-size:13px;box-sizing:border-box}#budgets .b2-check{display:flex;align-items:center;gap:8px;font-size:11px;color:var(--muted)}#budgets .b2-check input{width:auto}#budgets .b2-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:13px}"+
 "#budgets .b2-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px}#budgets .b2-card{border:1px solid var(--line);border-radius:16px;padding:14px;background:var(--bg);min-width:0}#budgets .b2-card-top{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}"+
 "#budgets .b2-cat{display:flex;align-items:center;gap:9px;min-width:0}#budgets .b2-icon{width:36px;height:36px;flex:0 0 36px;display:grid;place-items:center;border-radius:12px;background:var(--soft-purple);color:var(--purple);font-size:16px}#budgets .b2-cat b{display:block;font-size:12px;overflow-wrap:anywhere}#budgets .b2-cat small{display:block;color:var(--muted);font-size:10px;margin-top:3px}"+
 "#budgets .b2-card-actions{display:flex;gap:5px}#budgets .b2-card-actions button{padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--panel);color:var(--muted);font-size:10px;font-weight:750}#budgets .b2-numbers{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin:14px 0 8px}#budgets .b2-numbers strong{font-size:14px;overflow-wrap:anywhere}#budgets .b2-numbers span{font-size:10px;color:var(--muted);white-space:nowrap}"+
 "#budgets .b2-bar{height:8px;border-radius:99px;background:var(--soft-purple);overflow:hidden}#budgets .b2-bar span{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#e84b9d,#7946c9)}#budgets .b2-bar span.warn{background:linear-gradient(90deg,#d89a36,#cb6d30)}#budgets .b2-bar span.over{background:linear-gradient(90deg,#e65b79,#a82d68)}"+
 "#budgets .b2-card-foot{display:flex;justify-content:space-between;gap:8px;margin-top:9px;font-size:10px;color:var(--muted)}#budgets .b2-status{font-weight:800;color:#23845b}#budgets .b2-status.warn{color:#b77922}#budgets .b2-status.over{color:#c13e64}"+
 "#budgets .b2-alert{display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--line)}#budgets .b2-alert:first-child{border-top:0}#budgets .b2-alert-icon{width:29px;height:29px;display:grid;place-items:center;border-radius:10px;background:var(--soft-pink);color:#c34b98;font-weight:900}#budgets .b2-alert b{display:block;font-size:11px}#budgets .b2-alert small{display:block;color:var(--muted);font-size:10px;margin-top:3px}"+
 "#budgets .b2-empty{padding:20px 12px;text-align:center;color:var(--muted);font-size:12px;border:1px dashed var(--line);border-radius:13px}#budgets .b2-history-row{display:flex;justify-content:space-between;gap:10px;padding:11px 0;border-bottom:1px solid var(--line);font-size:11px}#budgets .b2-history-row:last-child{border-bottom:0}#budgets .b2-history-row b{display:block}#budgets .b2-history-row small{display:block;color:var(--muted);margin-top:3px}#budgets .b2-history-row strong{white-space:nowrap;text-align:right}"+
 "#budgets .b2-comparison{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}#budgets .b2-compare{padding:11px;border-radius:12px;background:var(--bg);min-width:0}#budgets .b2-compare small{display:block;color:var(--muted);font-size:10px}#budgets .b2-compare b{display:block;font-size:13px;margin-top:6px;overflow-wrap:anywhere}#budgets .b2-note{font-size:10px;color:var(--muted);line-height:1.5;margin:10px 0 0}"+"#budgets .b2-analytics{display:grid;gap:12px}#budgets .b2-analytic-row{display:grid;grid-template-columns:minmax(86px,1fr) minmax(90px,2fr) auto;align-items:center;gap:10px;font-size:11px}#budgets .b2-analytic-row b{font-size:11px;overflow-wrap:anywhere}#budgets .b2-analytic-track{height:9px;border-radius:99px;background:var(--soft-purple);overflow:hidden}#budgets .b2-analytic-track span{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#e84b9d,#7946c9)}#budgets .b2-analytic-row small{color:var(--muted);font-size:10px;white-space:nowrap}#budgets .b2-analytics-total{display:flex;justify-content:space-between;align-items:center;padding:11px 12px;border-radius:12px;background:var(--soft-purple);font-size:11px}"+
 "@media(max-width:650px){#budgets .b2-head{flex-direction:column}#budgets .b2-period{width:100%;max-width:none}#budgets .b2-list{grid-template-columns:1fr}#budgets .b2-form{grid-template-columns:1fr}#budgets .b2-field.full{grid-column:auto}#budgets .b2-panel{padding:14px}#budgets .b2-hero{padding:19px}#budgets .b2-stats{gap:8px}#budgets .b2-stat{padding:13px 11px}#budgets .b2-comparison{grid-template-columns:1fr}}"+
 "@media(prefers-reduced-motion:reduce){#budgets .b2-track span{transition:none}}";
 style.textContent +=
 "#budgets .b2-head{display:block;padding:18px 20px;margin:0 0 18px;border-radius:20px;background:#24182f;color:#fff;box-shadow:0 12px 28px #24182f18}"+
 "#budgets .b2-head .b2-kicker{color:#c8a8ee}#budgets .b2-head h2{color:#fff;font-size:28px}#budgets .b2-head p{color:#d2c5dc}"+
 "#budgets .b2-head .b2-field{display:none}"+
 "#budgets .b2-topnav{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin:14px 0 0;padding-top:13px;border-top:1px solid #ffffff24}"+
 "#budgets .b2-topnav a{color:#e8def0;text-decoration:none;padding:8px 11px;border-radius:10px;font-size:11px;font-weight:750}"+
 "#budgets .b2-topnav a:hover,#budgets .b2-topnav a.active{background:#fff;color:#4e2c70}"+
 "#budgets .b2-head-actions{display:flex;justify-content:flex-end;margin-top:12px}"+
 "#budgets .b2-head-actions a{display:inline-flex;align-items:center;gap:7px;padding:10px 14px;border-radius:11px;background:#fff;color:#4d2b70;text-decoration:none;font-size:11px;font-weight:850}"+
 "#budgets .b2-hero{background:linear-gradient(125deg,#24182f,#4b2b69 58%,#7650a5);box-shadow:0 14px 30px #24182f22}"+
 "#budgets .b2-btn{background:linear-gradient(110deg,#7040a8,#4b2a70)}"+
 "#budgets .b2-card{background:var(--panel);padding:18px;border-radius:18px;box-shadow:var(--shadow)}"+
 "#budgets .b2-list{grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}"+
 "#budgets .b2-icon{background:#eee6f7;color:#573779}"+
 "#budgets .b2-bar span,#budgets .b2-analytic-track span{background:linear-gradient(90deg,#7650a5,#4b2b69)}"+
 "#budgets .b2-stat:nth-child(1) strong,#budgets .b2-stat:nth-child(2) strong{color:#563779}"+
 "#budgets .b2-panel{border-radius:19px}#budgets .b2-panel-head h3{color:var(--ink)}"+
 "#budgets .b2-form-page-note{padding:12px 14px;background:#f1ebf7;border-radius:12px;color:#5b4770;font-size:11px;margin-top:12px}"+
 "@media(max-width:650px){#budgets .b2-list{grid-template-columns:1fr}#budgets .b2-head{padding:16px}#budgets .b2-topnav{gap:3px}#budgets .b2-topnav a{padding:8px 9px;font-size:10px}}";
 document.head.appendChild(style);page.classList.add("mf-budget-v2");
 page.innerHTML=[
 '<header class="b2-head" id="b2Head"><div><span class="b2-kicker">MY FINANCE / FINANCIAL PLANNING</span><h2>My Budget</h2><p>Plan your spending. Stay in control.</p></div><nav class="b2-topnav" aria-label="Budget sections"><a class="active" href="#b2Overview">Overview</a><a href="#b2Categories">Categories</a><a href="#b2AnalyticsPanel">Analytics</a><a href="#b2HistoryPanel">History</a><a href="#b2RecurringPanel">Recurring</a></nav><div class="b2-head-actions"><a href="./budget-add.html">＋ Add New Budget</a></div></header>',
 '<section class="b2-hero" id="b2Overview" aria-label="Budget overview"><div class="b2-top"><span>TOTAL BUDGET</span><span id="b2PeriodLabel">Monthly budget</span></div><strong class="b2-total" id="b2Total">TZS 0</strong><div class="b2-caption">Spent <b id="b2HeroSpent">TZS 0</b> · Remaining <b id="b2HeroRemaining">TZS 0</b></div><div class="b2-progress-label"><span>Budget used</span><b id="b2Percent">0%</b></div><div class="b2-track"><span id="b2Progress" style="width:0%"></span></div><div class="b2-foot"><span id="b2DateRange"></span><span id="b2RemainingHint">Available budget</span></div></section>',
 '<section class="b2-stats"><article class="b2-stat"><span>Total spent</span><strong id="b2Spent">TZS 0</strong><small>Recorded expenses in this period</small></article><article class="b2-stat"><span>Remaining budget</span><strong id="b2Remaining">TZS 0</strong><small>Budget limit minus recorded expenses</small></article></section>',
 '<section class="b2-panel" id="b2FormPanel"><div class="b2-panel-head"><div><h3 id="b2FormTitle">Create a budget</h3><p>Set a category limit for the selected period.</p></div><button class="b2-btn secondary" type="button" id="b2New">New budget</button></div><form id="b2Form"><div class="b2-form"><div class="b2-field"><label for="b2Category">Category</label><input id="b2Category" list="b2CategoryOptions" maxlength="40" required placeholder="e.g. Food"><datalist id="b2CategoryOptions"></datalist></div><div class="b2-field"><label for="b2FormPeriod">Period</label><select id="b2FormPeriod">'+periods.map(p=>'<option value="'+p+'">'+labels[p]+'</option>').join("")+'</select></div><div class="b2-field"><label for="b2Limit">Budget amount (TZS)</label><input id="b2Limit" type="number" min="1" step="1" required inputmode="numeric" placeholder="e.g. 150000"></div><div class="b2-field"><label for="b2StartDate">Start date</label><input id="b2StartDate" type="date" required></div><div class="b2-field full"><label class="b2-check"><input id="b2Carry" type="checkbox"> Enable Carry Forward for unused budget</label></div></div><div class="b2-actions"><button class="b2-btn" type="submit" id="b2Save">Save budget</button><button class="b2-btn secondary" type="button" id="b2Cancel" hidden>Cancel edit</button></div><p class="b2-note">Budget records are planning limits only. Saving a budget does not move money or make a payment.</p></form></section>',
 '<section class="b2-panel" id="b2Categories"><div class="b2-panel-head"><div><h3>Budget categories</h3><p>See actual recorded spending against each limit.</p></div><span class="b2-kicker" id="b2CategoryCount">0 categories</span></div><div class="b2-list" id="b2List"></div></section>',
 '<section class="b2-panel"><div class="b2-panel-head"><div><h3>Budget alerts</h3><p>Early warnings when a category approaches its limit.</p></div></div><div id="b2Alerts" aria-live="polite"></div></section>',
 '<section class="b2-panel" id="b2AnalyticsPanel"><div class="b2-panel-head"><div><h3>Budget analytics</h3><p>See which budget categories account for the most spending.</p></div><span class="b2-kicker">Spending insights</span></div><div class="b2-analytics" id="b2Analytics"></div></section>','<section class="b2-panel"><div class="b2-panel-head"><div><h3>Period comparison</h3><p>Compare actual spending with the previous matching period.</p></div></div><div class="b2-comparison" id="b2Comparison"></div></section>',
 '<section class="b2-panel" id="b2HistoryPanel"><div class="b2-panel-head"><div><h3>Budget history</h3><p>Your saved budget limits across all periods.</p></div><span class="b2-kicker">Saved records</span></div><div id="b2History"></div></section>',
 '<section class="b2-panel" id="b2RecurringPanel"><div class="b2-panel-head"><div><h3>Recurring budgets</h3><p>Automatically prepare the next period as a planning record.</p></div></div><form id="b2RecurringForm"><div class="b2-form"><div class="b2-field"><label for="b2RecurringCategory">Category</label><input id="b2RecurringCategory" list="b2CategoryOptions" maxlength="40" required></div><div class="b2-field"><label for="b2RecurringPeriod">Period</label><select id="b2RecurringPeriod">'+periods.map(p=>'<option value="'+p+'">'+labels[p]+'</option>').join("")+'</select></div><div class="b2-field"><label for="b2RecurringAmount">Budget amount (TZS)</label><input id="b2RecurringAmount" type="number" min="1" step="1" required></div><div class="b2-field"><label for="b2RecurringStart">Start date</label><input id="b2RecurringStart" type="date" required></div><div class="b2-field full"><label class="b2-check"><input id="b2RecurringCarry" type="checkbox"> Enable Carry Forward</label></div></div><div class="b2-actions"><button class="b2-btn" type="submit">Save recurring budget</button></div></form><div id="b2RecurringList"></div></section>',
 '<div hidden aria-hidden="true"><span id="budgetRemainingCopy"></span><span id="budgetHeroSpent"></span><span id="budgetHeroPercent"></span><span id="budgetPeriodLabel"></span><span id="budgetRemainingHint"></span><span id="budgetCurrentMonth"></span><div id="budgetHeroProgress"></div><div id="budgetAlerts"></div></div>'
 ].join("");
 const addView=new URLSearchParams(window.location.search).get("view")==="add"||/budget-add\.html$/.test(window.location.pathname);
 const formPanel=$("b2FormPanel");
 if(addView){
  page.querySelectorAll(":scope > section").forEach(section=>{if(section!==formPanel)section.hidden=true;});
  formPanel.hidden=false;
  $("b2Head").innerHTML='<div><span class="b2-kicker">MY FINANCE / BUDGET</span><h2>Add New Budget</h2><p>Create a spending limit for a category and period.</p></div><div class="b2-head-actions"><a href="./budget.html">← Back to Budget</a></div>';
 }else{
  formPanel.hidden=true;
 }
 const form=$("b2Form");let selected="monthly",editing=null;
 const getState=()=>api.state,budgets=()=>Array.isArray(getState().budgets)?getState().budgets:(getState().budgets=[]),txs=()=>Array.isArray(getState().transactions)?getState().transactions:[];
 const key=b=>String(b.period||"monthly")+"|"+String(b.category||""),money=n=>(getState().currency||"TZS")+" "+Math.round(Number(n)||0).toLocaleString("en-US"),cap=b=>Math.max(0,Number(b.limit)||0)+Math.max(0,Number(b.carryForwardAmount)||0);
 const budgetStart=b=>String(b.startDate||b.createdAt||"").slice(0,10);
 const spent=b=>sumExpensesInRange(txs(),range(b.period||"monthly"),b.category,budgetStart(b));
 const pct=(a,b)=>b>0?Math.round(a/b*100):0;
 const categoryNames=()=>{const set=new Set(defaults);txs().filter(t=>t.type==="expense"&&t.category).forEach(t=>set.add(String(t.category)));(getState().categories||[]).filter(c=>!c.archived&&(!c.type||c.type==="expense"||c.type==="both")).forEach(c=>set.add(String(c.name)));budgets().forEach(b=>b.category&&set.add(String(b.category)));return [...set].sort((a,b)=>a.localeCompare(b));};
 function reset(){editing=null;form.reset();$("b2FormTitle").textContent="Create a budget";$("b2Save").textContent="Save budget";$("b2Cancel").hidden=true;$("b2StartDate").value=dayKey(new Date());$("b2FormPeriod").value=selected;}
 function previousSpent(p,rows){return sumExpensesForCategories(txs(),previousRange(p),(rows||[]).map(b=>b.category));}
 function applyRecurring(){
  const state=getState(),items=Array.isArray(state.budgetRecurring)?state.budgetRecurring:(state.budgetRecurring=[]),today=dayKey(new Date());let changed=false;
  items.forEach(item=>{
   if(item.active===false||today<String(item.start||""))return;
   const p=item.period||"monthly",current=range(p),periodKey=current.start;
   if(item.lastAppliedKey===periodKey)return;
   const existing=budgets().find(b=>(b.period||"monthly")===p&&b.category===item.category);
   if(existing&&existing.recurringId!==item.id)return;
   if(existing){
    if(existing.lastAppliedKey&&existing.lastAppliedKey!==periodKey){
     const prev=range(p,new Date(periodKey+"T00:00:00"));
     const priorAnchor=new Date(prev.start+"T00:00:00");
     if(p==="daily")priorAnchor.setDate(priorAnchor.getDate()-1);else if(p==="weekly")priorAnchor.setDate(priorAnchor.getDate()-7);else if(p==="monthly")priorAnchor.setMonth(priorAnchor.getMonth()-1);else if(p==="quarterly")priorAnchor.setMonth(priorAnchor.getMonth()-3);else if(p==="half-yearly")priorAnchor.setMonth(priorAnchor.getMonth()-6);else priorAnchor.setFullYear(priorAnchor.getFullYear()-1);
     const previous=range(p,priorAnchor),history=Array.isArray(existing.periodHistory)?existing.periodHistory:(existing.periodHistory=[]);
     if(!history.some(x=>x.periodKey===previous.start))history.push({periodKey:previous.start,limit:Number(existing.limit)||0,spent:sumExpensesInRange(txs(),previous,existing.category,budgetStart(existing)),carryForwardAmount:Number(existing.carryForwardAmount)||0,savedAt:new Date().toISOString()});
    }
    existing.limit=Number(item.amount);existing.recurringId=item.id;existing.carryForwardEnabled=!!item.carryForward;existing.lastAppliedKey=periodKey;
   }else budgets().push({category:item.category,period:p,limit:Number(item.amount),recurringId:item.id,carryForwardEnabled:!!item.carryForward,lastAppliedKey:periodKey,createdAt:new Date().toISOString()});
   item.lastAppliedKey=periodKey;changed=true;
  });
  if(changed)api.save();
 }
 function snapshotPeriodHistory(){
  let changed=false;
  budgets().forEach(b=>{
   const p=b.period||"monthly",currentKey=range(p).start,applied=String(b.lastAppliedKey||"");
   if(!applied){b.lastAppliedKey=currentKey;changed=true;return;}
   if(applied===currentKey)return;
   const priorRange=range(p,new Date(applied+"T12:00:00"));
   const history=Array.isArray(b.periodHistory)?b.periodHistory:(b.periodHistory=[]);
   if(!history.some(x=>x.periodKey===priorRange.start)){
    history.push({periodKey:priorRange.start,limit:Number(b.limit)||0,spent:sumExpensesInRange(txs(),priorRange,b.category,budgetStart(b)),carryForwardAmount:Number(b.carryForwardAmount)||0,savedAt:new Date().toISOString()});
    changed=true;
   }
   b.lastAppliedKey=currentKey;changed=true;
  });
  if(changed)api.save();
 }
 function applyCarryForward(){
  let changed=false;
  budgets().forEach(b=>{
   if(!b.carryForwardEnabled)return;
   const p=b.period||"monthly",current=range(p),currentKey=current.start;
   if(b.carryForwardAppliedKey===currentKey)return;
   const previousAnchor=new Date(current.start+"T00:00:00");
   if(p==="daily")previousAnchor.setDate(previousAnchor.getDate()-1);
   else if(p==="weekly")previousAnchor.setDate(previousAnchor.getDate()-7);
   else if(p==="monthly")previousAnchor.setMonth(previousAnchor.getMonth()-1);
   else if(p==="quarterly")previousAnchor.setMonth(previousAnchor.getMonth()-3);
   else if(p==="half-yearly")previousAnchor.setMonth(previousAnchor.getMonth()-6);
   else previousAnchor.setFullYear(previousAnchor.getFullYear()-1);
   const previous=range(p,previousAnchor),used=sumExpensesInRange(txs(),previous,b.category,budgetStart(b));
   const history=Array.isArray(b.periodHistory)?b.periodHistory:[],snapshot=history.find(x=>x.periodKey===previous.start);
   const baseline=window.MyFinanceFinanceCore?.carryForwardBaseline(snapshot?.limit,b.createdAt,previous.start,previous.end,b.limit)??null;
   const carried=window.MyFinanceFinanceCore?.carryForward(baseline,used)??null;
   if(carried===null){if(!b.carryForwardNeedsBaseline||Number(b.carryForwardAmount)!==0){b.carryForwardAmount=0;b.carryForwardNeedsBaseline=true;changed=true;}return;}
   b.carryForwardAmount=carried;b.carryForwardNeedsBaseline=false;b.carryForwardSourceLimit=baseline;b.carryForwardSourcePeriod=previous.start;b.carryForwardAppliedKey=currentKey;changed=true;
  });
  if(changed)api.save();
 }
 function render(){
  if(!$("b2List"))return;const r=range(selected),rows=budgets().filter(b=>(b.period||"monthly")===selected),total=rows.reduce((n,b)=>n+cap(b),0),used=rows.reduce((n,b)=>n+spent(b),0),left=total-used,p=pct(used,total);
  $("b2Period").value=selected;if(!addView||!editing)$("b2FormPeriod").value=selected;$("b2PeriodLabel").textContent=labels[selected]+" budget";$("b2DateRange").textContent=r.start+" – "+r.end;
  $("b2Total").textContent=money(total);$("b2HeroSpent").textContent=money(used);$("b2HeroRemaining").textContent=(left<0?"−":"")+money(Math.abs(left));$("b2Spent").textContent=money(used);$("b2Remaining").textContent=(left<0?"−":"")+money(Math.abs(left));$("b2Percent").textContent=p+"%";$("b2Progress").style.width=Math.min(100,p)+"%";$("b2RemainingHint").textContent=left<0?"Over budget by "+money(-left):"Available budget";$("b2CategoryCount").textContent=rows.length+" "+(rows.length===1?"category":"categories");
  $("b2CategoryOptions").innerHTML=categoryNames().map(n=>'<option value="'+esc(n)+'"></option>').join("");
  $("b2List").innerHTML=rows.length?rows.map(b=>{const s=spent(b),limit=cap(b),remain=limit-s,ratio=pct(s,limit),cls=ratio>=100?"over":ratio>=90?"warn":"",status=ratio>=100?"Limit reached":ratio>=90?"High usage":ratio>=70?"Watch spending":"On track";return '<article class="b2-card"><div class="b2-card-top"><div class="b2-cat"><span class="b2-icon">▤</span><span><b>'+esc(b.category)+'</b><small>'+labels[b.period||"monthly"]+' budget</small></span></div><div class="b2-card-actions"><button type="button" data-b2-edit="'+esc(key(b))+'">Edit</button><button type="button" data-b2-delete="'+esc(key(b))+'">Delete</button></div></div><div class="b2-numbers"><strong>'+money(s)+' <span>of '+money(limit)+'</span></strong><span>'+ratio+'%</span></div><div class="b2-bar"><span class="'+cls+'" style="width:'+Math.min(100,ratio)+'%"></span></div><div class="b2-card-foot"><span class="b2-status '+cls+'">'+(remain<0?"Over by "+money(-remain):money(remain)+" remaining")+'</span><span>'+status+'</span></div>'+(b.carryForwardNeedsBaseline?'<p class="b2-note">Carry Forward paused: previous-period baseline is unavailable.</p>':"")+'</article>';}).join(""):'<div class="b2-empty">No budgets for this period yet. Create your first category budget above.</div>';
  const alerts=rows.map(b=>({b,p:pct(spent(b),cap(b))})).filter(x=>x.p>=70).sort((a,b)=>b.p-a.p);
  $("b2Alerts").innerHTML=alerts.length?alerts.map(x=>'<div class="b2-alert"><span class="b2-alert-icon">!</span><span><b>'+esc(x.b.category)+' · '+x.p+'% used</b><small>'+(x.p>=100?"Recorded spending has reached or exceeded this category limit.":x.p>=90?"High alert: this category is close to its limit.":"Early warning: 70% or more of this budget has been used.")+'</small></span></div>').join(""):'<div class="b2-empty">No budget alerts. Categories are below the 70% warning threshold.</div>';
  const analytics=[...rows].map(b=>({category:b.category,spent:spent(b),limit:cap(b)})).sort((a,b)=>b.spent-a.spent);const maxSpend=Math.max(1,...analytics.map(x=>x.spent));$("b2Analytics").innerHTML=analytics.length?analytics.map(x=>'<div class="b2-analytic-row"><b>'+esc(x.category)+'</b><div class="b2-analytic-track"><span style="width:'+Math.min(100,Math.round(x.spent/maxSpend*100))+'%"></span></div><small>'+money(x.spent)+'</small></div>').join("")+'<div class="b2-analytics-total"><span>Total category spending</span><b>'+money(used)+'</b></div>':'<div class="b2-empty">Add category budgets to see your spending analytics.</div>';
  const prev=previousSpent(selected,rows),diff=used-prev,change=prev?Math.round(diff/prev*100):null;
  $("b2Comparison").innerHTML=[["Current period",money(used)],["Previous period · budgeted categories",money(prev)],["Change",(diff>0?"+":diff<0?"−":"")+money(Math.abs(diff))+(change===null?"":" · "+(change>0?"+":"")+change+"%")]].map(x=>'<div class="b2-compare"><small>'+x[0]+'</small><b>'+x[1]+'</b></div>').join("");
  const history=[...budgets()].flatMap(b=>{const past=(Array.isArray(b.periodHistory)?b.periodHistory:[]).map(h=>({category:b.category,period:b.period||"monthly",periodKey:h.periodKey,limit:Number(h.limit)||0,spent:Number(h.spent)||0,carryForwardAmount:Number(h.carryForwardAmount)||0,history:true}));return [...past,{category:b.category,period:b.period||"monthly",periodKey:range(b.period||"monthly").start,limit:Number(b.limit)||0,spent:spent(b),carryForwardAmount:Number(b.carryForwardAmount)||0,history:false}];}).sort((a,b)=>String(b.periodKey||"").localeCompare(String(a.periodKey||"")));
  const recurringRows=Array.isArray(getState().budgetRecurring)?getState().budgetRecurring:[];
  $("b2RecurringList").innerHTML=recurringRows.length?recurringRows.map((x,i)=>'<div class="b2-history-row"><span><b>'+esc(x.category)+'</b><small>'+labels[x.period||"monthly"]+' · '+money(x.amount)+' · '+(x.carryForward?"Carry Forward on":"Carry Forward off")+'</small></span><button type="button" data-b2-recurring-delete="'+i+'">Remove</button></div>').join(""):'<p class="b2-note">No recurring budgets set.</p>';
  $("b2History").innerHTML=history.length?history.map(b=>'<div class="b2-history-row"><span><b>'+esc(b.category)+' · '+(b.history?"Past period":"Current period")+'</b><small>'+labels[b.period||"monthly"]+' · '+esc(b.periodKey||"Period not recorded")+' · Spent '+money(b.spent)+'</small></span><strong>'+money(Number(b.limit)+Number(b.carryForwardAmount||0))+'</strong></div>').join(""):'<div class="b2-empty">Your saved budget records will appear here.</div>';
 }
 $("b2Period").addEventListener("change",e=>{selected=e.target.value;reset();render();});$("b2FormPeriod").addEventListener("change",e=>{selected=e.target.value;$("b2Period").value=selected;render();});$("b2New").addEventListener("click",()=>{reset();$("b2Category").focus();});$("b2Cancel").addEventListener("click",reset);
 form.addEventListener("submit",e=>{e.preventDefault();const category=$("b2Category").value.trim(),period=$("b2FormPeriod").value,limit=Number($("b2Limit").value),startDate=$("b2StartDate").value;if(!category||!periods.includes(period)||!Number.isSafeInteger(limit)||limit<=0||!startDate){alert("Enter a valid category, period, amount and start date.");return;}const list=budgets(),k=period+"|"+category,existing=list.find(b=>key(b)===k);if(existing&&editing!==k&&!confirm("A budget already exists for this category and period. Update its limit?"))return;if(editing&&editing!==k){alert("To preserve record identity and sync history, keep the category and period unchanged while editing. Create a new budget for a different category or period.");return;}const now=new Date().toISOString(),periodKey=range(period).start,record=Object.assign({},existing||{},{category,period,limit,startDate,carryForwardEnabled:$("b2Carry").checked,lastAppliedKey:existing?.lastAppliedKey||periodKey,updatedAt:now});if(existing)Object.assign(existing,record);else{record.createdAt=now;list.push(record);}selected=period;reset();api.save();if(addView){window.location.href="./budget.html";return;}render();});
 $("b2RecurringForm").addEventListener("submit",e=>{e.preventDefault();const category=$("b2RecurringCategory").value.trim(),period=$("b2RecurringPeriod").value,amount=Number($("b2RecurringAmount").value),start=$("b2RecurringStart").value;if(!category||!periods.includes(period)||!Number.isSafeInteger(amount)||amount<=0||!start){alert("Enter a valid recurring budget.");return;}const rows=getState().budgetRecurring||(getState().budgetRecurring=[]);if(rows.some(x=>x.active!==false&&x.category===category&&(x.period||"monthly")===period)){alert("A recurring budget already exists for this category and period.");return;}rows.push({id:"budget-rec-"+Date.now(),category,period,amount,start,carryForward:$("b2RecurringCarry").checked,active:true,lastAppliedKey:""});e.target.reset();$("b2RecurringStart").value=dayKey(new Date());api.save();render();});
 $("b2RecurringList").addEventListener("click",e=>{const b=e.target.closest("[data-b2-recurring-delete]");if(!b)return;const rows=getState().budgetRecurring||[],i=Number(b.dataset.b2RecurringDelete);if(!rows[i]||!confirm("Stop this recurring budget? Existing budget records will remain."))return;rows.splice(i,1);api.save();render();});
 $("b2List").addEventListener("click",e=>{const edit=e.target.closest("[data-b2-edit]"),del=e.target.closest("[data-b2-delete]");if(edit){window.location.href="./budget-add.html?edit="+encodeURIComponent(edit.dataset.b2Edit);return;}if(del){const k=del.dataset.b2Delete,b=budgets().find(x=>key(x)===k);if(!b||!confirm("Delete the "+(b.period||"monthly")+" budget for "+b.category+"? This removes only the budget limit, not expense transactions."))return;window.mfMarkDeleted?.("budgets",k);const i=budgets().findIndex(x=>key(x)===k);if(i>=0)budgets().splice(i,1);if(editing===k)reset();api.save();render();}});
 const editKey=new URLSearchParams(window.location.search).get("edit");
 if(addView&&editKey){const b=budgets().find(x=>key(x)===editKey);if(b){editing=key(b);$("b2Category").value=b.category;$("b2FormPeriod").value=b.period||"monthly";$("b2Limit").value=Number(b.limit)||"";$("b2StartDate").value=b.startDate||(b.createdAt||"").slice(0,10)||dayKey(new Date());$("b2Carry").checked=!!b.carryForwardEnabled;$("b2FormTitle").textContent="Edit "+b.category+" budget";$("b2Save").textContent="Update budget";$("b2Cancel").hidden=false;}}
 const refresh=()=>{snapshotPeriodHistory();applyRecurring();applyCarryForward();render();};window.addEventListener("myfinance:data-changed",refresh);window.addEventListener("myfinance:cloud-loaded",refresh);window.addEventListener("pageshow",refresh);$("b2RecurringStart").value=dayKey(new Date());if(!addView||!editKey)reset();refresh();window.MyFinanceBudgetV2={getRange:range,render:render,applyCarryForward:applyCarryForward,applyRecurring:applyRecurring};
}
if(typeof module==="object"&&module.exports)module.exports={getRange:range,getPreviousRange:previousRange,sumExpensesInRange:sumExpensesInRange,sumExpensesForCategories:sumExpensesForCategories};
if(typeof document!=="undefined"){if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot,{once:true});else boot();}
})();