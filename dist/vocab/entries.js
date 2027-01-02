import {lookup} from './dict.js';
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
export async function organize(raw,original,stale=()=>false){
  const items=splitInput(raw),results=new Map(),parts=[];
  let duplicates=0;
  const cache=new Map();
  async function find(word){
    if(!cache.has(word)){
      const request=lookup(word).catch(()=>{throw Error('词库暂时无法载入，请检查网络再重试')});
      cache.set(word,request);
    }
    return cache.get(word);
  }
  // Keep recognized phrases intact. For space-separated lists, match longest first.
  async function resolve(item){
    const {word,meaning}=item;
    const words=word.split(' ');
    const match=original.get(word)|| (words.length<=6 && await find(word));
    if(match||meaning||words.length===1)return [{word,match,meaning}];
    const found=[];
    for(let i=0;i<words.length;){
      if(stale())return [];
      for(let n=Math.min(6,words.length-i);n>=1;n--){
        const term=words.slice(i,i+n).join(' ');
        const hit=original.get(term)||await find(term);
        if(hit||n===1){found.push({word:term,match:hit}); i+=n;break}
      }
      if(i%30===0)await new Promise(r=>setTimeout(r,0));
    }
    return found;
  }
  const order=items.map((_,i)=>i).sort((a,b)=>items[a].word<items[b].word?-1:1);
  for(let i=0;i<order.length;i+=5){
    if(stale())return;
    await Promise.all(order.slice(i,i+5).map(async j=>parts[j]=await resolve(items[j])));
    if(i%50===45)await new Promise(r=>setTimeout(r,0));
  }
  for(const {word,match,meaning} of parts.flat()){
    const key=match?.word||word;
    const existing=original.get(key);
    const entry=existing||match||{word:key,phonetic:'',related:[],phrases:[],senses:[]};
    if(results.has(key)){
      duplicates++;
      if(meaning&&!existing)results.get(key).senses=[meaning];
      continue;
    }
    results.set(key,{...entry,senses:meaning&&!existing?[meaning]:entry.senses,input:word,existing:!!existing});
  }
  return {rows:[...results.values()],duplicates};
}
export function mix(sequence){
  const array=sequence.slice();
  for(let i=array.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [array[i],array[j]]=[array[j],array[i]];
  }
  return array;
}
