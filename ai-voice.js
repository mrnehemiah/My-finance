/* My Finance AI voice controls. Speech recognition and synthesis run in the user's browser. */
(()=>{'use strict';
 const boot=()=>{
  const page=document.getElementById('aiassistant'),messages=document.getElementById('mfAiMessages'),question=document.getElementById('mfAiQuestion'),form=document.getElementById('mfAiForm'),tools=page?.querySelector('.ai-composer-tools');
  if(!page||!messages||!question||!form||!tools||page.dataset.aiVoiceReady)return;page.dataset.aiVoiceReady='1';
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  const mic=document.createElement('button');mic.type='button';mic.className='ai-tool-chip mf-ai-voice-button';mic.textContent='🎙 Ongea';mic.setAttribute('aria-label','Ingiza swali kwa sauti');
  const stop=document.createElement('button');stop.type='button';stop.className='ai-tool-chip mf-ai-voice-stop';stop.textContent='■ Simamisha sauti';stop.hidden=true;
  const note=document.createElement('span');note.className='mf-ai-voice-status';note.setAttribute('role','status');
  tools.append(mic,stop,note);
  let recognition=null,listening=false;
  const locale=()=>{const pref=window.myFinanceGetAiPreferences?.().responseLanguage;const lang=pref==='sw'?'sw':pref==='en'?'en':document.documentElement.lang||'sw';return lang.toLowerCase().startsWith('sw')?'sw-TZ':lang.toLowerCase().startsWith('en')?'en-US':lang;};
  mic.addEventListener('click',()=>{
   if(!Recognition){note.textContent='Kifaa hiki hakitumii utambuzi wa sauti kwenye browser hii.';return;}
   if(listening){recognition?.stop();return;}
   recognition=new Recognition();recognition.lang=locale();recognition.interimResults=true;recognition.continuous=false;let finalText='';const initialText=question.value.trim();
   recognition.onstart=()=>{listening=true;mic.textContent='■ Acha kusikiliza';note.textContent='Ninakusikiliza…';};
   recognition.onresult=e=>{let interim='';for(let i=e.resultIndex;i<e.results.length;i++){const t=e.results[i][0].transcript;if(e.results[i].isFinal)finalText+=t;else interim+=t;}question.value=[initialText,finalText,interim].filter(Boolean).join(' ');question.dispatchEvent(new Event('input',{bubbles:true}));};
   recognition.onerror=e=>{note.textContent='Sauti haikupatikana: '+e.error;};
   recognition.onend=()=>{listening=false;mic.textContent='🎙 Ongea';if(finalText.trim())note.textContent='Maneno yameingizwa. Yakague kisha utume.';};
   try{recognition.start();}catch(_){note.textContent='Jaribu tena kuwasha maikrofoni.';}
  });
  stop.addEventListener('click',()=>{window.speechSynthesis?.cancel?.();stop.hidden=true;});
  const addReadButtons=()=>{
   messages.querySelectorAll('.mf-ai-message.assistant').forEach(node=>{
    if(node.querySelector('.mf-ai-read-aloud'))return;
    const button=document.createElement('button');button.type='button';button.className='mf-ai-read-aloud';button.textContent='🔊 Soma jibu';
    button.addEventListener('click',()=>{
     const text=node.querySelector('p')?.textContent||node.textContent||'';if(!text.trim()||!('speechSynthesis'in window)){note.textContent='Usomaji wa sauti haupatikani kwenye browser hii.';return;}
     window.speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(text);utterance.lang=locale();utterance.rate=1;utterance.onstart=()=>{stop.hidden=false;note.textContent='Inasoma jibu…';};utterance.onend=()=>{stop.hidden=true;note.textContent='Usomaji umekamilika.';};utterance.onerror=()=>{stop.hidden=true;note.textContent='Usomaji wa sauti umeshindwa.';};speechSynthesis.speak(utterance);
    });node.appendChild(button);
   });
  };
  new MutationObserver(addReadButtons).observe(messages,{childList:true,subtree:true});addReadButtons();
  window.addEventListener('pagehide',()=>{recognition?.stop();window.speechSynthesis?.cancel?.();});
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();