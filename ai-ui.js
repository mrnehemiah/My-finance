/* My Finance AI — Phase 3 conversation engine (browser-local, user-scoped). */
(()=> {
 const boot=()=>{
  const page=document.getElementById('aiassistant'),messages=document.getElementById('mfAiMessages'),form=document.getElementById('mfAiForm'),question=document.getElementById('mfAiQuestion');
  if(!page||!messages||!form||page.dataset.phase3Ready)return;
  page.dataset.phase3Ready='1';
  let conversations=[],saved=[],activeId=null,historyOwner=null,saveTimer=0,showArchived=false;
  const userId=()=>window.myFinanceCurrentUser?.id||null;
  const key=(kind,uid=userId())=>uid?'mf-ai-'+kind+':'+uid:null;
  const read=(k)=>{try{return JSON.parse(localStorage.getItem(k)||'[]')}catch{return []}};
  const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}};
  const id=()=> 'ai-'+Date.now()+'-'+Math.random().toString(36).slice(2,8);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const snapshot=()=>[...messages.querySelectorAll('.mf-ai-message')].map(el=>{const copy=el.cloneNode(true);copy.querySelectorAll('.mf-ai-controls,.mf-ai-typing-indicator').forEach(n=>n.remove());return {role:el.classList.contains('user')?'user':'assistant',text:copy.innerText.trim()}}).filter(x=>x.text);
  const active=()=>conversations.find(c=>c.id===activeId);
  const renderHistory=(filter='')=>{
   const list=document.getElementById('aiHistoryList');if(!list)return;
   const f=filter.toLowerCase();
   const rows=conversations.filter(c=>!!c.archived===showArchived&&(c.title+' '+(c.items||[]).map(x=>x.text).join(' ')).toLowerCase().includes(f)).sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||String(b.updatedAt).localeCompare(String(a.updatedAt)));
   list.innerHTML=rows.length?rows.map(c=>'<div class="mf-ai-history-row"><button type="button" class="ai-history-item '+(c.id===activeId?'active':'')+'" data-chat-id="'+esc(c.id)+'"><b>'+(c.pinned?'📌 ':'')+esc(c.title)+'</b><small>'+new Date(c.updatedAt).toLocaleString()+'</small></button><div class="mf-ai-row-actions"><button type="button" data-chat-action="rename" data-id="'+esc(c.id)+'" aria-label="Rename">✎</button><button type="button" data-chat-action="pin" data-id="'+esc(c.id)+'" aria-label="Pin">'+(c.pinned?'Unpin':'Pin')+'</button><button type="button" data-chat-action="archive" data-id="'+esc(c.id)+'" aria-label="Archive">'+(c.archived?'Restore':'Archive')+'</button><button type="button" data-chat-action="delete" data-id="'+esc(c.id)+'" aria-label="Delete">×</button></div></div>').join(''):'<div class="ai-history-empty">'+(showArchived?'No archived conversations.':'No conversations found.')+'</div>';
  };
  const persist=()=>{
   const uid=userId();if(!uid||uid!==historyOwner||!activeId)return;
   const items=snapshot();if(!items.length)return;
   const old=active()||{};const first=items.find(x=>x.role==='user')?.text||old.title||'New conversation';
   const entry={...old,id:activeId,title:old.customTitle?old.title:first.slice(0,64),updatedAt:new Date().toISOString(),items};
   conversations=[entry,...conversations.filter(c=>c.id!==activeId)].slice(0,100);
   write(key('history'),conversations);renderHistory(document.getElementById('aiHistorySearch')?.value||'');
  };
  const load=()=>{
   const uid=userId();if(!uid)return false;if(historyOwner===uid)return true;
   historyOwner=uid;conversations=read(key('history'));saved=read(key('saved'));activeId=null;renderHistory();renderSaved();return true;
  };
  const drawer=document.createElement('div');
  drawer.innerHTML='<div class="ai-history-scrim" data-ai-close></div><aside class="ai-history-drawer" role="dialog" aria-modal="true" aria-label="Chat history"><div class="ai-drawer-head"><h3>Conversations</h3><button class="ai-icon-btn" type="button" data-ai-close aria-label="Close">×</button></div><button class="ai-new-chat" type="button" id="aiNewChat">＋ New chat</button><input class="ai-history-search" id="aiHistorySearch" type="search" placeholder="Search chats and messages…" aria-label="Search conversations"><div class="mf-ai-drawer-tabs"><button type="button" id="aiActiveTab" class="active">Chats</button><button type="button" id="aiArchivedTab">Archived</button><button type="button" id="aiSavedTab">Saved</button></div><div class="ai-history-list" id="aiHistoryList"></div><div class="mf-ai-saved-list" id="aiSavedList" hidden></div><p class="ai-privacy-note">Stored in this browser under your signed-in account. Not synced across devices.</p></aside>';
  document.body.appendChild(drawer);
  const close=()=>document.body.classList.remove('ai-history-open');
  const open=()=>{document.body.classList.add('ai-history-open');document.getElementById('aiHistorySearch').focus()};
  drawer.querySelectorAll('[data-ai-close]').forEach(x=>x.addEventListener('click',close));
  const top=page.querySelector('.ai-topbar');
  if(top){const openBtn=top.querySelector('#aiHistoryOpen');if(openBtn)openBtn.addEventListener('click',open)}
  const safeAsk=q=>{question.value=q;form.requestSubmit()};
  const renderSaved=()=>{
   const box=document.getElementById('aiSavedList');if(!box)return;
   box.innerHTML=saved.length?saved.map((s,i)=>'<article class="mf-ai-saved-item"><p>'+esc(s.text)+'</p><small>'+new Date(s.savedAt).toLocaleString()+'</small><div><button type="button" data-saved-action="copy" data-index="'+i+'">Copy</button><button type="button" data-saved-action="ask" data-index="'+i+'">Ask again</button><button type="button" data-saved-action="delete" data-index="'+i+'">Delete</button></div></article>').join(''):'<div class="ai-history-empty">No saved responses yet.</div>';
  };
  const showTab=tab=>{
   showArchived=tab==='archived';
   document.getElementById('aiHistoryList').hidden=tab==='saved';
   document.getElementById('aiSavedList').hidden=tab!=='saved';
   document.getElementById('aiHistorySearch').hidden=tab==='saved';
   ['active','archived','saved'].forEach(t=>document.getElementById('ai'+(t==='active'?'Active':t==='archived'?'Archived':'Saved')+'Tab').classList.toggle('active',t===tab));
   renderHistory();renderSaved();
  };
  document.getElementById('aiActiveTab').addEventListener('click',()=>showTab('active'));
  document.getElementById('aiArchivedTab').addEventListener('click',()=>showTab('archived'));
  document.getElementById('aiSavedTab').addEventListener('click',()=>showTab('saved'));
  document.getElementById('aiHistorySearch').addEventListener('input',e=>renderHistory(e.target.value));
  document.getElementById('aiHistoryList').addEventListener('click',e=>{
   const action=e.target.closest('[data-chat-action]');
   if(action){const c=conversations.find(x=>x.id===action.dataset.id);if(!c)return;
    if(action.dataset.chatAction==='rename'){const name=prompt('Conversation name:',c.title);if(name?.trim()){c.title=name.trim().slice(0,80);c.customTitle=true;write(key('history'),conversations);renderHistory()}}
    if(action.dataset.chatAction==='pin'){c.pinned=!c.pinned;write(key('history'),conversations);renderHistory()}
    if(action.dataset.chatAction==='archive'){c.archived=!c.archived;write(key('history'),conversations);renderHistory()}
    if(action.dataset.chatAction==='delete'&&confirm('Delete this conversation permanently?')){conversations=conversations.filter(x=>x.id!==c.id);write(key('history'),conversations);if(activeId===c.id){activeId=null;messages.innerHTML=''}renderHistory()}
    return;
   }
   const b=e.target.closest('[data-chat-id]');if(!b)return;const c=conversations.find(x=>x.id===b.dataset.chatId);if(!c)return;
   persist();activeId=c.id;messages.innerHTML=(c.items||[]).map(x=>'<div class="mf-ai-message '+(x.role==='user'?'user':'assistant')+'"><p>'+esc(x.text)+'</p></div>').join('');close();renderHistory();messages.scrollTop=messages.scrollHeight;addResponseControls();
  });
  document.getElementById('aiSavedList').addEventListener('click',e=>{
   const b=e.target.closest('[data-saved-action]');if(!b)return;const item=saved[Number(b.dataset.index)];if(!item)return;
   if(b.dataset.savedAction==='copy')navigator.clipboard?.writeText(item.text);
   if(b.dataset.savedAction==='ask'){close();safeAsk(item.text)}
   if(b.dataset.savedAction==='delete'){saved.splice(Number(b.dataset.index),1);write(key('saved'),saved);renderSaved()}
  });
  const startNew=()=>{persist();activeId=id();messages.innerHTML='<div class="mf-ai-message assistant"><b>Karibu! ✨</b><p>Ungependa kuchambua nini kuhusu fedha zako leo?</p></div>';question.value='';close();showTab('active');renderHistory();question.focus()};
  document.getElementById('aiNewChat').addEventListener('click',startNew);
  const observer=new MutationObserver(()=>{clearTimeout(saveTimer);saveTimer=setTimeout(()=>{persist();addResponseControls()},450)});
  observer.observe(messages,{childList:true,subtree:true,characterData:true});
  const addResponseControls=()=>{
   messages.querySelectorAll('.mf-ai-message.assistant').forEach(node=>{
    if(node.querySelector('.mf-ai-controls')||node.classList.contains('mf-ai-typing'))return;
    const text=node.querySelector('p')?.innerText?.trim();if(!text)return;
    const bar=document.createElement('div');bar.className='mf-ai-controls';
    const add=(label,action)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.responseAction=action;bar.appendChild(b)};
    add('Copy','copy');add('Save','save');add('Read aloud','speak');add('Feedback','feedback');node.appendChild(bar);
   });
  };
  messages.addEventListener('click',e=>{
   const b=e.target.closest('[data-response-action]');if(!b)return;
   const node=b.closest('.mf-ai-message'),text=node?.querySelector('p')?.innerText?.trim()||'';if(!text)return;
   if(b.dataset.responseAction==='copy'){navigator.clipboard?.writeText(text).then(()=>{b.textContent='Copied'}).catch(()=>{b.textContent='Select text to copy'})}
   if(b.dataset.responseAction==='save'){if(!saved.some(x=>x.text===text)){saved.unshift({id:id(),text,savedAt:new Date().toISOString()});saved=saved.slice(0,100);write(key('saved'),saved)}b.textContent='Saved';renderSaved()}
   if(b.dataset.responseAction==='speak'){if(!('speechSynthesis'in window)){b.textContent='Unavailable';return}speechSynthesis.cancel();speechSynthesis.speak(new SpeechSynthesisUtterance(text))}
   if(b.dataset.responseAction==='feedback'){const v=prompt('Feedback: helpful / incorrect / other');if(v?.trim())b.textContent='Thanks'}
  });
  const exportChat=()=>{
   persist();const c=active();if(!c){alert('No conversation to export.');return}
   const content='# '+c.title+'\n\n'+(c.items||[]).map(x=>'**'+(x.role==='user'?'You':'My Finance AI')+'**\n\n'+x.text).join('\n\n---\n\n');
   const blob=new Blob([content],{type:'text/markdown;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=(c.title||'my-finance-ai-chat').replace(/[^a-z0-9-_]+/gi,'-')+'.md';a.click();URL.revokeObjectURL(url);
  };
  if(top){const actions=top.querySelector('.ai-top-actions');if(actions&&!actions.querySelector('#aiExportChat')){const b=document.createElement('button');b.type='button';b.id='aiExportChat';b.className='ai-icon-btn';b.textContent='⇩';b.title='Export conversation';b.setAttribute('aria-label','Export conversation');b.addEventListener('click',exportChat);actions.appendChild(b)}}
  const currentUserObserver=new MutationObserver(()=>{if(load()){activeId=null;messages.innerHTML='';renderHistory()}});
  currentUserObserver.observe(document.body,{attributes:true,attributeFilter:['class']});
  window.addEventListener('myfinance:cloud-loaded',()=>{load();renderHistory();refreshOverview()});
  const refreshOverview=()=>{[['aiOverviewBalance','balance'],['aiOverviewIncome','income'],['aiOverviewExpenses','expenses']].forEach(([a,b])=>{const n=document.getElementById(a),v=document.getElementById(b);if(n)n.textContent=v?.textContent?.trim()||'—'})};
  if(load()){activeId=id();addResponseControls()}
  const existingSend= document.getElementById('mfAiSend');
  form.addEventListener('submit',()=>{if(!activeId)activeId=id();if(existingSend)existingSend.setAttribute('aria-busy','true');setTimeout(()=>{if(existingSend)existingSend.removeAttribute('aria-busy');persist();addResponseControls()},1200)});
  window.addEventListener('beforeunload',persist);
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
