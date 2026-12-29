/* My Finance — Budget Intelligence
 * Adds daily-to-yearly budgets, custom categories, thresholds, carry-forward,
 * recurring plans, comparison, calendar, templates and AI-assisted planning.
 * Uses only the signed-in My Finance workspace records. No bank connections.
 */
(() => {
  'use strict';
  const boot = () => {
    const page = document.getElementById('budgets');
    const api = window.mfQuickActionsApi;
    if (!page || !api || page.dataset.budgetIntelligenceReady) return;
    page.dataset.budgetIntelligenceReady = '1';
    const $ = id => document.getElementById(id);
    const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const state = () => api.state;
    const save = () => api.save();
    const currency = () => state().currency || 'TZS';
    const money = value => currency() + ' ' + Math.round(Number(value) || 0).toLocaleString('en-US');
    const today = () => { const d=new Date(); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'); };
    const dateKey = d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
    const addDays = (d,n) => { const x=new Date(d); x.setDate(x.getDate()+n); return x; };
    const rangeFor = (period, anchor = new Date()) => {
      const d=new Date(anchor.getFullYear(),anchor.getMonth(),anchor.getDate()); let start,end;
      if(period==='daily'){start=d;end=d;}
      else if(period==='weekly'){const offset=(d.getDay()+6)%7;start=addDays(d,-offset);end=addDays(start,6);}
      else if(period==='monthly'){start=new Date(d.getFullYear(),d.getMonth(),1);end=new Date(d.getFullYear(),d.getMonth()+1,0);}
      else if(period==='quarterly'){const q=Math.floor(d.getMonth()/3)*3;start=new Date(d.getFullYear(),q,1);end=new Date(d.getFullYear(),q+3,0);}
      else if(period==='half-yearly'){const m=d.getMonth()<6?0:6;start=new Date(d.getFullYear(),m,1);end=new Date(d.getFullYear(),m+6,0);}
      else {start=new Date(d.getFullYear(),0,1);end=new Date(d.getFullYear(),11,31);}
      return {from:dateKey(start),to:dateKey(end)};
    };
    const periodName = p => ({daily:'Daily',weekly:'Weekly',monthly:'Monthly',quarterly:'Quarterly', 'half-yearly':'Half-yearly',yearly:'Yearly'}[p]||p);
    const rangeKey = p => p+':'+rangeFor(p).from;
    const expenses = () => (state().transactions||[]).filter(t=>t.type==='expense'&&t.date);
    const spentFor = (category,period,anchor=new Date()) => { const r=rangeFor(period,anchor); return expenses().filter(t=>t.category===category&&t.date>=r.from&&t.date<=r.to).reduce((n,t)=>n+Number(t.amount||0),0); };
    const allCategories = () => [...new Set(['Food','Transport','Shopping','Bills','Education','Rent','Salary / Allowance','Business','Other',...(state().categories||[]).map(c=>c.name),...expenses().map(t=>t.category),...(state().budgets||[]).map(b=>b.category)].filter(Boolean))].sort((a,b)=>a.localeCompare(b));
    const style = document.createElement('style');
    style.textContent = `
      #budgetIntelligence{margin-top:18px;display:grid;gap:14px}
      #budgetIntelligence .bi-panel{background:var(--panel);border:1px solid var(--line);border-radius:19px;padding:17px;box-shadow:var(--shadow);min-width:0}
      #budgetIntelligence .bi-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px}
      #budgetIntelligence h3{margin:0;font-size:17px}#budgetIntelligence p{margin:5px 0;color:var(--muted);font-size:13px}
      #budgetIntelligence .bi-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
      #budgetIntelligence .bi-stat{padding:13px;border-radius:14px;background:var(--bg);border:1px solid var(--line);min-width:0}
      #budgetIntelligence .bi-stat small{display:block;color:var(--muted);font-size:11px}#budgetIntelligence .bi-stat b{display:block;margin-top:5px;font-size:19px;overflow-wrap:anywhere}
      #budgetIntelligence input,#budgetIntelligence select,#budgetIntelligence textarea{width:100%;min-width:0;padding:11px 12px;border-radius:11px;border:1px solid var(--line);background:var(--bg);color:var(--ink);font:inherit}
      #budgetIntelligence label{display:grid;gap:6px;font-size:12px;color:var(--muted)}
      #budgetIntelligence .bi-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
      #budgetIntelligence button{cursor:pointer}#budgetIntelligence .bi-btn{border:0;border-radius:11px;padding:11px 14px;background:linear-gradient(110deg,#e84b9d,#7946c9);color:white;font-weight:700}
      #budgetIntelligence .bi-btn.secondary{background:var(--soft-purple);color:var(--ink);border:1px solid var(--line)}
      #budgetIntelligence .bi-row{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:11px 0;border-bottom:1px solid var(--line)}
      #budgetIntelligence .bi-row:last-child{border-bottom:0}#budgetIntelligence .bi-muted{color:var(--muted);font-size:12px}
      #budgetIntelligence .bi-bar{height:8px;background:var(--soft-purple);border-radius:99px;overflow:hidden;margin:8px 0}
      #budgetIntelligence .bi-bar span{display:block;height:100%;background:linear-gradient(90deg,#e84b9d,#7946c9);border-radius:99px}
      #budgetIntelligence .bi-calendar{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}
      #budgetIntelligence .bi-day{padding:8px 2px;text-align:center;border-radius:9px;background:var(--bg);border:1px solid var(--line);font-size:11px;min-height:36px}
      #budgetIntelligence .bi-day.good{background:#e7f6ee;color:#16734a}#budgetIntelligence .bi-day.warn{background:#fff4df;color:#96600a}#budgetIntelligence .bi-day.over{background:#ffe8ef;color:#a32652}
      #budgetIntelligence .bi-template{padding:13px;border:1px solid var(--line);border-radius:13px;background:var(--bg);text-align:left;color:var(--ink)}
      #budgetIntelligence .bi-chat{display:grid;gap:9px}#budgetIntelligence .bi-note{padding:12px;border-radius:13px;background:var(--soft-purple);font-size:13px}
      #budgetIntelligence .bi-tag{font-size:10px;font-weight:700;padding:4px 8px;border-radius:20px;background:var(--soft-pink);color:var(--pink)}
      @media(max-width:620px){#budgetIntelligence .bi-grid,#budgetIntelligence .bi-fields{grid-template-columns:1fr}#budgetIntelligence .bi-panel{padding:14px}}
    `;
    document.head.appendChild(style);
    const section=document.createElement('section');
    section.id='budgetIntelligence';
    section.innerHTML=`
      <section class="bi-panel">
        <div class="bi-head"><div><h3>Budget period &amp; overview</h3><p>Chagua muda wa bajeti na uone matumizi ya kipindi hicho.</p></div><select id="biPeriod" aria-label="Budget period"><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly" selected>Monthly</option><option value="quarterly">Quarterly</option><option value="half-yearly">Half-yearly</option><option value="yearly">Yearly</option><option value="all">All budget periods</option></select></div>
        <div class="bi-grid"><div class="bi-stat"><small>Planned budget</small><b id="biTotal">TZS 0</b></div><div class="bi-stat"><small>Spent</small><b id="biSpent">TZS 0</b></div><div class="bi-stat"><small>Remaining</small><b id="biRemaining">TZS 0</b></div><div class="bi-stat"><small>Period</small><b id="biRange">—</b></div></div>
        <div id="biCategoryRows" style="margin-top:12px"></div>
      </section>
      <section class="bi-panel"><div class="bi-head"><div><h3>AI Smart Budget Assistant</h3><p>Mapendekezo yanatokana na rekodi zako. Hakuna mabadiliko bila idhini yako.</p></div><span class="bi-tag">AI ASSISTED</span></div><div id="biAiInsights" class="bi-note">Ongeza rekodi za matumizi ili kupata mapendekezo yenye maana.</div><div class="bi-fields" style="margin-top:10px"><button class="bi-btn" id="biGenerate">Generate budget with AI</button><button class="bi-btn secondary" id="biAsk">Chat with My Finance AI</button></div><div id="biProposal" style="margin-top:12px"></div></section>
      <section class="bi-panel"><div class="bi-head"><div><h3>Budget comparison</h3><p>Linganisha matumizi ya kipindi hiki na kilichotangulia.</p></div><span class="bi-tag">COMPARISON</span></div><div id="biCompare" class="bi-grid"></div></section>
      <section class="bi-panel"><div class="bi-head"><div><h3>Budget calendar</h3><p>Rangi zinaonyesha hali ya matumizi kwa siku.</p></div><div style="display:flex;gap:6px"><button class="bi-btn secondary" id="biPrevMonth" aria-label="Previous month">‹</button><button class="bi-btn secondary" id="biNextMonth" aria-label="Next month">›</button></div></div><b id="biCalendarTitle"></b><div id="biCalendar" class="bi-calendar" style="margin-top:10px"></div><p>Green: ndani ya bajeti · Amber: 70%+ · Pink: bajeti imevukwa.</p></section>
      <section class="bi-panel"><div class="bi-head"><div><h3>Recurring budgets &amp; Carry Forward</h3><p>Ratibu bajeti kujirudia na kuhamisha salio lisilotumika.</p></div></div><form id="biRecurringForm" class="bi-fields"><label>Category<select id="biRecurringCategory"></select></label><label>Period<select id="biRecurringPeriod"><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="half-yearly">Half-yearly</option><option value="yearly">Yearly</option></select></label><label>Budget amount (TZS)<input id="biRecurringAmount" type="number" min="1" required></label><label>Start date<input id="biRecurringStart" type="date" required></label><label style="display:flex;align-items:center;gap:8px"><input id="biCarry" type="checkbox" style="width:auto"> Enable Carry Forward</label><button class="bi-btn" type="submit">Save recurring budget</button></form><div id="biRecurringList" style="margin-top:12px"></div></section>
      <section class="bi-panel"><div class="bi-head"><div><h3>Budget templates</h3><p>Chagua muundo wa kuanzia, kisha rekebisha kiasi kabla ya kuhifadhi.</p></div></div><div id="biTemplates" class="bi-grid"></div></section>
      <section class="bi-panel"><div class="bi-head"><div><h3>Custom budget categories</h3><p>Category mpya itaonekana kwenye orodha ya matumizi na bajeti.</p></div></div><form id="biCategoryForm" class="bi-fields"><label>Category name<input id="biCategoryName" maxlength="40" required placeholder="e.g. Internet"></label><label>Icon / Emoji<input id="biCategoryIcon" maxlength="8" placeholder="🌐"></label><label>Colour<input id="biCategoryColor" type="color" value="#a34bc5"></label><button class="bi-btn" type="submit">Add category</button></form></section>
    `;
    const oldAlerts=page.querySelector('.budget-alert-panel');
    (oldAlerts||page.lastElementChild).insertAdjacentElement('afterend',section);
    const templates=[
      {name:'Personal',items:{Food:180000,Transport:70000,Bills:90000,Shopping:50000,Health:30000}},
      {name:'Student',items:{Food:120000,Transport:40000,Education:80000,Internet:25000,Personal:25000}},
      {name:'Family',items:{Food:250000,Rent:200000,Bills:90000,Transport:80000,Health:50000}},
      {name:'Business',items:{Stock:250000,Transport:80000,Utilities:50000,Marketing:50000,Other:30000}},
      {name:'Minimal spending',items:{Food:100000,Transport:30000,Bills:50000,Personal:20000}}
    ];
    let calendarMonth=new Date().getMonth(),calendarYear=new Date().getFullYear(),proposal=[];
    const period=()=>$('biPeriod').value;
    const currentBudgets=()=> (state().budgets||[]).filter(b=>period()==='all'||(b.period||'monthly')===period());
    const fillCategorySelects=()=>{
      const opts=allCategories().map(n=>'<option value="'+safe(n)+'">'+safe(n)+'</option>').join('');
      $('biRecurringCategory').innerHTML=opts||'<option value="">Add a category first</option>';
      const select=$('budgetCategory'); if(select){const chosen=select.value;select.innerHTML=opts+((!allCategories().length)?'<option>Other</option>':'');if(allCategories().includes(chosen))select.value=chosen;}
    };
    const periodSummary=()=>{
      const p=period(),items=currentBudgets(),r=p==='all'?null:rangeFor(p),total=p==='all'?null:items.reduce((n,b)=>n+Number(b.limit||0)+Math.max(0,Number(b.carryForwardAmount||0)),0);
      const spent=p==='all'?null:items.reduce((n,b)=>n+spentFor(b.category,b.period||'monthly'),0),remain=total===null?null:total-spent;
      $('biTotal').textContent=total===null?'—':money(total);$('biSpent').textContent=spent===null?'—':money(spent);$('biRemaining').textContent=remain===null?'—':(remain<0?'−':'')+money(Math.abs(remain));$('biRange').textContent=r?r.from+' – '+r.to:'All periods · see individual budget rows';
      $('biCategoryRows').innerHTML=items.length?items.map(b=>{
        const used=spentFor(b.category,b.period||'monthly'),cap=Number(b.limit||0)+Math.max(0,Number(b.carryForwardAmount||0)),pct=cap?used/cap*100:0;
        return '<div class="bi-row"><div style="flex:1;min-width:0"><b>'+safe(b.category)+'</b><div class="bi-muted">'+money(used)+' / '+money(cap)+' · '+Math.round(pct)+'%</div>'+(b.carryForwardNeedsBaseline?'<div class="bi-muted">Carry Forward paused: previous-period budget baseline is unavailable.</div>':'')+'<div class="bi-bar"><span style="width:'+Math.min(100,pct)+'%;background:'+(pct>100?'#d94878':pct>=90?'#d18b28':'')+'"></span></div></div><span class="bi-tag">'+(pct>100?'Over':pct>=100?'100%':pct>=90?'90%':pct>=70?'70%':'On track')+'</span></div>';
      }).join(''):'<p class="bi-muted">Hakuna bajeti kwa kipindi hiki bado.</p>';
      const alerts=items.map(b=>({b,pct:(Number(b.limit||0)+Number(b.carryForwardAmount||0))?spentFor(b.category,b.period||'monthly')/(Number(b.limit||0)+Number(b.carryForwardAmount||0))*100:0})).filter(x=>x.pct>=70);
      const alertBox=$('budgetAlerts');if(alertBox)alertBox.innerHTML=alerts.length?alerts.map(x=>'<div class="budget-alert-row"><span class="budget-alert-dot">!</span><span><b>'+safe(x.b.category)+'</b><small>'+(x.pct>100?'Budget exceeded · ':x.pct>=100?'Budget limit reached · ':x.pct>=90?'High alert · ':'Early warning · ')+Math.round(x.pct)+'% used</small></span></div>').join(''):'<p class="muted">Hakuna tahadhari kwa sasa. Bajeti zako ziko ndani ya viwango.</p>';
    };
    const previousRange = p => {const now=new Date(),r=rangeFor(p,now),start=new Date(r.from+'T00:00:00');let prevAnchor;
      if(p==='daily')prevAnchor=addDays(start,-1);
      else if(p==='weekly')prevAnchor=addDays(start,-7);
      else if(p==='monthly')prevAnchor=new Date(start.getFullYear(),start.getMonth()-1,15);
      else if(p==='quarterly')prevAnchor=new Date(start.getFullYear(),start.getMonth()-3,15);
      else if(p==='half-yearly')prevAnchor=new Date(start.getFullYear(),start.getMonth()-6,15);
      else prevAnchor=new Date(start.getFullYear()-1,6,1);
      return rangeFor(p,prevAnchor);
    };
    const compare=()=>{
      const p=period();if(p==='all'){$('biCompare').innerHTML='<div class="bi-stat"><small>Comparison</small><b>Choose one period</b><small>Select daily, weekly, monthly, quarterly, half-yearly or yearly to compare periods accurately.</small></div>';return;}const nowRange=rangeFor(p),prev=previousRange(p),tx=expenses();
      const sum=r=>tx.filter(t=>t.date>=r.from&&t.date<=r.to).reduce((n,t)=>n+Number(t.amount||0),0);
      const a=sum(nowRange),b=sum(prev),diff=a-b,pct=b?Math.round(diff/b*100):null;
      $('biCompare').innerHTML='<div class="bi-stat"><small>Current '+periodName(p)+'</small><b>'+money(a)+'</b><small>'+nowRange.from+' – '+nowRange.to+'</small></div><div class="bi-stat"><small>Previous '+periodName(p)+'</small><b>'+money(b)+'</b><small>'+prev.from+' – '+prev.to+'</small></div><div class="bi-stat"><small>Change</small><b style="color:'+(diff>0?'#c04468':'#18845b')+'">'+(diff>0?'+':'')+money(diff)+'</b><small>'+(pct===null?'No previous data':(pct>0?'+':'')+pct+'%')+'</small></div>';
    };
    const calendar=()=>{
      const first=new Date(calendarYear,calendarMonth,1),last=new Date(calendarYear,calendarMonth+1,0),offset=(first.getDay()+6)%7;
      $('biCalendarTitle').textContent=first.toLocaleDateString(undefined,{month:'long',year:'numeric'});
      const heads=['M','T','W','T','F','S','S'].map(x=>'<div class="bi-day" style="font-weight:800;background:transparent">'+x+'</div>').join('');
      let cells='';for(let i=0;i<offset;i++)cells+='<div class="bi-day" style="opacity:.2"></div>';
      const calendarPeriod=period()==='all'?'monthly':period(),budgetRange=rangeFor(calendarPeriod),periodDays=Math.max(1,Math.round((new Date(budgetRange.to+'T00:00:00')-new Date(budgetRange.from+'T00:00:00'))/86400000)+1),calendarBudgets=(state().budgets||[]).filter(b=>(b.period||'monthly')===calendarPeriod),dailyCap=calendarBudgets.reduce((n,b)=>n+Number(b.limit||0)+Math.max(0,Number(b.carryForwardAmount||0)),0)/periodDays;
      for(let day=1;day<=last.getDate();day++){
        const date=dateKey(new Date(calendarYear,calendarMonth,day)),used=expenses().filter(t=>t.date===date).reduce((n,t)=>n+Number(t.amount||0),0);
        const pct=dailyCap?used/dailyCap*100:0,cls=used===0?'':pct>100?'over':pct>=70?'warn':'good';
        cells+='<div class="bi-day '+cls+'" title="'+date+' · '+money(used)+'">'+day+'</div>';
      }
      $('biCalendar').innerHTML=heads+cells;
    };
    const aiInsights=()=>{
      const tx=expenses(),by={};tx.forEach(t=>{by[t.category||'Other']=(by[t.category||'Other']||0)+Number(t.amount||0)});
      const ranked=Object.entries(by).sort((a,b)=>b[1]-a[1]).slice(0,3);
      const budgets=currentBudgets(),alerts=budgets.map(b=>({b,pct:(Number(b.limit||0)+Math.max(0,Number(b.carryForwardAmount||0)))?spentFor(b.category,b.period||'monthly')/(Number(b.limit||0)+Math.max(0,Number(b.carryForwardAmount||0)))*100:0})).filter(x=>x.pct>=70);
      const insightPeriod=period()==='all'?'monthly':period(),r=rangeFor(insightPeriod),allDays=Math.max(1,Math.round((new Date(r.to+'T00:00:00')-new Date(r.from+'T00:00:00'))/86400000)+1),elapsed=Math.max(1,Math.min(allDays,Math.round((new Date(today()+'T00:00:00')-new Date(r.from+'T00:00:00'))/86400000)+1)),used=tx.filter(t=>t.date>=r.from&&t.date<=today()).reduce((n,t)=>n+Number(t.amount||0),0),forecast=used/elapsed*allDays;
      $('biAiInsights').innerHTML=tx.length?'<b>Insights from your recorded expenses</b><p>'+ranked.map(([name,value])=>safe(name)+': '+money(value)).join(' · ')+'</p><p>'+ (alerts.length?alerts.map(x=>safe(x.b.category)+' is at '+Math.round(x.pct)+'% of its limit').join('. '):'No category has reached the 70% alert threshold in this period.')+'</p><p>Projected total spending for this period: <b>'+money(forecast)+'</b> (based on the current daily average).</p><p class="bi-muted">These are data-based insights, not an automatic change to your plan.</p>':'Ongeza rekodi za matumizi ili AI iweze kujifunza mwenendo wako. Hakuna takwimu za mfano zitakazoonyeshwa kama zako.';
    };
    const renderRecurring=()=>{
      const rows=Array.isArray(state().budgetRecurring)?state().budgetRecurring:[];
      $('biRecurringList').innerHTML=rows.length?rows.map((x,i)=>'<div class="bi-row"><span><b>'+safe(x.category)+'</b><div class="bi-muted">'+periodName(x.period)+' · '+money(x.amount)+' · '+(x.carryForward?'Carry Forward on':'Carry Forward off')+'</div></span><button class="bi-btn secondary" type="button" data-bi-recurring-delete="'+i+'">Remove</button></div>').join(''):'<p class="bi-muted">Hakuna recurring budget iliyowekwa.</p>';
    };
    const renderTemplates=()=>{
      $('biTemplates').innerHTML=templates.map((t,i)=>'<button class="bi-template" type="button" data-bi-template="'+i+'"><b>'+safe(t.name)+'</b><p>'+Object.keys(t.items).length+' suggested categories</p></button>').join('');
    };
    const render=()=>{fillCategorySelects();periodSummary();compare();calendar();aiInsights();renderRecurring();renderTemplates();};
    const openAi=prompt=>{
      const show=window.showPage;if(typeof show==='function')show('aiassistant');
      const input=$('mfAiQuestion'),form=$('mfAiForm');
      if(input){input.value=prompt;input.dispatchEvent(new Event('input',{bubbles:true}));}
      if(form&&input)form.requestSubmit();
    };
    $('biGenerate').addEventListener('click',()=>{
      const tx=expenses(),now=new Date(),from=dateKey(addDays(now,-89)),totals={};
      tx.filter(t=>t.date>=from&&t.date<=today()).forEach(t=>totals[t.category||'Other']=(totals[t.category||'Other']||0)+Number(t.amount||0));
      proposal=Object.entries(totals).map(([category,total])=>({category,limit:Math.max(1,Math.round(total/3)),period:'monthly',reason:'Average of the last 90 days'}));
      if(!proposal.length){$('biProposal').innerHTML='<p class="bi-note">Bado hakuna historia ya kutosha. Rekodi matumizi kwanza ili AI itengeneze pendekezo sahihi.</p>';return;}
      $('biProposal').innerHTML='<div class="bi-note"><b>Proposed monthly budget — review before saving</b>'+proposal.map(x=>'<div class="bi-row"><label style="flex:1">'+safe(x.category)+'<input type="number" min="1" data-bi-proposal="'+safe(x.category)+'" value="'+x.limit+'"></label></div>').join('')+'<button type="button" class="bi-btn" id="biApproveProposal">Approve &amp; save budget</button></div>';
      $('biApproveProposal').addEventListener('click',()=>{
        proposal=proposal.map(x=>({...x,limit:Number($('biProposal').querySelector('[data-bi-proposal="'+CSS.escape(x.category)+'"]')?.value||x.limit)}));
        const budgets=state().budgets||(state().budgets=[]);
        proposal.forEach(x=>{const i=budgets.findIndex(b=>b.category===x.category&&(b.period||'monthly')==='monthly');if(i>=0)budgets[i]={...budgets[i],limit:x.limit,aiSuggestedAt:new Date().toISOString()};else budgets.push({...x,aiSuggestedAt:new Date().toISOString()});});
        save();$('biProposal').innerHTML='<p class="bi-note">Bajeti uliyokubali imehifadhiwa. Unaweza kuibadilisha wakati wowote.</p>';render();
      });
    });
    $('biAsk').addEventListener('click',()=>openAi('Chambua bajeti yangu kwa kutumia rekodi halisi za My Finance. Nipe mapendekezo ya category, utabiri wa matumizi, na sababu. Usibadilishe rekodi yoyote.'));
    $('biPeriod').addEventListener('change',()=>{const legacy=$('budgetViewPeriod');if(legacy){legacy.value=period();legacy.dispatchEvent(new Event('change'));}render();});
    $('biPrevMonth').addEventListener('click',()=>{const d=new Date(calendarYear,calendarMonth-1,1);calendarYear=d.getFullYear();calendarMonth=d.getMonth();calendar();});
    $('biNextMonth').addEventListener('click',()=>{const d=new Date(calendarYear,calendarMonth+1,1);calendarYear=d.getFullYear();calendarMonth=d.getMonth();calendar();});
    $('biRecurringForm').addEventListener('submit',e=>{
      e.preventDefault();const category=$('biRecurringCategory').value,amount=Number($('biRecurringAmount').value),p=$('biRecurringPeriod').value,start=$('biRecurringStart').value;
      if(!category||amount<=0||!start)return;
      state().budgetRecurring=Array.isArray(state().budgetRecurring)?state().budgetRecurring:[];
      state().budgetRecurring.push({id:'rec-'+Date.now(),category,amount,period:p,start,carryForward:$('biCarry').checked,active:true,lastAppliedKey:''});
      save();e.target.reset();$('biRecurringStart').value=today();renderRecurring();
    });
    $('biRecurringList').addEventListener('click',e=>{const b=e.target.closest('[data-bi-recurring-delete]');if(!b)return;state().budgetRecurring.splice(Number(b.dataset.biRecurringDelete),1);save();renderRecurring();});
    $('biCategoryForm').addEventListener('submit',e=>{
      e.preventDefault();const name=$('biCategoryName').value.trim(),icon=$('biCategoryIcon').value.trim(),color=$('biCategoryColor').value;
      if(!name)return;state().categories=Array.isArray(state().categories)?state().categories:[];
      if(allCategories().some(x=>x.toLowerCase()===name.toLowerCase())){alert('Category already exists.');return;}
      state().categories.push({name,type:'expense',icon,color,createdAt:new Date().toISOString()});save();e.target.reset();render();
    });
    $('biTemplates').addEventListener('click',e=>{
      const b=e.target.closest('[data-bi-template]');if(!b)return;const t=templates[Number(b.dataset.biTemplate)];if(!t)return;
      const p=period(),budgets=state().budgets||(state().budgets=[]);
      const entries=Object.entries(t.items),summary=entries.map(([n,v])=>n+': '+money(v)).join('\n');
      if(!confirm('Apply '+t.name+' template for '+periodName(p)+'?\n\n'+summary+'\n\nYou can edit each amount later.'))return;
      entries.forEach(([category,limit])=>{const i=budgets.findIndex(x=>x.category===category&&(x.period||'monthly')===p);if(i>=0)budgets[i]={...budgets[i],limit};else budgets.push({category,period:p,limit});});
      save();render();
    });
    const applyRecurring=()=>{
      const rows=Array.isArray(state().budgetRecurring)?state().budgetRecurring:[];
      let changed=false;
      rows.forEach(r=>{
        if(!r.active||today()<r.start)return;const key=rangeKey(r.period);if(r.lastAppliedKey===key)return;
        const budgets=state().budgets||(state().budgets=[]),existing=budgets.find(x=>x.category===r.category&&(x.period||'monthly')===r.period);
        if(existing){
          if(existing.recurringId===r.id&&existing.lastAppliedKey&&existing.lastAppliedKey!==key){const prior=previousRange(r.period),history=Array.isArray(existing.periodHistory)?existing.periodHistory:(existing.periodHistory=[]);if(!history.some(item=>item.periodKey===prior.from))history.push({periodKey:prior.from,limit:Number(existing.limit||0)});}
          existing.limit=Number(r.amount);existing.recurringId=r.id;existing.carryForwardEnabled=!!r.carryForward;existing.lastAppliedKey=key;
        }else budgets.push({category:r.category,period:r.period,limit:Number(r.amount),recurringId:r.id,carryForwardEnabled:!!r.carryForward,lastAppliedKey:key,createdAt:new Date().toISOString()});
        r.lastAppliedKey=key;changed=true;
      });
      if(changed)save();
    };
    const applyCarryForward=()=>{
      const budgets=state().budgets||[];let changed=false;
      budgets.forEach(b=>{
        if(!b.carryForwardEnabled)return;const p=b.period||'monthly',key=rangeKey(p);if(b.carryForwardAppliedKey===key)return;
        const previous=previousRange(p),spent=expenses().filter(t=>t.category===b.category&&t.date>=previous.from&&t.date<=previous.to).reduce((n,t)=>n+Number(t.amount||0),0),history=Array.isArray(b.periodHistory)?b.periodHistory:[],snapshot=history.find(item=>item.periodKey===previous.from),created=String(b.createdAt||'').slice(0,10),baseline=window.MyFinanceFinanceCore?.carryForwardBaseline(snapshot?.limit,created,previous.from,previous.to,b.limit)??null;
        const carried=window.MyFinanceFinanceCore?.carryForward(baseline,spent);if(carried===null){b.carryForwardAmount=0;b.carryForwardNeedsBaseline=true;}else{b.carryForwardAmount=carried;b.carryForwardNeedsBaseline=false;b.carryForwardSourceLimit=baseline;b.carryForwardSourcePeriod=previous.from;}
        b.carryForwardAppliedKey=key;changed=true;
      });
      if(changed)save();
    };
    const originalSpent=window.budgetSpentFor;
    window.budgetSpentFor=(b)=>spentFor(b.category,b.period||'monthly');
    const originalRender=window.renderBudgets;
    window.renderBudgets=()=>{if(typeof originalRender==='function')originalRender();const visible=(state().budgets||[]).filter(b=>{const selected=$('budgetViewPeriod')?.value||'monthly';return selected==='all'||(b.period||'monthly')===selected;});document.querySelectorAll('.budget-item').forEach((card,i)=>{const label=card.querySelector('.budget-category small');if(label&&visible[i])label.textContent=periodName(visible[i].period||'monthly')+' budget';});render();};
    const legacyPeriod=$('budgetPeriod');if(legacyPeriod){legacyPeriod.innerHTML=['daily','weekly','monthly','quarterly','half-yearly','yearly'].map(p=>'<option value="'+p+'">'+periodName(p)+'</option>').join('');}
    const legacyView=$('budgetViewPeriod');if(legacyView){legacyView.innerHTML=['daily','weekly','monthly','quarterly','half-yearly','yearly','all'].map(p=>'<option value="'+p+'">'+(p==='all'?'All budgets':periodName(p))+'</option>').join('');legacyView.value=period();legacyView.hidden=false;legacyView.removeAttribute('aria-hidden');}
    if($('budgetCategory'))fillCategorySelects();
    const form=$('budgetForm');if(form)form.addEventListener('submit',()=>setTimeout(render,0));
    window.addEventListener('myfinance:data-changed',()=>{applyRecurring();applyCarryForward();render();});
    window.addEventListener('myfinance:cloud-loaded',()=>{applyRecurring();applyCarryForward();render();});
    applyRecurring();applyCarryForward();render();
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();