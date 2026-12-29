/* My Finance Assistant voice controls — browser-local speech only. */
(()=>{'use strict';
 const boot=()=>{
  const root=document.getElementById('mfAiWorkspace');
  const form=document.getElementById('mfAiComposer');
  const input=document.getElementById('mfAiInput');
  const messages=document.getElementById('mfAiMessages');
  if(!root||!form||!input||!messages||root.dataset.voiceControlsReady)return;
  root.dataset.voiceControlsReady='1';
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  const tools=document.createElement('div');tools.className='mf-ai-voice-tools';
  const mic=document.createElement('button');mic.type='button';mic.className='mf-ai-voice-button';mic.textContent='🎙';mic.setAttribute('aria-label','Speak your question');mic.title='Speak your question';
  const stop=document.createElement('button');stop.type='button';stop.className='mf-ai-voice-stop';stop.textContent='■';stop.setAttribute('aria-label','Stop reading aloud');stop.title='Stop reading aloud';stop.hidden=true;
  const status=document.createElement('span');status.className='mf-ai-voice-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  tools.append(mic,stop,status);form.insertBefore(tools,form.querySelector('button[type="submit"]'));
  let recognition=null,listening=false;
  const locale=()=>{const chosen=document.getElementById('mfAiResponseLanguage')?.value;const app=document.documentElement.lang||'en';const lang=chosen==='sw'?'sw':chosen==='en'?'en':app;return String(lang).toLowerCase().startsWith('sw')?'sw-TZ':'en-US';};
  const finishListening=()=>{listening=false;mic.classList.remove('is-listening');mic.textContent='🎙';mic.setAttribute('aria-label','Speak your question');};
  mic.addEventListener('click',()=>{
   if(!Recognition){status.textContent='Speech recognition is not supported by this browser. You can still use read-aloud.';return;}
   if(listening){recognition?.stop();return;}
   recognition=new Recognition();recognition.lang=locale();recognition.interimResults=true;recognition.continuous=false;
   const original=input.value.trim();let finalText='';
   recognition.onstart=()=>{listening=true;mic.classList.add('is-listening');mic.textContent='■';mic.setAttribute('aria-label','Stop listening');status.textContent='Listening…';};
   recognition.onresult=event=>{let interim='';for(let i=event.resultIndex;i<event.results.length;i++){const value=event.results[i][0]?.transcript||'';if(event.results[i].isFinal)finalText+=value;else interim+=value;}input.value=[original,finalText,interim].filter(Boolean).join(' ').trim();input.dispatchEvent(new Event('input',{bubbles:true}));};
   recognition.onerror=event=>{status.textContent=event.error==='not-allowed'?'Microphone permission was denied. Enable it in your browser.':'Could not recognise speech. Please try again.';};
   recognition.onend=()=>{finishListening();if(finalText.trim())status.textContent='Voice input added. Review it, then press Send.';};
   try{recognition.start();}catch(_){finishListening();status.textContent='Could not start the microphone. Try again.';}
  });
  stop.addEventListener('click',()=>{window.speechSynthesis?.cancel?.();stop.hidden=true;status.textContent='Read-aloud stopped.';});
  const addReadButtons=()=>{
   messages.querySelectorAll('article.mf-ai-message.assistant').forEach(article=>{
    if(article.querySelector('.mf-ai-read-aloud'))return;
    const button=document.createElement('button');button.type='button';button.className='mf-ai-read-aloud';button.textContent='🔊 Read aloud';
    button.addEventListener('click',()=>{
     const content=article.querySelector('.mf-ai-message-content');const text=content?.innerText?.trim();
     if(!text)return;
     if(!('speechSynthesis'in window)||!('SpeechSynthesisUtterance'in window)){status.textContent='Read-aloud is not supported by this browser.';return;}
     window.speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(text);utterance.lang=locale();utterance.rate=1;
     utterance.onstart=()=>{stop.hidden=false;status.textContent='Reading answer aloud…';};
     utterance.onend=()=>{stop.hidden=true;status.textContent='Read-aloud finished.';};
     utterance.onerror=()=>{stop.hidden=true;status.textContent='Read-aloud could not be completed.';};
     window.speechSynthesis.speak(utterance);
    });article.appendChild(button);
   });
  };
  const observer=new MutationObserver(addReadButtons);observer.observe(messages,{childList:true,subtree:true});addReadButtons();
  window.addEventListener('pagehide',()=>{recognition?.stop();window.speechSynthesis?.cancel?.();});
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
