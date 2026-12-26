/* My Finance AI user preferences. Stored locally per signed-in account; financial records remain in the workspace. */
(()=>{'use strict';
 const boot=()=>{
  const page=document.getElementById('aiassistant'),intro=page?.querySelector('.mf-ai-intro');if(!page||!intro||page.dataset.aiSettingsReady)return;page.dataset.aiSettingsReady='1';
  const uid=()=>window.myFinanceCurrentUser?.id||localStorage.getItem('myFinanceActiveUser')||'local';
  const key=()=> 'mf-ai-preferences:'+uid();
  const defaults={responseLanguage:'auto',responseStyle:'coach',responseLength:'standard',creativity:0.2,usePersonalization:true,allowDocumentAnalysis:true};
  const read=()=>{try{return {...defaults,...JSON.parse(localStorage.getItem(key())||'{}')}}catch(_){return {...defaults}}};
  let prefs=read();
  window.myFinanceGetAiPreferences=()=>({...prefs});
  const button=document.createElement('button');button.type='button';button.className='mf-ai-settings-open';button.textContent='⚙ AI Settings';button.setAttribute('aria-label','Fungua mipangilio ya My Finance AI');intro.appendChild(button);
  const modal=document.createElement('div');modal.className='mf-ai-settings-modal';modal.hidden=true;modal.innerHTML=`
   <div class="mf-ai-settings-scrim" data-settings-close></div><section class="mf-ai-settings-dialog" role="dialog" aria-modal="true" aria-labelledby="mfAiSettingsTitle">
    <header><div><small>PERSONALIZATION</small><h3 id="mfAiSettingsTitle">AI Settings</h3><p>Chagua jinsi My Finance AI inavyokujibu.</p></div><button type="button" data-settings-close aria-label="Funga">×</button></header>
    <div class="mf-ai-settings-content">
     <label>Lugha ya majibu<select id="mfAiPrefLanguage"><option value="auto">Fuata lugha ya swali</option><option value="sw">Kiswahili</option><option value="en">English</option></select></label>
     <label>Mtindo wa majibu<select id="mfAiPrefStyle"><option value="coach">Financial Coach</option><option value="balanced">Balanced</option><option value="professional">Professional</option><option value="concise">Direct & concise</option></select></label>
     <label>Urefu wa majibu<select id="mfAiPrefLength"><option value="short">Mfupi</option><option value="standard">Wastani</option><option value="detailed">Wa kina</option></select></label>
     <label>Ubunifu wa majibu <output id="mfAiPrefCreativityValue">20%</output><input id="mfAiPrefCreativity" type="range" min="0" max="0.6" step="0.2"></label>
     <label class="mf-ai-setting-toggle"><input id="mfAiPrefPersonalization" type="checkbox"><span><b>Hifadhi mapendeleo ya majibu</b><small>Huhifadhi lugha na mtindo kwenye kifaa hiki; si rekodi za fedha.</small></span></label>
     <label class="mf-ai-setting-toggle"><input id="mfAiPrefDocuments" type="checkbox"><span><b>Ruhusu uchambuzi wa nyaraka</b><small>PDF, Word, Excel, CSV na picha ulizochagua mwenyewe.</small></span></label>
     <div class="mf-ai-settings-info"><b>Data access & approvals</b><p>AI inaweza kusoma muhtasari wa My Finance na kuandaa rasimu. Kila mabadiliko ya rekodi lazima yaonyeshwe na uidhinishe kupitia Action Approval Center. Hakuna muunganisho wa benki au malipo halisi.</p></div>
     <div class="mf-ai-settings-info"><b>Model & transparency</b><p>AI hutumia modeli kuu na modeli mbadala zilizosanidiwa kwenye seva. Takwimu za matumizi na gharama za kila mtumiaji hazijathibitishwa kwenye dashboard hii.</p></div>
     <div class="mf-ai-settings-actions"><button type="button" id="mfAiPrefReset">Rudisha chaguo-msingi</button><button type="button" id="mfAiPrefSave">Hifadhi mipangilio</button></div>
     <p id="mfAiPrefStatus" role="status"></p>
    </div>
   </section>`;
  document.body.appendChild(modal);
  const el=id=>modal.querySelector('#'+id);
  const close=()=>{modal.hidden=true;document.body.classList.remove('mf-ai-settings-open');};
  const open=()=>{prefs=read();el('mfAiPrefLanguage').value=prefs.responseLanguage;el('mfAiPrefStyle').value=prefs.responseStyle;el('mfAiPrefLength').value=prefs.responseLength;el('mfAiPrefCreativity').value=prefs.creativity;el('mfAiPrefCreativityValue').textContent=Math.round(prefs.creativity*100)+'%';el('mfAiPrefPersonalization').checked=!!prefs.usePersonalization;el('mfAiPrefDocuments').checked=!!prefs.allowDocumentAnalysis;el('mfAiPrefStatus').textContent='';modal.hidden=false;document.body.classList.add('mf-ai-settings-open');el('mfAiPrefLanguage').focus();};
  button.addEventListener('click',open);modal.querySelectorAll('[data-settings-close]').forEach(x=>x.addEventListener('click',close));
  el('mfAiPrefCreativity').addEventListener('input',()=>el('mfAiPrefCreativityValue').textContent=Math.round(Number(el('mfAiPrefCreativity').value)*100)+'%');
  const save=()=>{prefs={responseLanguage:el('mfAiPrefLanguage').value,responseStyle:el('mfAiPrefStyle').value,responseLength:el('mfAiPrefLength').value,creativity:Number(el('mfAiPrefCreativity').value),usePersonalization:el('mfAiPrefPersonalization').checked,allowDocumentAnalysis:el('mfAiPrefDocuments').checked};if(prefs.usePersonalization)localStorage.setItem(key(),JSON.stringify(prefs));else localStorage.removeItem(key());window.myFinanceGetAiPreferences=()=>({...prefs});el('mfAiPrefStatus').textContent='Mipangilio imehifadhiwa kwenye kifaa hiki.';};
  el('mfAiPrefSave').addEventListener('click',save);
  el('mfAiPrefReset').addEventListener('click',()=>{prefs={...defaults};localStorage.removeItem(key());open();el('mfAiPrefStatus').textContent='Chaguo-msingi zimerejeshwa.';});
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();