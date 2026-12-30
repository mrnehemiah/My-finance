import { initWorkspace } from "./workspace-runtime.mjs";

const byId = (id) => document.getElementById(id);
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
}[ch]));
const today = () => {
  const d = new Date();
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
};
const workspace = await initWorkspace({
  appId:"savingsApp",statusId:"syncStatus",mountId:"savingsApp",
  fallbackHref:"./index.html",fallbackLabel:"Return to Dashboard"
});
if (workspace.authenticated) {
  const api = workspace.api;
  let editingId = null;
  let contributingId = null;
  const state = () => api.state;
  const currency = () => state().currency || "TZS";
  const money = (value) => currency()+" "+Math.max(0,Number(value)||0).toLocaleString("en-US",{maximumFractionDigits:0});
  const goals = () => Array.isArray(state().goals) ? state().goals : [];
  const save = () => { api.save(); render(); };
  function render() {
    const all = goals();
    const active = all.filter(g=>!g.purchaseCompletedAt && Number(g.current||0)<Number(g.target||0));
    const saved = all.filter(g=>!g.purchaseCompletedAt).reduce((sum,g)=>sum+Math.max(0,Number(g.current)||0),0);
    const target = all.filter(g=>!g.purchaseCompletedAt).reduce((sum,g)=>sum+Math.max(0,Number(g.target)||0),0);
    const done = all.filter(g=>g.purchaseCompletedAt || (Number(g.target||0)>0 && Number(g.current||0)>=Number(g.target||0))).length;
    const left = active.reduce((sum,g)=>sum+Math.max(0,Number(g.target||0)-Number(g.current||0)),0);
    const percent = target ? Math.min(100,saved/target*100) : 0;
    byId("totalSaved").textContent=money(saved);
    byId("activeCount").textContent=String(active.length);
    byId("remaining").textContent=money(left);
    byId("completed").textContent=String(done);
    byId("overallPercent").textContent=percent.toFixed(0)+"%";
    byId("progressRing").style.background="conic-gradient(#fff "+percent+"%,#ffffff55 "+percent+"%)";
    byId("goalList").innerHTML=all.length ? all.map(g=>{
      const current=Math.max(0,Number(g.current)||0),goalTarget=Math.max(0,Number(g.target)||0);
      const progress=goalTarget?Math.min(100,current/goalTarget*100):0;
      const contributions=Array.isArray(g.contributions)?g.contributions.length:0;
      return '<article class="goal"><div class="goal-head"><div><b>'+escapeHtml(g.name)+'</b><small>'+(g.purchaseCompletedAt?'Purchase completed':g.date?'Target: '+escapeHtml(g.date):'No target date')+'</small></div><div class="actions"><button type="button" data-edit="'+escapeHtml(g.id)+'">Edit</button><button type="button" data-delete="'+escapeHtml(g.id)+'">Delete</button></div></div><div class="values"><strong>'+money(current)+'</strong><span>of '+money(goalTarget)+'</span></div><div class="track"><div class="fill" style="width:'+progress+'%"></div></div><div class="goal-foot"><span>'+progress.toFixed(0)+'% complete · '+contributions+' contributions</span><span>'+money(Math.max(0,goalTarget-current))+' left</span></div><button class="add" type="button" data-add="'+escapeHtml(g.id)+'">＋ Add contribution</button></article>';
    }).join("") : '<div class="empty">No savings goals yet. Create your first goal to begin tracking your progress.</div>';
    const history=[];
    all.forEach(g=>(Array.isArray(g.contributions)?g.contributions:[]).forEach(c=>history.push({...c,goalName:g.name})));
    history.sort((a,b)=>String(b.date||"").localeCompare(String(a.date||"")));
    byId("contributionHistory").innerHTML=history.length?history.slice(0,12).map(c=>{const amount=Number(c.amount)||0,sign=amount<0?"− ":"+ ",label=c.kind==="purchase"?"Used for planned purchase":(c.note||"Contribution");return '<div class="history-row"><div><b>'+escapeHtml(c.goalName)+'</b><small>'+escapeHtml(c.date||"No date")+' · '+escapeHtml(label)+'</small></div><strong>'+sign+money(Math.abs(amount))+'</strong></div>'}).join(""):'<div class="empty">Your recorded contributions will appear here.</div>';
  }
  function closeGoal(){editingId=null;byId("goalForm").reset();byId("goalCurrent").value="0";byId("goalEditor").hidden=true;byId("goalFormTitle").textContent="Create a savings goal";byId("saveGoal").textContent="Create savings goal";}
  function openGoal(id=null){
    closeContribution();
    editingId=id;
    byId("goalForm").reset();
    if(id!==null){
      const goal=goals().find(g=>String(g.id)===String(id));if(!goal)return;
      byId("goalName").value=goal.name||"";byId("goalTarget").value=goal.target||0;
      byId("goalCurrent").value=goal.current||0;byId("goalDate").value=goal.date||"";
      byId("goalFormTitle").textContent="Edit savings goal";byId("saveGoal").textContent="Update goal";
    }else{
      byId("goalCurrent").value="0";
      byId("goalFormTitle").textContent="Create a savings goal";byId("saveGoal").textContent="Create savings goal";
    }
    byId("goalEditor").hidden=false;byId("goalEditor").scrollIntoView({behavior:"smooth",block:"start"});
  }
  function closeContribution(){contributingId=null;byId("contributionEditor").hidden=true;byId("contributionForm").reset();}
  function openContribution(id){
    const goal=goals().find(g=>String(g.id)===String(id));if(!goal)return;
    closeGoal();contributingId=goal.id;byId("contributionTitle").textContent="Add savings to "+goal.name;
    byId("contributionDate").value=today();byId("contributionEditor").hidden=false;
    byId("contributionEditor").scrollIntoView({behavior:"smooth",block:"start"});
  }
  byId("newGoal").addEventListener("click",()=>openGoal());
  byId("cancelGoal").addEventListener("click",closeGoal);
  byId("cancelContribution").addEventListener("click",closeContribution);
  byId("goalList").addEventListener("click",event=>{
    const button=event.target.closest("button");if(!button)return;
    if(button.dataset.edit!==undefined){openGoal(button.dataset.edit);return;}
    if(button.dataset.add!==undefined){openContribution(button.dataset.add);return;}
    if(button.dataset.delete!==undefined){
      const id=button.dataset.delete;
      const linked=(Array.isArray(state().payments)?state().payments:[]).some(p=>String(p.linkedGoalId)===String(id)&&p.status!=="paid");
      if(linked){MFPopup.alert("This goal is linked to an unfinished planned purchase. Unlink or complete that purchase before deleting the goal.");return;}
      if(!confirm("Delete this savings goal and its contribution history?"))return;
      api.markDeleted("goals",id);state().goals=goals().filter(g=>String(g.id)!==String(id));save();
    }
  });
  byId("goalForm").addEventListener("submit",event=>{
    event.preventDefault();
    const data={name:byId("goalName").value.trim(),target:Number(byId("goalTarget").value),current:Number(byId("goalCurrent").value||0),date:byId("goalDate").value};
    if(!data.name||!Number.isFinite(data.target)||data.target<=0||!Number.isFinite(data.current)||data.current<0){byId("goalForm").reportValidity();return;}
    if(editingId!==null){
      const goal=goals().find(g=>String(g.id)===String(editingId));if(!goal)return;
      const delta=data.current-Number(goal.current||0);
      goal.name=data.name;goal.target=data.target;goal.date=data.date;
      if(delta>0){goal.contributions=Array.isArray(goal.contributions)?goal.contributions:[];goal.contributions.push({id:"opening-"+Date.now(),amount:delta,date:today(),note:"Additional opening balance"});}
      goal.current=data.current;
    }else{
      let id=Date.now();while(goals().some(g=>String(g.id)===String(id)))id++;
      state().goals.push({id,...data,contributions:data.current>0?[{id:"opening-"+id,amount:data.current,date:today(),note:"Opening saved balance"}]:[]});
    }
    closeGoal();save();
  });
  byId("contributionForm").addEventListener("submit",event=>{
    event.preventDefault();
    const goal=goals().find(g=>String(g.id)===String(contributingId));if(!goal)return;
    const amount=Number(byId("contributionAmount").value),date=byId("contributionDate").value;
    if(!Number.isFinite(amount)||amount<=0||!date){byId("contributionForm").reportValidity();return;}
    goal.current=Math.max(0,Number(goal.current)||0)+amount;
    goal.contributions=Array.isArray(goal.contributions)?goal.contributions:[];
    goal.contributions.push({id:Date.now(),amount,date,note:byId("contributionNote").value.trim()});
    closeContribution();save();
  });
  render();
}
