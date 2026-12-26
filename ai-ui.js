/* My Finance AI Phase 2 — interface enhancements only; existing AI request flow remains intact. */
(()=>{
 const boot=()=>{
  const page=document.getElementById('aiassistant'),messages=document.getElementById('mfAiMessages'),form=document.getElementById('mfAiForm'),question=document.getElementById('mfAiQuestion');
  if(!page||!messages||!form||page.dataset.phase2Ready)return;page.dataset.phase2Ready='1';
  let conversations=[],activeId=null,saveTimer=null,selectedFiles=[],historyOwner=null;
  const currentUserId=()=>window.myFinanceCurrentUser?.id||null;
  const loadHistoryForUser=()=>{
   const uid=currentUserId();if(!uid)return false;
   if(historyOwner===uid)return true;
   historyOwner=uid;conversations=[];activeId=null;
   try{const parsed=JSON.parse(localStorage.getItem('mf-ai-history:'+uid)||'[]');if(Array.isArray(parsed))conversations=parsed;}catch(_){conversations=[];}
   renderHistory();return true;
  };
  const safe=(s)=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const id=()=> 'chat-'+Date.now()+'-'+Math.random().toString(36).slice(2,7);
  const snapshot=()=>[...messages.querySelectorAll('.mf-ai-message')].map(el=>{const copy=el.cloneNode(true);copy.querySelectorAll('.mf-ai-controls,.mf-ai-typing-indicator').forEach(n=>n.remove());return {role:el.classList.contains('user')?'user':'assistant',text:copy.innerText||''};});
  const persist=()=>{if(!activeId||!loadHistoryForUser())return;const uid=currentUserId();if(!uid||uid!==historyOwner)return;const items=snapshot();if(!items.length)return;const first=items.find(x=>x.role==='user')?.text||'New conversation';const idx=conversations.findIndex(x=>x.id===activeId);const prior=idx>=0?conversations[idx]:null;const entry={id:activeId,title:first.slice(0,64),updatedAt:new Date().toISOString(),items,version:prior?Number(prior.version||1)+1:1};if(idx>=0)conversations[idx]=entry;else conversations.unshift(entry);conversations=conversations.slice(0,50);try{localStorage.setItem('mf-ai-history:'+uid,JSON.stringify(conversations));}catch(_){ }renderHistory();if(window.myFinanceSyncAiConversation)window.myFinanceSyncAiConversation(entry).catch(()=>{});};
  const drawer=document.createElement('div');drawer.innerHTML='<div class="ai-history-scrim" data-ai-close></div><aside class="ai-history-drawer" role="dialog" aria-modal="true" aria-label="Chat history"><div class="ai-drawer-head"><h3>Chat history</h3><button class="ai-icon-btn" type="button" data-ai-close aria-label="Close history">×</button></div><button class="ai-new-chat" type="button" id="aiNewChat">＋ New chat</button><input class="ai-history-search" id="aiHistorySearch" type="search" placeholder="Search conversations…" aria-label="Search conversations"><div class="ai-history-list" id="aiHistoryList"></div><p class="ai-privacy-note">Conversation history is securely synced to your account and cached on this device for offline access.</p></aside>';
  document.body.appendChild(drawer);
  const close=()=>document.body.classList.remove('ai-history-open');
  const open=()=>{document.body.classList.add('ai-history-open');document.getElementById('aiHistorySearch').focus();};
  drawer.querySelectorAll('[data-ai-close]').forEach(x=>x.addEventListener('click',close));
  const top=document.createElement('div');top.className='ai-topbar';top.innerHTML='<div class="ai-topbar-title"><span class="mf-ai-avatar" aria-hidden="true">✦</span><div><b>My Finance AI</b><small>Your personal financial assistant</small></div></div><div class="ai-top-actions"><button type="button" class="ai-icon-btn" id="aiHistoryOpen" aria-label="Open chat history" title="Chat history">☷</button><button type="button" class="ai-icon-btn" id="aiNewChatTop" aria-label="Start new chat" title="New chat">＋</button></div>';
  page.prepend(top);
  top.querySelector('#aiHistoryOpen').addEventListener('click',open);
  const welcome=document.createElement('section');welcome.className='ai-welcome';welcome.innerHTML='<span class="ai-welcome-kicker">YOUR PERSONAL FINANCE INTELLIGENCE</span><h2 id="aiWelcomeTitle">A clearer view of your money starts here.</h2><p>Ask questions, explore patterns and plan your next steps using the financial records you have entered in My Finance. Recommendations are guidance, not financial transactions.</p><div class="ai-overview"><div class="ai-overview-card"><span>Recorded balance</span><b id="aiOverviewBalance">—</b><small>From your workspace</small></div><div class="ai-overview-card"><span>Income recorded</span><b id="aiOverviewIncome">—</b><small>Current totals</small></div><div class="ai-overview-card"><span>Expenses recorded</span><b id="aiOverviewExpenses">—</b><small>Current totals</small></div></div>';
  page.insertBefore(welcome,top.nextSibling);
  const readMetric=(id)=>document.getElementById(id)?.textContent?.trim()||'—';
  const refreshOverview=()=>{document.getElementById('aiOverviewBalance').textContent=readMetric('balance');document.getElementById('aiOverviewIncome').textContent=readMetric('income');document.getElementById('aiOverviewExpenses').textContent=readMetric('expenses');};
  refreshOverview();window.addEventListener('myfinance:data-changed',refreshOverview);window.addEventListener('myfinance:cloud-loaded',refreshOverview);
  const panel=page.querySelector('.mf-ai-panel');if(!panel)return;panel.classList.add('ai-chat-panel');
  const intro=panel.querySelector('.mf-ai-intro');if(intro)intro.remove();
  const notice=panel.querySelector('.mf-ai-notice');if(notice)notice.textContent='AI answers use available records from your My Finance workspace. They may be incomplete or estimated. Review important decisions. No bank access, money transfers or real-world payments are available.';
  const heading=document.createElement('div');heading.className='ai-chat-heading';heading.innerHTML='<div><b>Conversation</b><br><small>Private to your signed-in workspace</small></div><span class="ai-online">● AI interface ready</span>';panel.prepend(heading);
  const composer=document.createElement('div');composer.className='ai-composer-wrap';const examples=panel.querySelector('.mf-ai-examples');const oldForm=form;
  oldForm.parentNode.insertBefore(composer,oldForm);composer.appendChild(oldForm);if(examples)composer.appendChild(examples);
  const tools=document.createElement('div');tools.className='ai-composer-tools';tools.innerHTML='<span class="ai-tool-chip">✦ Smart financial assistant</span><span class="ai-tool-chip">TZS workspace</span>';composer.prepend(tools);
  const privacy=document.createElement('p');privacy.className='ai-privacy-note';privacy.textContent='My Finance AI can prepare guidance. Saving or changing financial records will require your confirmation in a later action workflow.';composer.appendChild(privacy);
  question.placeholder='Message My Finance AI…';question.setAttribute('aria-label','Message My Finance AI');question.rows=1;
  question.addEventListener('input',()=>{question.style.height='auto';question.style.height=Math.min(question.scrollHeight,145)+'px';});
  const renderHistory=(filter='')=>{const list=document.getElementById('aiHistoryList');if(!list)return;const matches=conversations.filter(c=>c.title.toLowerCase().includes(filter.toLowerCase()));list.innerHTML=matches.length?matches.map(c=>'<button type="button" class="ai-history-item '+(c.id===activeId?'active':'')+'" data-chat-id="'+safe(c.id)+'"><b>'+safe(c.title)+'</b><small>'+new Date(c.updatedAt).toLocaleString()+'</small></button>').join(''):'<div class="ai-history-empty">No saved conversations yet.</div>';};
  const aiApiUrl=()=>window.myFinanceDataApiUrl;
  const aiHeaders=async(prefer)=>({Authorization:'Bearer '+await window.myFinanceGetToken(),'Content-Type':'application/json',...(prefer?{Prefer:prefer}:{})});
  window.myFinanceSyncAiConversation=async entry=>{
   const uid=currentUserId(),base=aiApiUrl();if(!uid||!base||!window.myFinanceGetToken)return;
   const metaKey='mf-ai-history-meta:'+uid;let meta=[];try{meta=JSON.parse(localStorage.getItem(metaKey)||'[]')}catch(_){}
   const m=meta.find(x=>x.id===entry.id)||{};
   const payload={client_id:entry.id,title:m.title||entry.title,messages:entry.items,is_pinned:!!m.pinned,is_archived:!!m.archived,is_hidden:!!m.deleted,updated_at:entry.updatedAt,version:Number(entry.version||1)};
   const response=await fetch(base+'/ai_conversations?on_conflict=client_id',{method:'POST',headers:await aiHeaders('resolution=merge-duplicates,return=minimal'),body:JSON.stringify(payload),cache:'no-store'});
   if(!response.ok)throw new Error('Conversation cloud sync failed ('+response.status+').');
  };
  window.myFinanceUpdateAiConversationMeta=async(id,meta)=>{
   const base=aiApiUrl();if(!base||!window.myFinanceGetToken)return;
   const payload={is_pinned:!!meta.pinned,is_archived:!!meta.archived,is_hidden:!!meta.deleted,updated_at:new Date().toISOString()};
   if(meta.title)payload.title=meta.title;
   const response=await fetch(base+'/ai_conversations?client_id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:await aiHeaders('return=minimal'),body:JSON.stringify(payload),cache:'no-store'});
   if(!response.ok)throw new Error('Conversation settings could not sync ('+response.status+').');
  };
  let cloudHistoryBusy=false;
  const syncCloudHistory=async()=>{
   const uid=currentUserId(),base=aiApiUrl();if(!uid||!base||!window.myFinanceGetToken||cloudHistoryBusy)return;
   cloudHistoryBusy=true;
   try{
    const response=await fetch(base+'/ai_conversations?select=client_id,title,messages,is_pinned,is_archived,is_hidden,updated_at,version&order=updated_at.desc&limit=50',{headers:await aiHeaders(),cache:'no-store'});
    if(!response.ok)throw new Error('Could not load cloud chat history ('+response.status+').');
    const rows=await response.json(),map=new Map(conversations.map(c=>[c.id,c]));
    const metaKey='mf-ai-history-meta:'+uid;let localMeta=[];try{localMeta=JSON.parse(localStorage.getItem(metaKey)||'[]')}catch(_){}
    const metaMap=new Map(localMeta.map(m=>[m.id,m]));
    for(const row of rows){
     const local=map.get(row.client_id),cloud={id:row.client_id,title:row.title,updatedAt:row.updated_at,items:Array.isArray(row.messages)?row.messages:[],version:Number(row.version||1)};
     if(!local||Date.parse(row.updated_at)>=Date.parse(local.updatedAt||0)){map.set(row.client_id,cloud);metaMap.set(row.client_id,{id:row.client_id,title:row.title,pinned:!!row.is_pinned,archived:!!row.is_archived,deleted:!!row.is_hidden});}
     else window.myFinanceSyncAiConversation(local).catch(()=>{});
    }
    conversations=[...map.values()].sort((a,b)=>Date.parse(b.updatedAt||0)-Date.parse(a.updatedAt||0)).slice(0,50);
    localStorage.setItem('mf-ai-history:'+uid,JSON.stringify(conversations));localStorage.setItem(metaKey,JSON.stringify([...metaMap.values()]));renderHistory();window.dispatchEvent(new Event('myfinance:ai-history-synced'));
   }catch(error){console.warn('My Finance AI cloud history:',error);}
   finally{cloudHistoryBusy=false;}
  };

  loadHistoryForUser();renderHistory();syncCloudHistory();document.getElementById('aiHistorySearch').addEventListener('input',e=>renderHistory(e.target.value));
  const authObserver=new MutationObserver(()=>{if(loadHistoryForUser()){const current=conversations.find(x=>x.id===activeId);if(!activeId&&current)activeId=current.id;renderHistory();}});
  authObserver.observe(document.body,{attributes:true,attributeFilter:['class']});
  window.addEventListener('myfinance:cloud-loaded',()=>{loadHistoryForUser();renderHistory();syncCloudHistory();});
  document.getElementById('aiHistoryList').addEventListener('click',e=>{const b=e.target.closest('[data-chat-id]');if(!b)return;const c=conversations.find(x=>x.id===b.dataset.chatId);if(!c)return;activeId=c.id;messages.innerHTML=(c.items||[]).map(x=>'<div class="mf-ai-message '+(x.role==='user'?'user':'assistant')+'"><p>'+safe(x.text)+'</p></div>').join('');close();renderHistory();messages.scrollTop=messages.scrollHeight;});
  const startNew=()=>{persist();activeId=id();messages.innerHTML='<div class="mf-ai-message assistant"><b>Karibu tena! ✨</b><p>Nipo hapa kukusaidia kuelewa mwenendo wa fedha zako, kupanga bajeti na kufuatilia malengo yako. Ungependa tuanze na nini?</p></div>';question.value='';question.style.height='auto';renderHistory();close();question.focus();};
  document.getElementById('aiNewChat').addEventListener('click',startNew);top.querySelector('#aiNewChatTop').addEventListener('click',startNew);
  if(loadHistoryForUser()&&!activeId)activeId=id();
  const observer=new MutationObserver(()=>{clearTimeout(saveTimer);saveTimer=setTimeout(persist,500);});
  observer.observe(messages,{childList:true,subtree:true,characterData:true});
  form.addEventListener('submit',()=>{if(!activeId)activeId=id();setTimeout(persist,900);});
  const fileButton=document.createElement('button');fileButton.type='button';fileButton.className='ai-tool-chip';fileButton.textContent='＋ Attach file';fileButton.title='Attachment processing will be connected in a later phase';
  const picker=document.createElement('input');picker.type='file';picker.multiple=true;picker.accept='image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv';picker.hidden=true;
  const preview=document.createElement('div');preview.className='ai-attachment-preview';fileButton.addEventListener('click',()=>picker.click());picker.addEventListener('change',()=>{selectedFiles=[...picker.files];preview.innerHTML=selectedFiles.map((f,i)=>'<span class="ai-attachment-pill">📎 '+safe(f.name)+' <button type="button" data-file-remove="'+i+'" aria-label="Remove '+safe(f.name)+'">×</button></span>').join('');});
  preview.addEventListener('click',e=>{const b=e.target.closest('[data-file-remove]');if(!b)return;selectedFiles.splice(Number(b.dataset.fileRemove),1);const dt=new DataTransfer();selectedFiles.forEach(f=>dt.items.add(f));picker.files=dt.files;picker.dispatchEvent(new Event('change'));});
  tools.appendChild(fileButton);tools.appendChild(picker);composer.insertBefore(preview,oldForm);
  const attachmentNote=document.createElement('div');attachmentNote.className='ai-privacy-note';attachmentNote.textContent='File selection preview only — document analysis and sending attachments are not active yet.';attachmentNote.hidden=true;composer.insertBefore(attachmentNote,oldForm);
  picker.addEventListener('change',()=>{attachmentNote.hidden=!selectedFiles.length;});
  window.addEventListener('beforeunload',persist);
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
