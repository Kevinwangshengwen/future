import {reading} from './reading.js';
import {fetchExamples} from './examples.js';

function node(tag,cls,text){
  const n=document.createElement(tag);
  n.className=cls;
  if(text)n.textContent=text;
  return n;
}
export function marked(text,word){
  const line=node('p','sentence');
  line.lang='en';
  const term=word.replace(/[.*+?^$}{()|[\]\\]/g,'\\$&').replace(/'/g,"['’]");
  const regex=new RegExp('\\b'+term+'(?:s|es|d|ed|ing)?\\b','gi');
  let i=0;
  for(const m of text.matchAll(regex)){
    line.append(text.slice(i,m.index),node('b','target',m[0]));
    i=m.index+m[0].length;
  }
  line.append(text.slice(i));
  return line;
}
export function attribution(word,provider){
  const box=node('div','credit');
  function link(name,url){
    const a=node('a','',name);
    a.href=url;a.target='_blank';a.rel='noreferrer noopener';
    box.append(a);
  }
  if(provider==='wiki'){
    link('Wiktionary','https://en.wiktionary.org/wiki/'+encodeURIComponent(word));
    box.append(' · ');
    link('FreeDictionaryAPI.com','https://freedictionaryapi.com/');
    box.append(' · ');
    link('CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/');
  }else if(provider==='3325')link('3325 英语词典','https://3325.cn/dict/'+encodeURIComponent(word));
  return box;
}
export function showExamples(box,entry,{online=false,signal,compact=false,updated}={}){
  const word=entry.word;
  const local=reading.get(word)||[];
  function render(rows){
    if(!rows.length)return;
    const section=node('section','examples');
    if(!compact)section.append(node('h3','',rows[0][2]?'双语例句':'例句'));
    for(const [pos,en,zh,source] of rows){
      const pair=node('div','pair'),line=marked(en,word);
      if(pos)line.prepend(node('i','',pos));
      pair.append(line);if(zh)pair.append(node('p','zh',zh));
      if(source)pair.append(node('div','credit',source));
      section.append(pair);
    }
    if(!compact&&rows.length>2){
      const more=node('details','additional'),summary=node('summary','','更多例句');
      more.append(summary,...[...section.children].slice(3));
      section.append(more);
    }
    box.replaceChildren(section);
    updated?.();
  }
  const existing=entry.examples?.length?entry.examples:local;
  render(existing);
  if(!online||signal?.aborted)return;
  if(!existing.length)box.textContent='正在查找例句…';
  fetchExamples(word,signal).then(async rows=>{
    if(!rows.length&&!existing.length&&!signal?.aborted)rows=await fetchExamples(word,signal,true);
    if(signal?.aborted||!box.isConnected)return;
    const examples=[],seen=new Set();
    for(const example of [...local,...rows,...existing]){
      if(!seen.has(example[1]))examples.push(example);
      seen.add(example[1]);
    }
    if(examples.length){
      entry.examples=examples.slice(0,4);
      render(entry.examples);
    }else{
      box.textContent=compact?'暂未找到双语例句。':'';
      updated?.();
    }
  });
}
