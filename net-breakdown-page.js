import { initWorkspace } from "./workspace-runtime.mjs";
const workspace=await initWorkspace({appId:"netBreakdownApp",statusId:"syncStatus",mountId:"netBreakdownApp",fallbackHref:"./index.html",fallbackLabel:"Return to Dashboard"});
if(workspace.authenticated){
 const api=workspace.api,state=()=>api.state;
 const money=n=>(state().currency||"TZS")+" "+Number(n||0).toLocaleString("en-US",{maximumFractionDigits:0});
 const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const outstanding=d=>Math.max(0,Number(d.remaining??d.amount??0));
 function render(){
  const current=state(),transactions=current.transactions||[],ds=current.debts||[];
  const inc=transactions.filter(t=>t.type==="income").reduce((a,t)=>a+Number(t.amount||0),0),exp=transactions.filter(t=>t.type==="expense").reduce((a,t)=>a+Number(t.amount||0),0),main=inc-exp;
  const receivable=ds.filter(d=>d.kind!=="loan"&&d.direction==="lent").reduce((a,d)=>a+outstanding(d),0);
  const payable=ds.filter(d=>d.kind!=="loan"&&d.direction==="owe").reduce((a,d)=>a+outstanding(d),0);
  const loans=ds.filter(d=>d.kind==="loan"&&d.cashReceived!==false).reduce((a,d)=>a+outstanding(d),0),net=main+receivable-payable-loans;
  const put=(id,value)=>{const node=document.getElementById(id);if(node)node.textContent=money(value);};
  put("mfBreakdownNet",net);put("mfBreakdownMain",main);put("mfBreakdownReceivable",receivable);put("mfBreakdownDebit",payable);put("mfBreakdownLoans",loans);
  const records=(items,id)=>{const node=document.getElementById(id);if(!node)return;node.innerHTML=items.length?items.map(d=>{const remaining=outstanding(d),paid=Number(d.repaid||0),history=Array.isArray(d.repayments)?d.repayments:[];return '<div class="mf-breakdown-record"><div class="mf-breakdown-record-top"><b>'+esc(d.person||"Unnamed contact")+'</b><strong>'+money(remaining)+'</strong></div><small>Principal: '+money(d.amount)+' · Interest: '+money(d.interestAmount||0)+' · Total due: '+money(d.totalDue??d.amount)+' · Repaid: '+money(paid)+' · Remaining: '+money(remaining)+'</small><small>Due date: '+esc(d.dueDate||"Not set")+' · '+(remaining<=0?"Fully repaid":"Outstanding")+'</small>'+(history.length?history.map(r=>'<small>Repayment: '+money(r.amount)+' · '+esc(r.date||"Date not set")+'</small>').join(""):"")+'</div>';}).join(""):'<div class="empty">No records yet.</div>';};
  records(ds.filter(d=>d.kind!=="loan"&&d.direction==="lent"),"mfBreakdownLent");
  records(ds.filter(d=>d.kind!=="loan"&&d.direction==="owe"),"mfBreakdownOwe");
  records(ds.filter(d=>d.kind==="loan"),"mfBreakdownLoanList");
  const history=ds.flatMap(d=>(Array.isArray(d.repayments)?d.repayments:[]).map(r=>({person:d.person||"Contact",kind:d.kind==="loan"?"Loan repayment":d.direction==="lent"?"Repayment received":"Debt repayment",amount:Number(r.amount)||0,date:r.date||"",direction:d.direction}))).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const node=document.getElementById("mfBreakdownHistory");
  if(node)node.innerHTML=history.length?history.map(r=>'<div class="mf-breakdown-history-item"><span>'+esc(r.kind)+'<small>'+esc(r.person)+' · '+esc(r.date||"Date not set")+'</small></span><strong class="'+(r.direction==="lent"?"mf-breakdown-positive":"mf-breakdown-negative")+'">'+(r.direction==="lent"?"+":"−")+money(r.amount)+'</strong></div>').join(""):'<div class="empty">No repayments recorded yet.</div>';
 }
 document.addEventListener("click",e=>{const b=e.target.closest("[data-mf-page]");if(!b)return;const target=b.dataset.mfPage;if(target==="debit"||target==="loan")location.href="./"+target+".html";});
 render();window.addEventListener("myfinance:data-changed",render);window.addEventListener("myfinance:cloud-loaded",render);
}
