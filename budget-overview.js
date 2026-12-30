(function(){
"use strict";
const root=document.getElementById("budgets");
if(!root||root.dataset.budgetOverviewBound==="true")return;
root.dataset.budgetOverviewBound="true";
const $=id=>root.querySelector("#"+id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const state=()=>window.mfQuickActionsApi?.state||{};
const api=()=>window.mfQuickActionsApi;
const validDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||""));
const day=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const parse=v=>new Date(String(v)+"T12:00:00");
const addDays=(d,n)=>{const x=parse(d);x.setDate(x.getDate()+n);return day(x)};
const fmt=n=>new Intl.NumberFormat("en-TZ",{maximumFractionDigits:0}).format(Number(n)||0);
const money=n=>(state().currency||"TZS")+" "+fmt(n);
const expenses=()=> (Array.isArray(state().transactions)?state().transactions:[]).filter(t=>t&&t.type==="expense"&&validDate(t.date)&&Number(t.amount)>0);
const budgets=()=>Array.isArray(state().budgets)?state().budgets:[];
const logs=()=>Array.isArray(state().budgetChangeLog)?state().budgetChangeLog:[];
const goals=()=>Array.isArray(state().budgetGoals)?state().budgetGoals:[];
function periodRange(period,anchor){
 const d=anchor?parse(anchor):new Date(),y=d.getFullYear(),m=d.getMonth(),dayNo=d.getDate();let a,b;
 if(period==="daily")a=b=new Date(y,m,dayNo);
 else if(period==="weekly"){a=new Date(y,m,dayNo-((d.getDay()+6)%7));b=new Date(a);b.setDate(a.getDate()+6)}
 else if(period==="yearly"){a=new Date(y,0,1);b=new Date(y,11,31)}
 else if(period==="quarterly"){const q=Math.floor(m/3)*3;a=new Date(y,q,1);b=new Date(y,q+3,0)}
 else if(period==="half-yearly"){const h=m<6?0:6;a=new Date(y,h,1);b=new Date(y,h+6,0)}
 else {a=new Date(y,m,1);b=new Date(y,m+1,0)}
 return {start:day(a),end:day(b)};
}
function bounds(b){
 const base=periodRange(b.period||"monthly");
 const start=validDate(b.startDate)&&b.startDate>base.start?b.startDate:base.start;
 const end=validDate(b.extensionEndDate)?b.extensionEndDate:base.end;
 return {start,end};
}
function allocation(b){return Math.max(0,Number(b.limit)||0)+Math.max(0,Number(b.carryForwardAmount)||0)}
function spendForBudget(b,tx){
 const r=bounds(b),from=validDate(b.startDate)&&b.startDate>r.start?b.startDate:r.start;
 return tx.filter(t=>String(t.category||"")===String(b.category||"")&&t.date>=from&&t.date<=r.end).reduce((n,t)=>n+Number(t.amount||0),0);
}
function groupBy(rows,keyOf){const out=new Map();rows.forEach(x=>{const k=keyOf(x);out.set(k,(out.get(k)||0)+Number(x.amount||0))});return [...out.entries()].map(([label,value])=>({label,value})).sort((a,b)=>b.value-a.value)}
function monthKey(d){return String(d).slice(0,7)}
function monthName(k){const [y,m]=k.split("-").map(Number);return new Date(y,m-1,1).toLocaleDateString("en",{month:"short",year:"2-digit"})}
function periodSelection(){
 const s=state().budgetOverviewSettings||{};
 return s.period||"all-time";
}
function selectedRange(){
 const p=periodSelection(),tx=expenses(),today=day(new Date());
 if(p==="all-time"){const dates=tx.map(x=>x.date).concat(budgets().map(x=>String(x.startDate||"").slice(0,10)).filter(validDate));return {start:dates.length?dates.sort()[0]:today,end:today};}
 if(p==="custom"){const s=state().budgetOverviewSettings||{};return {start:validDate(s.customStart)?s.customStart:today,end:validDate(s.customEnd)?s.customEnd:today};}
 return periodRange(p);
}
function section(title,description,body,key,open){
 return '<details class="bov-section" data-overview-section="'+esc(key)+'" '+(open?"open":"")+' draggable="true"><summary><span><b>'+esc(title)+'</b><small>'+esc(description)+'</small></span><span class="bov-chevron" aria-hidden="true">⌄</span></summary><div class="bov-section-body">'+body+'</div></details>';
}
function metric(label,value,note,icon){
 return '<article class="bov-metric"><span class="bov-metric-icon" aria-hidden="true">'+icon+'</span><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong><span class="bov-note">'+esc(note)+'</span></article>';
}
function barRows(rows,max){
 if(!rows.length)return '<p class="bov-empty">Hakuna rekodi za kutosha kuonyesha takwimu bado.</p>';
 const ceiling=Math.max(1,max||Math.max(...rows.map(x=>x.value),1));
 return '<div class="bov-bars">'+rows.map(x=>'<div class="bov-bar-row"><span>'+esc(x.label)+'</span><div class="bov-track"><i style="width:'+Math.max(0,Math.min(100,x.value/ceiling*100))+'%"></i></div><b>'+esc(money(x.value))+'</b></div>').join("")+'</div>';
}
function insight(title,body,tag){
 return '<article class="bov-insight"><small>'+esc(tag||"DATA INSIGHT")+'</small><b>'+esc(title)+'</b><p>'+esc(body)+'</p></article>';
}
function csvDownload(rows,name){
 const csv=rows.map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\r\n");
 const blob=new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"});
 const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);
}
const reportTypes=["Overall Budget Report","Individual Budget Report","Monthly Budget Report","Yearly Budget Report","All-Time Budget Report","Category Spending Report","Budget vs Actual Report","Overspending Report","Savings Report","Budget Performance Report","AI Insights Report","Budget History Report","Custom Date Range Report"];
const alertTypes=["50% Budget Used Alert","75% Budget Used Alert","90% Budget Used Alert","100% Budget Used Alert","Budget Exceeded Alert","Unusual Spending Alert","Daily Spending Summary","Weekly Budget Summary","Monthly Budget Summary","Budget Expiry Reminder","Budget Completed Notification","AI Insight Notifications","Saving Opportunity Notifications"];
function currentData(){
 const tx=expenses(),allBudgets=budgets(),r=selectedRange(),filtered=tx.filter(t=>t.date>=r.start&&t.date<=r.end);
 const totalSpent=filtered.reduce((n,t)=>n+Number(t.amount||0),0);
 const periodHistory=allBudgets.flatMap(b=>(Array.isArray(b.periodHistory)?b.periodHistory:[]).map(h=>({key:String(b.category||"")+"|"+String(b.period||"")+"|"+String(h.periodKey||""),amount:Math.max(0,Number(h.limit)||0)+Math.max(0,Number(h.carryForwardAmount)||0)})));
 const histSeen=new Set(),historyTotal=periodHistory.reduce((n,h)=>{const k=h.key;if(k&&histSeen.has(k))return n;if(k)histSeen.add(k);return n+h.amount},0);
 const totalBudget=periodSelection()==="all-time"?allBudgets.reduce((n,b)=>n+allocation(b),0)+historyTotal:allBudgets.filter(b=>{const x=bounds(b);return x.start<=r.end&&x.end>=r.start}).reduce((n,b)=>n+allocation(b),0);
 const today=day(new Date()),current=allBudgets.filter(b=>{const x=bounds(b);return x.start<=today&&x.end>=today&&!b.archived});
 const completed=allBudgets.reduce((n,b)=>n+(b.completedAt||b.status==="completed"?1:0)+(Array.isArray(b.periodHistory)?b.periodHistory.length:0),0);
 const overdue=allBudgets.filter(b=>b.isOverdue||b.status==="overdue");
 const created=logs().filter(x=>/creat/i.test(String(x.action||""))).length||allBudgets.length;
 const monthCount=new Set(filtered.map(t=>monthKey(t.date))).size;
 const average=monthCount?totalSpent/monthCount:0;
 const categorySpend=groupBy(filtered,t=>String(t.category||"Uncategorized"));
 const currentRows=current.map(b=>({budget:b,limit:allocation(b),spent:spendForBudget(b,tx),range:bounds(b)}));
 const currentLimit=currentRows.reduce((n,x)=>n+x.limit,0),currentSpent=currentRows.reduce((n,x)=>n+x.spent,0);
 const utilization=totalBudget?Math.round(totalSpent/totalBudget*100):0;
 const over=currentRows.filter(x=>x.limit>0&&x.spent>x.limit);
 const near=currentRows.filter(x=>x.limit>0&&x.spent/x.limit>=.8&&x.spent<=x.limit);
 return {tx,allBudgets,r,filtered,totalSpent,totalBudget,remaining:totalBudget-totalSpent,current,completed,overdue,created,average,categorySpend,currentRows,currentLimit,currentSpent,utilization,over,near};
}
function render(){
 const host=$("b2OverviewDetails"),apiRef=api();
 if(!host||!apiRef?.state)return;
 const d=currentData(),s=state(),settings=s.budgetOverviewSettings||{},today=day(new Date());
 const months=groupBy(d.filtered,t=>monthKey(t.date)).sort((a,b)=>a.label.localeCompare(b.label));
 const monthly=months.slice(-12).map(x=>({label:monthName(x.label),value:x.value}));
 const years=groupBy(d.filtered,t=>String(t.date).slice(0,4)).sort((a,b)=>a.label.localeCompare(b.label));
 const cats=d.categorySpend.slice(0,7);
 const actualRows=d.currentRows.slice().sort((a,b)=>b.spent-a.spent).slice(0,7).map(x=>({label:x.budget.category+" · actual",value:x.spent}));
 const maxMonth=Math.max(1,...months.map(x=>x.value));
 const recentMonths=months.slice(-4),recentAvg=recentMonths.length?recentMonths.reduce((n,x)=>n+x.value,0)/recentMonths.length:0;
 const forecast=recentAvg;
 const top=d.categorySpend[0];
 const unusual=months.length>=4&&months[months.length-1].value>Math.max(1,months.slice(-4,-1).reduce((n,x)=>n+x.value,0)/3*1.5);
 const score=Math.max(0,Math.min(100,Math.round(100-(d.over.length*18)-(d.near.length*7)-(d.utilization>100?25:d.utilization>90?15:d.utilization>75?8:0))));
 const activeStatus=d.utilization>100?"Over budget":d.utilization>=85?"At risk":"On track";
 const scoreReason="Score ya uwazi: inaanzia 100; hupungua kwa bajeti zilizozidi, zilizo karibu na kikomo na matumizi ya jumla yanayovuka mgao.";
 const summary=
 metric("Total Budget",money(d.totalBudget),"Mgao wa sasa pamoja na historia ya vipindi","▤")+
 metric("Total Spent",money(d.totalSpent),d.filtered.length+" expense records","↗")+
 metric("Remaining Budget",(d.remaining<0?"−":"")+money(Math.abs(d.remaining)),"Mgao ukitoa matumizi yaliyorekodiwa","◷")+
 metric("Total Budgets Created",String(d.created),"Rekodi za bajeti zilizoundwa","＋")+
 metric("Active Budgets",String(d.current.length),"Bajeti zilizo ndani ya kipindi","●")+
 metric("Completed Budgets",String(d.completed),"Vipindi vilivyofikia mwisho au kukamilika","✓")+
 metric("Overdue Budgets",String(d.overdue.length),"Zilizoalamishwa kuwa overdue","!")+
 metric("Average Spending",money(d.average),"Wastani kwa mwezi wenye rekodi","∿");
 const trend=barRows(monthly,Math.max(1,...monthly.map(x=>x.value)));
 const byCategory=barRows(cats,Math.max(1,...cats.map(x=>x.value)));
 const monthlyCompare=barRows(months.slice(-6).map(x=>({label:monthName(x.label),value:x.value})),Math.max(1,...months.slice(-6).map(x=>x.value)));
 const yearlyCompare=barRows(years.slice(-6),Math.max(1,...years.slice(-6).map(x=>x.value)));
 const vsActual=d.currentRows.length?'<div class="bov-table-wrap"><table class="bov-table"><thead><tr><th>Category</th><th>Budget</th><th>Actual</th><th>Use</th></tr></thead><tbody>'+d.currentRows.slice(0,10).map(x=>'<tr><td>'+esc(x.budget.category)+'</td><td>'+esc(money(x.limit))+'</td><td>'+esc(money(x.spent))+'</td><td>'+esc(x.limit?Math.round(x.spent/x.limit*100):0)+'%</td></tr>').join("")+'</tbody></table></div>':'<p class="bov-empty">Hakuna bajeti hai za kulinganisha kwa sasa.</p>';
 const utilizationRows=d.currentRows.slice().sort((a,b)=>(b.limit?b.spent/b.limit:0)-(a.limit?a.spent/a.limit:0)).slice(0,8).map(x=>({label:x.budget.category,value:x.limit?Math.min(100,x.spent/x.limit*100):0}));
 const analytics='<div class="bov-analytics-grid">'+
 '<article><b>Spending Trend</b><small>Mwenendo wa matumizi kwa mwezi</small>'+trend+'</article>'+
 '<article><b>Spending by Category</b><small>Matumizi kwa kila kundi</small>'+byCategory+'</article>'+
 '<article><b>Budget vs Actual</b><small>Bajeti dhidi ya matumizi halisi</small>'+vsActual+'</article>'+
 '<article><b>Monthly Comparison</b><small>Miezi sita ya mwisho yenye rekodi</small>'+monthlyCompare+'</article>'+
 '<article><b>Yearly Comparison</b><small>Miaka yenye rekodi</small>'+yearlyCompare+'</article>'+
 '<article><b>Highest Spending Categories</b><small>Makundi yanayotumia zaidi</small>'+barRows(d.categorySpend.slice(0,5),Math.max(1,...d.categorySpend.slice(0,5).map(x=>x.value)))+'</article>'+
 '<article><b>Spending Forecast</b><small>Makadirio kwa wastani wa miezi minne ya karibuni</small><strong class="bov-large">'+esc(money(forecast))+'</strong><p class="bov-note">Makadirio ya mwezi kwa kasi ya hivi karibuni; si ahadi wala uhakika.</p></article>'+
 '<article><b>Budget Utilization</b><small>Asilimia ya mgao wa jumla uliotumika</small><strong class="bov-large">'+d.utilization+'%</strong><div class="bov-track bov-wide"><i style="width:'+Math.min(100,d.utilization)+'%"></i></div><p class="bov-note">Jumla ya matumizi ÷ mgao wa sasa na historia.</p></article></div>';
 const insights=
 insight("Spending Patterns",top?top.label+" ndiyo kundi lenye matumizi makubwa ("+money(top.value)+").":"Hakuna matumizi yaliyorekodiwa katika kipindi hiki.","PATTERN")+
 insight("Overspending Detection",d.over.length?d.over.length+" budget categories zimevuka kikomo.":"Hakuna bajeti hai iliyovuka kikomo.","CONTROL")+
 insight("Saving Opportunities",d.near.length?d.near.length+" categories ziko karibu na kikomo; kagua matumizi yasiyo ya lazima.":"Kagua makundi yenye salio kubwa ili kubaini nafasi za kuokoa.","SAVING")+
 insight("Budget Performance",activeStatus+" · "+d.utilization+"% ya mgao wa jumla umetumika.","PERFORMANCE")+
 insight("Unusual Spending",unusual?"Matumizi ya mwezi wa sasa yako juu ya wastani wa miezi mitatu iliyotangulia.":"Hakuna ongezeko lisilo la kawaida lililobainika kwa kanuni ya kulinganisha miezi.","ANOMALY")+
 insight("Future Spending Predictions","Kwa mwenendo wa miezi ya karibuni, wastani wa matumizi ya mwezi ni takriban "+money(forecast)+".","FORECAST")+
 insight("AI Recommendations",d.over.length?"Kagua kwanza makundi yaliyovuka kikomo na punguza matumizi mapya yasiyo ya lazima.":"Weka mipaka ya matumizi kwa makundi makubwa na pitia mwenendo kila wiki.","DATA-DRIVEN")+
 insight("Financial Health Score",score+"/100 · "+activeStatus+". "+scoreReason,"TRANSPARENT SCORE")+
 insight("Personalized Budget Tips",top?"Anza kupitia "+top.label+"; linganisha matumizi yake na kikomo ulichoweka.":"Rekodi matumizi kwa usahihi ili kupata ushauri unaotegemea data.","TIP");
 const alertRows=[];
 d.currentRows.forEach(x=>{if(!x.limit)return;const p=x.spent/x.limit*100;[50,75,90,100].forEach(n=>{if(p>=n)alertRows.push({name:n+"% Budget Used Alert",detail:x.budget.category+" · "+Math.round(p)+"% used"})});if(p>100)alertRows.push({name:"Budget Exceeded Alert",detail:x.budget.category+" · "+money(x.spent-x.limit)+" over limit"})});
 if(unusual)alertRows.push({name:"Unusual Spending Alert",detail:"Mwezi wa sasa umeongezeka zaidi ya 50% dhidi ya wastani wa miezi mitatu."});
 const todaySpend=d.tx.filter(t=>t.date===today).reduce((n,t)=>n+Number(t.amount||0),0);
 alertRows.push({name:"Daily Spending Summary",detail:"Matumizi yaliyorekodiwa leo: "+money(todaySpend)});
 alertRows.push({name:"Weekly Budget Summary",detail:"Matumizi ya siku saba zilizopita: "+money(d.tx.filter(t=>t.date>=addDays(today,-6)&&t.date<=today).reduce((n,t)=>n+Number(t.amount||0),0))});
 alertRows.push({name:"Monthly Budget Summary",detail:"Matumizi ya mwezi huu: "+money(d.tx.filter(t=>monthKey(t.date)===monthKey(today)).reduce((n,t)=>n+Number(t.amount||0),0))});
 const expiring=d.currentRows.filter(x=>{const days=Math.round((parse(x.range.end)-parse(today))/86400000);return days>=0&&days<=7});
 if(expiring.length)alertRows.push({name:"Budget Expiry Reminder",detail:expiring.length+" budgets zinaisha ndani ya siku saba."});
 if(d.completed>0)alertRows.push({name:"Budget Completed Notification",detail:d.completed+" budget periods zimekamilika."});
 alertRows.push({name:"AI Insight Notifications",detail:"Taarifa za uchambuzi zinapatikana kwenye Budget Insights."});
 if(d.near.length)alertRows.push({name:"Saving Opportunity Notifications",detail:d.near.length+" categories zinahitaji mapitio ya matumizi."});
 const alertPrefs=settings.alerts||{};
 const alerts=alertTypes.map(name=>{const match=alertRows.find(x=>x.name===name);return '<label class="bov-alert"><input type="checkbox" data-alert="'+esc(name)+'" '+(alertPrefs[name]===false?"":"checked")+'><span><b>'+esc(name)+'</b><small>'+esc(match?.detail||"Hakuna tukio linalohitaji tahadhari kwa sasa.")+'</small></span><em>'+(match?"Triggered":"Monitoring")+'</em></label>'}).join("");
 const budgetRows=d.allBudgets.slice(0,10).map(b=>{const k=String(b.period||"monthly")+"|"+String(b.category||"");const p=d.currentRows.find(x=>x.budget===b);return '<tr><td>'+esc(b.category)+'</td><td>'+esc(b.period||"monthly")+'</td><td>'+esc(money(allocation(b)))+'</td><td>'+esc(money(p?p.spent:spendForBudget(b,d.tx)))+'</td><td><button type="button" class="bov-mini" data-duplicate="'+esc(k)+'">Duplicate</button> <button type="button" class="bov-mini" data-b2-edit="'+esc(k)+'">Edit</button> <button type="button" class="bov-mini" data-b2-pause="'+esc(k)+'">'+(b.isPaused?"Resume":"Pause")+'</button> <button type="button" class="bov-mini danger" data-b2-delete="'+esc(k)+'">Delete</button></td></tr>'}).join("");
 const goalRows=goals().slice(0,5).map(g=>{const actual=d.tx.filter(t=>(!g.category||String(t.category)===String(g.category))&&(!validDate(g.startDate)||t.date>=g.startDate)&&(!validDate(g.endDate)||t.date<=g.endDate)).reduce((n,t)=>n+Number(t.amount||0),0),target=Math.max(0,Number(g.target)||0),p=target?Math.round(actual/target*100):0;return '<div class="bov-goal"><span><b>'+esc(g.name||"Budget goal")+'</b><small>'+esc(g.category||"All categories")+' · '+esc(money(actual))+' / '+esc(money(target))+'</small></span><strong>'+p+'%</strong><div class="bov-track"><i style="width:'+Math.min(100,p)+'%"></i></div></div>'}).join("");
 const upcoming=d.currentRows.slice().sort((a,b)=>a.range.end.localeCompare(b.range.end)).slice(0,5).map(x=>'<div class="bov-list-row"><span><b>'+esc(x.budget.category)+'</b><small>'+esc(x.range.start)+' → '+esc(x.range.end)+'</small></span><b>'+esc(money(x.limit))+'</b></div>').join("");
 const recent=d.tx.slice().sort((a,b)=>b.date.localeCompare(a.date));
 const transactions=recent.map(t=>'<tr><td>'+esc(t.date)+'</td><td>'+esc(t.description||t.note||t.category||"Expense")+'</td><td>'+esc(t.category||"Uncategorized")+'</td><td>'+esc(money(t.amount))+'</td></tr>').join("");
 const activity=logs().slice(0,8).map(x=>'<div class="bov-list-row"><span><b>'+esc(x.action||"Budget activity")+'</b><small>'+esc(x.category||"")+' · '+esc(x.at||"")+'</small></span><span>History</span></div>').join("");
 const channelPrefs=settings.channels||{inApp:true,email:false,push:false};
 const layout=settings.layout||"comfortable",theme=settings.theme||"system";
 const sectionVisibility=settings.visibility||{};
 const sectionNames=[["analytics","Spending Analytics"],["insights","Budget Insights"],["alerts","Alerts & Notifications"],["management","Management Actions"],["performance","Performance & Progress"],["reports","Budget Reports"],["goals","Goals & Targets"],["categories","Category Summary"],["templates","Templates"],["calendar","Calendar & Timeline"],["transactions","Transactions Overview"],["activity","Activity & Audit Log"],["settings","Overview Settings"]];
 const visibilityControls=sectionNames.map(x=>'<label class="bov-check"><input type="checkbox" data-visible="'+x[0]+'" '+(sectionVisibility[x[0]]===false?"":"checked")+'>'+esc(x[1])+'</label>').join("");
 const reportOptions=reportTypes.map(x=>'<option>'+esc(x)+'</option>').join("");
 const sections=
 section("Spending Analytics","Charts, comparisons and forecasts using recorded expenses.",analytics,"analytics",true)+
 section("Budget Insights","Patterns, overspending, opportunities and transparent health score.",'<div class="bov-insights">'+insights+'</div>',"insights",true)+
 section("Budget Alerts & Notifications","Threshold alerts and delivery preferences.",'<div class="bov-alert-list">'+alerts+'</div><div class="bov-channel-row"><b>Delivery channels</b><label><input type="checkbox" data-channel="inApp" '+(channelPrefs.inApp===false?"":"checked")+'> In-app</label><label><input type="checkbox" data-channel="email" '+(channelPrefs.email?"checked":"")+'> Email</label><label><input type="checkbox" data-channel="push" '+(channelPrefs.push?"checked":"")+'> Push</label></div><p class="bov-note">Hizi ni preferences za mtumiaji. Uwasilishaji wa email/push hutegemea huduma husika kuwashwa; dashboard hii haitumi ujumbe yenyewe.</p>',"alerts",false)+
 section("Budget Management Actions","Create, edit, duplicate, pause, resume, archive, extend, export and view budgets.",'<div class="bov-actions"><button type="button" class="bov-action primary" data-action="create">＋ Create New Budget</button><button type="button" class="bov-action" data-action="categories">View Budget Details</button><button type="button" class="bov-action" data-action="export">Export Budget Data</button></div><div class="bov-table-wrap"><table class="bov-table"><thead><tr><th>Category</th><th>Period</th><th>Budget</th><th>Recorded</th><th>Actions</th></tr></thead><tbody>'+budgetRows+'</tbody></table></div><p class="bov-note">Delete huondoa kikomo cha bajeti tu; miamala ya matumizi inabaki. Vitendo vinahitaji uthibitisho wa mtumiaji.</p>',"management",false)+
 section("Budget Performance & Progress","Progress, utilization, adherence and score.",'<div class="bov-performance"><div><small>Overall Budget Progress</small><b>'+d.utilization+'%</b><div class="bov-track"><i style="width:'+Math.min(100,d.utilization)+'%"></i></div></div><div><small>Spending Efficiency</small><b>'+activeStatus+'</b><p class="bov-note">Tathmini ya matumizi dhidi ya mgao uliopo.</p></div><div><small>Budget Adherence Rate</small><b>'+Math.max(0,100-d.over.length*10)+'%</b><p class="bov-note">Inategemea bajeti zisizovuka kikomo.</p></div><div><small>Budget Completion Rate</small><b>'+ (d.allBudgets.length?Math.round(d.completed/d.allBudgets.length*100):0)+'%</b><p class="bov-note">Vipindi vilivyokamilika ÷ bajeti zote.</p></div><div><small>Performance Score</small><b>'+score+'/100</b><p class="bov-note">'+esc(scoreReason)+'</p></div><div><small>Goal Achievement</small><b>'+goals().length+' goals</b><p class="bov-note">Malengo yanayoonekana kwenye workspace.</p></div></div>',"performance",false)+
 section("Budget Reports","Chagua aina ya ripoti na pakua data ya bajeti kwa CSV.",'<div class="bov-report-controls"><label>Report type<select id="bovReportType">'+reportOptions+'</select></label><button type="button" class="bov-action primary" data-action="report">Generate CSV Report</button></div><p class="bov-note">Ripoti inatumia rekodi zilizopo. PDF na Excel hazijawashwa katika hatua hii; CSV ndiyo export inayoungwa mkono na ukurasa huu.</p>',"reports",false)+
 section("Budget Goals & Targets","Malengo na maendeleo yake.",goalRows||'<p class="bov-empty">Bado hakuna Budget Goals zilizorekodiwa.</p><button class="bov-action" data-action="goals" type="button">Open Goals</button>',"goals",false)+
 section("Category Summary","Mgao na matumizi kwa kila kundi.",'<div class="bov-list">'+d.currentRows.slice().sort((a,b)=>b.spent-a.spent).slice(0,8).map(x=>'<div class="bov-list-row"><span><b>'+esc(x.budget.category)+'</b><small>'+esc(money(x.spent))+' spent · '+esc(money(x.limit))+' budget</small></span><b>'+ (x.limit?Math.round(x.spent/x.limit*100):0)+'%</b></div>').join("")+'</div><button type="button" class="bov-action" data-action="categories">Manage Categories</button>',"categories",false)+
 section("Budget Templates","Miundo ya kuanzia, custom templates na AI template recommendations.",'<div class="bov-template-grid">'+[["Personal","Everyday personal spending"],["Family","Household and family costs"],["Business","Operating and work expenses"],["Student","Study and campus expenses"],["Travel","Trip and travel planning"]].map(x=>'<article><b>'+x[0]+'</b><small>'+x[1]+'</small></article>').join("")+'</div><button type="button" class="bov-action" data-action="templates">Open Templates & Preview</button>',"templates",false)+
 section("Budget Calendar & Timeline","Tarehe za kuanza, mwisho, deadlines na matukio yajayo.",'<div class="bov-list">'+(upcoming||'<p class="bov-empty">Hakuna tarehe za bajeti zilizopatikana.</p>')+'</div><button type="button" class="bov-action" data-action="calendar">Open Budget Calendar</button>',"calendar",false)+
 section("Budget Transactions Overview","Tafuta na kagua matumizi yaliyorekodiwa.",'<label class="bov-search">Search transactions<input id="bovTransactionSearch" type="search" placeholder="Search description or category"></label><div class="bov-table-wrap"><table class="bov-table"><thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Amount</th></tr></thead><tbody id="bovTransactions">'+(transactions||'<tr><td colspan="4">No expense records yet.</td></tr>')+'</tbody></table></div><p class="bov-note">Muhtasari huu ni wa kusoma tu. Rekodi mpya au mabadiliko ya miamala hufanywa kupitia sehemu ya Transactions iliyopo.</p>',"transactions",false)+
 section("Budget Activity & Audit Log","Historia ya kuunda, kubadilisha na kufuta bajeti.",activity||'<p class="bov-empty">Hakuna shughuli za bajeti zilizorekodiwa bado.</p>',"activity",false)+
 section("Overview Settings & Customization","Mpangilio, mandhari, sehemu zinazoonekana na faragha.",'<div class="bov-settings-grid"><label>Theme<select id="bovTheme"><option value="system" '+(theme==="system"?"selected":"")+'>System</option><option value="light" '+(theme==="light"?"selected":"")+'>Light</option><option value="dark" '+(theme==="dark"?"selected":"")+'>Dark</option></select></label><label>View density<select id="bovLayout"><option value="comfortable" '+(layout==="comfortable"?"selected":"")+'>Comfortable</option><option value="compact" '+(layout==="compact"?"selected":"")+'>Compact</option></select></label><label>Default date period<select id="bovDefaultPeriod"><option value="all-time">All time</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></label><label>Accent color<input type="color" id="bovAccent" value="'+esc(settings.accent||"#0D9488")+'"></label></div><div class="bov-settings-grid bov-extra-settings"><label>Refresh behavior<select id="bovRefresh"><option value="data-change">On data changes</option><option value="manual">Manual refresh</option></select></label><label>Currency display<input value="'+esc(s.currency||"TZS")+'" readonly></label><label>Language<input value="'+esc(s.language||"English")+'" readonly></label></div><div class="bov-setting-flags"><label><input type="checkbox" id="bovHideAmounts" '+(settings.hideAmounts?"checked":"")+'> Hide sensitive amounts</label><label><input type="checkbox" id="bovAiPersonalization" '+(settings.aiPersonalization===false?"":"checked")+'> AI dashboard personalization</label></div><b class="bov-setting-label">Show / hide dashboard sections</b><div class="bov-visibility">'+visibilityControls+'</div><div class="bov-actions"><button type="button" class="bov-action" data-action="save-layout">Save current layout</button><button type="button" class="bov-action" data-action="reset">Reset to defaults</button></div><p class="bov-note">Currency na lugha vinafuata mipangilio ya akaunti ya My Finance; kubadilisha currency label hapa hakubadili thamani wala kufanya currency conversion. AI personalization hutumia data iliyopo na haihariri rekodi bila ruhusa.</p>',"settings",false);
 host.innerHTML='<div class="bov-wrap"><div class="bov-top"><div><span class="bov-kicker">MY FINANCE / BUDGET</span><h2>Budget Overview</h2><p>Muhtasari wa bajeti na matumizi yako yote yaliyorekodiwa.</p></div><div class="bov-controls"><label>Budget period filter<select id="bovPeriod"><option value="all-time" '+(periodSelection()==="all-time"?"selected":"")+'>All time</option><option value="daily" '+(periodSelection()==="daily"?"selected":"")+'>Daily</option><option value="weekly" '+(periodSelection()==="weekly"?"selected":"")+'>Weekly</option><option value="monthly" '+(periodSelection()==="monthly"?"selected":"")+'>Monthly</option><option value="yearly" '+(periodSelection()==="yearly"?"selected":"")+'>Yearly</option><option value="custom" '+(periodSelection()==="custom"?"selected":"")+'>Custom date range</option></select></label><label class="bov-custom-date" '+(periodSelection()==="custom"?"":"hidden")+'>From<input id="bovCustomStart" type="date" value="'+esc(settings.customStart||"")+'"></label><label class="bov-custom-date" '+(periodSelection()==="custom"?"":"hidden")+'>To<input id="bovCustomEnd" type="date" value="'+esc(settings.customEnd||"")+'"></label></div></div><div class="bov-hero"><div><small>'+(periodSelection()==="all-time"?"ALL-TIME FINANCIAL OVERVIEW":"BUDGET PERIOD OVERVIEW")+'</small><strong>'+esc(money(d.totalSpent))+'</strong><span>Total recorded spending · '+d.tx.length+' expense records</span></div><div class="bov-hero-side"><small>Available budget position</small><b>'+(d.remaining<0?"−":"")+esc(money(Math.abs(d.remaining)))+'</b><span>'+esc(d.r.start)+" → "+esc(d.r.end)+'</span></div></div><div class="bov-summary-grid">'+summary+'</div><div class="bov-section-list" id="bovSections">'+sections+'</div><p class="bov-footer">Takwimu zinatokana na rekodi zilizopo kwenye akaunti yako. Muhtasari huu hausababishi malipo, uhamisho wa fedha au mabadiliko ya rekodi za matumizi.</p></div>';
 applySettings(settings);
 bind(host);
}
function applySettings(s){
 const host=$("b2OverviewDetails");if(!host)return;
 host.classList.toggle("bov-compact",(s.layout||"comfortable")==="compact");host.classList.toggle("bov-private",!!s.hideAmounts);
 host.style.setProperty("--bov-accent",s.accent||"#0D9488");
 const visibility=s.visibility||{};
 host.querySelectorAll("[data-overview-section]").forEach(el=>{el.hidden=visibility[el.dataset.overviewSection]===false});
 const order=Array.isArray(s.order)?s.order:[];
 const list=host.querySelector("#bovSections");
 if(list&&order.length){const map=new Map([...list.children].map(x=>[x.dataset.overviewSection,x]));order.forEach(k=>{const el=map.get(k);if(el)list.append(el)});}
}
function persist(patch){
 const a=api();if(!a)return;
 const current=state().budgetOverviewSettings||{};
 state().budgetOverviewSettings={...current,...patch};
 try{a.save?.()}catch(e){console.warn("Overview settings save failed",e)}
}
function bind(host){
 host.querySelector("#bovPeriod")?.addEventListener("change",e=>{persist({period:e.target.value});render()});
 host.querySelectorAll(".bov-custom-date input").forEach(el=>el.addEventListener("change",()=>{persist({customStart:host.querySelector("#bovCustomStart")?.value||"",customEnd:host.querySelector("#bovCustomEnd")?.value||""});render()}));
 host.querySelector("#bovTheme")?.addEventListener("change",e=>{const v=e.target.value;state().theme=v==="system"?"adaptive":v;persist({theme:v});document.documentElement.dataset.theme=v==="dark"?"dark":"light";});
 host.querySelector("#bovLayout")?.addEventListener("change",e=>{persist({layout:e.target.value});applySettings(state().budgetOverviewSettings||{})});
 host.querySelector("#bovDefaultPeriod")?.addEventListener("change",e=>persist({period:e.target.value}));
 host.querySelector("#bovAccent")?.addEventListener("change",e=>{persist({accent:e.target.value});applySettings(state().budgetOverviewSettings||{})});
 host.querySelector("#bovHideAmounts")?.addEventListener("change",e=>{persist({hideAmounts:e.target.checked});applySettings(state().budgetOverviewSettings||{})});
 host.querySelector("#bovAiPersonalization")?.addEventListener("change",e=>persist({aiPersonalization:e.target.checked}));
 host.querySelector("#bovRefresh")?.addEventListener("change",e=>persist({refreshBehavior:e.target.value}));
 host.querySelectorAll("[data-alert]").forEach(el=>el.addEventListener("change",()=>{const s=state().budgetOverviewSettings||{},alerts={...(s.alerts||{}),[el.dataset.alert]:el.checked};persist({alerts})}));
 host.querySelectorAll("[data-channel]").forEach(el=>el.addEventListener("change",()=>{const s=state().budgetOverviewSettings||{},channels={...(s.channels||{}),[el.dataset.channel]:el.checked};persist({channels})}));
 host.querySelectorAll("[data-visible]").forEach(el=>el.addEventListener("change",()=>{const s=state().budgetOverviewSettings||{},visibility={...(s.visibility||{}),[el.dataset.visible]:el.checked};persist({visibility});applySettings(state().budgetOverviewSettings||{})}));
 host.querySelector("#bovTransactionSearch")?.addEventListener("input",e=>{const q=e.target.value.toLowerCase(),body=host.querySelector("#bovTransactions");if(!body)return;body.querySelectorAll("tr").forEach(row=>row.hidden=!row.textContent.toLowerCase().includes(q))});
 host.querySelectorAll("[data-action]").forEach(el=>el.addEventListener("click",()=>action(el.dataset.action,host)));
 host.querySelectorAll("[data-duplicate]").forEach(el=>el.addEventListener("click",()=>duplicateBudget(el.dataset.duplicate)));
 const list=host.querySelector("#bovSections");let dragged=null;
 list?.addEventListener("dragstart",e=>{const item=e.target.closest("[data-overview-section]");if(!item)return;dragged=item;item.classList.add("bov-dragging");e.dataTransfer.effectAllowed="move"});
 list?.addEventListener("dragend",()=>{dragged?.classList.remove("bov-dragging");dragged=null;persist({order:[...list.children].map(x=>x.dataset.overviewSection)})});
 list?.addEventListener("dragover",e=>{if(!dragged)return;e.preventDefault();const after=[...list.querySelectorAll("[data-overview-section]:not(.bov-dragging)")].find(el=>{const r=el.getBoundingClientRect();return e.clientY<r.top+r.height/2});if(after)list.insertBefore(dragged,after);else list.append(dragged)});
}
function duplicateBudget(key){
 const [period,category]=String(key).split("|"),b=budgets().find(x=>(x.period||"monthly")===period&&String(x.category||"")===category);
 if(!b)return;
 document.getElementById("b2New")?.click();
 const set=(id,v)=>{const el=document.getElementById(id);if(el)el.value=v};
 set("b2Name",(b.name||b.category)+" copy");set("b2Category",b.category);set("b2FormPeriod",b.period||"monthly");set("b2Limit",String(b.limit||""));set("b2StartDate",day(new Date()));
 document.getElementById("b2FormPanel")?.scrollIntoView({behavior:"smooth",block:"start"});
}
function action(name,host){
 if(name==="create"){document.getElementById("b2New")?.click();document.getElementById("b2FormPanel")?.scrollIntoView({behavior:"smooth",block:"start"});return}
 if(name==="categories"){document.querySelector('.b2-topnav a[data-route="categories"]')?.click();return}
 if(name==="goals"){document.querySelector('.b2-topnav a[data-route="goals"]')?.click();return}
 if(name==="templates"){document.querySelector('.b2-topnav a[data-route="templates"]')?.click();return}
 if(name==="calendar"){document.querySelector('.b2-topnav a[data-route="calendar"]')?.click();return}
 if(name==="export"){exportAll();return}
 if(name==="report"){exportAll(host.querySelector("#bovReportType")?.value||"Overall Budget Report");return}
 if(name==="save-layout"){const s=state().budgetOverviewSettings||{},name=prompt("Name this dashboard layout","My Budget Overview");if(!name)return;const layouts=Array.isArray(s.layouts)?s.layouts.slice():[];layouts.push({name:String(name).slice(0,60),visibility:s.visibility||{},order:s.order||[],layout:s.layout||"comfortable",accent:s.accent||"#0D9488"});persist({layouts});MFPopup.alert("Dashboard layout saved.");return}
 if(name==="reset"){persist({period:"all-time",layout:"comfortable",theme:"system",accent:"#0D9488",visibility:{},order:[],alerts:{},channels:{inApp:true,email:false,push:false}});render();return}
}
function exportAll(reportName){
 const d=currentData(),name=reportName||"All-Time Budget Report",rows=[["Report",name],["Generated",new Date().toISOString()],["Date range",d.r.start+" to "+d.r.end],[],["Record type","Date","Category","Description","Amount","Period","Additional detail"]];
 const pushExpense=(t,detail="")=>rows.push(["Expense",t.date,t.category||"Uncategorized",t.description||t.note||"",t.amount,"",detail]);
 const pushBudget=(b,detail="")=>rows.push(["Budget",b.startDate||"",b.category||"",b.name||"",b.limit||0,b.period||"",detail]);
 const inRange=t=>t.date>=d.r.start&&t.date<=d.r.end;
 const categoryTotals=groupBy(d.filtered,t=>String(t.category||"Uncategorized"));
 if(name==="Category Spending Report"){
  categoryTotals.forEach(x=>rows.push(["Category total","","",x.label,x.value,"", "Recorded expenses in selected range"]));
 }else if(name==="Budget vs Actual Report"){
  d.currentRows.forEach(x=>rows.push(["Budget comparison",x.range.start,x.budget.category,"Budget vs actual",x.spent,x.budget.period||"monthly","Budget: "+x.limit+"; utilization: "+(x.limit?Math.round(x.spent/x.limit*100):0)+"%"]));
 }else if(name==="Overspending Report"){
  d.currentRows.filter(x=>x.limit>0&&x.spent>x.limit).forEach(x=>rows.push(["Overspending",x.range.start,x.budget.category,"Amount over limit",x.spent-x.limit,x.budget.period||"monthly","Budget: "+x.limit]));
 }else if(name==="Savings Report"){
  d.currentRows.forEach(x=>rows.push(["Budget position",x.range.start,x.budget.category,"Unspent planned allocation",Math.max(0,x.limit-x.spent),x.budget.period||"monthly","This is unspent budget, not verified savings or a savings-account balance"]));
 }else if(name==="Budget Performance Report"){
  d.currentRows.forEach(x=>rows.push(["Performance",x.range.start,x.budget.category,"Utilization",x.limit?Math.round(x.spent/x.limit*100):0,x.budget.period||"monthly","Spent: "+x.spent+"; budget: "+x.limit]));
 }else if(name==="Budget History Report"){
  logs().forEach(x=>rows.push(["Budget activity",String(x.at||""),String(x.category||""),String(x.action||"Budget change"),"",String(x.period||""),JSON.stringify({before:x.before||null,after:x.after||null})]));
 }else if(name==="AI Insights Report"){
  rows.push(["Insight","","","Highest spending category",d.categorySpend[0]?.value||0,"",d.categorySpend[0]?.label||"No recorded spending"]);
  rows.push(["Insight","","","Budget utilization",d.utilization,"%","Based on selected range and current allocation"]);
  rows.push(["Insight","","","Over-budget categories",d.over.length,"","Count of active budgets above their limits"]);
  rows.push(["Insight","","","Average monthly spending",d.average,"","Average across months with recorded spending"]);
 }else if(name==="Monthly Budget Report"||name==="Yearly Budget Report"){
  const key=name==="Monthly Budget Report"?monthKey: t=>String(t.date).slice(0,4);
  groupBy(d.filtered,key).forEach(x=>rows.push(["Period total",x.label,"","Recorded expenses",x.value,"",name]));
 }else if(name==="Individual Budget Report"){
  d.allBudgets.forEach(b=>{const amount=spendForBudget(b,d.tx);pushBudget(b,"Recorded spending: "+amount+"; allocation: "+allocation(b))});
 }else{
  d.filtered.forEach(t=>pushExpense(t));
  d.allBudgets.forEach(b=>pushBudget(b,"Allocation: "+allocation(b)));
 }
 if(rows.length<=5)rows.push(["Information","","","No matching records","","","No data was found for this report and selected date range."]);
 csvDownload(rows,"my-finance-"+name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")+".csv");
}
function safeRender(){try{render()}catch(e){console.error("Budget Overview rendering failed:",e)}}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",safeRender,{once:true});else safeRender();
window.addEventListener("myfinance:api-ready",safeRender);
window.addEventListener("myfinance:cloud-loaded",safeRender);
window.addEventListener("myfinance:data-changed",safeRender);
window.addEventListener("pageshow",safeRender);
})();
