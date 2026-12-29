const AUTH_URL="https://ep-delicate-dust-bodukisl.neonauth.c-11.us-east-2.aws.neon.tech/neondb/auth";
const DATA_API_URL="https://ep-delicate-dust-bodukisl.apirest.c-11.us-east-2.aws.neon.tech/neondb/rest/v1";
const defaults=()=>({transactions:[],budgets:[],goals:[],debts:[],payments:[],categories:[],currency:"TZS",language:"English",theme:"adaptive",deletedRecords:[]});
const recordKey=(collection,key)=>String(collection)+"|"+String(key);
export function mergeDeletionRecords(a,b){
 const map=new Map();
 for(const item of [...(Array.isArray(a)?a:[]),...(Array.isArray(b)?b:[])]){
  const key=recordKey(item.collection,item.key),time=Date.parse(item.updatedAt||item.deletedAt||0)||0,old=map.get(key);
  if(!old||time>=(Date.parse(old.updatedAt||old.deletedAt||0)||0))map.set(key,item);
 }
 return [...map.values()];
}
function mergeList(local,cloud,keyOf,deleted){
 const map=new Map();
 for(const item of [...(Array.isArray(cloud)?cloud:[]),...(Array.isArray(local)?local:[])]){
  const key=String(keyOf(item));if(deleted.has(key))continue;
  const old=map.get(key);
  if(!old||(Date.parse(item.updatedAt||item.createdAt||0)||0)>=(Date.parse(old.updatedAt||old.createdAt||0)||0))map.set(key,item);
 }
 return [...map.values()];
}
export function mergeWorkspaceData(localData,cloudData){
 const local=localData||{},cloud=cloudData||{},deletedRecords=mergeDeletionRecords(local.deletedRecords,cloud.deletedRecords),deleted=new Map();
 for(const item of deletedRecords){if(item.deletedAt){if(!deleted.has(item.collection))deleted.set(item.collection,new Set());deleted.get(item.collection).add(String(item.key));}}
 const keys=name=>deleted.get(name)||new Set();
 return {...cloud,...local,deletedRecords,
  transactions:mergeList(local.transactions,cloud.transactions,x=>String(x.id??JSON.stringify(x)),keys("transactions")),
  budgets:mergeList(local.budgets,cloud.budgets,x=>String(x.period||"monthly")+"|"+String(x.category||""),keys("budgets")),
  goals:mergeList(local.goals,cloud.goals,x=>String(x.id??x.name),keys("goals")),
  debts:mergeList(local.debts,cloud.debts,x=>String(x.id),keys("debts")),
  payments:mergeList(local.payments,cloud.payments,x=>String(x.id),keys("payments")),
  categories:mergeList(local.categories,cloud.categories,x=>String(x.name),keys("categories")),
  notifications:mergeList(local.notifications,cloud.notifications,x=>String(x.id),keys("notifications")),
  currency:local.currency||cloud.currency||"TZS",language:local.language||cloud.language||"English",theme:local.theme||cloud.theme||"adaptive"
 };
}
export async function initWorkspace({appId="workspaceApp",statusId="syncStatus",mountId="workspace",fallbackHref="./index.html",fallbackLabel="Return to dashboard"}={}){
 const byId=id=>document.getElementById(id),app=byId(appId);
 const {createAuthClient}=await import("https://esm.sh/@neon/auth@0.9.0?bundle");
 const authClient=createAuthClient(AUTH_URL);
 let KEY="",state=defaults(),syncReady=false,syncBusy=false,syncPending=false,syncTimer=null;
 const setStatus=(message,error=false)=>{const el=byId(statusId);if(el){el.textContent=message;el.dataset.state=error?"error":"ok";}};
 const applyTheme=()=>{const dark=state.theme==="dark"||(state.theme==="adaptive"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=dark?"dark":"light";};
 async function getToken(){const result=await authClient.token(),token=result?.data?.token;if(!token)throw new Error("Your secure session expired. Please sign in again.");return token;}
 async function request(method,token,body,userId,expectedUpdatedAt){
  let url=DATA_API_URL+"/my_finance_user_data";
  if(method==="GET")url+="?select=data,updated_at&user_id=eq."+encodeURIComponent(String(userId))+"&limit=1";
  else if(method==="POST")url+="?on_conflict=user_id";
  else if(method==="PATCH")url+="?user_id=eq."+encodeURIComponent(String(userId))+"&updated_at=eq."+encodeURIComponent(String(expectedUpdatedAt||""));
  else throw new Error("Unsupported sync operation.");
  const headers={Authorization:"Bearer "+token,"Content-Type":"application/json"};
  if(method==="POST")headers.Prefer="resolution=ignore-duplicates,return=representation";
  if(method==="PATCH")headers.Prefer="return=representation";
  const response=await fetch(url,{method,headers,body:body?JSON.stringify(body):undefined,cache:"no-store"});
  if(!response.ok)throw new Error("Cloud sync failed ("+response.status+"). "+(await response.text().catch(()=>"")).slice(0,160));
  return response.json();
 }
 function save(){
  const raw=localStorage.getItem(KEY);let previous={};try{previous=raw?JSON.parse(raw)||{}:{}}catch{}
  const collections={transactions:x=>String(x.id??JSON.stringify(x)),budgets:x=>String(x.period||"monthly")+"|"+String(x.category||""),goals:x=>String(x.id??x.name),debts:x=>String(x.id),payments:x=>String(x.id),categories:x=>String(x.name)},stamp=new Date().toISOString();
  for(const [name,keyOf] of Object.entries(collections)){const old=new Map((Array.isArray(previous[name])?previous[name]:[]).map(item=>[keyOf(item),item]));for(const item of Array.isArray(state[name])?state[name]:[]){const before=old.get(keyOf(item)),current=JSON.stringify({...item,updatedAt:before?.updatedAt??null}),prior=before?JSON.stringify({...before,updatedAt:before.updatedAt??null}):null;if(!before||current!==prior)item.updatedAt=stamp;}}
  localStorage.setItem(KEY,JSON.stringify(state));window.dispatchEvent(new Event("myfinance:data-changed"));
 }
 function markDeleted(collection,key){state.deletedRecords=Array.isArray(state.deletedRecords)?state.deletedRecords:[];const stamp=new Date().toISOString();state.deletedRecords=state.deletedRecords.filter(x=>recordKey(x.collection,x.key)!==recordKey(collection,key));state.deletedRecords.push({collection:String(collection),key:String(key),deletedAt:stamp,updatedAt:stamp});}
 async function pushCloudData(){
  if(!syncReady){syncPending=true;return;}if(syncBusy){syncPending=true;return;}syncBusy=true;syncPending=false;
  try{const token=await getToken(),userId=localStorage.getItem("myFinanceActiveUser");let committed=false;
   for(let attempt=0;attempt<5&&!committed;attempt++){const local=JSON.parse(localStorage.getItem(KEY)||"{}"),rows=await request("GET",token,null,userId),cloudRow=Array.isArray(rows)&&rows.length?rows[0]:null,merged=cloudRow?mergeWorkspaceData(local,cloudRow.data):mergeWorkspaceData(local,{});localStorage.setItem(KEY,JSON.stringify(merged));state=merged;const result=cloudRow?await request("PATCH",token,{data:merged},userId,cloudRow.updated_at):await request("POST",token,{user_id:userId,data:merged},userId);committed=Array.isArray(result)&&result.length>0;}
   if(!committed)throw new Error("The workspace changed repeatedly. Your local copy remains safe.");setStatus("✓ Your changes are saved securely.");
  }catch(error){setStatus("Cloud sync paused. Your local copy is safe. "+error.message,true);}
  finally{syncBusy=false;if(syncPending){syncPending=false;clearTimeout(syncTimer);syncTimer=setTimeout(pushCloudData,300);}}
 }
 function queueCloudSync(){if(!syncReady)return;clearTimeout(syncTimer);setStatus("Saving changes to your cloud account…");syncTimer=setTimeout(pushCloudData,700);}
 async function startCloudSync(user){
  const token=await getToken(),userId=String(user.id),rows=await request("GET",token,null,userId),cloud=Array.isArray(rows)&&rows.length?rows[0].data:null,local=JSON.parse(localStorage.getItem(KEY)||"{}"),merged=cloud?mergeWorkspaceData(local,cloud):mergeWorkspaceData(local,{});
  state=merged;localStorage.setItem(KEY,JSON.stringify(state));applyTheme();window.dispatchEvent(new CustomEvent("myfinance:cloud-loaded",{detail:state}));syncReady=true;window.addEventListener("myfinance:data-changed",queueCloudSync);
  if(!cloud||JSON.stringify(merged)!==JSON.stringify(cloud))await pushCloudData();else setStatus("✓ Cloud sync is on. Your records are up to date.");
 }
 function exposeApi(user){
  const api={get state(){return state;},save,markDeleted,get userId(){return user.id;},get email(){return user.email||"";},get dataApiUrl(){return DATA_API_URL;},getToken};
  window.mfWorkspaceApi=api;window.mfQuickActionsApi=api;
  Object.defineProperty(window,"state",{configurable:true,get:()=>state,set:value=>{state=value;}});
  Object.defineProperty(window,"KEY",{configurable:true,get:()=>KEY});
  window.save=save;window.money=amount=>`${state.currency} ${Number(amount||0).toLocaleString("en-US",{maximumFractionDigits:0})}`;window.mfMarkDeleted=markDeleted;
  window.dispatchEvent(new Event("myfinance:api-ready"));return api;
 }
 function fallback(message){setStatus(message,true);const mount=byId(mountId);if(mount&&!mount.querySelector("[data-workspace-fallback]")){const link=document.createElement("a");link.href=fallbackHref;link.textContent=fallbackLabel;link.className="btn";link.dataset.workspaceFallback="true";link.style.display="inline-flex";link.style.marginTop="12px";mount.append(link);}}
 try{
  const session=await authClient.getSession(),user=session?.data?.user||session?.data?.session?.user;
  if(!user?.id){fallback("Please open this page from your signed-in My Finance dashboard.");return{authenticated:false,state:null};}
  localStorage.setItem("myFinanceActiveUser",String(user.id));KEY="myFinancePrototypeV1:"+String(user.id);
  const local=JSON.parse(localStorage.getItem(KEY)||"null");state=local&&typeof local==="object"?local:defaults();
  for(const name of ["transactions","budgets","goals","debts","payments","categories","deletedRecords"])state[name]=Array.isArray(state[name])?state[name]:[];
  state.currency=state.currency||"TZS";state.theme=state.theme||"adaptive";applyTheme();if(app)app.hidden=false;
  const api=exposeApi(user);try{await startCloudSync(user);}catch(error){setStatus("Could not sync cloud records. Local records remain available; check connection and reload. "+error.message,true);}
  return{authenticated:true,state,api,save,markDeleted,user};
 }catch(error){fallback("Unable to verify your existing session. Return to the dashboard and sign in again. "+error.message);return{authenticated:false,state:null,error};}
}
