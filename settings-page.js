import { initWorkspace } from "./workspace-runtime.mjs";
const $=id=>document.getElementById(id);
const workspace=await initWorkspace({appId:"settingsApp",statusId:"syncStatus",mountId:"settingsApp",fallbackHref:"./index.html",fallbackLabel:"Return to Dashboard"});
if(workspace.authenticated){
 const api=workspace.api,state=()=>api.state;
 const applyTheme=mode=>{
  const dark=mode==="dark"||(mode==="adaptive"&&window.matchMedia?.("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme=dark?"dark":"light";
  document.documentElement.style.colorScheme=dark?"dark":"light";
 };
 const applyLanguage=language=>{
  const lang=language==="Kiswahili"?"sw":"en";
  document.documentElement.lang=lang;
  document.querySelectorAll("[data-en][data-sw]").forEach(el=>{
   const value=el.dataset[lang==="en"?"en":"sw"];
   const textNode=[...el.childNodes].find(n=>n.nodeType===3&&n.textContent.trim());
   if(textNode)textNode.textContent=value;else if(!el.children.length)el.textContent=value;
  });
 };
 function render(){
  $("currency").value=state().currency||"TZS";
  $("language").value=state().language||"English";
  $("themeMode").value=state().theme||"adaptive";
  applyTheme(state().theme||"adaptive");
  applyLanguage(state().language||"English");
 }
 $("themeMode").addEventListener("change",()=>applyTheme($("themeMode").value));
 $("language").addEventListener("change",()=>applyLanguage($("language").value));
 $("saveSettings").addEventListener("click",()=>{
  state().currency=$("currency").value;
  state().language=$("language").value;
  state().theme=$("themeMode").value;
  applyTheme(state().theme);
  applyLanguage(state().language);
  api.save();
  $("syncStatus").textContent="Settings saved to your workspace.";
 });
 const media=window.matchMedia?.("(prefers-color-scheme: dark)");
 media?.addEventListener?.("change",()=>{if($("themeMode").value==="adaptive")applyTheme("adaptive")});
 render();window.addEventListener("myfinance:data-changed",render);window.addEventListener("myfinance:cloud-loaded",render);
}
