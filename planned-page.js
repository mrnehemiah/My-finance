import { initWorkspace } from "./workspace-runtime.mjs";
const $ = (id) => document.getElementById(id);
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
}[ch]));
const today = () => {
  const d=new Date();
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
};
const defaults=["Food","Transport","Education","Rent","Shopping","Salary / Allowance","Business","Bills","Health","Utilities","Other"];
const workspace=await initWorkspace({appId:"plannedApp",statusId:"syncStatus",mountId:"plannedApp",fallbackHref:"./index.html",fallbackLabel:"Return to Dashboard"});
if(workspace.authenticated){
 const api=workspace.api,state=()=>api.state;
 const money=value=>(state().currency||"TZS")+" "+Math.max(0,Number(value)||0).toLocaleString("en-US",{maximumFractionDigits:0});
 const records=()=>Array.isArray(state().payments)?state().payments:[];
 const purchases=()=>records().filter(p=>p.type==="purchase"||p.type==="plannedPurchase");
 const linkedGoal=p=>(Array.isArray(state().goals)?state().goals:[]).find(g=>String(g.id)===String(p.linkedGoalId));
 function render(){
  const items=purchases(),open=items.filter(p=>p.status!=="paid");
  const total=open.reduce((sum,p)=>sum+Math.max(0,(Number(p.amount)||0)-(Array.isArray(p.paymentRecords)?p.paymentRecords.reduce((n,r)=>n+Math.max(0,Number(r.amount)||0),0):0)),0);
  const saved=open.reduce((sum,p)=>sum+Math.min(Math.max(0,Number(p.amount)||0),Math.max(0,Number(linkedGoal(p)?.current)||0)),0);
  $("plannedCount").textContent=String(open.length);$("plannedTotal").textContent=money(total);$("plannedSaved").textContent=money(saved);
  const list=$("plannedRecords");
  list.innerHTML=items.length?items.slice().sort((a,b)=>String(a.dueDate||"").localeCompare(String(b.dueDate||""))).map(p=>{
   const goal=linkedGoal(p),amount=Math.max(0,Number(p.amount)||0),current=Math.max(0,Number(goal?.current)||0);
   const paid=p.status==="paid",due=String(p.dueDate||""),overdue=!paid&&due&&due<today();
   const remaining=Math.max(0,amount-(Array.isArray(p.paymentRecords)?p.paymentRecords.reduce((n,r)=>n+Math.max(0,Number(r.amount)||0),0):0));
   const status=paid?"Completed":overdue?"Overdue":Array.isArray(p.paymentRecords)&&p.paymentRecords.length?"Partially paid":"Planned";
   const recurrence=p.recurrence&&p.recurrence!=="none"?" · Repeats "+escapeHtml(p.recurrence):"";
   return '<article class="dashboard-item"><span class="dashboard-icon">◷</span><span class="dashboard-item-main"><b>'+escapeHtml(p.title||"Planned purchase")+'</b><small>'+escapeHtml(p.category||"General")+' · '+escapeHtml(due||"No date")+(p.note?" · "+escapeHtml(p.note):"")+recurrence+'</small><small><span class="workspace-tag">'+status+'</span>'+(goal?" · Linked savings: "+escapeHtml(goal.name):"")+'</small>'+(paid?'<small>Actual cost: '+money(p.actualAmount??p.amount)+'</small>':'')+'</span><span class="workspace-balance">'+money(remaining)+'</span><span class="workspace-record-actions">'+(!paid?'<button type="button" data-plan-complete="'+escapeHtml(p.id)+'">Record purchase</button>':'')+'<button type="button" data-plan-delete="'+escapeHtml(p.id)+'" class="danger">Delete</button></span></article>';
  }).join(""):'<div class="empty">No planned purchases yet. Add your first purchase plan.</div>';
 }
 function refreshCategories(){
  const select=$("plannedCategory"),old=select.value;
  const custom=(Array.isArray(state().categories)?state().categories:[]).filter(c=>!c.archived&&(!c.type||c.type==="both"||c.type==="expense")).map(c=>c.name);
  const names=[...new Set([...defaults,...custom])];
  select.innerHTML=names.map(name=>'<option value="'+escapeHtml(name)+'">'+escapeHtml(name)+'</option>').join("");
  if(names.includes(old))select.value=old;
 }
 function openEditor(){
  $("plannedForm").reset();$("plannedDate").value=today();$("plannedRecurrenceEndWrap").hidden=true;
  $("plannedEditor").hidden=false;$("plannedEditor").scrollIntoView({behavior:"smooth",block:"start"});
  $("plannedTitle").focus();
 }
 function closeEditor(){$("plannedEditor").hidden=true;$("plannedForm").reset();}
 $("newPlannedBtn").addEventListener("click",openEditor);
 $("cancelPlannedEdit").addEventListener("click",closeEditor);
 $("plannedRecurrence").addEventListener("change",()=>{
  const repeating=$("plannedRecurrence").value!=="none";
  $("plannedRecurrenceEndWrap").hidden=!repeating;
  if(!repeating)$("plannedRecurrenceEnd").value="";
 });
 $("plannedRecurrenceEnd").addEventListener("input",()=>$("plannedRecurrenceEnd").setCustomValidity(""));
 refreshCategories();render();
 window.addEventListener("myfinance:data-changed",render);
 window.addEventListener("myfinance:cloud-loaded",()=>{refreshCategories();render();});
 const runtime=document.createElement("script");
 runtime.src="./planned-purchase-runtime.js";
 runtime.onerror=()=>{$("syncStatus").textContent="Could not load purchase tracking tools. Your saved records remain unchanged."; $("syncStatus").dataset.state="error";};
 document.body.append(runtime);
}
