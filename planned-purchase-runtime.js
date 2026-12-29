
(()=>{'use strict';
 const api=window.mfQuickActionsApi;
 if(!api||!document.getElementById('plannedForm'))return;
 const form=document.getElementById('plannedForm'),goalSelect=document.getElementById('plannedSavingsGoal');
 const amountInput=document.getElementById('plannedAmount'),dateInput=document.getElementById('plannedDate');
 const records=()=>Array.isArray(api.state.payments)?api.state.payments:(api.state.payments=[]);
 const goals=()=>Array.isArray(api.state.goals)?api.state.goals:(api.state.goals=[]);
 const linkedGoal=p=>goals().find(g=>String(g.id)===String(p.linkedGoalId));
 function refreshGoalOptions(){
  if(!goalSelect)return;
  const selected=goalSelect.value;
  const linkedIds=new Set(records().filter(p=>(p.type==='purchase'||p.type==='plannedPurchase')&&p.linkedGoalId).map(p=>String(p.linkedGoalId)));
  const available=goals().filter(g=>!g.plannedPurchaseId||!records().some(p=>String(p.id)===String(g.plannedPurchaseId)&&p.status!=='paid'));
  goalSelect.innerHTML='<option value="__new__">Create a new linked Savings Goal</option>'+available.map(g=>'<option value="'+String(g.id).replace(/&/g,'&amp;').replace(/"/g,'&quot;')+'">'+String(g.name||'Savings Goal').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')+' · '+Number(g.current||0).toLocaleString()+' saved</option>').join('');
  if(Array.from(goalSelect.options).some(o=>o.value===selected))goalSelect.value=selected;
 }
 function renderPurchaseSummary(){
  const items=records().filter(p=>(p.type==='purchase'||p.type==='plannedPurchase')&&p.status!=='paid');
  const target=items.reduce((s,p)=>s+Math.max(0,Number(p.amount)||0),0);
  const saved=items.reduce((s,p)=>s+Math.min(Math.max(0,Number(p.amount)||0),Math.max(0,Number(linkedGoal(p)?.current)||0)),0);
  const put=(id,n)=>{const el=document.getElementById(id);if(el)el.textContent=(api.state.currency||'TZS')+' '+Math.round(n).toLocaleString('en-US')};
  put('mfPurchaseTarget',target);put('mfPurchaseSaved',saved);put('mfPurchaseRemaining',Math.max(0,target-saved));
 }
 function addProgressRows(){
  const list=document.getElementById('plannedRecords');if(!list)return;
  const items=records().filter(p=>p.type==='purchase'||p.type==='plannedPurchase').slice().sort((a,b)=>(a.dueDate||'').localeCompare(b.dueDate||''));
  const cards=Array.from(list.querySelectorAll('.dashboard-item'));
  items.forEach(p=>{
   const card=cards.find(el=>Array.from(el.querySelectorAll('[data-plan-complete],[data-plan-delete]')).some(btn=>btn.dataset.planComplete===String(p.id)||btn.dataset.planDelete===String(p.id)));
   const g=linkedGoal(p);if(!card||!g)return;
   const current=Math.max(0,Number(g.current||0)),target=Math.max(0,Number(p.amount||0)),pct=target?Math.min(100,current/target*100):0;
   const section=document.createElement('div');section.className='mf-purchase-progress';
   const top=document.createElement('div');top.className='mf-purchase-progress-top';
   const left=document.createElement('span');left.textContent='Savings progress · Maendeleo ya akiba';
   const right=document.createElement('strong');right.textContent=pct.toFixed(0)+'%';
   top.append(left,right);
   const track=document.createElement('div');track.className='mf-purchase-progress-track';
   const fill=document.createElement('div');fill.className='mf-purchase-progress-fill';fill.style.width=pct+'%';track.append(fill);
   const note=document.createElement('div');note.className='mf-purchase-link-note';note.textContent='Saved '+(api.state.currency||'TZS')+' '+current.toLocaleString('en-US')+' · Remaining '+(api.state.currency||'TZS')+' '+Math.max(0,target-current).toLocaleString('en-US')+' · Linked to Savings';
   section.append(top,track,note);card.append(section);
   const complete=card.querySelector('[data-plan-complete]');if(complete)complete.textContent='Mark purchased';
  });
 }
 const originalWorkspace=window.renderWorkspacePages;
 if(typeof originalWorkspace==='function'&&!originalWorkspace.__mfPurchaseWrapped){
  const wrapped=function(){originalWorkspace();refreshGoalOptions();renderPurchaseSummary();addProgressRows();};
  wrapped.__mfPurchaseWrapped=true;window.renderWorkspacePages=wrapped;
 }
 const originalShow=window.showPage;
 if(typeof originalShow==='function'&&!originalShow.__mfPurchaseWrapped){
  const wrapped=function(id){originalShow(id);if(id==='planned'){refreshGoalOptions();renderPurchaseSummary();addProgressRows();}};
  wrapped.__mfPurchaseWrapped=true;window.showPage=wrapped;
 }
 /* A linked Savings Goal keeps its own target and deadline. Purchase amount is independent. */
 form.addEventListener('submit',event=>{
  event.preventDefault();event.stopImmediatePropagation();
  const amount=Number(amountInput.value),title=document.getElementById('plannedTitle').value.trim(),dueDate=dateInput.value;
  if(!title||!Number.isFinite(amount)||amount<=0||!dueDate){form.reportValidity();return;}
  const id='purchase-'+Date.now(),selected=goalSelect.value;
  let goal;
  if(selected==='__new__'||!selected){
   const goalId='purchase-goal-'+Date.now();
   goal={id:goalId,name:title,target:amount,current:0,date:dueDate,contributions:[],plannedPurchaseId:id,createdAt:new Date().toISOString()};
   goals().push(goal);
  }else{
   goal=goals().find(g=>String(g.id)===String(selected));
   if(!goal){alert('The selected Savings Goal could not be found. Please choose again.');return;}
   if(goal.plannedPurchaseId&&records().some(p=>String(p.id)===String(goal.plannedPurchaseId)&&p.status!=='paid')){alert('That Savings Goal is already linked to another active purchase. Choose another goal.');return;}
   /* Preserve the existing Savings Goal target and deadline. The purchase has its own amount and due date. */
   goal.plannedPurchaseId=id;
  }
  records().push({id,type:'purchase',title,amount,dueDate,category:document.getElementById('plannedCategory').value,note:document.getElementById('plannedNote').value.trim(),status:'planned',linkedGoalId:goal.id,createdAt:new Date().toISOString()});
  form.reset();dateInput.value=new Date().toISOString().slice(0,10);refreshGoalOptions();api.save();window.dispatchEvent(new Event('mf:quick-modal-saved'));
 },true);
  const nextPurchaseDate=(date,rule)=>window.MyFinanceFinanceCore.nextPurchaseDate(date,rule);
  let advancingPurchases=false;
  const advanceRecurringPurchases=()=>{if(advancingPurchases)return;advancingPurchases=true;let changed=false;try{const todayKey=new Date().toISOString().slice(0,10);for(const p of records().slice()){if(!['purchase','plannedPurchase'].includes(p.type)||p.status==='paid'||p.nextOccurrenceCreated||(p.recurrence||'none')==='none'||String(p.dueDate||'')>todayKey)continue;const nextDate=nextPurchaseDate(p.dueDate,p.recurrence);if(!nextDate||(p.recurrenceEndDate&&nextDate>p.recurrenceEndDate)){p.nextOccurrenceCreated=true;changed=true;continue;}const nextId=String(p.recurrenceSeriesId||p.id)+'-'+nextDate;if(!records().some(item=>String(item.id)===nextId)){const nextGoalId='purchase-goal-'+nextId,createdAt=new Date().toISOString();goals().push({id:nextGoalId,name:p.title,target:Number(p.amount||0),current:0,date:nextDate,contributions:[],plannedPurchaseId:nextId,createdAt});records().push({...p,id:nextId,recurrenceSeriesId:String(p.recurrenceSeriesId||p.id),dueDate:nextDate,status:'planned',linkedGoalId:nextGoalId,actualAmount:undefined,savingsFundedAmount:undefined,completedAt:undefined,nextOccurrenceCreated:false,createdAt});}p.nextOccurrenceCreated=true;changed=true;}}finally{if(changed)api.save();advancingPurchases=false;}};
 document.getElementById('plannedRecords')?.addEventListener('click',event=>{
  const complete=event.target.closest('[data-plan-complete]'),del=event.target.closest('[data-plan-delete]');

  if(complete){
   const p=records().find(x=>String(x.id)===String(complete.dataset.planComplete));if(!p||!['purchase','plannedPurchase'].includes(p.type)||p.status==='paid')return;
   event.preventDefault();event.stopImmediatePropagation();
   const actual=window.prompt('Enter the actual amount paid for '+p.title+' in '+(api.state.currency||'TZS')+'. The expense will be recorded in Activity.',String(p.amount));
   if(actual===null)return;
   const paid=Number(actual);if(!Number.isFinite(paid)||paid<=0){alert('Enter a valid purchase amount.');return;}
   const g=linkedGoal(p),available=Math.max(0,Number(g?.current||0)),suggested=Math.min(paid,available);
   const savingsInput=window.prompt('How much of this purchase was funded from the linked Savings Goal? Enter 0 if it was paid from other money.',String(suggested));if(savingsInput===null)return;
   const funded=Number(savingsInput);if(!Number.isFinite(funded)||funded<0||funded>Math.min(paid,available)){alert('Savings-funded amount must be between 0 and the available linked savings / actual purchase amount.');return;}
   const completedAt=new Date().toISOString();
   if(!api.state.transactions.some(t=>String(t.linkedPlannedPurchaseId)===String(p.id))){
    api.state.transactions.push({id:'purchase-expense-'+p.id,type:'expense',amount:paid,category:p.category||'Shopping',date:new Date().toISOString().slice(0,10),note:'Purchased: '+p.title,createdAt:completedAt,linkedPlannedPurchaseId:p.id});
   }
   if(g&&funded>0){g.current=Math.max(0,available-funded);g.contributions=Array.isArray(g.contributions)?g.contributions:[];g.contributions.push({id:'purchase-use-'+p.id,amount:-funded,date:new Date().toISOString().slice(0,10),note:'Savings used for planned purchase: '+p.title,kind:'purchase',linkedPlannedPurchaseId:p.id,createdAt:completedAt});}
   p.status='paid';p.actualAmount=paid;p.savingsFundedAmount=funded;p.completedAt=completedAt;
   if(g){if(g.current<=0){g.purchaseCompletedAt=completedAt;delete g.plannedPurchaseId;}else{g.name=g.name||('Savings after '+p.title);delete g.plannedPurchaseId;delete g.purchaseCompletedAt;}}
   const rule=p.recurrence||'none',nextDate=nextPurchaseDate(p.dueDate,rule);
   if(nextDate&&(!p.recurrenceEndDate||nextDate<=p.recurrenceEndDate)&&!p.nextOccurrenceCreated){const nextId=String(p.recurrenceSeriesId||p.id)+'-'+nextDate;if(!records().some(x=>String(x.id)===nextId)){const nextGoalId='purchase-goal-'+nextId;goals().push({id:nextGoalId,name:p.title,target:Number(p.amount||0),current:0,date:nextDate,contributions:[],plannedPurchaseId:nextId,createdAt:completedAt});records().push({...p,id:nextId,recurrenceSeriesId:String(p.recurrenceSeriesId||p.id),dueDate:nextDate,status:'planned',linkedGoalId:nextGoalId,actualAmount:undefined,savingsFundedAmount:undefined,completedAt:undefined,nextOccurrenceCreated:false,createdAt:completedAt});}p.nextOccurrenceCreated=true;}
   api.save();return;
  }
  if(del){
   const p=records().find(x=>String(x.id)===String(del.dataset.planDelete));if(!p||!['purchase','plannedPurchase'].includes(p.type))return;
   event.preventDefault();event.stopImmediatePropagation();
   if(!confirm('Delete this planned purchase? Its linked Savings Goal and contributions will be kept in Savings.'))return;
   const g=linkedGoal(p);if(g)delete g.plannedPurchaseId;
   window.mfMarkDeleted?.('payments',p.id);
   api.state.payments=records().filter(x=>String(x.id)!==String(p.id));api.save();
  }
 },true);
 window.addEventListener('myfinance:data-changed',()=>{advanceRecurringPurchases();refreshGoalOptions();renderPurchaseSummary();addProgressRows();});
 window.addEventListener('myfinance:cloud-loaded',()=>{advanceRecurringPurchases();refreshGoalOptions();renderPurchaseSummary();addProgressRows();});
 refreshGoalOptions();advanceRecurringPurchases();renderPurchaseSummary();
})();
