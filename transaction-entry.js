(()=>{
"use strict";
if(window.__mfTransactionEntryLoaded)return;
window.__mfTransactionEntryLoaded=true;
const style=document.createElement("style");
style.textContent=`
#thAddTransaction{white-space:nowrap}
#thEntryModal{position:fixed;z-index:1700;inset:0;display:grid;place-items:center;padding:15px;background:#160d20a6;backdrop-filter:blur(5px)}
#thEntryModal[hidden]{display:none}
.th-entry-card{width:min(100%,520px);max-height:90vh;overflow:auto;padding:20px;border:1px solid var(--line);border-radius:21px;background:var(--panel);color:var(--ink);box-shadow:0 25px 80px #14091d55}
.th-entry-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:15px}
.th-entry-head h2{font-size:17px;margin:0}
.th-entry-close{width:34px;height:34px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--ink);font-size:20px}
.th-entry-form{display:grid;gap:12px}
.th-entry-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.th-entry-form label{display:grid;gap:5px;color:var(--muted);font-size:10px;font-weight:750}
.th-entry-form input,.th-entry-form select{width:100%;min-width:0;padding:11px 12px;border:1px solid var(--line);border-radius:11px;background:var(--bg);color:var(--ink);font:inherit;font-size:12px}
.th-entry-note{font-size:10px;color:var(--muted);line-height:1.5}
.th-entry-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:4px}
@media(max-width:520px){.th-entry-grid{grid-template-columns:1fr}}
`;
document.head.appendChild(style);
const actions=document.querySelector("#transaction-history .th-head .th-actions");
if(!actions)return;
const add=document.createElement("button");
add.type="button";add.id="thAddTransaction";add.className="btn";add.textContent="＋ Add transaction";
actions.prepend(add);
const modal=document.createElement("div");
modal.id="thEntryModal";modal.hidden=true;
modal.innerHTML=`<section class="th-entry-card" role="dialog" aria-modal="true" aria-labelledby="thEntryTitle">
 <div class="th-entry-head"><div><div class="eyebrow">RECORD YOUR ACTIVITY</div><h2 id="thEntryTitle">Add transaction</h2></div><button type="button" class="th-entry-close" id="thEntryClose" aria-label="Close">×</button></div>
 <form class="th-entry-form" id="thEntryForm">
  <div class="th-entry-grid">
   <label>Type<select name="type" required><option value="expense">Expense</option><option value="income">Income</option><option value="transfer">Transfer</option></select></label>
   <label>Amount (<span id="thEntryCurrency">TZS</span>)<input name="amount" type="number" min="0.01" step="0.01" required inputmode="decimal" placeholder="e.g. 25000"></label>
   <label>Category<select name="category" required><option>Food</option><option>Transport</option><option>Education</option><option>Rent</option><option>Shopping</option><option>Salary / Allowance</option><option>Business</option><option>Other</option></select></label>
   <label>Date<input name="date" type="date" required></label>
  </div>
  <label>Description (optional)<input name="note" type="text" maxlength="90" placeholder="What was this transaction for?"></label>
  <p class="th-entry-note">This records activity in your financial history only. It does not send, receive or transfer money.</p>
  <div class="th-entry-actions"><button type="button" class="btn secondary" id="thEntryCancel">Cancel</button><button type="submit" class="btn">Save transaction</button></div>
 </form>
</section>`;
document.body.append(modal);
const form=document.getElementById("thEntryForm");
const dateInput=form.elements.date;
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
function open(){document.getElementById("thEntryCurrency").textContent=window.state?.currency||"TZS";dateInput.value=today();modal.hidden=false;form.elements.amount.focus();}
function close(){modal.hidden=true;form.reset();}
add.addEventListener("click",open);
document.getElementById("thEntryClose").addEventListener("click",close);
document.getElementById("thEntryCancel").addEventListener("click",close);
modal.addEventListener("click",event=>{if(event.target===modal)close();});
document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!modal.hidden)close();});
form.addEventListener("submit",event=>{
 event.preventDefault();
 const values=Object.fromEntries(new FormData(form).entries()),amount=Number(values.amount);
 if(!Number.isFinite(amount)||amount<=0){form.elements.amount.setCustomValidity("Enter an amount greater than zero.");form.reportValidity();form.elements.amount.setCustomValidity("");return;}
 if(!window.state||!Array.isArray(window.state.transactions)||typeof window.save!=="function"){alert("Your workspace is not ready. Please reload the page.");return;}
 let id=Date.now();while(window.state.transactions.some(item=>String(item.id)===String(id)))id++;
 window.state.transactions.push({id,createdAt:new Date().toISOString(),type:values.type,amount,category:values.category,date:values.date,note:String(values.note||"").trim()});
 window.save();
 close();
});
})();