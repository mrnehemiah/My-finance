import { initWorkspace } from "./workspace-runtime.mjs";
const workspace=await initWorkspace({
 appId:"paymentPlansApp",
 statusId:"syncStatus",
 mountId:"paymentPlansMount",
 fallbackHref:"./index.html",
 fallbackLabel:"Return to Dashboard"
});
if(workspace.authenticated){
 window.showPage=function(id){return id==="payment-plans";};
 const script=document.createElement("script");
 script.src="./payment-plans.js";
 script.onerror=()=>{
  const status=document.getElementById("syncStatus");
  status.textContent="Could not load Plan for Payment. Your saved plans and payment records remain unchanged.";
  status.dataset.state="error";
 };
 document.body.append(script);
}
