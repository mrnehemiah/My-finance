import { initWorkspace } from "./workspace-runtime.mjs";
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const defaultCategories=["Food","Transport","Education","Rent","Shopping","Salary / Allowance","Business","Bills","Health","Utilities","Other"];
const safeColor=value=>/^#[0-9a-f]{6}$/i.test(String(value||""))?String(value):"#9B5DE5";
const iconPaths={
"💼":"M3 7h18v13H3z M8 7V4h8v3M3 12h18m-11 0v2h4v-2",
"🍽️":"M7 3v7m-3-7v4a3 3 0 0 0 6 0V3m-3 7v11m10-18v18m0-18c-3 2-3 7 0 8",
"🚗":"M5 17h14l1-6-2-5H6l-2 5 1 6Zm0 0v2m14-2v2M4 11h16M7 14h.01M17 14h.01",
"🏠":"m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z",
"🛍️":"M3 4h2l2.2 11.5h10.9L21 8H6 M9 20h.01M18 20h.01",
"🎓":"M2 10l10-6 10 6-10 6-10-6Zm4 3v5c4 3 8 3 12 0v-5m6-3v7",
"💊":"M20.8 8.8c0 5-8.8 11-8.8 11s-8.8-6-8.8-11a4.8 4.8 0 0 1 8.8-2.5 4.8 4.8 0 0 1 8.8 2.5ZM3 12h4l2-3 3 6 2-3h7",
"💡":"M9 18h6m-5 4h4m-6-7a7 7 0 1 1 8 0c-1 .8-1 1.5-1 3h-6c0-1.5 0-2.2-1-3Z",
"💰":"M3 6.5A2.5 2.5 0 0 1 5.5 4H21v16H5.5A2.5 2.5 0 0 1 3 17.5z M3 8h18m-5 5h2",
"🎯":"M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-5a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0-5h.01",
"📦":"M3 7 12 3l9 4v10l-9 4-9-4V7Zm0 0 9 4 9-4m-9 4v10",
"✦":"M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z",
"◈":"M12 3 3 9l9 6 9-6-9-6Zm-9 12 9 6 9-6",
"＋":"M12 5v14m-7-7h14"
};
const categoryIconValue=category=>category.source==="default"?({Food:"🍽️",Transport:"🚗",Education:"🎓",Rent:"🏠",Shopping:"🛍️","Salary / Allowance":"💰",Business:"💼",Bills:"📦",Health:"💊",Utilities:"💡",Other:"📦"}[category.name]||"✦"):(category.icon||"◈");
const iconSvg=value=>'<svg class="mf-category-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="'+(iconPaths[value]||iconPaths["✦"])+'"/></svg>';
const formMark=document.querySelector(".form-mark");if(formMark)formMark.innerHTML=iconSvg("＋");

const workspace=await initWorkspace({appId:"categoriesApp",statusId:"syncStatus",mountId:"categoriesApp",fallbackHref:"./index.html",fallbackLabel:"Return to Dashboard"});
if(workspace.authenticated){
 const api=workspace.api,state=()=>api.state;let editingCategoryName=null,categoryFilter="all";
 const money=n=>(state().currency||"TZS")+" "+Number(n||0).toLocaleString("en-US",{maximumFractionDigits:0});
 const categories=()=>{state().categories=Array.isArray(state().categories)?state().categories:[];return state().categories;};
 const allCategoryNames=()=>[...new Set([...defaultCategories,...categories().filter(c=>!c.archived).map(c=>c.name)])];

 function renderCategoryBudgets(){
  const list=$("categoryBudgetList");if(!list)return;
  const current=state(),tx=Array.isArray(current.transactions)?current.transactions:[],rows=Array.isArray(current.budgets)?current.budgets:[];
  const periodRange=period=>{const d=new Date(),y=d.getFullYear(),m=d.getMonth(),day=d.getDate();let a,b;if(period==="daily")a=b=new Date(y,m,day);else if(period==="weekly"){a=new Date(y,m,day-((d.getDay()+6)%7));b=new Date(a);b.setDate(a.getDate()+6);}else if(period==="quarterly"){const q=Math.floor(m/3)*3;a=new Date(y,q,1);b=new Date(y,q+3,0);}else if(period==="half-yearly"){const q=m<6?0:6;a=new Date(y,q,1);b=new Date(y,q+6,0);}else if(period==="yearly"){a=new Date(y,0,1);b=new Date(y,11,31);}else{a=new Date(y,m,1);b=new Date(y,m+1,0);}const key=x=>[x.getFullYear(),String(x.getMonth()+1).padStart(2,"0"),String(x.getDate()).padStart(2,"0")].join("-");return{start:key(a),end:key(b)};};
  const valid=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||""));
  const label={daily:"Daily",weekly:"Weekly",monthly:"Monthly",quarterly:"Quarterly","half-yearly":"Half-yearly",yearly:"Yearly"};
  const categoryByName=new Map([...defaultCategories.map(name=>({name,icon:categoryIconValue({name,source:"default"}),color:"#9B5DE5"})),...categories().filter(c=>!c.archived)].map(c=>[String(c.name).toLowerCase(),c]));
  const cards=rows.filter(b=>b&&b.category).map(b=>{
   const base=periodRange(b.period||"monthly"),start=valid(b.extensionStartDate)?b.extensionStartDate:base.start,end=valid(b.extensionEndDate)&&b.extensionEndDate>=start?b.extensionEndDate:base.end,from=valid(b.startDate)&&b.startDate>start?b.startDate:start;
   const spent=tx.filter(t=>t&&t.type==="expense"&&String(t.category||"")===String(b.category)&&valid(t.date)&&t.date>=from&&t.date<=end).reduce((n,t)=>n+Math.max(0,Number(t.amount)||0),0);
   const limit=Math.max(0,Number(b.limit)||0)+Math.max(0,Number(b.carryForwardAmount)||0),remaining=limit-spent,ratio=limit>0?Math.round(spent/limit*100):(spent>0?100:0),cat=categoryByName.get(String(b.category).toLowerCase())||{icon:"◈",color:"#9B5DE5"};
   return {b,spent,limit,remaining,ratio,cat,period:label[b.period||"monthly"]||"Monthly"};
  });
  list.innerHTML=cards.length?cards.map(x=>{
   const color=safeColor(x.cat.color),icon=categoryIconValue({...x.cat,name:x.b.category,source:categories().some(c=>c.name===x.b.category)?"custom":"default"});
   const fill=x.ratio>=100?"#D45A82":color;
   return '<article class="budget-category-card"><div class="budget-category-head"><span class="budget-category-icon" style="background:'+color+'20;color:'+color+'">'+iconSvg(icon)+'</span><span class="budget-category-title"><b>'+esc(x.b.category)+'</b><small>'+esc(x.period)+' budget</small></span><span class="budget-category-state '+(x.remaining<0?"over":"")+'">'+(x.b.isPaused?"Paused":x.remaining<0?"Over budget":x.ratio>=90?"Near limit":"On track")+'</span></div><div class="budget-category-values"><span><small>Spent</small><strong>'+money(x.spent)+'</strong></span><span><small>Budget</small><strong>'+money(x.limit)+'</strong></span><span><small>Remaining</small><strong>'+ (x.remaining<0?"−"+money(-x.remaining):money(x.remaining))+'</strong></span></div><div class="budget-category-progress" role="progressbar" aria-label="'+esc(x.b.category)+' budget usage" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.min(100,x.ratio)+'"><span style="width:'+Math.min(100,x.ratio)+'%;background:'+fill+'"></span></div><div class="budget-category-foot"><span>'+x.ratio+'% used</span><span>'+ (x.remaining<0?"Exceeded by "+money(-x.remaining):money(x.remaining)+" left")+'</span></div></article>';
  }).join(""):'<div class="empty">No category budgets yet. Create a budget in the Budget section and it will appear here.</div>';
 }
 const settingsToggle=$("categorySettingsToggle"),settingsPanel=$("categorySettingsPanel");
 settingsToggle?.addEventListener("click",()=>{const open=settingsPanel.hidden;settingsPanel.hidden=!open;settingsToggle.setAttribute("aria-expanded",String(open));if(open)settingsPanel.scrollIntoView({behavior:"smooth",block:"start"});});
 function render(){
  renderCategoryBudgets();
  const current=state(),transactions=Array.isArray(current.transactions)?current.transactions:[],budgets=Array.isArray(current.budgets)?current.budgets:[],payments=Array.isArray(current.payments)?current.payments:[];
  const monthKey=new Date().toISOString().slice(0,7),catalog=[...defaultCategories.map(name=>({name,type:"both",source:"default",icon:"✦",color:"#9B5DE5"})),...categories().filter(c=>!c.archived).map(c=>({...c,source:"custom"}))].filter((c,i,a)=>a.findIndex(x=>x.name.toLowerCase()===c.name.toLowerCase())===i);
  const sum=(name,type)=>transactions.filter(t=>t.category===name&&t.type===type).reduce((n,t)=>n+Number(t.amount||0),0),eligible=(c,type)=>c.type==="both"||c.type===type;
  const incomeCatalog=catalog.filter(c=>eligible(c,"income")),expenseCatalog=catalog.filter(c=>eligible(c,"expense"));
  $("categoryIncomeCount").textContent=String(incomeCatalog.length);$("categoryExpenseCount").textContent=String(expenseCatalog.length);$("categoryCustomCount").textContent=String(categories().filter(c=>!c.archived).length);
  $("categoryIncomeTotal").textContent="This month · "+money(transactions.filter(t=>t.type==="income"&&String(t.date||"").startsWith(monthKey)).reduce((n,t)=>n+Number(t.amount||0),0));
  $("categoryExpenseTotal").textContent="This month · "+money(transactions.filter(t=>t.type==="expense"&&String(t.date||"").startsWith(monthKey)).reduce((n,t)=>n+Number(t.amount||0),0));
  $("categoryStatsMonth").textContent=new Intl.DateTimeFormat("en",{month:"long",year:"numeric"}).format(new Date());
  const ranked=expenseCatalog.map(c=>({c,amount:transactions.filter(t=>t.category===c.name&&t.type==="expense"&&String(t.date||"").startsWith(monthKey)).reduce((n,t)=>n+Number(t.amount||0),0)})).filter(x=>x.amount>0).sort((a,b)=>b.amount-a.amount).slice(0,6),max=Math.max(1,...ranked.map(x=>x.amount));
  $("categoryStatsBars").innerHTML=ranked.length?ranked.map(x=>'<div class="bar-row"><div class="bar-name"><span>'+iconSvg(categoryIconValue(x.c))+'</span><span>'+esc(x.c.name)+'</span></div><div class="bar-track"><div class="bar-fill" style="width:'+Math.max(2,x.amount/max*100)+'%;background:'+safeColor(x.c.color)+'"></div></div><strong class="bar-value">'+money(x.amount)+'</strong></div>').join(""):'<div class="empty">No expense transactions recorded this month yet. Your statistics will appear here automatically.</div>';
  $("categoryFilter").value=categoryFilter;
  const visible=catalog.filter(c=>categoryFilter==="all"||c.type==="both"||c.type===categoryFilter);
  $("categoryRecords").innerHTML=visible.length?visible.map(c=>{
   const inc=sum(c.name,"income"),exp=sum(c.name,"expense"),count=transactions.filter(t=>t.category===c.name).length,used=transactions.some(t=>t.category===c.name)||budgets.some(b=>b.category===c.name)||payments.some(p=>p.category===c.name);
   return '<article class="record"><div class="record-top"><span class="record-icon" style="background:'+safeColor(c.color)+'20;color:'+safeColor(c.color)+'">'+iconSvg(categoryIconValue(c))+'</span><span class="record-main"><b>'+esc(c.name)+'</b><small>'+(c.type==="both"?"Income & expenses":c.type==="income"?"Income":"Expenses")+' · '+(c.source==="custom"?"Custom":"Default")+' · '+count+' records</small></span></div><div class="record-amounts"><div><small>Income · all time</small><strong class="positive">'+money(inc)+'</strong></div><div><small>Expenses · all time</small><strong class="negative">'+money(exp)+'</strong></div></div><div class="record-actions">'+(c.source==="custom"?'<button type="button" data-category-edit="'+esc(c.name)+'">Edit</button><button type="button" class="danger" data-category-delete="'+esc(c.name)+'">'+(used?"Archive":"Delete")+'</button>':'<span class="tag">Built-in</span>')+'</div></article>';
  }).join(""):'<div class="empty">No categories match this filter.</div>';
 }
 function updateIconPreview(){const preview=$("categoryIconPreview");if(preview)preview.innerHTML=iconSvg($("newCategoryIcon").value);}
 function resetForm(){editingCategoryName=null;$("categoryForm").reset();updateIconPreview();$("categoryFormHeading").textContent="Add a category";$("saveCategoryBtn").textContent="Add category";$("cancelCategoryEdit").hidden=true;}
 $("categoryFilter").addEventListener("change",e=>{categoryFilter=e.target.value;render();});
 $("newCategoryIcon").addEventListener("change",updateIconPreview);updateIconPreview();
 $("cancelCategoryEdit").addEventListener("click",resetForm);
 $("categoryForm").addEventListener("submit",e=>{
  e.preventDefault();const name=$("newCategoryName").value.trim(),type=$("newCategoryType").value,icon=$("newCategoryIcon").value,color=$("newCategoryColor").value;
  if(!name)return;
  const duplicate=allCategoryNames().some(x=>x.toLowerCase()===name.toLowerCase()&&x!==editingCategoryName);
  if(duplicate){MFPopup.alert("That category already exists.");return;}
  if(editingCategoryName){
   const old=editingCategoryName,c=categories().find(x=>x.name===old);if(!c)return;
   state().transactions.forEach(x=>{if(x.category===old)x.category=name;});
   state().budgets.forEach(x=>{if(x.category===old)x.category=name;});
   state().payments.forEach(x=>{if(x.category===old)x.category=name;});
   c.name=name;c.type=type;c.icon=icon;c.color=color;c.updatedAt=new Date().toISOString();
  }else{
   const archived=categories().find(c=>String(c.name).toLowerCase()===name.toLowerCase()&&c.archived);
   if(archived){archived.archived=false;archived.type=type;archived.icon=icon;archived.color=color;archived.updatedAt=new Date().toISOString();delete archived.archivedAt;}
   else{state().deletedRecords=Array.isArray(state().deletedRecords)?state().deletedRecords:[];state().deletedRecords=state().deletedRecords.filter(x=>!(x.collection==="categories"&&String(x.key)===name));categories().push({name,type,icon,color,createdAt:new Date().toISOString()});}
  }
  resetForm();api.save();
 });
 $("categoryRecords").addEventListener("click",e=>{
  const edit=e.target.closest("[data-category-edit]"),del=e.target.closest("[data-category-delete]");
  if(edit){const c=categories().find(x=>x.name===edit.dataset.categoryEdit);if(!c)return;editingCategoryName=c.name;$("newCategoryName").value=c.name;$("newCategoryType").value=c.type||"both";$("newCategoryIcon").value=c.icon||"✦";$("newCategoryColor").value=safeColor(c.color);$("categoryFormHeading").textContent="Edit category";$("saveCategoryBtn").textContent="Save changes";$("cancelCategoryEdit").hidden=false;$("categoryForm").scrollIntoView({behavior:"smooth",block:"center"});return;}
  if(!del)return;
  const name=del.dataset.categoryDelete,current=state(),used=(current.transactions||[]).some(x=>x.category===name)||(current.budgets||[]).some(x=>x.category===name)||(current.payments||[]).some(x=>x.category===name);
  const c=categories().find(x=>x.name===name);if(!c)return;
  if(used){if(!confirm("This category is used in your records. Archive it? Your transaction history will be preserved."))return;c.archived=true;c.archivedAt=new Date().toISOString();}
  else{if(!confirm("Delete this category?"))return;api.markDeleted("categories",name);state().categories=categories().filter(x=>x.name!==name);}
  api.save();
 });
 render();window.addEventListener("myfinance:data-changed",render);window.addEventListener("myfinance:cloud-loaded",render);
}
