(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.MyFinanceFinanceCore=api;
})(typeof window!=="undefined"?window:globalThis,function(){
  "use strict";
  const dateKey=date=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
  function periodRange(period,now=new Date()){
    const p=String(period||"monthly").toLowerCase(),day=new Date(now.getFullYear(),now.getMonth(),now.getDate());
    let start,end;
    if(p==="daily"){start=day;end=day;}
    else if(p==="weekly"){start=new Date(day);start.setDate(day.getDate()-((day.getDay()+6)%7));end=new Date(start);end.setDate(start.getDate()+6);}
    else if(p==="quarterly"){const month=Math.floor(day.getMonth()/3)*3;start=new Date(day.getFullYear(),month,1);end=new Date(day.getFullYear(),month+3,0);}
    else if(p==="half-yearly"){const month=day.getMonth()<6?0:6;start=new Date(day.getFullYear(),month,1);end=new Date(day.getFullYear(),month+6,0);}
    else if(p==="yearly"){start=new Date(day.getFullYear(),0,1);end=new Date(day.getFullYear(),11,31);}
    else{start=new Date(day.getFullYear(),day.getMonth(),1);end=new Date(day.getFullYear(),day.getMonth()+1,0);}
    return {start:dateKey(start),end:dateKey(end),period:p};
  }
  function carryForwardBaseline(snapshotLimit,createdAt,previousStart,previousEnd,currentLimit){
    if(snapshotLimit!==null&&snapshotLimit!==undefined&&snapshotLimit!==""&&Number.isFinite(Number(snapshotLimit))&&Number(snapshotLimit)>=0)return Number(snapshotLimit);
    const created=String(createdAt||"").slice(0,10);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(created)||!previousStart||!previousEnd)return null;
    if(created>previousEnd)return 0;
    if(created<=previousStart){
      const limit=Number(currentLimit);
      return Number.isFinite(limit)&&limit>=0?limit:null;
    }
    return null;
  }
  function carryForward(previousLimit,previousSpent){
    const limit=Number(previousLimit),spent=Number(previousSpent);
    if(previousLimit===null||previousLimit===undefined||previousLimit===""||!Number.isFinite(limit)||limit<0||!Number.isFinite(spent)||spent<0)return null;
    return Math.max(0,limit-spent);
  }
  function mergeFinancialRecords(localItems,cloudItems,keyOf,deletedKeys=new Set()){
    const map=new Map();
    for(const item of Array.isArray(cloudItems)?cloudItems:[])map.set(keyOf(item),item);
    for(const item of Array.isArray(localItems)?localItems:[]){
      const key=keyOf(item),cloud=map.get(key);
      if(!cloud){map.set(key,item);continue;}
      const localTime=Date.parse(item.updatedAt||item.modifiedAt||0)||0;
      const cloudTime=Date.parse(cloud.updatedAt||cloud.modifiedAt||0)||0;
      const winner=localTime>cloudTime?item:cloud,merged={...winner};
      const deletedContributionIds=new Set([
        ...(Array.isArray(cloud.deletedContributionIds)?cloud.deletedContributionIds:[]),
        ...(Array.isArray(item.deletedContributionIds)?item.deletedContributionIds:[])
      ].map(String));
      if(deletedContributionIds.size)merged.deletedContributionIds=[...deletedContributionIds];
      for(const field of ["contributions","paymentRecords"]){
        const a=Array.isArray(cloud[field])?cloud[field]:[],b=Array.isArray(item[field])?item[field]:[];
        if(!a.length&&!b.length)continue;
        const nested=new Map();
        for(const record of a)nested.set(String(record.id??JSON.stringify(record)),record);
        for(const record of b)nested.set(String(record.id??JSON.stringify(record)),record);
        merged[field]=[...nested.values()];
        if(field==="contributions"){
          if(deletedContributionIds.size)merged.contributions=merged.contributions.filter(record=>!deletedContributionIds.has(String(record.id??"")));
          const hasOpening=merged.contributions.some(record=>record.kind==="opening"||String(record.id||"").startsWith("opening-")||record.note==="Opening saved balance"||record.kind==="opening-reconciliation");
          if(!hasOpening){
            const winnerHistory=Array.isArray(winner.contributions)?winner.contributions:[];
            const baseline=Math.max(0,(Number(winner.current)||0)-winnerHistory.reduce((sum,record)=>sum+(Number(record.amount)||0),0));
            if(baseline>0)merged.contributions.unshift({id:"opening-sync-"+String(winner.id||key),amount:baseline,date:String(winner.updatedAt||new Date().toISOString()).slice(0,10),note:"Opening balance recovered during safe sync",kind:"opening"});
          }
          merged.current=Math.max(0,merged.contributions.reduce((sum,record)=>sum+(Number(record.amount)||0),0));
        }
      }
      map.set(key,merged);
    }
    return [...map.entries()].filter(([key])=>!deletedKeys.has(String(key))).map(([,item])=>item);
  }
  function nextPurchaseDate(date,rule){
    const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date||""));
    if(!match)return null;
    const year=Number(match[1]),month=Number(match[2])-1,day=Number(match[3]),next=new Date(Date.UTC(year,month,day));
    if(next.getUTCFullYear()!==year||next.getUTCMonth()!==month||next.getUTCDate()!==day)return null;
    if(rule==="weekly")next.setUTCDate(next.getUTCDate()+7);
    else if(rule==="monthly"){next.setUTCDate(1);next.setUTCMonth(next.getUTCMonth()+1);next.setUTCDate(Math.min(day,new Date(Date.UTC(next.getUTCFullYear(),next.getUTCMonth()+1,0)).getUTCDate()));}
    else if(rule==="yearly"){next.setUTCDate(1);next.setUTCFullYear(next.getUTCFullYear()+1);next.setUTCDate(Math.min(day,new Date(Date.UTC(next.getUTCFullYear(),month+1,0)).getUTCDate()));next.setUTCMonth(month);}
    else return null;
    return next.toISOString().slice(0,10);
  }
  return {periodRange,carryForwardBaseline,carryForward,mergeFinancialRecords,nextPurchaseDate};
});
