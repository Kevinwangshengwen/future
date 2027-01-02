// Store elapsed time + the last start timestamp. No ticking counters or
// background workers. Returning from sleep may cross several boundaries.
export const maxPart=99*3600+3599;
export const pad=n=>String(n).padStart(2,'0');
export function digits(seconds,hours=false){
  const h=Math.floor(seconds/3600);
  return (h||hours?pad(h)+':':'')+pad(Math.floor(seconds/60)%60)+':'+pad(seconds%60);
}
export function splitTime(ms){
  return digits(Math.floor(ms/1000))+'.'+pad(Math.floor(ms/10)%100);
}
export const total=parts=>parts.reduce((sum,s)=>sum+s*1000,0);
export const validParts=a=>Array.isArray(a)&&a.length>0&&a.length<=12&&
  a.every(s=>Number.isInteger(s)&&s>=1&&s<=maxPart);
export function fresh(){
  return {
    mode:'watch',sound:true,
    watch:{elapsed:0,since:null,laps:[]},
    timer:{elapsed:0,since:null,parts:[1500],done:false}
  };
}
export function restore(value){
  try{
    const data=typeof value==='string'?JSON.parse(value):value,{watch,timer,mode,sound}=data;
    const valid=n=>Number.isSafeInteger(n)&&n>=0;
    if(!['watch','timer','clock'].includes(mode)||typeof sound!=='boolean')return fresh();
    for(const run of [watch,timer]){
      if(!valid(run.elapsed)||!(run.since===null||valid(run.since)))return fresh();
    }
    if(!Array.isArray(watch.laps)||!watch.laps.every((n,i,a)=>valid(n)&&(!i||n>=a[i-1])))return fresh();
    if(!validParts(timer.parts)||typeof timer.done!=='boolean'||
      (timer.done&&timer.since!==null))return fresh();
    if(timer.reviewAt!==undefined&&(!valid(timer.reviewAt)||timer.parts.length!==2||
      timer.reviewAt>=timer.parts[0]*1000))return fresh();
    return data;
  }catch{return fresh()}
}
export const active=run=>run.since!==null;
export const elapsed=(run,now)=>run.elapsed+(active(run)?Math.max(0,now-run.since):0);
export function toggle(run,now){
  if(active(run)){
    run.elapsed=elapsed(run,now);
    run.since=null;
  }else{
    if(run.done){run.done=false;run.elapsed=0;delete run.reviewAt}
    run.since=now;
  }
}
export function lap(watch,now){
  if(active(watch))watch.laps.push(elapsed(watch,now));
}
export function countdown(timer,now){
  const time=elapsed(timer,now);
  const remaining=Math.max(0,total(timer.parts)-time);
  // Starting the review early keeps the original exam deadline.
  if(timer.reviewAt!==undefined&&time>=timer.reviewAt){
    return {index:1,left:remaining,remaining,fraction:remaining/(total(timer.parts)-timer.reviewAt)};
  }
  let index=0,start=0;
  while(index+1<timer.parts.length&&time>=start+timer.parts[index]*1000){
    start+=timer.parts[index++]*1000;
  }
  const part=timer.parts[index]*1000;
  const left=Math.max(0,start+part-time);
  return {index,left,remaining,fraction:part?left/part:0};
}
export function finish(timer){
  timer.elapsed=total(timer.parts);
  timer.since=null;
  timer.done=true;
}
