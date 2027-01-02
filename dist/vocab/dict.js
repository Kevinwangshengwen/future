// Only look up the selected term. No dictionary packs, document text or credentials.
import {notes} from './exam.js';
const cn='https://3325.cn/api/', en='https://freedictionaryapi.com/api/v1/entries/en/';
const wiki='https://en.wiktionary.org/w/api.php';
const cache=new Map(), inflight=new Map(), cooldown=new Map(), recentCN=[];
const valid=/^[a-z]+(?:[ '-][a-z]+){0,5}$/;
const clean=v=>typeof v==='string'?v.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim():'';
const normal=v=>clean(v).toLowerCase().replace(/[’‘ʼ]/g,"'").replace(/[‐‑–]/g,'-');
const legal=w=>w.length<=60&&valid.test(w);
const asList=v=>Array.isArray(v)?v:[];
const han=/[\u3400-\u9fff]/;
const phon=v=>clean(v).replace(/^[[/]|[\]/]$/g,'').slice(0,90);
const tags={noun:'n.',verb:'v.',adjective:'adj.',adverb:'adv.',pronoun:'pron.',preposition:'prep.',conjunction:'conj.',interjection:'interj.',phrase:'phr.',determiner:'det.',particle:'part.'};

async function remote(url,signal,timeout=4800){
  signal?.throwIfAborted();
  const host=new URL(url).hostname,now=Date.now();
  if((cooldown.get(host)||0)>now)throw Error('请求频繁，请稍后重试');
  if(url.startsWith(cn)){
    while(recentCN.length&&recentCN[0]<now-60000)recentCN.shift();
    if(recentCN.length>=58)throw Error('请求频繁，请稍后重试');
    recentCN.push(now);
  }
  const ctrl=new AbortController(),cancel=()=>ctrl.abort();
  signal?.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(cancel,timeout);
  try{
    const res=await fetch(url,{signal:ctrl.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});
    if(res.status===404)return null;
    if(res.status===429)cooldown.set(host,Date.now()+Math.max(60,Number(res.headers.get('Retry-After'))||0)*1000);
    if(!res.ok)throw Error('暂时无法连接词典');
    const data=await res.json();
    if(url.startsWith(cn)){
      if(Number(data?.code)===404)return null;
      if(Number(data?.code)!==200)throw Error('未能读取词条');
      return data.data;
    }
    return data;
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
}
// Keep only small parsed results in this tab. Don't cache failures or cancelled requests.
function shortCache(key,signal,run){
  const old=cache.get(key);
  if(old&&old.expires>Date.now())return Promise.resolve(old.value);
  const pending=inflight.get(key);
  if(pending&&!pending.signal?.aborted&&(!pending.signal||pending.signal===signal))return pending.task;
  const task=run().then(value=>{
    if(!signal?.aborted&&value){
      cache.set(key,{value,expires:Date.now()+300000});
      if(cache.size>64)cache.delete(cache.keys().next().value);
    }
    return value;
  }).finally(()=>{if(inflight.get(key)?.task===task)inflight.delete(key)});
  inflight.set(key,{task,signal});
  return task;
}
function parseGloss(str){
  const text=clean(str).slice(0,1200).replace(/(?:^|[；;，,\s]*)(\b(?:n|adj|adv|prep|pron|conj|int|interj|num|v|vt|vi|a|ad|pl)\.)\s*/gi,'\n$1 ');
  return text.split('\n').filter(s=>han.test(s)).map(s=>s.trim().replace(/^a\. /,'adj. ').replace(/^ad\. /,'adv. ').replace(/\s*[,，;；]+\s*/g,'；').replace(/；$/,'')).slice(0,8);
}
function chinese(word,signal){
  return shortCache('cn:'+word,signal,async()=>{
    const row=await remote(cn+'word/'+encodeURIComponent(word),signal);
    if(!row||normal(row.word)!==word)return null;
    const senses=parseGloss(row.jbjs);
    if(!senses.length)return null;
    return {word,senses,phonetic:phon(row.british||row.american),american:phon(row.american),provider:'3325'};
  });
}
function parseEnglish(data,word){
  if(normal(data?.word)!==word)return null;
  const senses=[],usage=[],forms=new Map(),synonyms=new Set(),phrases=new Set();
  let phonetic='',lemma='';
  for(const entry of asList(data.entries).slice(0,10)){
    if(entry?.language?.code!=='en')continue;
    const pos=tags[entry.partOfSpeech]||'',gloss=new Set();
    phonetic ||= phon(asList(entry.pronunciations).find(p=>p.type==='ipa')?.text);
    for(const form of asList(entry.forms)){
      const key=normal(form.word);
      if(!legal(key)||key===word||forms.size>=6)continue;
      const t=asList(form.tags),label=t.includes('plural')?'复数':t.includes('past')?(t.includes('participle')?'过去分词':'过去式'):t.includes('participle')?'现在分词':t.includes('third-person')?'第三人称单数':t.includes('comparative')?'比较级':t.includes('superlative')?'最高级':'';
      if(label)forms.set(key,forms.has(key)&&!forms.get(key).includes(label)?forms.get(key)+' / '+label:label);
    }
    function also(terms){
      for(const t of asList(terms).slice(0,20)){
        const key=normal(t.word||t);
        if(!legal(key)||key===word)continue;
        if(key.includes(' ')&&(' '+key+' ').includes(' '+word+' '))phrases.add(key);
        else if(synonyms.size<5)synonyms.add(key);
      }
    }
    also(entry.synonyms);
    const group=asList(entry.senses).slice(0,24);
    let used=0;
    for(const s of group.concat(group.flatMap(s=>asList(s.subsenses).slice(0,6)))){
      if(asList(s.tags).some(t=>['archaic','obsolete','offensive','vulgar','rare'].includes(t)))continue;
      const def=clean(s.definition);
      const base=def.match(/^(?:plural|simple past(?: tense)?(?: and past participle)?|past participle|present participle|third-person singular simple present(?: indicative)?(?: form)?) of ([a-z'-]+)\.?$/i);
      if(base){lemma ||= normal(base[1]);continue}
      for(const t of asList(s.translations)){
        if(!['cmn','zh','zh-cn','zh-hans'].includes(t.language?.code))continue;
        const zh=clean(t.word).split(/\s*[/／]\s*/).at(-1);
        if(han.test(zh)&&zh.length<28&&gloss.size<7)gloss.add(zh);
      }
      also(s.synonyms);
      if(def&&def.length<225&&usage.length<6&&used<2){
        const example=asList(s.examples).map(v=>clean(v.text||v)).find(t=>t.length>5&&t.length<165);
        usage.push([pos,def,example||'']);used++;
      }
    }
    if(gloss.size)senses.push((pos?pos+' ':'')+[...gloss].join('；'));
  }
  if(!senses.length&&!usage.length&&!lemma)return null;
  return {word,phonetic,senses,usage,forms:[...forms],synonyms:[...synonyms].map(w=>[w,'']),phrases:[...phrases].map(w=>[w,'']),provider:'wiki',lemma};
}
export function english(word,signal){
  if(!legal(word))return Promise.resolve(null);
  return shortCache('en:'+word,signal,async()=>parseEnglish(await remote(en+encodeURIComponent(word)+'?translations=true',signal,5500),word));
}
function pairs(str){
  return str?str.split(',').map(k=>[k,notes.get(k)?.[0].split('|')[0]||'']):[];
}
export function examNote(word){
  const m=notes.get(word);
  if(!m)return null;
  return {word,phonetic:m[1]||'',senses:m[0].split('|'),related:pairs(m[2]),phrases:pairs(m[3]),provider:'exam'};
}
function baseFrom(row){
  const text=row?.senses?.join(' ')||'';
  return row?.lemma||text.match(/\b([a-z'-]+)\s*的(?:复数|过去式|过去分词|现在分词|第三人称单数)/i)?.[1]?.toLowerCase();
}
const usable=row=>{if(!row?.senses?.length&&!baseFrom(row))throw Error('无中文释义');return row};
export async function lookup(input,{signal,batch=false,root=true}={}){
  const word=normal(input).replace(/^[“"(]+|[.,?!:;)”"]+$/g,'').replace(/'s$/,'');
  if(!legal(word))return null;
  signal?.throwIfAborted();
  const note=examNote(word);
  // One provider per bulk item unless it misses. In single lookup, allow the
  // fastest complete response to render while richer usage loads separately.
  let hit,failed=false;
  const first=chinese(word,signal);
  const second=()=>english(word,signal);
  if(batch){
    hit=await first.catch(()=>{failed=true});
    if(!hit&&!signal?.aborted)hit=await second().catch(()=>{failed=true});
  }else{
    const jobs=[first,second()];
    try{hit=await Promise.any(jobs.map(p=>p.then(usable)))}
    catch{
      const settled=await Promise.allSettled(jobs);
      failed=settled.some(r=>r.status==='rejected');
      hit=settled[1].value;
    }
  }
  signal?.throwIfAborted();
  const base=baseFrom(hit);
  if(root&&base&&base!==word&&legal(base)&&!note){
    const original=await lookup(base,{signal,batch,root:false}).catch(()=>null);
    signal?.throwIfAborted();
    if(original)return original;
  }
  if(!hit?.senses?.length){
    if(note)return {...note,unavailable:failed};
    if(failed&&!hit)throw Error('在线词典暂时无法连接');
    return hit?.usage?.length?hit:null;
  }
  return {...hit,phonetic:hit.phonetic||note?.phonetic||'',related:note?.related||[],phrases:note?.phrases?.length?note.phrases:hit.phrases||[]};
}
export function prefixOf(raw){
  const input=raw.normalize('NFKC').trim().toLowerCase().replace(/[’‘]/g,"'");
  return input.length<=44&&/^[a-z]+(?:[ '-][a-z]+){0,3}['-]?$/.test(input)?input:'';
}
export function instant(prefix,book){
  const result=new Map();
  const add=(word,gloss)=>{if(word.startsWith(prefix)&&result.size<8)result.set(word,gloss)};
  for(const [key,row] of book){add(key,row.senses[0]);if(result.size>=5)break}
  for(const [word,[meaning]] of notes)if(!result.has(word))add(word,meaning.split('|')[0]);
  return [...result];
}
export async function suggestions(prefix,signal){
  if(!prefix||prefixOf(prefix)!==prefix)return [];
  return shortCache('prefix:'+prefix,signal,async()=>{
    const params=new URLSearchParams({q:prefix,type:'word',page:1,per_page:12});
    const open=new URLSearchParams({
      action:'query',format:'json',formatversion:'2',generator:'prefixsearch',gpssearch:prefix,
      gpslimit:22,prop:'categories',clcategories:'Category:English lemmas|Category:English non-lemma forms',
      cllimit:50,origin:'*'
    });
    const parse=rows=>{
      const hits=[];
      for(const r of asList(rows)){
        const term=normal(r.word||r);
        if(!legal(term)||!term.startsWith(prefix))continue;
        hits.push([term,parseGloss(r.jbjs)[0]||'']);
      }
      if(!hits.length)throw Error('没有联想结果');
      return hits;
    };
    // The two services have different regional availability. Stop the slower
    // request once enough matches arrive, and cancel both on the next keystroke.
    const local=new AbortController(),stop=()=>local.abort();
    signal?.throwIfAborted();signal?.addEventListener('abort',stop,{once:true});
    try{
      return await Promise.any([
        remote(cn+'search?'+params,local.signal,2750).then(d=>parse(d?.words?.data||d?.words||d?.list||d)),
        remote(wiki+'?'+open,local.signal,3200).then(d=>parse(
          asList(d?.query?.pages).filter(p=>p.categories?.length)
            .sort((a,b)=>a.index-b.index).map(p=>p.title)
        ))
      ]);
    }finally{stop();signal?.removeEventListener('abort',stop)}
  }).catch(()=>[]);
}
