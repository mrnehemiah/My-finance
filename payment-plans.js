(()=>{"use strict";
if(window.__mfPaymentPlansLoaded)return;
window.__mfPaymentPlansLoaded=true;
const core=window.MyFinancePaymentPlanCore;
const $=id=>document.getElementById(id);
const escape=value=>String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const localDate=date=>{const d=date||new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
const money=value=>{const state=window.mfQuickActionsApi?.state||{};return (state.currency||"TZS")+" "+Number(value||0).toLocaleString("en-US",{maximumFractionDigits:0})};
let filter="all",search="",editingId=null,recordingId=null,calendarMonth=new Date(),calendarSelected="";
let ready=false;
function waitForApi(attempt){
 const api=window.mfQuickActionsApi;
 if(!api||!api.state||typeof api.save!=="function"||!document.querySelector("main")){
  if(attempt<100)window.setTimeout(()=>waitForApi(attempt+1),80);
  return;
 }
 if(ready)return;
 ready=true;
 init(api);
}
function init(api){
 const state=()=>api.state;
 const plans=()=>{state().payments=Array.isArray(state().payments)?state().payments:[];return state().payments.filter(item=>item.type!=="purchase"&&item.type!=="plannedPurchase")};
 const paid=plan=>core.paidTotal(plan);
 const left=plan=>core.remaining(plan);
 const today=()=>localDate();
 const planStatus=plan=>core.status(plan,today());
 const showNotice=(target,message,isError)=>{const node=$(target);if(!node)return;node.textContent=message;node.hidden=false;node.dataset.state=isError?"error":"success";};
 const injectStyles=()=>{
  if($("mfPaymentPlansStyles"))return;
  const style=document.createElement("style");style.id="mfPaymentPlansStyles";
  style.textContent="#payment-plans{max-width:1120px;margin:0 auto;padding-bottom:34px}#payment-plans .pp-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;margin-bottom:18px}#payment-plans .pp-head h2{font-size:clamp(25px,3vw,32px);letter-spacing:-1px;margin:4px 0}#payment-plans .pp-head p{color:var(--muted);font-size:13px;margin:0}#payment-plans .pp-primary{border:0;border-radius:13px;padding:12px 16px;background:linear-gradient(110deg,#e83e9b,#7438c8);color:#fff;font-weight:800;box-shadow:0 8px 20px #9b45b52b}#payment-plans .pp-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:11px;margin:17px 0}#payment-plans .pp-stat{min-width:0;padding:16px;border:1px solid var(--line);border-radius:17px;background:var(--panel);box-shadow:var(--shadow)}#payment-plans .pp-stat small{display:block;color:var(--muted);font-size:11px}#payment-plans .pp-stat strong{display:block;margin-top:7px;font-size:clamp(17px,2vw,22px);overflow-wrap:anywhere}#payment-plans .pp-toolbar{display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin:16px 0}#payment-plans .pp-search{flex:1 1 210px;min-width:0;padding:11px 13px;border:1px solid var(--line);border-radius:12px;background:var(--panel);color:var(--ink)}#payment-plans .pp-filters{display:flex;gap:5px;overflow-x:auto;padding:4px;border:1px solid var(--line);border-radius:12px;background:var(--bg)}#payment-plans .pp-filters button{white-space:nowrap;padding:8px 11px;border-radius:9px;color:var(--muted);font-size:11px;font-weight:750}#payment-plans .pp-filters button.active{background:linear-gradient(110deg,#e83e9b,#7438c8);color:#fff}#payment-plans .pp-list{display:grid;gap:12px}#payment-plans .pp-card{padding:17px;border:1px solid var(--line);border-radius:18px;background:var(--panel);box-shadow:var(--shadow)}#payment-plans .pp-card-top{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}#payment-plans .pp-title{font-size:15px;font-weight:850;color:var(--ink)}#payment-plans .pp-meta{margin-top:5px;color:var(--muted);font-size:11px;line-height:1.6}#payment-plans .pp-status{display:inline-flex;align-items:center;padding:5px 9px;border-radius:99px;background:var(--soft-purple);color:var(--purple);font-size:10px;font-weight:800;white-space:nowrap}#payment-plans .pp-status.overdue{background:#fff0f1;color:#b42336}#payment-plans .pp-status.paid{background:#eaf8f0;color:#187344}#payment-plans .pp-status.due{background:#fff3df;color:#96600d}#payment-plans .pp-status.cancelled{background:var(--bg);color:var(--muted)}#payment-plans .pp-values{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:15px 0 10px}#payment-plans .pp-values div{min-width:0;padding:10px;border-radius:12px;background:var(--bg)}#payment-plans .pp-values small{display:block;color:var(--muted);font-size:10px}#payment-plans .pp-values b{display:block;margin-top:5px;font-size:13px;overflow-wrap:anywhere}#payment-plans .pp-progress{height:7px;border-radius:99px;overflow:hidden;background:var(--soft-purple)}#payment-plans .pp-progress span{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#e83e9b,#7438c8)}#payment-plans .pp-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:13px}#payment-plans .pp-actions button{padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--panel);color:var(--ink);font-size:11px;font-weight:750}#payment-plans .pp-actions .primary{background:linear-gradient(110deg,#e83e9b,#7438c8);border:0;color:white}#payment-plans .pp-actions .danger{color:#b42336}#payment-plans .pp-editor{margin:15px 0;padding:18px;border:1px solid var(--line);border-radius:18px;background:var(--panel)}#payment-plans .pp-editor[hidden]{display:none!important}#payment-plans .pp-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}#payment-plans .pp-field{display:grid;gap:6px;min-width:0}#payment-plans .pp-field.full{grid-column:1/-1}#payment-plans .pp-field label{font-size:11px;font-weight:750;color:var(--muted)}#payment-plans .pp-field input,#payment-plans .pp-field select,#payment-plans .pp-field textarea{width:100%;min-width:0;padding:11px 12px;border:1px solid var(--line);border-radius:11px;background:var(--bg);color:var(--ink);font:inherit;font-size:13px}#payment-plans .pp-field textarea{min-height:76px;resize:vertical}#payment-plans .pp-editor-actions{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:15px}#payment-plans .pp-editor-actions button{padding:10px 14px;border:1px solid var(--line);border-radius:11px;font-size:12px;font-weight:800}#payment-plans .pp-feedback{margin-top:10px;padding:10px 12px;border-radius:11px;background:var(--soft-purple);color:var(--purple);font-size:12px}#payment-plans .pp-feedback[data-state=error]{background:#fff0f1;color:#b42336}#payment-plans .pp-history{margin-top:13px;border-top:1px solid var(--line);padding-top:11px}#payment-plans .pp-history summary{cursor:pointer;color:var(--purple);font-size:11px;font-weight:800}#payment-plans .pp-history-row{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid var(--line);font-size:11px}#payment-plans .pp-calendar{padding:16px;border:1px solid var(--line);border-radius:18px;background:var(--panel);box-shadow:var(--shadow);margin:18px 0}#payment-plans .pp-calendar-head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px}#payment-plans .pp-calendar-head button{padding:7px 10px;border:1px solid var(--line);border-radius:9px;background:var(--panel);color:var(--ink)}#payment-plans .pp-calendar-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}#payment-plans .pp-calendar-grid span,#payment-plans .pp-calendar-grid button{min-width:0;text-align:center;padding:8px 2px;border-radius:9px;font-size:11px}#payment-plans .pp-calendar-grid span{color:var(--muted);font-weight:800}#payment-plans .pp-calendar-grid button{background:var(--bg);color:var(--ink);min-height:42px}#payment-plans .pp-calendar-grid button.muted{opacity:.35}#payment-plans .pp-calendar-grid button.has-plan{outline:1px solid #b77bd1;background:var(--soft-purple)}#payment-plans .pp-calendar-grid button.selected{background:linear-gradient(110deg,#e83e9b,#7438c8);color:white}#payment-plans .pp-calendar-grid button small{display:block;font-size:8px;color:inherit}#payment-plans .pp-empty{padding:25px;border:1px dashed var(--line);border-radius:15px;text-align:center;color:var(--muted);font-size:12px}#mfPaymentPlanActivity{margin-top:16px}#mfPaymentPlanActivity .pp-activity-row{display:flex;justify-content:space-between;gap:12px;padding:11px 0;border-bottom:1px solid var(--line);font-size:12px}#mfPaymentPlanActivity .pp-activity-row:last-child{border-bottom:0}@media(max-width:760px){#payment-plans .pp-stats{grid-template-columns:repeat(2,minmax(0,1fr))}#payment-plans .pp-head{align-items:flex-start}#payment-plans .pp-values{gap:6px}#payment-plans .pp-values div{padding:8px}}@media(max-width:520px){#payment-plans .pp-head{flex-direction:column}#payment-plans .pp-head .pp-primary{width:100%}#payment-plans .pp-form-grid{grid-template-columns:1fr}#payment-plans .pp-field.full{grid-column:auto}#payment-plans .pp-actions button{flex:1 1 auto}#payment-plans .pp-calendar-grid{gap:3px}#payment-plans .pp-calendar-grid span,#payment-plans .pp-calendar-grid button{padding:7px 1px;font-size:10px}}";
  document.head.appendChild(style);
 };
 const injectPage=()=>{
  if($("payment-plans"))return;
  const main=document.querySelector("main");
  main.insertAdjacentHTML("beforeend",'<section class="page" id="payment-plans"><div class="pp-head"><div><span class="more-kicker">PLAN AHEAD · PAYMENT SCHEDULE</span><h2>Plan for Payment</h2><p>Schedule upcoming bills and track every payment without reserving or deducting money in advance.</p></div><button class="pp-primary" type="button" id="ppNewPlan">+ Create Payment Plan</button></div><div class="pp-stats"><div class="pp-stat"><small>Total Planned Remaining</small><strong id="ppTotalRemaining">TZS 0</strong></div><div class="pp-stat"><small>Upcoming Payments</small><strong id="ppUpcomingCount">0</strong></div><div class="pp-stat"><small>Paid So Far</small><strong id="ppPaidTotal">TZS 0</strong></div><div class="pp-stat"><small>Overdue Remaining</small><strong id="ppOverdueTotal">TZS 0</strong></div></div><section class="pp-calendar"><div class="pp-calendar-head"><div><b>Payment Calendar</b><div class="muted" style="font-size:11px">Your planned due dates</div></div><div><button type="button" id="ppCalendarPrev" aria-label="Previous month">‹</button> <button type="button" id="ppCalendarNext" aria-label="Next month">›</button></div></div><div id="ppCalendarTitle" style="font-weight:800;font-size:13px;margin-bottom:10px"></div><div class="pp-calendar-grid" id="ppCalendarGrid"></div><button type="button" id="ppClearCalendar" class="mf-text-link" style="margin-top:9px" hidden>Clear selected date</button></section><div class="pp-toolbar"><input class="pp-search" id="ppSearch" type="search" placeholder="Search payment plans..." aria-label="Search payment plans"><div class="pp-filters" role="group" aria-label="Filter payment plans"><button type="button" class="active" data-pp-filter="all">All</button><button type="button" data-pp-filter="upcoming">Upcoming</button><button type="button" data-pp-filter="overdue">Overdue</button><button type="button" data-pp-filter="paid">Paid</button><button type="button" data-pp-filter="cancelled">Cancelled</button></div></div><div id="ppPlanList" class="pp-list" aria-live="polite"></div><section class="pp-editor" id="ppPlanEditor" hidden><div class="panel-head"><div><h3 id="ppPlanEditorTitle">Create Payment Plan</h3><div class="muted">This is a reminder and tracking record only.</div></div><button type="button" id="ppPlanEditorClose" class="btn secondary">Close</button></div><form id="ppPlanForm"><div class="pp-form-grid"><div class="pp-field"><label for="ppTitle">Payment name</label><input id="ppTitle" maxlength="100" required placeholder="e.g. House Rent"></div><div class="pp-field"><label for="ppCategory">Category</label><select id="ppCategory"><option>Rent</option><option>Electricity</option><option>Water</option><option>School Fees</option><option>Loan Repayment</option><option>Insurance</option><option>Subscription</option><option>Business Expenses</option><option>Shopping</option><option>Other</option></select></div><div class="pp-field"><label for="ppAmount">Planned amount</label><input id="ppAmount" type="number" min="1" step="1" required inputmode="numeric"></div><div class="pp-field"><label for="ppDueDate">Due date</label><input id="ppDueDate" type="date" required></div><div class="pp-field"><label for="ppRecurrence">Repeat</label><select id="ppRecurrence"><option value="none">One-time</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option><option value="custom">Custom interval</option></select></div><div class="pp-field" id="ppCustomWrap" hidden><label>Custom interval</label><div style="display:flex;gap:7px"><input id="ppCustomInterval" type="number" min="1" max="365" value="1" aria-label="Interval count"><select id="ppCustomUnit" aria-label="Interval unit"><option value="day">Days</option><option value="week">Weeks</option><option value="month">Months</option><option value="year">Years</option></select></div></div><div class="pp-field"><label for="ppEndDate">Repeat until (optional)</label><input id="ppEndDate" type="date"></div><div class="pp-field"><label for="ppReminder">Reminder</label><select id="ppReminder"><option value="0">On due date</option><option value="1" selected>1 day before</option><option value="2">2 days before</option><option value="3">3 days before</option><option value="7">7 days before</option><option value="14">14 days before</option><option value="30">30 days before</option></select></div><div class="pp-field full"><label for="ppNote">Notes (optional)</label><textarea id="ppNote" maxlength="600" placeholder="Add details about this payment..."></textarea></div></div><div class="pp-feedback" id="ppPlanFeedback" hidden role="status"></div><div class="pp-editor-actions"><button type="button" id="ppPlanCancel">Cancel</button><button type="submit" class="pp-primary" id="ppPlanSave">Save Payment Plan</button></div></form></section><section class="pp-editor" id="ppRecordEditor" hidden><div class="panel-head"><div><h3 id="ppRecordTitle">Record Payment</h3><div class="muted" id="ppRecordRemaining"></div></div><button type="button" id="ppRecordClose" class="btn secondary">Close</button></div><form id="ppRecordForm"><div class="pp-form-grid"><div class="pp-field"><label for="ppRecordAmount">Amount paid</label><input id="ppRecordAmount" type="number" min="1" step="1" required inputmode="numeric"></div><div class="pp-field"><label for="ppRecordDate">Payment date</label><input id="ppRecordDate" type="date" required></div><div class="pp-field"><label for="ppRecordSource">Paid from</label><select id="ppRecordSource"><option value="external">Outside My Finance</option><option value="main">My Finance Main Balance</option></select></div><div class="pp-field"><label for="ppRecordMethod">Payment method</label><select id="ppRecordMethod"><option>Cash</option><option>M-Pesa</option><option>Airtel Money</option><option>Mixx by Yas</option><option>HaloPesa</option><option>Bank Transfer</option><option>Visa / Mastercard</option><option>Other</option></select></div><div class="pp-field full"><label for="ppRecordReference">Reference / receipt number (optional)</label><input id="ppRecordReference" maxlength="100" placeholder="Transaction reference"></div><div class="pp-field full"><label for="ppRecordNote">Payment note (optional)</label><textarea id="ppRecordNote" maxlength="300" placeholder="Add a payment note..."></textarea></div></div><div class="pp-feedback" id="ppRecordFeedback" hidden role="status"></div><div class="pp-editor-actions"><button type="button" id="ppRecordCancel">Cancel</button><button type="submit" class="pp-primary">Save Payment Record</button></div></form></section></section>');
  const nav=document.querySelector(".mf-side-nav");
  if(nav&&!nav.querySelector('[data-page="payment-plans"]')){
   nav.insertAdjacentHTML("beforeend",'<button type="button" data-page="payment-plans" aria-label="Plan for Payment"><span class="nav-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M7.5 3.5v4M16.5 3.5v4M3.5 10h17M8 14h3m2 0h3"/></svg></span><span class="nav-label">Plan Payment</span></button>');
   nav.querySelector('[data-page="payment-plans"]').addEventListener("click",()=>window.showPage("payment-plans"));
  }
  const more=$("more");
  if(more&&!$("ppMoreShortcut"))more.insertAdjacentHTML("beforeend",'<button class="more-feature-card" id="ppMoreShortcut" type="button"><span class="more-feature-icon">◷</span><b>Plan for Payment</b><small>Schedule bills and track partial payments</small></button>');
  $("ppMoreShortcut")?.addEventListener("click",()=>window.showPage("payment-plans"));
 };
 const closeEditors=()=>{$("ppPlanEditor").hidden=true;$("ppRecordEditor").hidden=true;};
 const showPlanEditor=(plan)=>{
  editingId=plan?String(plan.id):null;
  $("ppPlanForm").reset();
  $("ppPlanEditorTitle").textContent=plan?"Edit Payment Plan":"Create Payment Plan";
  $("ppTitle").value=plan?.title||"";
  $("ppCategory").value=plan?.category||"Other";
  $("ppAmount").value=plan?.amount??"";
  $("ppDueDate").value=plan?.dueDate||today();
  $("ppRecurrence").value=plan?.recurrence||"none";
  $("ppCustomInterval").value=plan?.customInterval||1;
  $("ppCustomUnit").value=plan?.customUnit||"day";
  $("ppEndDate").value=plan?.recurrenceEndDate||"";
  $("ppReminder").value=String(plan?.reminderDays??1);
  $("ppNote").value=plan?.note||"";
  $("ppCustomWrap").hidden=$("ppRecurrence").value!=="custom";
  $("ppPlanFeedback").hidden=true;
  $("ppRecordEditor").hidden=true;
  $("ppPlanEditor").hidden=false;
  $("ppPlanEditor").scrollIntoView({behavior:"smooth",block:"start"});
  $("ppTitle").focus({preventScroll:true});
 };
 const showRecordEditor=plan=>{
  recordingId=String(plan.id);
  $("ppRecordForm").reset();
  $("ppRecordTitle").textContent="Record payment · "+plan.title;
  $("ppRecordRemaining").textContent="Remaining amount: "+money(left(plan));
  $("ppRecordAmount").value="";
  $("ppRecordAmount").max=String(left(plan));
  $("ppRecordDate").value=today();
  $("ppRecordSource").value="external";
  $("ppRecordFeedback").hidden=true;
  $("ppPlanEditor").hidden=true;
  $("ppRecordEditor").hidden=false;
  $("ppRecordEditor").scrollIntoView({behavior:"smooth",block:"start"});
  $("ppRecordAmount").focus({preventScroll:true});
 };
 const recurrenceLabel=plan=>{
  const rule=plan.recurrence||"none";
  if(rule==="none")return "One-time";
  if(rule==="custom")return "Every "+Number(plan.customInterval||1)+" "+(plan.customUnit||"day")+(Number(plan.customInterval||1)===1?"":"s");
  return rule.charAt(0).toUpperCase()+rule.slice(1);
 };
 const badgeLabel=status=>({upcoming:"Upcoming",due:"Due today",overdue:"Overdue",partial:"Partially paid",paid:"Paid",cancelled:"Cancelled"}[status]||"Upcoming");
 const renderList=()=>{
  const now=today();
  let rows=plans().map(plan=>({plan,status:core.status(plan,now),paid:paid(plan),remaining:left(plan)}));
  if(filter==="upcoming")rows=rows.filter(x=>["upcoming","due","partial"].includes(x.status));
  else if(filter==="overdue")rows=rows.filter(x=>x.status==="overdue");
  else if(filter==="paid")rows=rows.filter(x=>x.status==="paid");
  else if(filter==="cancelled")rows=rows.filter(x=>x.status==="cancelled");
  if(calendarSelected)rows=rows.filter(x=>String(x.plan.dueDate||"")===calendarSelected);
  if(search)rows=rows.filter(x=>(String(x.plan.title||"")+" "+String(x.plan.category||"")+" "+String(x.plan.note||"")).toLowerCase().includes(search));
  rows.sort((a,b)=>String(a.plan.dueDate||"9999-12-31").localeCompare(String(b.plan.dueDate||"9999-12-31")));
  $("ppPlanList").innerHTML=rows.length?rows.map(({plan,status,paid:paidAmount,remaining})=>{
   const pct=Number(plan.amount)>0?Math.min(100,Math.round(paidAmount/Number(plan.amount)*100)):0;
   const records=Array.isArray(plan.paymentRecords)?plan.paymentRecords:[];
   const statusText=status==="overdue"&&paidAmount>0?"Partially paid · Overdue":badgeLabel(status);
   return '<article class="pp-card" data-plan-id="'+escape(plan.id)+'"><div class="pp-card-top"><div><div class="pp-title">'+escape(plan.title||"Payment plan")+'</div><div class="pp-meta">'+escape(plan.category||"Other")+' · Due '+escape(plan.dueDate||"No date")+' · '+escape(recurrenceLabel(plan))+(plan.note?"<br>"+escape(plan.note):"")+'</div></div><span class="pp-status '+status+'">'+statusText+'</span></div><div class="pp-values"><div><small>Planned amount</small><b>'+money(plan.amount)+'</b></div><div><small>Paid so far</small><b>'+money(paidAmount)+'</b></div><div><small>Remaining</small><b>'+money(remaining)+'</b></div></div><div class="pp-progress" role="progressbar" aria-label="Payment progress" aria-valuenow="'+pct+'" aria-valuemin="0" aria-valuemax="100"><span style="width:'+pct+'%"></span></div><div class="pp-actions">'+(remaining>0&&status!=="cancelled"?'<button type="button" class="primary" data-pp-action="record">Record Payment</button>':'')+'<button type="button" data-pp-action="edit">Edit</button>'+(status!=="paid"&&status!=="cancelled"?'<button type="button" data-pp-action="postpone">Postpone</button>':'')+(status!=="paid"&&status!=="cancelled"?'<button type="button" data-pp-action="cancel">Cancel Plan</button>':'')+'<button type="button" class="danger" data-pp-action="delete">Delete</button></div>'+(records.length?'<details class="pp-history"><summary>Payment history · '+records.length+'</summary>'+records.slice().sort((a,b)=>String(b.date||"").localeCompare(String(a.date||""))).map(item=>'<div class="pp-history-row"><span>'+escape(item.date||"No date")+' · '+escape(item.method||"Payment")+' · '+escape(item.source==="main"?"Main Balance":"Outside My Finance")+(item.reference?"<br>Ref: "+escape(item.reference):"")+'</span><b>'+money(item.amount)+'</b></div>').join("")+'</details>':'')+'</article>';
  }).join(""):'<div class="pp-empty">No payment plans match this view. Create a plan to start tracking your upcoming payments.</div>';
 };
 const renderStats=()=>{
  const rows=plans().map(plan=>({plan,status:core.status(plan,today()),paid:paid(plan),remaining:left(plan)}));
  const active=rows.filter(x=>x.status!=="paid"&&x.status!=="cancelled");
  const overdue=active.filter(x=>x.status==="overdue");
  $("ppTotalRemaining").textContent=money(active.reduce((sum,x)=>sum+x.remaining,0));
  $("ppUpcomingCount").textContent=String(active.filter(x=>["upcoming","due","partial"].includes(x.status)).length);
  $("ppPaidTotal").textContent=money(rows.reduce((sum,x)=>sum+x.paid,0));
  $("ppOverdueTotal").textContent=money(overdue.reduce((sum,x)=>sum+x.remaining,0));
  const sumRemaining=active.reduce((sum,x)=>sum+x.remaining,0);
  const sumEl=$("mfSumPayments");if(sumEl)sumEl.textContent=money(sumRemaining);
  const outstanding=$("mfPaymentOutstanding");if(outstanding)outstanding.textContent=money(sumRemaining);
  const count=$("mfPaymentCount");if(count)count.textContent=active.length+" unpaid item"+(active.length===1?"":"s");
  const overdueCount=$("mfPaymentOverdue");if(overdueCount)overdueCount.textContent=String(overdue.length);
  const soonCount=$("mfPaymentSoon");if(soonCount)soonCount.textContent=String(active.filter(x=>["due","upcoming"].includes(x.status)&&x.plan.dueDate&&x.plan.dueDate<=core.addInterval(today(),7,"day")).length);
  const preview=$("paymentPreview");
  if(preview){
   const visible=active.slice().sort((a,b)=>String(a.plan.dueDate||"9999-12-31").localeCompare(String(b.plan.dueDate||"9999-12-31"))).slice(0,5);
   preview.innerHTML=visible.length?visible.map(x=>'<div class="dashboard-item"><span class="dashboard-icon">◷</span><span class="dashboard-item-main"><b>'+escape(x.plan.title||"Planned payment")+'</b><small>'+escape(x.plan.dueDate||"No due date")+' · '+badgeLabel(x.status)+'</small></span><span class="dashboard-item-value">'+money(x.remaining)+'</span></div>').join(""):'<div class="dashboard-empty">No unpaid planned payments. Create a plan to add a reminder.</div>';
  }
 };
 const renderCalendar=()=>{
  const year=calendarMonth.getFullYear(),month=calendarMonth.getMonth();
  const first=new Date(year,month,1),start=(first.getDay()+6)%7,days=new Date(year,month+1,0).getDate();
  $("ppCalendarTitle").textContent=calendarMonth.toLocaleDateString(undefined,{month:"long",year:"numeric"});
  const counts={};plans().filter(p=>p.status!=="cancelled"&&core.remaining(p)>0).forEach(p=>{const key=String(p.dueDate||"");if(key)counts[key]=(counts[key]||0)+1});
  let html=["<span>Mon</span>","<span>Tue</span>","<span>Wed</span>","<span>Thu</span>","<span>Fri</span>","<span>Sat</span>","<span>Sun</span>"].join("");
  const total=Math.ceil((start+days)/7)*7;
  for(let i=0;i<total;i++){
   const day=i-start+1,valid=day>0&&day<=days,date=valid?localDate(new Date(year,month,day)):"";
   const count=valid?(counts[date]||0):0;
   html+='<button type="button" class="'+(!valid?"muted ":"")+(count?"has-plan ":"")+(calendarSelected===date?"selected":"")+'" '+(valid?'data-pp-date="'+date+'"':" disabled")+'>'+ (valid?day:"")+(count?'<small>'+count+' plan'+(count===1?"":"s")+'</small>':"<small> </small>")+'</button>';
  }
  $("ppCalendarGrid").innerHTML=html;
  $("ppClearCalendar").hidden=!calendarSelected;
 };
 const renderActivity=()=>{
  const page=$("transactions");if(!page)return;
  let panel=$("mfPaymentPlanActivity");
  if(!panel){
   panel=document.createElement("section");panel.className="panel";panel.id="mfPaymentPlanActivity";
   panel.innerHTML='<div class="panel-head"><div><h2>Payments made outside My Finance</h2><div class="muted">Completed payment records that did not affect Main Balance.</div></div><span class="workspace-tag">Payment plans</span></div><div id="ppExternalActivity"></div>';
   const activityPanel=page.querySelector(".activity-panel");if(activityPanel)activityPanel.insertAdjacentElement("afterend",panel);else page.appendChild(panel);
  }
  const external=[];
  plans().forEach(plan=>(Array.isArray(plan.paymentRecords)?plan.paymentRecords:[]).filter(record=>record.source!=="main").forEach(record=>external.push({plan,record})));
  external.sort((a,b)=>String(b.record.date||"").localeCompare(String(a.record.date||"")));
  $("ppExternalActivity").innerHTML=external.length?external.map(({plan,record})=>'<div class="pp-activity-row"><span><b>'+escape(plan.title)+'</b><br><small class="muted">'+escape(record.date||"")+' · '+escape(record.method||"Payment")+(record.reference?" · "+escape(record.reference):"")+'</small></span><b>'+money(record.amount)+'</b></div>').join(""):'<div class="pp-empty">No outside payments recorded yet. These payments will appear here without changing Main Balance.</div>';
 };
 const render=()=>{if(!ready)return;renderStats();renderList();renderCalendar();renderActivity();};
 const createNextOccurrence=plan=>{
  if((plan.recurrence||"none")==="none"||plan.nextOccurrenceCreated||!plan.dueDate)return;
  const nextDate=core.nextDueDate(plan);
  if(!nextDate|| (plan.recurrenceEndDate&&nextDate>plan.recurrenceEndDate))return;
  const series=String(plan.recurrenceSeriesId||plan.id),nextId=series+"-"+nextDate;
  if(plans().some(item=>String(item.id)===nextId))return;
  plans().push({...plan,id:nextId,dueDate:nextDate,status:"planned",paymentRecords:[],nextOccurrenceCreated:false,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),previousOccurrenceId:plan.id});
  plan.nextOccurrenceCreated=true;
 };
 const openPage=window.showPage;
 window.showPage=function(id){
  const result=typeof openPage==="function"?openPage.apply(this,arguments):false;
  if(id==="payment-plans"){
   const title=$("pageTitle");if(title)title.textContent="Plan for Payment";
   render();
  }
  return result;
 };
 injectStyles();injectPage();
 const navButton=document.querySelector('.mf-side-nav [data-page="payment-plans"]');
 if(navButton)navButton.addEventListener("click",()=>window.showPage("payment-plans"));
 $("ppNewPlan").addEventListener("click",()=>showPlanEditor(null));
 $("ppPlanEditorClose").addEventListener("click",closeEditors);
 $("ppPlanCancel").addEventListener("click",closeEditors);
 $("ppRecordClose").addEventListener("click",closeEditors);
 $("ppRecordCancel").addEventListener("click",closeEditors);
 $("ppRecurrence").addEventListener("change",()=>{$("ppCustomWrap").hidden=$("ppRecurrence").value!=="custom"});
 $("ppSearch").addEventListener("input",event=>{search=event.target.value.trim().toLowerCase();renderList()});
 $("ppPlanList").addEventListener("click",event=>{
  const button=event.target.closest("[data-pp-action]");if(!button)return;
  const card=button.closest("[data-plan-id]"),plan=plans().find(item=>String(item.id)===card?.dataset.planId);if(!plan)return;
  const action=button.dataset.ppAction;
  if(action==="record")showRecordEditor(plan);
  else if(action==="edit")showPlanEditor(plan);
  else if(action==="postpone"){
   const next=window.prompt("Enter the new due date (YYYY-MM-DD):",plan.dueDate||today());
   if(!next)return;
   if(!/^\d{4}-\d{2}-\d{2}$/.test(next)||Number.isNaN(Date.parse(next+"T00:00:00"))){window.alert("Enter a valid date in YYYY-MM-DD format.");return;}
   plan.dueDate=next;plan.updatedAt=new Date().toISOString();api.save();
  }else if(action==="cancel"){
   if(!window.confirm("Cancel this payment plan? Recorded payments will remain in its history."))return;
   plan.status="cancelled";plan.updatedAt=new Date().toISOString();api.save();
  }else if(action==="delete"){
   if(!window.confirm("Delete this payment plan and its payment history?"))return;
   window.mfMarkDeleted?.("payments",plan.id);
   state().payments=state().payments.filter(item=>String(item.id)!==String(plan.id));
   api.save();
  }
 });
 $("ppPlanForm").addEventListener("submit",event=>{
  event.preventDefault();
  const title=$("ppTitle").value.trim(),amount=Number($("ppAmount").value),dueDate=$("ppDueDate").value,recurrence=$("ppRecurrence").value;
  if(!title||!Number.isFinite(amount)||amount<=0||!dueDate){showNotice("ppPlanFeedback","Enter a name, valid amount and due date.",true);return;}
  const existing=editingId?plans().find(item=>String(item.id)===editingId):null;
  if(editingId&&!existing){showNotice("ppPlanFeedback","This payment plan could not be found. Refresh and try again.",true);return;}
  if(existing&&amount<paid(existing)){showNotice("ppPlanFeedback","The planned amount cannot be lower than payments already recorded.",true);return;}
  const endDate=$("ppEndDate").value;
  if(recurrence!=="none"&&endDate&&endDate<dueDate){showNotice("ppPlanFeedback","Repeat-until date must be on or after the first due date.",true);return;}
  const customInterval=Math.max(1,Math.floor(Number($("ppCustomInterval").value)||1)),customUnit=$("ppCustomUnit").value;
  if(recurrence==="custom"&&(!Number.isFinite(customInterval)||customInterval<1)){showNotice("ppPlanFeedback","Enter a valid custom repeat interval.",true);return;}
  const data={type:"payment",title,amount,dueDate,category:$("ppCategory").value,note:$("ppNote").value.trim(),recurrence,customInterval,customUnit,recurrenceEndDate:recurrence==="none"?"":endDate,reminderDays:Number($("ppReminder").value),updatedAt:new Date().toISOString()};
  if(existing)Object.assign(existing,data);
  else{
   const id="payment-"+Date.now()+"-"+Math.random().toString(36).slice(2,8);
   data.id=id;data.status="planned";data.paymentRecords=[];data.recurrenceSeriesId=recurrence==="none"?"":id;data.createdAt=new Date().toISOString();data.nextOccurrenceCreated=false;
   plans().push(data);
  }
  closeEditors();api.save();render();
 });
 $("ppRecordForm").addEventListener("submit",event=>{
  event.preventDefault();
  const plan=plans().find(item=>String(item.id)===recordingId);if(!plan){showNotice("ppRecordFeedback","This payment plan could not be found.",true);return;}
  const amount=Number($("ppRecordAmount").value),validation=core.validatePayment(amount,left(plan)),date=$("ppRecordDate").value,source=$("ppRecordSource").value;
  if(!validation.valid){showNotice("ppRecordFeedback",validation.error,true);return;}
  if(!date){showNotice("ppRecordFeedback","Choose the payment date.",true);return;}
  const tx=Array.isArray(state().transactions)?state().transactions:[];
  const balance=tx.reduce((sum,item)=>sum+(item.type==="income"?Number(item.amount||0):item.type==="expense"?-Number(item.amount||0):0),0);
  if(source==="main"&&amount>balance){showNotice("ppRecordFeedback","Main Balance is not enough for this payment. Choose an outside payment or record a smaller amount.",true);return;}
  const recordId="payment-record-"+Date.now()+"-"+Math.random().toString(36).slice(2,7);
  const record={id:recordId,amount,date,source,method:$("ppRecordMethod").value,reference:$("ppRecordReference").value.trim(),note:$("ppRecordNote").value.trim(),createdAt:new Date().toISOString()};
  plan.paymentRecords=Array.isArray(plan.paymentRecords)?plan.paymentRecords:[];
  plan.paymentRecords.push(record);
  const newRemaining=left(plan);
  plan.status=newRemaining<=0?"paid":"partial";
  plan.updatedAt=new Date().toISOString();
  if(source==="main"){
   state().transactions=tx;
   tx.push({id:"payment-expense-"+recordId,type:"expense",amount,date,category:"Planned payment",note:"Payment plan: "+plan.title,createdAt:new Date().toISOString(),linkedPaymentPlanId:plan.id,paymentRecordId:recordId});
  }
  if(newRemaining<=0)createNextOccurrence(plan);
  closeEditors();api.save();render();
 });
 $("ppCalendarPrev").addEventListener("click",()=>{calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()-1,1);renderCalendar()});
 $("ppCalendarNext").addEventListener("click",()=>{calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+1,1);renderCalendar()});
 $("ppCalendarGrid").addEventListener("click",event=>{const day=event.target.closest("[data-pp-date]");if(!day)return;calendarSelected=calendarSelected===day.dataset.ppDate?"":day.dataset.ppDate;$("ppClearCalendar").hidden=!calendarSelected;renderList();renderCalendar()});
 $("ppClearCalendar").addEventListener("click",()=>{calendarSelected="";renderList();renderCalendar()});
 document.querySelector(".pp-filters").addEventListener("click",event=>{const button=event.target.closest("[data-pp-filter]");if(!button)return;filter=button.dataset.ppFilter;document.querySelectorAll("[data-pp-filter]").forEach(item=>item.classList.toggle("active",item===button));renderList()});
 const originalRender=window.render;
 if(typeof originalRender==="function"&&!originalRender.__mfPaymentPlansWrapped){
  const wrapped=function(){const result=originalRender.apply(this,arguments);render();return result};
  wrapped.__mfPaymentPlansWrapped=true;window.render=wrapped;
 }
 window.addEventListener("myfinance:data-changed",render);
 window.addEventListener("myfinance:cloud-loaded",render);
 window.addEventListener("mf:payment-plan-created",()=>showPlanEditor(null));
 const originalAdd=window.addPlannedPayment;
 window.addPlannedPayment=function(){window.showPage("payment-plans");showPlanEditor(null)};
 // A payment plan is separate from a planned purchase; keep dashboard links pointed to this page.
 document.querySelectorAll('[onclick*="showPage(\\'planned\\')"]').forEach(button=>{if(button.closest(".mf-payment-foot"))button.setAttribute("onclick","showPage('payment-plans')")});
 render();
}
waitForApi(0);
})();