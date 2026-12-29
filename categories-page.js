import { initWorkspace } from "./workspace-runtime.mjs";
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const defaultCategories=["Food","Transport","Education","Rent","Shopping","Salary / Allowance","Business","Bills","Health","Utilities","Other"];
const safeColor=value=>/^#[0-9a-f]{6}$/i.test(String(value||""))?String(value):"#9B5DE5";
const workspace=await initWorkspace({appId:"categoriesApp",statusId:"syncStatus",mountId:"categoriesApp",fallbackHref:"./index.html",fallbackLabel:"Return to Dashboard"});
if(workspace.authenticated){
 const api=workspace.api,state=()=>api.state;let editingCategoryName=null,categoryFilter="all";
 const money=n=>(state().currency||"TZS")+" "+Number(n||0).toLocaleString("en-US",{maximumFractionDigits:0});
 const categories=()=>{state().categories=Array.isArray(state().categories)?state().categories:[];return state().categories;};
 const allCategoryNames=()=>[...new Set([...defaultCategories,...categories().filter(c=>!c.archived).map(c=>c.name)])];
 function render(){
  const current=state(),transactions=Array.isArray(current.transactions)?current.transactions:[],budgets=Array.isArray(current.budgets)?current.budgets:[],payments=Array.isArray(current.payments)?current.payments:[];
  const monthKey=new Date().toISOString().slice(0,7),catalog=[...defaultCategories.map(name=>({name,type:"both",source:"default",icon:"✦",color:"#9B5DE5"})),...categories().filter(c=>!c.archived).map(c=>({...c,source:"custom"}))].filter((c,i,a)=>a.findIndex(x=>x.name.toLowerCase()===c.name.toLowerCase())===i);
  const sum=(name,type)=>transactions.filter(t=>t.category===name&&t.type===type).reduce((n,t)=>n+Number(t.amount||0),0),eligible=(c,type)=>c.type==="both"||c.type===type;
  const incomeCatalog=catalog.filter(c=>eligible(c,"income")),expenseCatalog=catalog.filter(c=>eligible(c,"expense"));
  $("categoryIncomeCount").textContent=String(incomeCatalog.length);$("categoryExpenseCount").textContent=String(expenseCatalog.length);$("categoryCustomCount").textContent=String(categories().filter(c=>!c.archived).length);
  $("categoryIncomeTotal").textContent="This month · "+money(transactions.filter(t=>t.type==="income"&&String(t.date||"").startsWith(monthKey)).reduce((n,t)=>n+Number(t.amount||0),0));
  $("categoryExpenseTotal").textContent="This month · "+money(transactions.filter(t=>t.type==="expense"&&String(t.date||"").startsWith(monthKey)).reduce((n,t)=>n+Number(t.amount||0),0));
  $("categoryStatsMonth").textContent=new Intl.DateTimeFormat("en",{month:"long",year:"numeric"}).format(new Date());
  const ranked=expenseCatalog.map(c=>({c,amount:transactions.filter(t=>t.category===c.name&&t.type==="expense"&&String(t.date||"").startsWith(monthKey)).reduce((n,t)=>n+Number(t.amount||0),0)})).filter(x=>x.amount>0).sort((a,b)=>b.amount-a.amount).slice(0,6),max=Math.max(1,...ranked.map(x=>x.amount));
  $("categoryStatsBars").innerHTML=ranked.length?ranked.map(x=>'<div class="bar-row"><div class="bar-name"><span>'+esc(x.c.icon||"◈")+'</span><span>'+esc(x.c.name)+'</span></div><div class="bar-track"><div class="bar-fill" style="width:'+Math.max(2,x.amount/max*100)+'%;background:'+safeColor(x.c.color)+'"></div></div><strong class="bar-value">'+money(x.amount)+'</strong></div>').join(""):'<div class="empty">No expense transactions recorded this month yet. Your statistics will appear here automatically.</div>';
  $("categoryFilter").value=categoryFilter;
  const visible=catalog.filter(c=>categoryFilter==="all"||c.type==="both"||c.type===categoryFilter);
  $("categoryRecords").innerHTML=visible.length?visible.map(c=>{
   const inc=sum(c.name,"income"),exp=sum(c.name,"expense"),count=transactions.filter(t=>t.category===c.name).length,used=transactions.some(t=>t.category===c.name)||budgets.some(b=>b.category===c.name)||payments.some(p=>p.category===c.name);
   return '<article class="record"><div class="record-top"><span class="record-icon" style="background:'+safeColor(c.color)+'20;color:'+safeColor(c.color)+'">'+esc(c.icon||"◈")+'</span><span class="record-main"><b>'+esc(c.name)+'</b><small>'+(c.type==="both"?"Income & expenses":c.type==="income"?"Income":"Expenses")+' · '+(c.source==="custom"?"Custom":"Default")+' · '+count+' records</small></span></div><div class="record-amounts"><div><small>Income · all time</small><strong class="positive">'+money(inc)+'</strong></div><div><small>Expenses · all time</small><strong class="negative">'+money(exp)+'</strong></div></div><div class="record-actions">'+(c.source==="custom"?'<button type="button" data-category-edit="'+esc(c.name)+'">Edit</button><button type="button" class="danger" data-category-delete="'+esc(c.name)+'">'+(used?"Archive":"Delete")+'</button>':'<span class="tag">Built-in</span>')+'</div></article>';
  }).join(""):'<div class="empty">No categories match this filter.</div>';
 }
 function resetForm(){editingCategoryName=null;$("categoryForm").reset();$("categoryFormHeading").textContent="Add a category";$("saveCategoryBtn").textContent="Add category";$("cancelCategoryEdit").hidden=true;}
 $("categoryFilter").addEventListener("change",e=>{categoryFilter=e.target.value;render();});
 $("cancelCategoryEdit").addEventListener("click",resetForm);
 $("categoryForm").addEventListener("submit",e=>{
  e.preventDefault();const name=$("newCategoryName").value.trim(),type=$("newCategoryType").value,icon=$("newCategoryIcon").value,color=$("newCategoryColor").value;
  if(!name)return;
  const duplicate=allCategoryNames().some(x=>x.toLowerCase()===name.toLowerCase()&&x!==editingCategoryName);
  if(duplicate){alert("That category already exists.");return;}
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
