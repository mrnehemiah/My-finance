/* My Finance AI Phase 3 — local conversation controls and saved responses. */
(()=> {
 const boot=()=>{
  const page=document.getElementById('aiassistant'),messages=document.getElementById('mfAiMessages'),form=document.getElementById('mfAiForm'),question=document.getElementById('mfAiQuestion');
  if(!page||!messages||!form||page.dataset.phase3Ready)return;
  page.dataset.phase3Ready='1';
  const uid=()=>window.myFinanceCurrentUser?.id||null;
  const storage=(name)=>uid()?'mf-ai-'+name+':'+uid():null;
  const read=(name)=>{try{return JSON.parse(localStorage.getItem(storage(name))||'[]')}catch{return []}};
  const write=(name,value)=>{const k=storage(name);if(k)try{localStorage.setItem(k,JSON.stringify(value))}catch{}};
  const makeId=()=> 'saved-'+Date.now()+'-'+Math.random().toString(36).slice(2,7);
  const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let owner=uid(),saved=read('responses'),meta=read('history-meta'),showArchived=false;
  const metaFor=id=>meta.find(x=>x.id===id)||{id};
  const saveMeta=()=>{write('history-meta',meta);meta.forEach(m=>{if(m.id)window.myFinanceUpdateAiConversationMeta?.(m.id,m).catch(()=>{});});};
  const chatItems=()=>[...messages.querySelectorAll('.mf-ai-message')];
  const getChatTitle=()=>chatItems().find(x=>x.classList.contains('user'))?.innerText?.trim().slice(0,64)||'Conversation';
  const drawer=document.querySelector('.ai-history-drawer');
  const list=document.getElementById('aiHistoryList');
  const search=document.getElementById('aiHistorySearch');
  const addSavedPanel=()=>{
   if(!drawer||document.getElementById('mfAiSavedResponses'))return;
   const tab=document.createElement('button');tab.type='button';tab.className='ai-tool-chip';tab.id='mfAiSavedToggle';tab.textContent='Saved responses';
   const head=drawer.querySelector('.ai-drawer-head');if(head)head.appendChild(tab);
   const panel=document.createElement('section');panel.id='mfAiSavedResponses';panel.className='mf-ai-saved-panel';panel.hidden=true;
   panel.innerHTML='<div class="mf-ai-saved-head"><b>Saved responses</b><button type="button" id="mfAiSavedClose" class="ai-icon-btn" aria-label="Close saved responses">×</button></div><div id="mfAiSavedList"></div>';
   drawer.appendChild(panel);
   tab.addEventListener('click',()=>{panel.hidden=false;if(list)list.hidden=true;if(search)search.hidden=true;renderSaved()});
   document.getElementById('mfAiSavedClose').addEventListener('click',()=>{panel.hidden=true;if(list)list.hidden=false;if(search)search.hidden=false});
  };
  const renderSaved=()=>{
   const box=document.getElementById('mfAiSavedList');if(!box)return;
   box.innerHTML=saved.length?saved.map((x,i)=>'<article class="mf-ai-saved-item"><p>'+safe(x.text)+'</p><small>'+new Date(x.savedAt).toLocaleString()+'</small><div><button type="button" data-saved="copy" data-index="'+i+'">Copy</button><button type="button" data-saved="ask" data-index="'+i+'">Ask again</button><button type="button" data-saved="remove" data-index="'+i+'">Delete</button></div></article>').join(''):'<p class="ai-history-empty">No saved responses yet.</p>';
  };
  addSavedPanel();
  document.getElementById('mfAiSavedList')?.addEventListener('click',e=>{
   const b=e.target.closest('[data-saved]');if(!b)return;const item=saved[Number(b.dataset.index)];if(!item)return;
   if(b.dataset.saved==='copy')navigator.clipboard?.writeText(item.text);
   if(b.dataset.saved==='ask'){question.value=item.text;form.requestSubmit()}
   if(b.dataset.saved==='remove'){saved.splice(Number(b.dataset.index),1);write('responses',saved);renderSaved()}
  });
  const decorateHistory=()=>{
   if(!list)return;
   [...list.querySelectorAll('.ai-history-item')].forEach(button=>{
    const id=button.dataset.chatId;if(!id||button.parentElement.classList.contains('mf-ai-history-row'))return;
    const m=metaFor(id);if(m.deleted||(!showArchived&&m.archived)||(showArchived&&!m.archived)){button.remove();return}
    const row=document.createElement('div');row.className='mf-ai-history-row';button.parentNode.insertBefore(row,button);row.appendChild(button);
    if(m.title)button.querySelector('b').textContent=(m.pinned?'📌 ':'')+m.title;
    else if(m.pinned)button.querySelector('b').textContent='📌 '+button.querySelector('b').textContent.replace(/^📌 /,'');
    const actions=document.createElement('div');actions.className='mf-ai-row-actions';
    [['rename','Rename'],['pin',m.pinned?'Unpin':'Pin'],['archive',m.archived?'Restore':'Archive'],['delete','Hide']].forEach(([action,label])=>{const b=document.createElement('button');b.type='button';b.dataset.phase3Action=action;b.dataset.id=id;b.textContent=label;b.setAttribute('aria-label',label+' conversation');actions.appendChild(b)});
    row.appendChild(actions);
   });
  };
  if(list){
   const mo=new MutationObserver(()=>decorateHistory());mo.observe(list,{childList:true,subtree:true});
   decorateHistory();
   list.addEventListener('click',e=>{
    const b=e.target.closest('[data-phase3-action]');if(!b)return;
    e.preventDefault();e.stopImmediatePropagation();
    const id=b.dataset.id;let m=metaFor(id);if(!meta.includes(m))meta.push(m);
    if(b.dataset.phase3Action==='rename'){const title=prompt('Conversation name:',m.title||'');if(title?.trim())m.title=title.trim().slice(0,80)}
    if(b.dataset.phase3Action==='pin')m.pinned=!m.pinned;
    if(b.dataset.phase3Action==='archive')m.archived=!m.archived;
    if(b.dataset.phase3Action==='delete'){if(!confirm('Hide this conversation from your history?'))return;m.deleted=true}
    saveMeta();list.innerHTML='';document.getElementById('aiHistorySearch')?.dispatchEvent(new Event('input'));
   },true);
  }
  const archivedToggle=document.createElement('button');archivedToggle.type='button';archivedToggle.className='ai-tool-chip';archivedToggle.textContent='Archived';
  archivedToggle.addEventListener('click',()=>{showArchived=!showArchived;archivedToggle.textContent=showArchived?'Show active chats':'Archived';if(search)search.dispatchEvent(new Event('input'));decorateHistory()});
  drawer?.querySelector('.ai-drawer-head')?.appendChild(archivedToggle);
  const decorateResponses=()=>{
   chatItems().forEach((node,index)=>{
    if(node.querySelector('.mf-ai-controls')||node.classList.contains('mf-ai-typing'))return;
    const text=node.querySelector('p')?.innerText?.trim();if(!text)return;
    const bar=document.createElement('div');bar.className='mf-ai-controls';
    const add=(label,action)=>{const b=document.createElement('button');b.type='button';b.dataset.responseAction=action;b.textContent=label;bar.appendChild(b)};
    if(node.classList.contains('assistant')){add('Copy','copy');add('Save','save');add('Read aloud','speak');add('Continue','continue');add('Regenerate','regenerate')}
    else add('Edit & resend','edit');
    node.appendChild(bar);
   });
  };
  const observer=new MutationObserver(()=>{decorateResponses();});
  observer.observe(messages,{childList:true,subtree:true,characterData:true});
  messages.addEventListener('click',e=>{
   const b=e.target.closest('[data-response-action]');if(!b)return;
   const node=b.closest('.mf-ai-message'),text=node?.querySelector('p')?.innerText?.trim()||'',items=chatItems(),index=items.indexOf(node);
   if(b.dataset.responseAction==='copy'){navigator.clipboard?.writeText(text).then(()=>b.textContent='Copied').catch(()=>b.textContent='Copy unavailable')}
   if(b.dataset.responseAction==='save'){if(!saved.some(x=>x.text===text)){saved.unshift({id:makeId(),text,savedAt:new Date().toISOString()});saved=saved.slice(0,100);write('responses',saved)}b.textContent='Saved';renderSaved()}
   if(b.dataset.responseAction==='speak'){if(!('speechSynthesis'in window)){b.textContent='Unavailable';return}speechSynthesis.cancel();speechSynthesis.speak(new SpeechSynthesisUtterance(text))}
   if(b.dataset.responseAction==='continue'){question.value='Endelea na ufafanuzi na hatua zinazofuata kuhusu jibu lako la awali.';form.requestSubmit()}
   if(b.dataset.responseAction==='regenerate'){const prior=items.slice(0,index).reverse().find(x=>x.classList.contains('user'))?.querySelector('p')?.innerText;if(prior){question.value=prior;form.requestSubmit()}}
   if(b.dataset.responseAction==='edit'){const revised=prompt('Hariri swali lako:',text);if(revised?.trim()){question.value=revised.trim();form.requestSubmit()}}
  });
  const topActions=document.querySelector('.ai-top-actions');
  if(topActions&&!document.getElementById('mfAiExport')){const b=document.createElement('button');b.type='button';b.id='mfAiExport';b.className='ai-icon-btn';b.textContent='⇩';b.title='Export conversation';b.setAttribute('aria-label','Export conversation');topActions.appendChild(b);
   b.addEventListener('click',()=>{const rows=chatItems().map(x=>(x.classList.contains('user')?'You':'My Finance AI')+'\n'+(x.querySelector('p')?.innerText||''));if(!rows.length){alert('No conversation to export.');return}const blob=new Blob([getChatTitle()+'\n\n'+rows.join('\n\n---\n\n')],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='my-finance-ai-conversation.txt';a.click();URL.revokeObjectURL(url)});
  }
  question.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();form.requestSubmit()}});
  window.addEventListener('myfinance:cloud-loaded',()=>{saved=read('responses');meta=read('history-meta');renderSaved();decorateHistory()});
  window.addEventListener('myfinance:ai-history-synced',()=>{meta=read('history-meta');decorateHistory()});
  const accountObserver=new MutationObserver(()=>{const next=uid();if(next!==owner){owner=next;saved=read('responses');meta=read('history-meta');showArchived=false;if(list)list.innerHTML='';renderSaved();}});accountObserver.observe(document.body,{attributes:true,attributeFilter:['class']});
  window.addEventListener('beforeunload',()=>{write('responses',saved);write('history-meta',meta)});
  decorateResponses();decorateHistory();renderSaved();
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
