// The only keys eligible for upload are scoped to a verified Maths profile.
// A missing key alone is never a delete. Explicit removals leave a durable intent.
const groups=['pure-sheets-v1','pure-quiz-v1','pp.review.v1'];
const check=(condition)=>{if(!condition)throw Error('学习进度校验失败');};
const normalize=v=>v&&typeof v==='object'?(Array.isArray(v)?v.map(normalize):
  Object.fromEntries(Object.keys(v).sort().map(k=>[k,normalize(v[k])]))):v;
const stable=v=>JSON.stringify(normalize(v));
async function signature(v){
  const bytes=new TextEncoder().encode(stable(v));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
}
function validate(k,v){
  check(k.length<=255&&/^(pp\.review\.v1:[A-Za-z0-9_.:-]+|pure-(quiz|sheets)-v1:[A-Za-z0-9-]+:[a-z0-9-]+)$/.test(k));
  if(v===null)return;
  if(k.startsWith('pp.review.v1:'))check(Number.isSafeInteger(v)&&v>=0);
  else check(v?.id===k.split(':')[2]&&Array.isArray(v.ids)&&v.ids.length&&v.ids.every(q=>typeof q==='string'));
  const text=JSON.stringify(v);
  check(!/"(?:__proto__|prototype|constructor|access_token|refresh_token|password)"\s*:/i.test(text));
}
export function progressStore(a,s,uid,notify=()=>{}){
  const scope='pp.sync.1:'+uid+':',meta=scope+'state',deletes='pp.remove.1:'+uid+':';
  const read=key=>JSON.parse(s.getItem(key)??'null');
  const keyOf=k=>k.replace(':',':'+uid+':');
  const state=read(meta)??{cursor:0,items:{}};
  const guard=()=>{a.assertOwner(uid);check(a.user?.id===uid&&uid!=='guest');};
  const save=()=>{guard();s.setItem(meta,JSON.stringify(state));};
  const local=k=>{const v=read(keyOf(k));validate(k,v);return v;};
  async function receive(row){
    const {k,v,rev}=row;
    validate(k,v);check(Number.isSafeInteger(rev)&&rev>0);
    const prev=state.items[k];
    if(prev?.rev>=rev)return;
    const before=local(k),deleted=s.getItem(deletes+k);
    const [current,remote]=await Promise.all([signature(before),signature(v)]);
    guard();
    check(current===await signature(local(k)));
    guard();check(stable(before)===stable(local(k))&&deleted===s.getItem(deletes+k));
    // Keep a local copy of unsent concurrent work. Never overwrite the other device silently.
    if(current!==remote){
      if((before!==null&&current!==prev?.hash)||deleted){
        const conflict=scope+'conflict:'+rev+':'+k;
        s.setItem(conflict,JSON.stringify({k,v:before,rev}));
        state.conflict=true;
      }
      if(v===null)s.removeItem(keyOf(k));else s.setItem(keyOf(k),JSON.stringify(v));
      notify(keyOf(k));
    }
    if(deleted)s.removeItem(deletes+k);
    state.items[k]={rev,hash:remote};
  }
  async function sync(target){
    guard();
    while(target>state.cursor){
      const batch=await a.rpc('pp_progress_since',{p_after:state.cursor});
      guard();check(Array.isArray(batch)&&batch.length);
      for(const row of batch){
        check(row.rev>state.cursor);await receive(row);state.cursor=row.rev;
      }
      save();
    }
    const keys=new Set();
    for(let i=0;i<s.length;i++){
      const key=s.key(i);
      if(key?.startsWith(deletes))keys.add(key.slice(deletes.length));
      for(const g of groups){
        const prefix=g+':'+uid+':';
        if(key?.startsWith(prefix))keys.add(g+':'+key.slice(prefix.length));
      }
    }
    let failures=0;
    for(const k of keys){
      guard();
      try{
        const v=local(k),prev=state.items[k],removed=s.getItem(deletes+k);
        if(v===null&&!removed)continue;
        const hash=await signature(v);
        guard();if(stable(v)!==stable(local(k)))continue;
        if(hash===prev?.hash){if(removed)s.removeItem(deletes+k);continue;}
        const r=await a.rpc('pp_progress_write',{p_key:k,p_base:prev?.rev||0,p_value:v});
        guard();
        if(r.ok){
          check(Number.isSafeInteger(r.rev));
          state.items[k]={rev:r.rev,hash};
          if(removed===s.getItem(deletes+k))s.removeItem(deletes+k);
        }else await receive(r);
        save();
      }catch(e){guard();if(e.network||e.status===401)throw e;failures++;}
    }
    if(failures)throw Error('部分进度待重试');
    return state.conflict;
  }
  return {sync};
}

export function connectLive(a){
  const uid=a.user?.id;
  if(!uid||uid==='guest')return;
  const life=new AbortController(),opts={signal:life.signal};
  let socket,token,heart,watch,running=false,queued=false,again=false,debounce;
  let last={},scan=true,initial=true;
  const active=()=>!life.signal.aborted&&a.user?.id===uid&&a.readSession()?.user_id===uid;
  const say=text=>{const el=document.getElementById('progress-sync');if(el)el.textContent=text;};
  const close=()=>{clearInterval(heart);clearTimeout(watch);socket?.close();socket=null;};
  function stop(){life.abort();close();clearInterval(timer);clearTimeout(debounce);}
  function listen(){
    if(!active()||!window.WebSocket||document.hidden)return;
    if(socket&&socket.readyState<=1&&token===a.session.access_token)return;
    close();
    token=a.session.access_token;
    const ws=socket=new WebSocket(a.config.url.replace(/^https:/,'wss:')+'/realtime/v1/websocket?apikey='+encodeURIComponent(a.config.key)+'&vsn=1.0.0');
    let ref=0;
    const send=(topic,event,payload)=>ws.send(JSON.stringify({topic,event,payload,ref:String(++ref)}));
    const checkLife=()=>{clearTimeout(watch);watch=setTimeout(()=>ws.close(),55000);};
    ws.onopen=()=>{
      if(socket!==ws||!active())return ws.close();
      send('realtime:progress-'+uid,'phx_join',{access_token:token,config:{
        broadcast:{ack:false,self:false},presence:{key:'',enabled:false},private:false,
        postgres_changes:[{event:'*',schema:'public',table:'pp_live_revision',filter:'user_id=eq.'+uid}]
      }});
      checkLife();
      heart=setInterval(()=>{if(!active())return stop();if(ws.readyState===1)send('phoenix','heartbeat',{});},24000);
    };
    ws.onmessage=e=>{
      if(ws!==socket||!active())return;
      checkLife();
      try{
        const m=JSON.parse(e.data);
        if(m.event==='postgres_changes'||m.event==='system'||(m.event==='phx_reply'&&m.ref==='1'))schedule();
        if(m.event==='phx_error'||m.payload?.status==='error')ws.close();
      }catch{}
    };
    ws.onclose=()=>{if(ws===socket){clearInterval(heart);clearTimeout(watch);socket=null;}};
  }
  async function run(){
    if(!active())return stop();
    if(running){queued=true;return;}
    running=true;
    try{
      const rows=await a.request('/rest/v1/pp_live_revision?select=records,notes,exams,progress&user_id=eq.'+uid,{method:'GET',authenticated:true});
      if(!active())return stop();
      const next=rows[0]||{records:0,notes:0,exams:0,progress:0};
      try{listen();}catch{} // Foreground polling remains available without WebSocket.
      if((initial&&next.records)||(!initial&&next.records!==last.records))await a.reload();
      if(!active())return stop();
      if(next.notes!==last.notes)window.dispatchEvent(new Event('pp-notes'));
      if(next.exams!==last.exams)window.dispatchEvent(new Event('pp-exams'));
      const need=scan||initial||next.progress!==last.progress;
      initial=false;last=next;scan=false;
      if(need){
        const action=()=>progressStore(a,localStorage,uid,key=>{
          window.dispatchEvent(new StorageEvent('storage',{key,storageArea:localStorage}));
        }).sync(next.progress);
        const conflict=await (navigator.locks?navigator.locks.request('pp.progress.'+uid,action):action());
        if(active())say(conflict?'检测到同时编辑，已保留本机冲突副本，可下载核对。':'答题、速刷和复习进度已同步。');
        const button=document.getElementById('progress-conflicts');
        if(active()&&button)button.hidden=!conflict;
      }
    }catch{
      scan=true;
      if(active())say('进度同步待重试，请保留本机记录。');
    }finally{running=false;if(queued){queued=false;schedule();}}
  }
  function schedule(dirty=false){
    if(dirty)scan=true;
    if(debounce)return;
    debounce=setTimeout(()=>{debounce=null;run();},240);
  }
  const timer=setInterval(()=>{if(!document.hidden){again=!again;schedule(again);}},9000);
  a.addEventListener('logout',stop,opts);a.addEventListener('account-switch',stop,opts);
  window.addEventListener('pp-progress',()=>schedule(true),opts);
  window.addEventListener('online',()=>schedule(true),opts);
  window.addEventListener('pageshow',()=>schedule(true),opts);
  window.addEventListener('focus',()=>schedule(true),opts);
  window.addEventListener('pagehide',close,opts);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)close();else schedule(true);},opts);
  const button=document.getElementById('progress-conflicts');
  if(button)button.addEventListener('click',()=>{
    if(!active())return;
    const rows=[];
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i);
      if(key.startsWith('pp.sync.1:'+uid+':conflict:'))rows.push(JSON.parse(localStorage.getItem(key)));
    }
    const url=URL.createObjectURL(new Blob([JSON.stringify(rows)],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='pure-progress-conflicts.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),15000);
  },opts);
  run();
}
