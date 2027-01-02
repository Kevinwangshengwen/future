// Device-local, separate from the exam records and their cloud sync queue.
const session='pure-account-session-v1';
export function owner(){return JSON.parse(localStorage.getItem(session)||'null')?.user_id||'guest'}
const initial=owner();
const assertOwner=()=>{if(initial!==owner())throw Error('账户已切换，请重新打开单词本')};
let ready;
function open(){
  assertOwner();
  if(!ready)ready=new Promise((resolve,reject)=>{
    const request=indexedDB.open('pure-words-v1:'+initial,1);
    request.onupgradeneeded=()=>{
      const db=request.result;
      db.createObjectStore('words',{keyPath:'word'});
      db.createObjectStore('reviews',{autoIncrement:true}).createIndex('word','word');
    };
    request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();ready=null};resolve(db)};
    request.onerror=()=>{ready=null;reject(request.error)};
  });
  return ready;
}
async function transact(mode,fn){
  const db=await open();
  assertOwner();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(['words','reviews'],mode);
    let value,cause;
    function fail(e){cause=e;tx.abort()}
    tx.oncomplete=()=>{try{assertOwner();resolve(value)}catch(e){reject(e)}};
    tx.onabort=()=>reject(cause||tx.error||Error('无法写入单词本'));
    const words=tx.objectStore('words'),history=tx.objectStore('reviews');
    try{fn(words,history,v=>value=v,fail)}catch(e){fail(e)}
  });
}
export const keyOf=text=>text.trim().toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ');
export const list=()=>transact('readonly',(w,h,done)=>{const r=w.getAll();r.onsuccess=()=>done(r.result)});
export const has=word=>transact('readonly',(w,h,done)=>{const r=w.getKey(keyOf(word));r.onsuccess=()=>done(r.result!==undefined)});
export const historyFor=word=>transact('readonly',(w,h,done)=>{
  const cursor=h.index('word').openCursor(word,'prev'),rows=[];
  cursor.onsuccess=()=>{const c=cursor.result;if(c&&rows.length<30){rows.push(c.value);c.continue()}else done(rows)};
});
export const add=(entry,src)=>insert([entry],src).then(n=>n===1);
export function insert(entries,src){
  const unique=new Map();
  for(const e of entries){
    const key=keyOf(e.word);
    if(key&&e.senses.some(s=>s.trim())&&!unique.has(key))unique.set(key,e);
  }
  return transact('readwrite',(w,h,done)=>{
    let count=0,i=0;
    done(0);
    const now=Date.now();
    for(const [word,e] of unique){
      const order=i++,r=w.get(word);
      r.onsuccess=()=>{
        if(r.result)return;
        const record={word,phonetic:e.phonetic||'',senses:e.senses.map(s=>s.trim()).filter(Boolean),
          related:e.related||[],phrases:e.phrases||[],created:now,order,
          provider:e.provider||'',examples:e.examples?.slice(0,3)||[],american:e.american||'',
          counts:[0,0,0],last:0,streak:0,due:0,rev:0};
        if(src)record.origin={source:String(src.source||'').slice(0,150),sentence:String(src.sentence||'').slice(0,520)};
        w.add(record);done(++count);
      };
    }
  });
}
const day=86400000;
function dateStamp(t){return new Date(t).toDateString()}
export function update(item,action,value){
  return transact('readwrite',(w,h,done,fail)=>{
    const request=w.get(item.word);
    request.onsuccess=()=>{
      const current=request.result;
      if(!current||current.rev!==item.rev||current.created!==item.created)
        return fail(Error('记录在其他页面有变动，请刷新后再试'));
      if(action==='delete'){
        w.delete(current.word);
        const cursor=h.index('word').openCursor(current.word);
        cursor.onsuccess=()=>{const c=cursor.result;if(c){c.delete();c.continue()}};
        return done(null);
      }
      if(action==='edit')current.senses=value;
      if(action==='rate'){
        const now=Date.now();
        current.counts[value]++;
        const again=current.last && dateStamp(current.last)===dateStamp(now);
        current.streak=value===2?Math.min(6,Math.max(1,current.streak+(again?0:1))):0;
        current.due=now+(value===0?10*60000:value===1?4*3600000:[1,3,7,15,30,60][current.streak-1]*day);
        current.last=now;
        const r=h.add({word:current.word,time:now,grade:value});
        r.onsuccess=()=>{current.lastKey=r.result;w.put(current)};
      }
      if(action==='undo'){
        h.delete(current.lastKey);
        for(const k of ['counts','last','lastKey','due','streak'])current[k]=value[k];
      }
      current.rev++;
      if(action!=='rate')w.put(current);
      done(current);
    };
  });
}
