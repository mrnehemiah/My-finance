(()=>{
const $=id=>document.getElementById(id);
const backdrop=$('activityDetailBackdrop'),detailBody=$('activityDetailBody'),detailTitle=$('activityDetailTitle');
function records(){
 const out=[];
 (state.transactions||[]).forEach(x=>out.push({id:'tx-'+x.id,type:x.type||'expense',title:x.note||x.category||'Transaction',category:x.category||'General',amount:Number(x.amount||0),date:x.date||'',time:x.createdAt?new Date(x.createdAt).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'}):'',status:'Recorded',description:x.note||'',source:'Transaction'}));
 (state.debts||[]).forEach(x=>{
  const type=x.kind==='loan'||x.direction==='lent'?'loan':'debt';
  out.push({id:'debt-'+x.id,type,title:x.person||(type==='debt'?'Debt record':'Loan record'),category:x.kind==='loan'?'Loan borrowed':type==='debt'?'Debt to repay':'Loan lent',amount:Number(x.amount||0),remaining:Number(x.remaining??Math.max(0,Number(x.amount||0)-Number(x.repaid||0))),repaid:Number(x.repaid||0),date:x.createdAt?String(x.createdAt).slice(0,10):(x.dueDate||''),status:x.status||'Active',description:x.note||'',dueDate:x.dueDate||'',source:'Debt & Loan'});
  (Array.isArray(x.repayments)?x.repayments:[]).forEach((r,i)=>{
   const direction=x.kind==='loan'||x.direction==='owe'?'expense':'income';
   const label=x.kind==='loan'?'Loan repayment':x.direction==='lent'?'Loan repayment received':'Debt repayment';
   out.push({id:'debt-repayment-'+x.id+'-'+(r.id??i),type:direction,title:label+' · '+(x.person||'Contact'),category:label,amount:Math.max(0,Number(r.amount)||0),date:r.date||(r.createdAt?String(r.createdAt).slice(0,10):''),time:r.createdAt?new Date(r.createdAt).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'}):'',status:'Completed',description:r.note||label,source:'Repayment'});
  });
 });
 (state.payments||[]).forEach(x=>{
  const purchase=x.type==='purchase'||x.type==='plannedPurchase';
  out.push({id:'plan-'+x.id,type:'planned',title:x.title||'Planned payment',category:x.category||(purchase?'Planned purchase':'Payment plan'),amount:Number(x.amount||0),date:x.dueDate||'',status:x.status==='paid'?'Completed':x.status==='cancelled'?'Cancelled':x.status==='partial'?'Partially paid':'Planned',description:x.note||'',dueDate:x.dueDate||'',source:purchase?'Planned Purchase':'Plan for Payment'});
  if(!purchase)(Array.isArray(x.paymentRecords)?x.paymentRecords:[]).forEach((r,i)=>{
   const details=[r.method,r.reference,r.note].filter(Boolean).join(' · ');
   out.push({id:'payment-record-'+x.id+'-'+(r.id??i),type:'expense',title:'Payment · '+(x.title||'Planned payment'),category:x.category||'Payment',amount:Math.max(0,Number(r.amount)||0),date:r.date||(r.createdAt?String(r.createdAt).slice(0,10):''),time:r.createdAt?new Date(r.createdAt).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'}):'',status:'Completed',description:details||'Payment completed externally',source:'Plan for Payment'});
  });
 });
 (state.goals||[]).forEach(g=>(g.contributions||[]).forEach(c=>{const used=Number(c.amount||0)<0;out.push({id:'saving-'+g.id+'-'+c.id,type:'savings',direction:used?'outflow':'inflow',title:g.name||'Savings goal',category:used?'Savings used for planned purchase':'Savings contribution',amount:Math.abs(Number(c.amount||0)),date:c.date||'',status:used?'Used':'Recorded',description:c.note|| (used?'Savings used for a purchase':'Savings contribution'),source:'Savings'});}));
 (state.budgets||[]).forEach((x,i)=>out.push({id:'budget-'+i+'-'+x.category,type:'budget',title:x.category+' budget',category:(x.period||'monthly')+' budget',amount:Number(x.limit||0),date:x.createdAt?String(x.createdAt).slice(0,10):'',status:'Set',description:'Budget limit for '+x.category,source:'Budget'}));
 return out;
}
function render(){
 const tx=state.transactions||[],all=records(),repayments=all.filter(x=>x.source==='Repayment'),completedPayments=all.filter(x=>x.source==='Plan for Payment'),income=tx.filter(x=>x.type==='income').reduce((a,x)=>a+Number(x.amount||0),0)+repayments.filter(x=>x.type==='income').reduce((a,x)=>a+Number(x.amount||0),0),expenses=tx.filter(x=>x.type==='expense').reduce((a,x)=>a+Number(x.amount||0),0)+repayments.filter(x=>x.type==='expense').reduce((a,x)=>a+Number(x.amount||0),0)+completedPayments.reduce((a,x)=>a+Number(x.amount||0),0);
 $('activityIncome').textContent=money(income);$('activityExpenses').textContent=money(expenses);
 const q=$('activitySearch').value.trim().toLowerCase(),period=$('activityPeriod').value,now=new Date(),todayKey=today;
 const filtered=all.filter(x=>{if(activityFilter!=='all'&&x.type!==activityFilter)return false;if(q&&!([x.title,x.category,x.description,x.status,x.source].join(' ').toLowerCase().includes(q)))return false;const d=new Date((x.date||'')+'T00:00:00');if(period==='today'&&x.date!==todayKey)return false;if(period==='month'&&(x.date||'').slice(0,7)!==todayKey.slice(0,7))return false;if(period==='year'&&(x.date||'').slice(0,4)!==todayKey.slice(0,4))return false;if(period==='week'){if(!x.date)return false;const st=new Date(now);st.setHours(0,0,0,0);st.setDate(st.getDate()-((st.getDay()+6)%7));const en=new Date(st);en.setDate(en.getDate()+7);if(d<st||d>=en)return false;}return true;}).sort((a,b)=>(b.date||'').localeCompare(a.date||'')||String(b.id).localeCompare(String(a.id)));
 $('activityTotal').textContent=all.length.toLocaleString();$('activityCount').textContent=filtered.length+' financial record'+(filtered.length===1?'':'s')+' found';
 if(!filtered.length){$('allTable').innerHTML='<div class="empty">No matching financial records yet. Try another filter or search term.</div>';$('activityViewAll').hidden=true;return;}
 const visible=activityShowAll?filtered:filtered.slice(0,8);$('activityViewAll').hidden=filtered.length<=8;$('activityViewAll').innerHTML=(activityShowAll?'Show fewer activities':'View all '+filtered.length+' activities')+' <span aria-hidden="true">→</span>';
 const groups={};visible.forEach(x=>(groups[x.date||'Undated']??=[]).push(x));
 const paths={income:'M7 17 17 7m-8 0h8v8',expense:'M7 7l10 10m-8 0h8V9',transfer:'M4 7h13m-4-4 4 4-4 4M20 17H7m4-4-4 4 4 4',debt:'M12 3v18m-5-5 5 5 5-5',loan:'M12 3v18m-5-5 5 5 5-5',savings:'M12 3v18m-5-5 5 5 5-5',planned:'M8 3v4m8-4v4M4 10h16M5 5h14v16H5z',budget:'M4 19V5m0 14h16M8 15v-4m4 4V7m4 8V9'};
 $('allTable').innerHTML=Object.entries(groups).map(([date,items])=>'<div class="activity-day">'+(date==='Undated'?'DATE NOT RECORDED':new Date(date+'T00:00:00').toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long',year:'numeric'}).toUpperCase())+'</div>'+items.map(x=>{const sign=x.type==='income'||(x.type==='savings'&&x.direction!=='outflow')?'+':x.type==='expense'||(x.type==='savings'&&x.direction==='outflow')?'−':'',time=x.time?' · '+x.time:'';return '<button class="activity-row" type="button" data-activity-id="'+esc(x.id)+'"><span class="activity-symbol '+esc(x.type)+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(paths[x.type]||paths.budget)+'"/></svg></span><span class="activity-details"><b>'+esc(x.title)+'</b><small>'+esc(x.category)+' · '+esc(x.status)+time+'</small></span><span class="activity-right"><span class="activity-amount '+esc(x.type)+'">'+sign+money(x.amount)+'</span><span class="activity-time">View details</span></span></button>';}).join('')).join('');
}
function openDetails(id){
 const x=records().find(r=>String(r.id)===String(id));if(!x)return;
 const sign=x.type==='income'||(x.type==='savings'&&x.direction!=='outflow')?'+':x.type==='expense'||(x.type==='savings'&&x.direction==='outflow')?'−':'',date=x.date?new Date(x.date+'T00:00:00').toLocaleDateString(undefined,{day:'numeric',month:'long',year:'numeric'}):'Not recorded';
 const rows=[['Record type',x.source],['Category',x.category],['Date',date],['Status',x.status]];
 if(x.time)rows.push(['Time',x.time]);if(x.dueDate)rows.push(['Due date',x.dueDate]);if(x.remaining!==undefined)rows.push(['Outstanding amount',money(x.remaining)]);if(x.repaid!==undefined)rows.push(['Amount repaid',money(x.repaid)]);if(x.description)rows.push(['Description',x.description]);
 detailTitle.textContent=x.title;detailBody.innerHTML='<div class="activity-detail-amount"><strong>'+sign+money(x.amount)+'</strong><span>'+esc(x.category)+'</span></div><div class="activity-detail-fields">'+rows.map(r=>'<div class="activity-detail-field"><span>'+esc(r[0])+'</span><strong>'+esc(r[1])+'</strong></div>').join('')+'</div>';
 backdrop.hidden=false;document.body.style.overflow='hidden';$('activityDetailClose').focus();
}
function closeDetails(){backdrop.hidden=true;document.body.style.overflow='';}
$('allTable').addEventListener('click',e=>{const row=e.target.closest('[data-activity-id]');if(row)openDetails(row.dataset.activityId);});
$('activityDetailClose').addEventListener('click',closeDetails);backdrop.addEventListener('click',e=>{if(e.target===backdrop)closeDetails();});
$('activitySearch').addEventListener('input',()=>{activityShowAll=false;render();});$('activityPeriod').addEventListener('change',()=>{activityShowAll=false;render();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!backdrop.hidden)closeDetails();});
const oldRender=window.renderActivity;window.renderActivity=render;render();
})();
