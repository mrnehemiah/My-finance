/* My Finance AI Action Approval Center — every workspace mutation requires a separate explicit confirmation. */
(()=>{'use strict';
 const boot=()=>{
  const page=document.getElementById('aiassistant'),panel=page?.querySelector('.mf-ai-panel'),messages=document.getElementById('mfAiMessages');
  if(!page||!panel||!messages||page.dataset.aiActionsReady)return;page.dataset.aiActionsReady='1';
  const base=()=>window.myFinanceDataApiUrl,token=()=>window.myFinanceGetToken?.();
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const headers=async prefer=>{const accessToken=await token();if(!accessToken)throw new Error('Ingia kwenye akaunti yako kwanza.');return {Authorization:'Bearer '+accessToken,'Content-Type':'application/json',...(prefer?{Prefer:prefer}:{})};};
  const request=async(path,options={})=>{if(!base()||!window.myFinanceGetToken)throw new Error('Ingia kwenye akaunti yako kwanza.');const res=await fetch(base()+path,{cache:'no-store',...options,headers:{...(await headers(options.prefer)),...(options.headers||{})}});const body=await res.json().catch(()=>null);if(!res.ok)throw new Error(body?.message||body?.hint||body?.details||'Ombi halikufaulu ('+res.status+').');return body;};
  const rpc=(name,args)=>request('/rpc/'+name,{method:'POST',body:JSON.stringify(args)});
  const sections=['transactions','budgets','goals','categories','debts','payments'];
  const sectionNames={transactions:'Activity / Financial History',budgets:'Budget',goals:'Savings',categories:'Categories',debts:'Debts & Loans',payments:'Planned Purchases'};
  const modal=document.createElement('div');modal.className='mf-action-modal';modal.hidden=true;modal.innerHTML=`
   <div class="mf-action-scrim" data-action-close></div><section class="mf-action-dialog" role="dialog" aria-modal="true" aria-labelledby="mfActionTitle">
    <header><div><small>MY FINANCE AI</small><h3 id="mfActionTitle">Action Approval Center</h3><p>Hakuna rekodi itakayobadilishwa bila idhini yako.</p></div><button type="button" class="mf-action-close" data-action-close aria-label="Funga">×</button></header>
    <div class="mf-action-tabs"><button type="button" class="active" data-action-tab="prepare">Andaa mabadiliko</button><button type="button" data-action-tab="pending">Mapendekezo</button><button type="button" data-action-tab="audit">Audit log</button></div>
    <div class="mf-action-body">
     <section data-action-view="prepare">
      <p class="mf-action-note">Chagua sehemu, aina ya mabadiliko na rekodi husika. Kwa kuongeza au kuhariri, weka data ya rekodi katika JSON. AI haitekelezi hatua yenyewe.</p>
      <label>Kichwa cha mabadiliko<input id="mfActionName" maxlength="160" placeholder="Mfano: Sasisha lengo la akiba"></label>
      <label>Sehemu ya My Finance<select id="mfActionSection"><option value="transactions">Activity / Financial History</option><option value="budgets">Budget</option><option value="goals">Savings</option><option value="categories">Categories</option><option value="debts">Debts & Loans</option><option value="payments">Planned Purchases</option></select></label>
      <label>Aina ya mabadiliko<select id="mfActionOperation"><option value="add">Ongeza rekodi</option><option value="update">Hariri rekodi</option><option value="delete">Futa rekodi</option></select></label>
      <label id="mfActionRecordLabel">ID ya rekodi (inahitajika kwa hariri/futa)<input id="mfActionRecordId" placeholder="ID au jina la rekodi"></label>
      <label id="mfActionJsonLabel">Data ya rekodi (JSON)<textarea id="mfActionJson" rows="7" spellcheck="false" placeholder='{"name":"Jina la rekodi","amount":0,"date":"YYYY-MM-DD"}'></textarea></label>
      <label>Maelezo ya sababu<textarea id="mfActionSummary" rows="2" maxlength="4000" placeholder="Eleza kwa nini mabadiliko haya yanahitajika."></textarea></label>
      <button type="button" class="mf-action-primary" id="mfActionPreview">Onyesha mabadiliko yatakayofanyika</button>
      <div id="mfActionPreviewResult" class="mf-action-preview" hidden></div>
      <button type="button" class="mf-action-primary" id="mfActionCreate" hidden>Hifadhi rasimu ya idhini</button>
      <p id="mfActionStatus" class="mf-action-status" role="status"></p>
     </section>
     <section data-action-view="pending" hidden><div id="mfActionProposalList"></div></section>
     <section data-action-view="audit" hidden><div id="mfActionAuditList"></div></section>
    </div>
   </section>`;
  document.body.appendChild(modal);
  const intro=panel.querySelector('.mf-ai-intro');
  const openButton=document.createElement('button');openButton.type='button';openButton.className='mf-action-open';openButton.textContent='Action Center';openButton.setAttribute('aria-label','Fungua Action Approval Center');intro.appendChild(openButton);
  const el=id=>modal.querySelector('#'+id),status=el('mfActionStatus'),preview=el('mfActionPreviewResult'),create=el('mfActionCreate');
  let workspace=null,workspaceUpdatedAt=null,afterPreview=null,previewSummary='',activeTab='prepare';
  const setStatus=(msg,error=false)=>{status.textContent=msg;status.dataset.error=error?'true':'false';};
  const showTab=tab=>{activeTab=tab;modal.querySelectorAll('[data-action-tab]').forEach(b=>b.classList.toggle('active',b.dataset.actionTab===tab));modal.querySelectorAll('[data-action-view]').forEach(v=>v.hidden=v.dataset.actionView!==tab);if(tab==='pending')loadProposals();if(tab==='audit')loadAudit();};
  const open=async(tab='prepare')=>{modal.hidden=false;document.body.classList.add('mf-action-open');showTab(tab);if(tab==='prepare'){el('mfActionName').focus();await loadWorkspace();}};
  const close=()=>{modal.hidden=true;document.body.classList.remove('mf-action-open');};
  modal.querySelectorAll('[data-action-close]').forEach(b=>b.addEventListener('click',close));
  openButton.addEventListener('click',()=>open('prepare'));
  modal.querySelectorAll('[data-action-tab]').forEach(b=>b.addEventListener('click',()=>showTab(b.dataset.actionTab)));
  const loadWorkspace=async()=>{try{const rows=await request('/my_finance_user_data?select=data,updated_at&limit=1');if(!Array.isArray(rows)||!rows.length)throw new Error('Workspace haijapatikana.');workspace=rows[0].data||{};workspaceUpdatedAt=rows[0].updated_at;return true;}catch(e){setStatus(e.message,true);return false;}};
  const identity=(section,item)=>String(item?.id??(section==='budgets'?(item?.period||'monthly')+'|'+(item?.category||''):item?.name??''));
  const buildAfter=()=>{
   if(!workspace)throw new Error('Subiri taarifa za workspace zisomwe.');
   const section=el('mfActionSection').value,operation=el('mfActionOperation').value,id=el('mfActionRecordId').value.trim(),arr=[...(Array.isArray(workspace[section])?workspace[section]:[])];
   if(!sections.includes(section))throw new Error('Sehemu haijaruhusiwa.');
   let record=null,index=-1;
   if(operation!=='add'&&!id)throw new Error('Weka ID au jina la rekodi.');
   if(operation!=='add'){index=arr.findIndex(x=>identity(section,x)===id);if(index<0)throw new Error('Rekodi haikupatikana. Sasisha data kisha jaribu tena.');record=arr[index];}
   if(operation==='add'||operation==='update'){
    try{record=JSON.parse(el('mfActionJson').value);}catch(_){throw new Error('JSON ya rekodi si sahihi.');}
    if(!record||typeof record!=='object'||Array.isArray(record))throw new Error('Data ya rekodi lazima iwe JSON object.');
    if(operation==='add'){if(!record.id)record.id=crypto.randomUUID?.()||('mf-'+Date.now());if(arr.some(x=>identity(section,x)===identity(section,record)))throw new Error('Rekodi yenye ID hiyo tayari ipo.');arr.push(record);}
    else{const existing=arr[index];arr[index]={...existing,...record,id:existing.id??record.id};}
   }else if(operation==='delete'){arr.splice(index,1);}
   const next={...workspace,[section]:arr};
   if(JSON.stringify(next)===JSON.stringify(workspace))throw new Error('Hakuna mabadiliko yaliyogunduliwa.');
   return {next,section,operation,old:operation==='add'?null:workspace[section][index],updated:operation==='delete'?null:operation==='update'?arr[index]:record};
  };
  const jsonBlock=x=>'<pre>'+esc(JSON.stringify(x,null,2))+'</pre>';
  el('mfActionOperation').addEventListener('change',()=>{const del=el('mfActionOperation').value==='delete',add=el('mfActionOperation').value==='add';el('mfActionJsonLabel').hidden=del;el('mfActionRecordLabel').hidden=add;preview.hidden=true;create.hidden=true;});
  ['mfActionName','mfActionSection','mfActionOperation','mfActionRecordId','mfActionJson','mfActionSummary'].forEach(id=>{el(id).addEventListener('input',()=>{afterPreview=null;preview.hidden=true;create.hidden=true;});el(id).addEventListener('change',()=>{afterPreview=null;preview.hidden=true;create.hidden=true;});});
  el('mfActionPreview').addEventListener('click',async()=>{
   setStatus('Ninasoma workspace ya sasa…');create.hidden=true;preview.hidden=true;
   if(!await loadWorkspace())return;
   try{const built=buildAfter(),title=el('mfActionName').value.trim(),summary=el('mfActionSummary').value.trim();if(!title)throw new Error('Weka kichwa cha mabadiliko.');if(!summary)throw new Error('Eleza sababu ya mabadiliko.');afterPreview=built.next;previewSummary=summary;
    preview.innerHTML='<h4>Ukaguzi wa mabadiliko</h4><p><b>Sehemu:</b> '+esc(sectionNames[built.section])+'</p><p><b>Kitendo:</b> '+esc(built.operation==='add'?'Ongeza':built.operation==='update'?'Hariri':'Futa')+'</p><p><b>Rekodi ya awali</b></p>'+jsonBlock(built.old)+'<p><b>Rekodi itakayobaki baada ya hatua</b></p>'+jsonBlock(built.updated)+'<p class="mf-action-warning">Hii bado ni preview tu. Hakuna rekodi iliyobadilishwa. Baada ya kuunda rasimu utaombwa kuidhinisha utekelezaji tofauti.</p>';
    preview.hidden=false;create.hidden=false;setStatus('Preview iko tayari. Kagua kila sehemu kabla ya kuunda rasimu.');
   }catch(e){setStatus(e.message,true);}
  });
  el('mfActionCreate').addEventListener('click',async()=>{
   if(!afterPreview||!workspaceUpdatedAt)return;create.disabled=true;setStatus('Ninahifadhi rasimu salama…');
   try{const result=await rpc('create_ai_action_proposal',{p_title:el('mfActionName').value.trim(),p_summary:previewSummary,p_after_data:afterPreview,p_expected_updated_at:workspaceUpdatedAt});const row=Array.isArray(result)?result[0]:result;if(!row?.id)throw new Error('Rasimu haikurudisha kitambulisho.');afterPreview=null;create.hidden=true;preview.hidden=true;setStatus('Rasimu imehifadhiwa. Hakuna mabadiliko yaliyotekelezwa. Nenda Mapendekezo ili uidhinishe au ughairi.');await loadProposals();showTab('pending');
   }catch(e){setStatus(e.message,true);}finally{create.disabled=false;}
  });
  const loadProposals=async()=>{
   const box=el('mfActionProposalList');box.innerHTML='<p>Inapakia mapendekezo…</p>';
   try{const rows=await request('/ai_action_proposals?select=id,title,summary,status,expires_at,created_at,executed_at,undone_at&order=created_at.desc&limit=30');box.innerHTML=rows.length?rows.map(x=>'<article class="mf-action-proposal"><div><b>'+esc(x.title)+'</b><small>'+esc(x.status)+' · '+new Date(x.created_at).toLocaleString()+'</small><p>'+esc(x.summary)+'</p></div><div class="mf-action-buttons">'+(x.status==='pending_confirmation'?'<button data-approve="'+x.id+'" class="mf-action-primary">Idhinisha na tekeleza</button><button data-cancel="'+x.id+'" class="mf-action-secondary">Ghairi</button>':x.status==='executed'?'<button data-undo="'+x.id+'" class="mf-action-secondary">Rejesha (Undo)</button>':'')+'</div></article>').join(''):'<p>Hakuna mapendekezo yaliyohifadhiwa bado.</p>';}catch(e){box.textContent=e.message;}
  };
  const applyWorkspace=data=>{const uid=window.myFinanceCurrentUser?.id||localStorage.getItem('myFinanceActiveUser');if(!uid)throw new Error('Akaunti haijatambuliwa.');localStorage.setItem('myFinancePrototypeV1:'+uid,JSON.stringify(data));window.dispatchEvent(new CustomEvent('myfinance:cloud-loaded',{detail:data}));window.dispatchEvent(new Event('myfinance:data-changed'));};
  el('mfActionProposalList').addEventListener('click',async e=>{
   const b=e.target.closest('button[data-approve],button[data-cancel],button[data-undo]');if(!b)return;b.disabled=true;
   try{
    if(b.dataset.approve){if(!confirm('Unaidhinisha utekelezaji wa mabadiliko haya kwenye rekodi zako za My Finance?'))return;const r=await rpc('approve_ai_action_proposal',{p_proposal_id:b.dataset.approve});const payload=Array.isArray(r)?r[0]:r;if(payload?.status==='expired')throw new Error('Rasimu imeisha muda wake. Andaa rasimu mpya.');if(!payload?.success||!payload.workspace)throw new Error('Utekelezaji haukuthibitishwa.');applyWorkspace(payload.workspace);alert('Mabadiliko yameidhinishwa na kutekelezwa.');}
    if(b.dataset.cancel){await rpc('cancel_ai_action_proposal',{p_proposal_id:b.dataset.cancel});}
    if(b.dataset.undo){if(!confirm('Unataka kurejesha rekodi kama zilivyokuwa kabla ya hatua hii?'))return;const r=await rpc('undo_ai_action_proposal',{p_proposal_id:b.dataset.undo});const payload=Array.isArray(r)?r[0]:r;if(!payload?.success||!payload.workspace)throw new Error('Undo haikuthibitishwa.');applyWorkspace(payload.workspace);alert('Mabadiliko yamerejeshwa.');}
    await loadProposals();setStatus('Taarifa za mapendekezo zimesasishwa.');
   }catch(err){setStatus(err.message,true);await loadProposals();}finally{b.disabled=false;}
  });
  const loadAudit=async()=>{const box=el('mfActionAuditList');box.innerHTML='<p>Inapakia audit log…</p>';try{const rows=await request('/ai_action_audit?select=id,proposal_id,event_type,details,created_at&order=created_at.desc&limit=100');box.innerHTML=rows.length?rows.map(x=>'<article class="mf-action-audit"><b>'+esc(x.event_type.replaceAll('_',' '))+'</b><small>'+new Date(x.created_at).toLocaleString()+'</small><code>'+esc(x.proposal_id)+'</code></article>').join(''):'<p>Hakuna matukio ya audit bado.</p>';}catch(e){box.textContent=e.message;}};
  const observer=new MutationObserver(records=>records.forEach(r=>r.addedNodes.forEach(n=>{if(n.nodeType!==1)return;const candidates=[...(n.matches?.('.mf-ai-message.assistant')?[n]:[]),...(n.querySelectorAll?.('.mf-ai-message.assistant')||[])];candidates.forEach(node=>{if(node.querySelector('.mf-action-from-ai'))return;const b=document.createElement('button');b.type='button';b.className='mf-action-from-ai';b.textContent='Andaa hatua kutoka jibu hili';b.addEventListener('click',()=>{el('mfActionSummary').value=(node.querySelector('p')?.textContent||'').slice(0,3800);el('mfActionName').value='Pendekezo kutoka My Finance AI';open('prepare');});node.appendChild(b);});})));
  observer.observe(messages,{childList:true,subtree:true});messages.querySelectorAll('.mf-ai-message.assistant').forEach(node=>{if(!node.querySelector('.mf-action-from-ai')){const b=document.createElement('button');b.type='button';b.className='mf-action-from-ai';b.textContent='Andaa hatua kutoka jibu hili';b.addEventListener('click',()=>{el('mfActionSummary').value=(node.querySelector('p')?.textContent||'').slice(0,3800);el('mfActionName').value='Pendekezo kutoka My Finance AI';open('prepare');});node.appendChild(b);}});
  window.myFinanceOpenActionCenter=()=>open('pending');
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();