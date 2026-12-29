import { initWorkspace } from "./workspace-runtime.mjs";
const $=id=>document.getElementById(id);
const number=v=>{const n=Number(v);return Number.isFinite(n)?n:0};
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const palette=["#E83E9B","#7438C8","#4B9BCB","#E5A13B","#3D9B79","#D46C8D","#8C75D4","#A67A56"];
const today=()=>{const d=new Date();return new Date(d.getFullYear(),d.getMonth(),d.getDate())};
const key=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const parseDate=s=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(String(s||"")))return null;const [y,m,d]=s.split("-").map(Number);const date=new Date(y,m-1,d);return Number.isNaN(date.getTime())?null:date};
const money=(v,currency)=>String(currency||"TZS")+" "+Math.round(number(v)).toLocaleString("en-US");
const monthName=d=>d.toLocaleDateString(undefined,{month:"short"});
const workspace=await initWorkspace({appId:"analyticsApp",statusId:"syncStatus",mountId:"analyticsWorkspace",fallbackHref:"./index.html",fallbackLabel:"Return to Dashboard"});
if(workspace.authenticated){
 const state=()=>workspace.api.state;
 function getRange(){
  const now=today(),period=$("period").value;let from,to;
  if(period==="day")from=to=now;
  else if(period==="week"){from=new Date(now);from.setDate(now.getDate()-((now.getDay()+6)%7));to=new Date(from);to.setDate(from.getDate()+6);}
  else if(period==="year"){from=new Date(now.getFullYear(),0,1);to=new Date(now.getFullYear(),11,31);}
  else if(period==="all"){const dates=(state().transactions||[]).map(t=>parseDate(t.date)).filter(Boolean).sort((a,b)=>a-b);from=dates[0]||new Date(now.getFullYear(),now.getMonth(),1);to=now;}
  else if(period==="custom"){from=parseDate($("startDate").value);to=parseDate($("endDate").value);if(!from||!to||from>to)return null;}
  else{from=new Date(now.getFullYear(),now.getMonth(),1);to=new Date(now.getFullYear(),now.getMonth()+1,0);}
  return {from,to,period};
 }
 function inRange(t,range){const d=parseDate(t.date);return d&&d>=range.from&&d<=range.to}
 function sum(rows,type){return rows.filter(t=>t.type===type).reduce((n,t)=>n+Math.max(0,number(t.amount)),0)}
 function renderTrend(transactions,range,currency){
  const host=$("trendChart");let buckets=[];
  if(range.period==="day"){buckets=Array.from({length:24},(_,h)=>({label:String(h).padStart(2,"0"),from:h,to:h}));}
  else if(range.period==="week"||range.period==="custom"){const days=Math.max(1,Math.min(31,Math.round((range.to-range.from)/86400000)+1));buckets=Array.from({length:days},(_,i)=>{const d=new Date(range.from);d.setDate(d.getDate()+i);return{label:d.toLocaleDateString(undefined,{weekday:"short"}),date:key(d)}});}
  else{const months=range.period==="year"?12:range.period==="all"?Math.min(12,Math.max(1,Math.ceil((range.to-range.from)/2629800000))):1;buckets=Array.from({length:months},(_,i)=>{const d=range.period==="all"?new Date(range.to.getFullYear(),range.to.getMonth()-months+1+i,1):new Date(range.from.getFullYear(),range.from.getMonth()+i,1);return{label:monthName(d),month:d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")}});}
  const data=buckets.map(b=>{const rows=transactions.filter(t=>{const d=parseDate(t.date);if(!d)return false;if(b.date)return key(d)===b.date;if(b.month)return t.date.slice(0,7)===b.month;return d.getHours?.()===b.from&&key(d)===key(range.from)});return{...b,income:sum(rows,"income"),expense:sum(rows,"expense")}});
  const max=Math.max(1,...data.flatMap(x=>[x.income,x.expense])),w=640,h=210,left=42,right=12,top=14,bottom=32,plotW=w-left-right,plotH=h-top-bottom;
  const points=(field)=>data.map((d,i)=>{const x=left+(data.length===1?plotW/2:i*plotW/(data.length-1));const y=top+plotH-(d[field]/max)*plotH;return x+","+y}).join(" ");
  const grid=[0,.5,1].map(p=>{const y=top+plotH-p*plotH;return'<line x1="'+left+'" y1="'+y+'" x2="'+(w-right)+'" y2="'+y+'" stroke="var(--line)" stroke-dasharray="3 4"/>'}).join("");
  const labels=data.map((d,i)=>{if(data.length>14&&i%Math.ceil(data.length/7)!==0&&i!==data.length-1)return"";const x=left+(data.length===1?plotW/2:i*plotW/(data.length-1));return'<text x="'+x+'" y="'+(h-8)+'" text-anchor="middle" fill="var(--muted)" font-size="10">'+esc(d.label)+'</text>'}).join("");
  host.innerHTML=data.some(x=>x.income||x.expense)?'<svg class="line-chart" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="Income and expenses trend">'+grid+'<polyline points="'+points("income")+'" fill="none" stroke="#E83E9B" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><polyline points="'+points("expense")+'" fill="none" stroke="#7438C8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'+labels+'</svg>':'<div class="empty">No income or expense records in this period yet.</div>';
 }
 function render(){
  const s=state(),currency=s.currency||"TZS",all=Array.isArray(s.transactions)?s.transactions:[],range=getRange();
  if(!range){$("totalSpent").textContent="Choose valid dates";return}
  const tx=all.filter(t=>inRange(t,range)),expenses=tx.filter(t=>t.type==="expense"),income=tx.filter(t=>t.type==="income"),spent=sum(tx,"expense"),earned=sum(tx,"income");
  const days=Math.max(1,Math.floor((range.to-range.from)/86400000)+1),groups=new Map();
  expenses.forEach(t=>groups.set(String(t.category||"Uncategorised"),(groups.get(String(t.category||"Uncategorised"))||0)+Math.max(0,number(t.amount))));
  const ranked=[...groups.entries()].sort((a,b)=>b[1]-a[1]),top=ranked[0],budgets=Array.isArray(s.budgets)?s.budgets.filter(b=>!b.isPaused):[];
  const budgetTotal=budgets.reduce((n,b)=>n+Math.max(0,number(b.limit)+number(b.carryForwardAmount)),0);
  const spentForBudgets=budgets.reduce((n,b)=>n+all.filter(t=>t.type==="expense"&&t.category===b.category&&inRange(t,range)).reduce((a,t)=>a+Math.max(0,number(t.amount)),0),0);
  const usage=budgetTotal?spentForBudgets/budgetTotal*100:0,remaining=budgetTotal-spentForBudgets;
  $("totalSpent").textContent=money(spent,currency);$("dailyAverage").textContent=money(spent/days,currency);$("highestCategory").textContent=top?top[0]:"—";$("budgetUsage").textContent=budgetTotal?Math.round(usage)+"%":"—";$("remainingBudget").textContent=budgetTotal?money(remaining,currency):"—";
  $("periodCaption").textContent=range.from.toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"})+" – "+range.to.toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"});
  const previousStart=new Date(range.from),previousEnd=new Date(range.from);const duration=range.to-range.from;previousStart.setTime(range.from.getTime()-duration-86400000);previousEnd.setTime(range.from.getTime()-86400000);
  const previous=all.filter(t=>t.type==="expense"&&parseDate(t.date)&&parseDate(t.date)>=previousStart&&parseDate(t.date)<=previousEnd),prevSpent=sum(previous,"expense"),delta=prevSpent?((spent-prevSpent)/prevSpent)*100:null;
  $("spendingChange").textContent=delta===null?(spent?"No previous-period comparison":"No spending recorded"):(delta>0?"↑ ":"↓ ")+Math.abs(delta).toFixed(1)+"% vs previous period";
  renderTrend(tx,range,currency);
  const total=ranked.reduce((n,x)=>n+x[1],0),segments=[];let cursor=0;
  ranked.forEach(([name,value],i)=>{const start=total?cursor/total*100:0;cursor+=value;const end=total?cursor/total*100:0;segments.push(palette[i%palette.length]+" "+start+"% "+end+"%")});
  $("categoryChart").innerHTML=ranked.length?'<div class="donut-area"><div class="donut" style="background:conic-gradient('+segments.join(",")+')"><div class="donut-center"><span>Expenses</span><b>'+money(total,currency)+'</b></div></div><div class="category-legend">'+ranked.slice(0,7).map(([name,value],i)=>'<div class="cat-row"><i style="background:'+palette[i%palette.length]+'"></i><span>'+esc(name)+'</span><b>'+Math.round(value/total*100)+'%</b></div>').join("")+'</div></div>':'<div class="empty">Category distribution will appear after you record expenses.</div>';
  $("budgetList").innerHTML=budgets.length?budgets.map(b=>{const amount=all.filter(t=>t.type==="expense"&&t.category===b.category&&inRange(t,range)).reduce((n,t)=>n+Math.max(0,number(t.amount)),0),limit=Math.max(0,number(b.limit)+number(b.carryForwardAmount)),pct=limit?amount/limit*100:0;return'<div class="budget-row"><b>'+esc(b.category)+'</b><div class="track"><span class="'+(pct>100?"over":"")+'" style="width:'+Math.min(100,pct)+'%"></span></div><small>'+Math.round(pct)+'% · '+money(amount,currency)+'</small></div>'}).join(""):'<div class="empty">No budgets have been created yet. Your budget analysis will appear here.</div>';
  const alerts=[];if(top)alerts.push({title:"Highest spending category",body:top[0]+" accounts for "+Math.round(top[1]/Math.max(1,spent)*100)+"% of recorded expenses.",warn:false});if(budgets.some(b=>{const lim=number(b.limit)+number(b.carryForwardAmount),amt=all.filter(t=>t.type==="expense"&&t.category===b.category&&inRange(t,range)).reduce((n,t)=>n+number(t.amount),0);return lim>0&&amt>=lim}))alerts.push({title:"Budget limit reached",body:"One or more categories have reached or exceeded their planned budget.",warn:true});if(spent>earned&&income.length)alerts.push({title:"Expenses exceed income",body:"Recorded expenses are higher than recorded income for this period.",warn:true});if(!alerts.length)alerts.push({title:"No urgent alerts",body:tx.length?"Your recorded activity has no budget warnings for this period.":"Add transactions to unlock useful financial insights.",warn:false});
  $("smartAlerts").innerHTML=alerts.map(a=>'<article class="alert '+(a.warn?"warn":"")+'"><span class="alert-icon">'+(a.warn?"!":"✦")+'</span><div><b>'+esc(a.title)+'</b><p>'+esc(a.body)+'</p></div></article>').join("");
 }
 $("period").addEventListener("change",()=>{const custom=$("period").value==="custom";$("startDate").hidden=!custom;$("endDate").hidden=!custom;if(custom){const now=today(),start=new Date(now.getFullYear(),now.getMonth(),1);$("startDate").value=key(start);$("endDate").value=key(now)}render()});
 $("startDate").addEventListener("change",render);$("endDate").addEventListener("change",render);
 render();window.addEventListener("myfinance:data-changed",render);window.addEventListener("myfinance:cloud-loaded",render);
}