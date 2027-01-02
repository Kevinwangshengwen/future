import {lookup,examNote} from './dict.js?v=2';
export function splitInput(raw){
  const input=raw.normalize('NFKC').replace(/[’‘]/g,"'").replace(/[‐‑]/g,'-');
  const output=[];
  for(let line of input.split(/[\n\r]+/)){
    line=line.replace(/^\s*(?:[•·*\-]+\s*|\(?\d+\)?[.、:)]?\s*)/,'').trim();
    const pair=/[\u3400-\u9fff]/.test(line)&&line.match(/^([a-zA-Z'\- ]+?)\s*(?:[\t:=—–]| - |\s+(?=(?:[a-z]{1,5}\.)?\s*[\u3400-\u9fff]))\s*(.*[\u3400-\u9fff].*)$/);
    if(pair && !/[,;，；、]/.test(pair[1])){
      output.push({word:pair[1].trim().toLowerCase().replace(/\s+/g,' '),meaning:pair[2].trim()});continue;
    }
    for(const part of line.split(/[,;、\t|/]+/)){
      const word=(part.match(/[a-z]+(?:['-][a-z]+)*/ig)||[]).join(' ').toLowerCase();
      if(word)output.push({word});
    }
  }
  return output;
}
// Split large lists locally. Never try every n-gram of pasted prose online.
export async function organize(raw,original,stale=()=>false,{signal,progress}={}){
  const items=splitInput(raw),parts=[],cache=new Map(),rows=new Map();
  let duplicates=0,done=0;
  const cancelled=()=>stale()||signal?.aborted;
  function find(word){
    if(original.has(word))return original.get(word);
    if(!cache.has(word)){
      cache.set(word,lookup(word,{signal,batch:true}).catch(()=>({word,senses:[],unavailable:true})));
    }
    return cache.get(word);
  }
  function splitWords(word){
    const words=word.split(' '),terms=[];
    for(let i=0;i<words.length;){
      let n=Math.min(6,words.length-i);
      while(n>1){
        const term=words.slice(i,i+n).join(' ');
        if(original.has(term)||examNote(term))break;
        n--;
      }
      terms.push(words.slice(i,i+n).join(' '));
      i+=n;
    }
    return terms;
  }
  async function resolve({word,meaning}){
    if(meaning)return [{word,meaning}];
    const terms=splitWords(word);
    if(terms.length>1&&word.split(' ').length<=4&&new Set(terms).size===terms.length&&!terms.some(t=>t.includes(' '))){
      const whole=await find(word);
      if(whole?.senses?.length)return [{word,match:whole}];
    }
    const found=[];
    for(const term of terms){
      if(cancelled())break;
      found.push({word:term,match:await find(term)});
    }
    return found;
  }
  let index=0;
  async function worker(){
    while(index<items.length&&!cancelled()){
      const j=index++;
      parts[j]=await resolve(items[j]);
      if(!cancelled())progress?.(++done,items.length);
      if(j%40===39)await new Promise(r=>setTimeout(r,0));
    }
  }
  await Promise.all([worker(),worker(),worker()]);
  if(cancelled())return;
  for(const {word,match,meaning} of parts.flat()){
    const key=match?.word||word,existing=original.get(key);
    const entry=existing||match||{word:key,phonetic:'',related:[],phrases:[],senses:[]};
    if(rows.has(key)){
      duplicates++;
      if(meaning&&!existing)rows.get(key).senses=[meaning];
      continue;
    }
    rows.set(key,{...entry,senses:meaning&&!existing?[meaning]:entry.senses,input:word,existing:!!existing});
  }
  return {rows:[...rows.values()],duplicates};
}
export function mix(sequence){
  const array=sequence.slice();
  for(let i=array.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [array[i],array[j]]=[array[j],array[i]];
  }
  return array;
}
