(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.MyFinancePaymentPlanCore=api;
})(typeof window!=="undefined"?window:globalThis,function(){
  "use strict";
  function paidTotal(plan){
    const records=Array.isArray(plan&&plan.paymentRecords)?plan.paymentRecords:[];
    if(records.length===0&&plan&&plan.status==="paid")return Math.max(0,Number(plan.amount)||0);
    return records.reduce((sum,item)=>sum+Math.max(0,Number(item&&item.amount)||0),0);
  }
  function remaining(plan){
    return Math.max(0,(Number(plan&&plan.amount)||0)-paidTotal(plan));
  }
  function status(plan,today){
    if(plan&&plan.status==="cancelled")return "cancelled";
    const left=remaining(plan);
    if(left<=0)return "paid";
    const due=String(plan&&plan.dueDate||"").slice(0,10);
    const now=String(today||new Date().toISOString().slice(0,10));
    if(due&&due<now)return "overdue";
    if(paidTotal(plan)>0)return "partial";
    if(due===now)return "due";
    return "upcoming";
  }
  function validatePayment(amount,left){
    const value=Number(amount),balance=Number(left);
    if(!Number.isFinite(value)||value<=0)return {valid:false,amount:value,error:"Enter a payment amount greater than zero."};
    if(!Number.isFinite(balance)||balance<=0)return {valid:false,amount:value,error:"This payment plan has no remaining balance."};
    if(value>balance)return {valid:false,amount:value,error:"Payment cannot exceed the remaining amount."};
    return {valid:true,amount:value,error:""};
  }
  function addInterval(dateString,count,unit){
    const match=/^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(String(dateString||""));
    const rawCount=Number(count),n=Math.floor(rawCount);
    if(!match||!Number.isFinite(rawCount)||n<1||n>10000)return null;
    const year=Number(match[1]),month=Number(match[2])-1,day=Number(match[3]);
    const date=new Date(Date.UTC(year,month,day));
    if(date.getUTCFullYear()!==year||date.getUTCMonth()!==month||date.getUTCDate()!==day)return null;
    if(unit==="day"||unit==="daily")date.setUTCDate(date.getUTCDate()+n);
    else if(unit==="week"||unit==="weekly")date.setUTCDate(date.getUTCDate()+n*7);
    else if(unit==="month"||unit==="monthly"){
      date.setUTCDate(1);
      date.setUTCMonth(date.getUTCMonth()+n);
      const last=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();
      date.setUTCDate(Math.min(day,last));
    }else if(unit==="year"||unit==="yearly"){
      date.setUTCDate(1);
      date.setUTCFullYear(date.getUTCFullYear()+n);
      const last=new Date(Date.UTC(date.getUTCFullYear(),month+1,0)).getUTCDate();
      date.setUTCMonth(month);
      date.setUTCDate(Math.min(day,last));
    }else return null;
    return date.toISOString().slice(0,10);
  }
  function nextDueDate(plan){
    const rule=String(plan&&plan.recurrence||"none");
    if(rule==="none")return null;
    const anchored=Boolean(plan&&plan.recurrenceAnchorDate);
    const base=anchored?plan.recurrenceAnchorDate:plan.dueDate;
    const count=anchored?Math.max(0,Math.floor(Number(plan.recurrenceIndex)||0))+1:1;
    if(rule==="custom")return addInterval(base,Math.max(1,Math.floor(Number(plan.customInterval)||1))*count,plan.customUnit);
    return addInterval(base,count,rule);
  }
  return {paidTotal,remaining,status,validatePayment,addInterval,nextDueDate};
});