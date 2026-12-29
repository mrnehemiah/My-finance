import { initWorkspace } from "./workspace-runtime.mjs";
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
const workspace=await initWorkspace({appId:"debitApp",statusId:"syncStatus",mountId:"debitApp",fallbackHref:"./index.html",fallbackLabel:"Return to Dashboard"});
if(workspace.authenticated){
 const api=workspace.api,state=()=>api.state;let repaymentId=null;
 const items=()=>{state().debts=Array.isArray(state().debts)?state().debts:[];return state().debts.filter(d=>d.kind!=="loan")};
 const money=n=>(state().currency||"TZS")+" "+Math.max(0,Number(n)||0).toLocaleString("en-US",{maximumFractionDigits:0});
 const remaining=d=>Math.max(0,Number(d.remaining??(Number(d.amount||0)-Number(d.repaid||0))));
 function render(){
  const ds=items(),open=ds.filter(d=>remaining(d)>0&&d.status!=="paid");
  const owe=open.filter(d=>d.direction==="owe").reduce((a,d)=>a+remaining(d),0),receivable=open.filter(d=>d.direction==="lent").reduce((a,d)=>a+remaining(d),0);
  $("debitOwe").textContent=money(owe);$("debitReceivable").textContent=money(receivable);$("debitNet").textContent=money(Math.abs(receivable-owe))+(receivable===owe?" balanced":receivable>owe?" net receivable":" net payable");
  $("debitRecords").innerHTML=ds.length?ds.slice().sort((a,b)=>String(b.createdAt||"").localeCompare(String(a.createdAt||""))).map(d=>{
   const rem=remaining(d),paid=rem<=0||d.status==="paid",reps=Array.isArray(d.repayments)?d.repayments:[];
   return '<article class="record"><div><b>'+esc(d.person||"Debit record")+'</b><small><span class="tag">'+(d.direction==="lent"?"Loan receivable":"Debt payable")+'</span> · '+(paid?"Fully repaid":reps.length?"Partially repaid":"Open")+'</small><small>Principal: '+money(d.amount)+' · Repaid: '+money(d.repaid||0)+' · Due: '+esc(d.dueDate||"Not set")+'</small>'+(d.note?'<small>'+esc(d.note)+'</small>':"")+(reps.length?'<small>'+reps.length+' repayment record(s)</small>':"")+'</div><strong class="amount">'+money(rem)+'</strong><div class="actions">'+(!paid?'<button type="button" data-repay="'+esc(d.id)+'">Record repayment</button>':"")+'<button type="button" class="danger" data-delete="'+esc(d.id)+'">Delete</button></div></article>';
  }).join(""):'<div class="empty">No Debit records yet. Add a debt or a loan you have given.</div>';
 }
 function closeEditor(){$("debitEditor").hidden=true;$("debitForm").reset()}
 function closeRepayment(){$("repaymentEditor").hidden=true;$("repaymentForm").reset();repaymentId=null}
 $("newDebitBtn").addEventListener("click",()=>{$("debitForm").reset();$("debitEditor").hidden=false;$("debitEditor").scrollIntoView({behavior:"smooth",block:"start"});$("debitPerson").focus()});
 $("cancelDebit").addEventListener("click",closeEditor);$("cancelRepayment").addEventListener("click",closeRepayment);
 $("debitForm").addEventListener("submit",e=>{e.preventDefault();const amount=Number($("debitAmount").value),person=$("debitPerson").value.trim();if(!person||!Number.isFinite(amount)||amount<=0){$("debitForm").reportValidity();return;}let id="debit-"+Date.now();while(items().some(d=>String(d.id)===id))id+="-1";items().push({id,kind:"debit",person,direction:$("debitDirection").value,amount,remaining:amount,repaid:0,dueDate:$("debitDate").value,note:$("debitNote").value.trim(),status:"open",repayments:[],createdAt:new Date().toISOString()});closeEditor();api.save();render()});
 $("debitRecords").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;const d=items().find(x=>String(x.id)===String(b.dataset.repay??b.dataset.delete));if(!d)return;if(b.dataset.repay!==undefined){repaymentId=d.id;$("repaymentHeading").textContent=(d.direction==="lent"?"Record repayment received from ":"Record repayment to ")+(d.person||"contact");$("repaymentAmount").max=remaining(d);$("repaymentDate").value=today();$("repaymentEditor").hidden=false;$("repaymentEditor").scrollIntoView({behavior:"smooth",block:"start"});return;}if(b.dataset.delete!==undefined){if(!confirm("Delete this Debit record? Existing Activity entries will remain unchanged."))return;api.markDeleted("debts",d.id);state().debts=state().debts.filter(x=>String(x.id)!==String(d.id));api.save();render()}});
 $("repaymentForm").addEventListener("submit",e=>{e.preventDefault();const d=items().find(x=>String(x.id)===String(repaymentId));if(!d)return;const amount=Number($("repaymentAmount").value),date=$("repaymentDate").value;if(!Number.isFinite(amount)||amount<=0||amount>remaining(d)||!date){$("repaymentForm").reportValidity();return;}const id="debit-repay-"+Date.now(),record={id,amount,date,note:$("repaymentNote").value.trim(),createdAt:new Date().toISOString()};d.repayments=Array.isArray(d.repayments)?d.repayments:[];const before=remaining(d);d.repayments.push(record);d.repaid=Number(d.repaid||0)+amount;d.remaining=Math.max(0,before-amount);d.status=d.remaining<=0?"paid":"open";closeRepayment();api.save();render()});
 render();window.addEventListener("myfinance:data-changed",render);window.addEventListener("myfinance:cloud-loaded",render);
}
