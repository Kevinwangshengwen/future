import {owner,list,historyFor,add,insert,update} from './book.js?v=2';
import {organize,mix} from './entries.js?v=4';
import {lookup,english,prefixOf,instant,suggestions,examNote} from './dict.js?v=2';
import {showExamples,attribution,marked} from './reading-view.js';

const $=id=>document.getElementById(id);
const field=$('q'),out=$('results'),items=$('items'),page=$('page'),study=$('study');
const labels=['不认识','不确定','认识'];
const account=owner(),preference='pp.words.mode:'+account;
const mode=()=>localStorage.getItem(preference)||'en';
let saved=new Map(),request=0,delayed,notice,limit=60,editing,showing,game,auto;
const fmt=t=>new Date(t).toLocaleString('zh-CN',{month:'numeric',day:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit'});
const clock=row=>row.last?'上次复习 '+fmt(row.last):'尚未复习';
function el(tag,cls,text){
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(text!==undefined)node.textContent=text;
  return node;
}
function toast(text){
  clearTimeout(notice);
  $('toast').hidden=false;
  $('toast').textContent=text;
  notice=setTimeout(()=>$('toast').hidden=true,2350);
}
function issue(err){
  toast(err instanceof DOMException?'浏览器存储不可用，请检查剩余空间或网站权限':err.message||'暂时无法保存，请重试');
}
function button(label,handler,cls='flat'){
  const b=el('button',cls,label);
  b.type='button';b.onclick=handler;
  return b;
}
function speaker(word){
  if(!('speechSynthesis' in window))return null;
  const b=button('',()=>{
    speechSynthesis.cancel();
    const voice=new SpeechSynthesisUtterance(word);
    voice.lang='en-GB';voice.rate=.87;
    voice.onerror=e=>{if(!['canceled','interrupted'].includes(e.error))toast('此设备暂时无法发音')};
    speechSynthesis.speak(voice);
  },'icon play');
  b.setAttribute('aria-label','朗读 '+word);
  b.innerHTML='<svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6M19 6q6 6 0 12"/></svg>';
  return b;
}
function sound(parent,word){const b=speaker(word);if(b)parent.append(b)}
function senses(entry){
  const ul=el('ul','senses');
  for(const s of entry.senses){
    const line=el('li'),m=s.match(/^([a-z]{1,7}\.)\s*(.*)/i);
    if(m)line.append(el('i','',m[1]),m[2]);else line.textContent=s;
    ul.append(line);
  }
  return ul;
}
function extras(parent,title,arr){
  if(!arr?.length)return;
  const block=el('section','pairs');block.append(el('h3','',title));
  for(const [term,gloss] of arr){
    const p=el('p');p.append(button(term,()=>query(term),''),el('span','',gloss));block.append(p);
  }
  parent.append(block);
}
function moreUsage(parent,word,info,entry){
  if(!info)return;
  if(info.usage?.length){
    const usage=el('details','usage');
    usage.open=!entry.senses.length;
    usage.append(el('summary','','英文释义与用法'));
    for(const [pos,meaning,example] of info.usage){
      const part=el('div','pair'),line=el('p');
      line.lang='en';if(pos)line.append(el('i','',pos));line.append(meaning);
      part.append(line);
      if(example)part.append(marked(example,word));
      usage.append(part);
    }
    parent.append(usage);
  }
  extras(parent,'词形变化',info.forms);
  extras(parent,'近义词',info.synonyms);
  if(!entry.phrases?.length)extras(parent,'常用短语',info.phrases);
  if(entry.provider!=='wiki')parent.append(attribution(word,'wiki'));
}
function details(row,signal){
  const box=el('div','content'),current=saved.get(row.word),entry=signal?row:(current||row);
  const head=el('header','wordHead'),name=el('div','wordLine');
  name.append(el('h2','',entry.word));sound(name,entry.word);
  head.append(name);
  if(current)head.append(el('span','meta','已收录'));
  box.append(head);
  if(entry.phonetic){
    const us=entry.american&&entry.american!==entry.phonetic;
    box.append(el('div','pron',(us?'英  ':'')+'/'+entry.phonetic.replace(/^\/|\/$/g,'')+'/'+(us?'　美  /'+entry.american+'/':'')));
  }
  if(row.input&&row.input!==row.word)box.append(el('p','meta',row.input+' 的原形'));
  if(entry.senses.length){
    const main=entry.senses.slice(0,4).map(s=>s.split('；').slice(0,5).join('；'));
    box.append(senses({senses:main}));
    if(main.join()!==entry.senses.join()){
      const all=el('details','fullSenses');
      all.append(el('summary','','完整释义'),senses(entry));box.append(all);
    }
  }
  else if(!entry.unavailable)box.append(el('p','meta','暂未找到中文释义，可以自己填写。'));
  if(entry.unavailable){
    const msg=el('p','meta',entry.senses.length?'在线词典暂时无法连接，当前显示已有释义。':'在线词典暂时无法连接。');
    msg.append(button('重试',()=>query(row.input||row.word)));
    box.append(msg);
  }
  if(current&&signal&&current.senses.join()!==entry.senses.join())box.append(el('p','source','我记的释义　'+current.senses.join('　')));
  const note=signal?examNote(entry.word):null;
  if(note&&entry.provider!=='exam'&&note.senses.join()!==entry.senses.join()){
    const displayed=[...entry.senses,...(current?.senses||[])].join('；').replace(/[a-z]+\.\s*/gi,'').split('；');
    const extra=note.senses.map(s=>{
      const [,pos,meaning]=s.match(/^([a-z]+\.\s*)?(.*)$/);
      const missing=meaning.split('；').filter(g=>!displayed.includes(g));
      return missing.length?(pos||'')+missing.join('；'):'';
    }).filter(Boolean);
    if(extra.length)box.append(el('p','source','考试常用义　'+extra.join('　')));
  }
  const bar=el('div','controls');
  if(!current&&entry.senses.length)bar.append(button('加入单词本',async e=>{
    const target=e.currentTarget;
    target.disabled=true;
    try{const fresh=await add(entry);await refresh();toast(fresh?'已加入单词本':'已收录，保留原有记录')}
    catch(error){issue(error);target.disabled=false}
  },'action'));
  bar.append(button(current||entry.senses.length?'编辑释义':'填写释义',()=>edit(current||entry),current||entry.senses.length?'flat':'action'));
  if(current&&!signal)bar.append(button('在线查词',()=>choose(current.word)));
  if(current)bar.append(button('移除',async()=>{
    if(!confirm('从本机单词本移除 “'+entry.word+'” 和它的复习记录？'))return;
    try{await update(current,'delete');showing=null;await refresh();toast('已移除')}catch(error){issue(error)}
  },'flat danger'));
  box.append(bar);
  const examples=el('div','exampleArea');
  box.append(examples);
  if(entry.senses.length||entry.usage?.length)showExamples(examples,entry,{online:!!signal,signal});
  extras(box,'派生词与相关词',entry.related);
  extras(box,'常用短语',entry.phrases);
  box.append(attribution(entry.word,entry.provider));
  if(signal&&!entry.unavailable){
    const more=el('div');box.insertBefore(more,box.lastElementChild);
    english(entry.word,signal).then(info=>{
      if(!signal.aborted&&box.isConnected)moreUsage(more,entry.word,info,entry);
    }).catch(()=>{});
  }
  if(current?.origin){
    const src=el('div','source');
    if(current.origin.sentence)src.append(el('p','',current.origin.sentence));
    if(current.origin.source)src.append(el('p','',current.origin.source));
    if(src.childNodes.length)box.append(src);
  }
  if(current){
    const stats=el('div','summary'),total=current.counts.reduce((a,b)=>a+b,0);
    stats.append(el('div','', '复习 '+total+' 次　'+labels.map((s,i)=>s+' '+current.counts[i]).join('　')));
    if(total){
      const more=el('details'),log=el('ol');
      more.append(el('summary','',clock(current)),log);
      more.ontoggle=async()=>{
        if(more.open&&!log.children.length){
          try{
            for(const r of await historyFor(entry.word))log.append(el('li','',fmt(r.time)+'　'+labels[r.grade]));
            if(total>30)log.append(el('li','meta','显示最近 30 次'));
          }catch(error){issue(error)}
        }
      };
      stats.append(more);
    }
    box.append(stats);
  }
  return box;
}

function edit(row,apply){
  const choices=$('choices'),field=$('meaning');
  const id=editing={row,apply};
  $('meaning').setCustomValidity('');
  $('meaning').oninput=()=>field.setCustomValidity('');
  $('editTitle').textContent=row.word;
  $('apply').textContent=apply||saved.has(row.word)?'保存':'保存并加入';
  field.value=row.senses.join('\n');
  choices.replaceChildren();
  $('editor').showModal();
  if(!field.value)field.focus();
  lookup(row.word).then(info=>{
    if(!info||editing!==id)return;
    const options=[...new Set([...info.senses,...(examNote(row.word)?.senses||[]),...row.senses].flatMap(s=>{
      const [,pos,gloss]=s.match(/^([a-z]+\.\s*)?(.*)$/);
      return gloss.split(/[；;]/).filter(Boolean).map(g=>(pos||'')+g.trim());
    }))];
    const checked=new Set(row.senses.flatMap(s=>{
      const [,pos,gloss]=s.match(/^([a-z]+\.\s*)?(.*)$/);
      return gloss.split(/[；;]/).filter(Boolean).map(g=>(pos||'')+g.trim());
    }));
    const rebuild=()=>{
      field.setCustomValidity('');
      field.value=Array.from(choices.querySelectorAll('input:checked'),v=>v.value).join('\n');
    };
    if(options.length>1){
      const toggle=button('全选 / 清空',()=>{
        const all=Array.from(choices.querySelectorAll('input'));
        const on=!all.some(i=>i.checked);
        for(const i of all)i.checked=on;
        rebuild();
      });
      choices.append(toggle);
    }
    for(const text of options){
      const label=el('label'),cb=el('input');
      cb.type='checkbox';cb.value=text;cb.checked=checked.has(text);
      cb.onchange=rebuild;
      label.append(cb,text);choices.append(label);
    }
  }).catch(()=>{});
}
$('editForm').onsubmit=async ev=>{
  ev.preventDefault();
  const {row,apply}=editing;
  const selected=$('meaning').value.split('\n').map(s=>s.trim()).filter(Boolean);
  if(!selected.length){$('meaning').setCustomValidity('请勾选或填写要记的释义');$('meaning').reportValidity();return}
  $('apply').disabled=true;
  try{
    if(apply){apply(selected)}
    else{
      if(saved.has(row.word))await update(saved.get(row.word),'edit',selected);
      else await add({...row,senses:selected});
      await refresh();
      toast('已保存');
    }
    $('editor').close();
  }catch(error){$('editor').close();issue(error)}
  finally{$('apply').disabled=false}
};
$('cancel').onclick=()=>$('editor').close();
$('editor').onclose=()=>editing=null;
function filtered(){
  const order=$('sort').value,scope=$('scope').value,t=Date.now();
  const arr=[...saved.values()].filter(row=>
    scope==='all'||(scope==='due'&&row.due<=t)||(scope==='new'&&!row.last)||
    (scope==='no'&&row.counts[0])||(scope==='maybe'&&row.counts[1]));
  return arr.sort((a,b)=>{
    if(order==='az')return a.word.localeCompare(b.word);
    const index=order==='no'?0:order==='maybe'?1:-1;
    return (index>=0?b.counts[index]-a.counts[index]:order==='last'?b.last-a.last:0)
      ||b.created-a.created||a.order-b.order;
  });
}
function renderList(){
  const entries=filtered(),display=mode();
  $('count').textContent=(entries.length===saved.size?'':entries.length+' / ')+saved.size;
  $('start').hidden=!saved.size;
  $('start').disabled=!entries.length;
  $('collection').hidden=!!field.value.trim()||!saved.size;
  $('options').lastChild.textContent=$('scope').value!=='all'?$('scope').selectedOptions[0].text:'筛选与排序';
  for(const b of $('language').children)b.setAttribute('aria-pressed',String(display===b.dataset.mode));
  items.replaceChildren();
  if(!entries.length)items.append(el('p','none','此范围内还没有单词'));
  for(const entry of entries.slice(0,limit)){
    const li=el('div','row'),label=el('span'),numbers=el('span','counts');
    const text=entry.senses.join('　');
    label.append(el('span',display==='zh'?'name cn':'name',display==='zh'?text:entry.word));
    if(display==='both')label.append(el('span','translation',text));
    numbers.append(el('span','',entry.counts[0]),el('span','',entry.counts[1]));
    const toggle=button('',()=>{
      if(showing===entry.word)showing=null;
      else showing=entry.word;
      renderList();
    },'expand');
    toggle.append(label,numbers);toggle.setAttribute('aria-expanded',String(showing===entry.word));
    li.append(toggle);
    if(showing===entry.word)li.append(details(entry));
    items.append(li);
  }
  $('more').hidden=entries.length<=limit;
}
$('options').onclick=()=>{$('filters').hidden=!$('filters').hidden};
$('scope').onchange=$('sort').onchange=()=>{limit=60;renderList()};
$('reset').onclick=()=>{$('scope').value='all';$('sort').value='newest';renderList()};
$('more').onclick=()=>{limit+=60;renderList()};
$('language').onclick=e=>{
  if(e.target.dataset.mode){localStorage.setItem(preference,e.target.dataset.mode);showing=null;renderList()}
};
function batch(result){
  const {rows,duplicates}=result;
  const summary=el('div','listHead'),info=el('div','meta'),body=el('div','batch');
  const selected=()=>rows.filter(r=>!r.existing&&r.senses.length&&!r.skip);
  const commit=button('全部加入',async()=>{
    commit.disabled=true;
    try{
      const savedCount=await insert(selected());
      await refresh();toast('已加入 '+savedCount+' 个词条');
    }catch(error){issue(error);commit.disabled=false}
  },'action');
  const describe=()=>{
    const known=rows.filter(r=>r.existing).length,unknown=rows.filter(r=>!r.senses.length).length;
    info.textContent=['共 '+rows.length+' 个词条',duplicates?'已去重 '+duplicates:'',known?'已收录 '+known:'',unknown?'待补释义 '+unknown:''].filter(Boolean).join(' · ');
    const count=selected().length;
    commit.disabled=!count;
    commit.textContent=count?'加入单词本 · '+count:'暂无可加入的词';
  };
  describe();summary.append(info,commit);out.replaceChildren(summary,body);
  let n=0;
  function renderRow(row,li){
    li.replaceChildren();
    const label=el('label'),line=el('span'),cb=el('input');
    cb.type='checkbox';cb.disabled=row.existing||!row.senses.length;cb.checked=!cb.disabled&&!row.skip;
    cb.onchange=()=>{row.skip=!cb.checked;describe()};
    line.append(el('span','name',row.word),el('span','translation',row.senses.join('　')||'未找到释义'));
    label.append(cb,line);li.append(label);
    if(row.provider==='wiki')line.append(attribution(row.word,row.provider));
    if(row.existing)li.append(el('span','meta','已收录'));
    else li.append(button(row.senses.length?'编辑':'补充释义',()=>edit(row,values=>{
      row.senses=values;row.skip=false;renderRow(row,li);describe();
    })));
  }
  const more=button('显示更多',()=>{
    for(const row of rows.slice(n,n+60)){const li=el('div','row');renderRow(row,li);body.append(li)}
    n+=60;more.hidden=n>=rows.length;
  });
  out.append(more);more.click();
}
function resize(){
  field.style.height='auto';
  field.style.height=Math.min(160,Math.max(42,field.scrollHeight))+'px';
}
const hints=$('hints');
let active=-1,choices=[],controller,waiting=false,lastPaste,previousInput='';
function hideHints(){
  hints.hidden=true;
  hints.replaceChildren();
  active=-1;choices=[];
  field.setAttribute('aria-expanded','false');
  field.removeAttribute('aria-activedescendant');
}
function cancel(){
  clearTimeout(delayed);
  controller?.abort();
  waiting=false;
  request++;
  hideHints();
}
function choose(term){
  field.blur();
  query(term);
}
function showHints(prefix,list){
  if(document.activeElement!==field||prefix!==prefixOf(field.value))return;
  const focused=choices[active]?.[0],hits=new Map();
  for(const [term,meaning] of list){
    if(!hits.has(term)||!hits.get(term))hits.set(term,meaning);
  }
  // Exact matches first, then likely single words, then phrases.
  const score=w=>w===prefix?0:w.includes(' ')?2:1;
  const ranked=[...hits].sort(([a],[b])=>score(a)-score(b)).slice(0,6);
  hideHints();
  if(!ranked.length)return;
  choices=ranked;
  active=choices.findIndex(([w])=>w===focused);
  for(const [i,[word,gloss]] of choices.entries()){
    const option=el('div','option'),name=el('span','completion');
    name.lang='en';name.append(word.slice(0,prefix.length),el('b','',word.slice(prefix.length)));
    option.id='suggest-'+i;option.setAttribute('role','option');
    option.setAttribute('aria-label',word+(gloss?' '+gloss:''));
    option.append(name,el('span','hintGloss',gloss.split('；').slice(0,2).join('；')));
    const arrow=el('span','arrow','↗');arrow.setAttribute('aria-hidden','true');option.append(arrow);
    option.onmousedown=e=>e.preventDefault();
    option.onclick=()=>choose(word);
    hints.append(option);
  }
  hints.hidden=false;
  field.setAttribute('aria-expanded','true');
  highlight();
}
function highlight(){
  for(const [i,item] of Array.from(hints.children).entries())item.setAttribute('aria-selected',String(i===active));
  if(active>=0){
    const item=hints.children[active];
    field.setAttribute('aria-activedescendant',item.id);
    item.scrollIntoView({block:'nearest'});
  }else field.removeAttribute('aria-activedescendant');
}
function startHints(prefix,signal){
  waiting=true;
  const quick=instant(prefix,saved);
  if(quick.length)showHints(prefix,quick);
  delayed=setTimeout(async()=>{
    const results=await suggestions(prefix,signal);
    if(signal.aborted||!waiting)return;
    if(results.length)showHints(prefix,[...quick,...results]);
    if(hints.hidden){
      out.hidden=false;
      out.replaceChildren(button('查询 “'+prefix+'”',()=>choose(prefix)));
    }
  },230);
}
function query(raw,immediate=true,pasted=false){
  cancel();
  previousInput=raw;
  lastPaste=pasted?raw:undefined;
  controller=new AbortController();
  const {signal}=controller,id=request;
  if(raw!==field.value)field.value=raw;
  resize();
  const input=raw.trim(),prefix=prefixOf(raw);
  if(input&&window.scrollY>field.getBoundingClientRect().height)window.scrollTo(0,0);
  $('clear').hidden=!raw;
  out.hidden=!input;out.replaceChildren();
  $('collection').hidden=!!input||!saved.size;
  $('examples').hidden=!!input||!!saved.size;
  page.classList.toggle('empty',!input&&!saved.size);
  $('foot').hidden=!input&&!saved.size;
  if(!input)return;
  if(!immediate&&prefix){
    out.hidden=true;
    startHints(prefix,signal);
    return;
  }
  const status=el('p','meta','正在查询…');
  status.setAttribute('role','status');out.append(status);
  delayed=setTimeout(async()=>{
    try{
      if(!/[a-z]/i.test(input.normalize('NFKC'))){
        const hits=[...saved.values()].filter(r=>r.senses.some(s=>s.includes(input)));
        if(!hits.length)out.replaceChildren(el('p','meta','单词本中没有相符的释义，请输入英文查词。'));
        else out.replaceChildren(...hits.slice(0,30).map(row=>details(row)));
        return;
      }
      const one=prefix||(/^[a-zA-Z][a-zA-Z ’'-]{0,58}[a-zA-Z]$/.test(input)&&input.split(' ').length<=6?input.toLowerCase():'');
      if(one&&(!pasted||examNote(one))){
        let hit,failed=false;
        try{hit=await lookup(one,{signal})}catch{failed=true}
        if(signal.aborted)return;
        const row=hit||saved.get(one)||{word:one,senses:[]};
        out.replaceChildren(details({...row,input:one,unavailable:row.unavailable||failed},signal));
        return;
      }
      const result=await organize(input,saved,()=>request!==id,{signal,progress:(n,total)=>{
        if(total>1)status.textContent='正在整理 '+n+' / '+total;
      }});
      if(id!==request||!result)return;
      if(!result.rows.length)out.replaceChildren(el('p','meta','请输入英文单词或短语'));
      else if(result.rows.length===1){
        const row=result.rows[0];
        out.replaceChildren(details(row,one&&!row.existing?signal:undefined));
      }
      else batch(result);
    }catch(error){
      if(request===id)out.replaceChildren(el('p','meta',error.message),button('重试',()=>query(raw,true,pasted)));
    }
  },immediate?0:320);
}
field.oninput=e=>{
  if(e.isComposing)return;
  // Keyboard shortcuts and some mobile keyboards insert a whole list as insertText.
  const paste=/\s/.test(field.value.trim())&&(
    e.inputType==='insertFromPaste'||e.inputType==='insertFromDrop'||
    /\S\s+\S/.test(e.data||'')||field.value.length-previousInput.length>2
  );
  query(field.value,paste,paste);
};
field.oncompositionstart=cancel;
field.oncompositionend=()=>query(field.value,false);
field.onkeydown=e=>{
  if(e.isComposing||e.keyCode===229)return;
  if(!hints.hidden&&['ArrowDown','ArrowUp'].includes(e.key)){
    e.preventDefault();
    active=e.key==='ArrowDown'?(active+1)%choices.length:active<=0?choices.length-1:active-1;
    highlight();
  }else if(e.key==='Escape'&&waiting){
    e.stopPropagation();e.preventDefault();cancel();
  }else if(e.key==='Enter'&&!e.shiftKey){
    e.preventDefault();
    if(active>=0)choose(choices[active][0]);else $('search').requestSubmit();
  }else if(e.key==='Tab'&&waiting)cancel();
};
field.onfocus=()=>{if(field.value&&out.hidden&&!waiting&&prefixOf(field.value))query(field.value,false)};
document.addEventListener('pointerdown',e=>{
  if(waiting&&!hints.contains(e.target)&&!$('search').contains(e.target))cancel();
});
$('search').onsubmit=e=>{
  e.preventDefault();
  field.blur();
  query(field.value,true,lastPaste===field.value);
};
$('clear').onclick=()=>{query('');field.focus()};
$('examples').onclick=e=>{if(e.target.tagName==='BUTTON')choose(e.target.textContent)};
async function refresh(){
  const rows=await list();
  saved=new Map(rows.map(r=>[r.word,r]));
  renderList();if(!waiting)query(field.value,true,lastPaste===field.value);
}

// Consecutive shuffled decks have no immediate repeat when there are at least two words.
function draw(){
  if(!game.deck.length){
    game.deck=mix(game.pool);
    if(game.deck.length>1&&game.deck.at(-1)===game.word)game.deck.unshift(game.deck.pop());
  }
  game.word=game.deck.pop();
  game.revealed=false;game.rated=false;drawCard();
}
function drawCard(){
  const row=saved.get(game.word),zh=mode()==='zh',card=$('card');
  $('progress').textContent='已复习 '+game.count+' 个';
  $('undo').disabled=!game.undo||game.busy;
  const front=el('div','front'+(zh&&!game.revealed?' cn':''));
  const term=el('strong','',zh&&!game.revealed?row.senses.join('　'):row.word);
  front.append(term);
  if(!zh||game.revealed)sound(front,row.word);
  if(game.revealed){
    if(row.phonetic)front.append(el('p','pron','/'+row.phonetic.replace(/^\/|\/$/g,'')+'/'));
    front.append(senses(row));
    const sample=el('div','reviewSample');front.append(sample);
    showExamples(sample,{...row,examples:row.examples?.slice(0,1)},{compact:true});
    if(row.provider==='wiki')front.append(attribution(row.word,row.provider));
    if(row.origin?.sentence)front.append(el('p','meta',row.origin.sentence));
  }else{
    const reveal=button('查看释义',()=>{game.revealed=true;drawCard()});
    if(zh)reveal.textContent='查看英文';
    front.append(el('div'));
    front.append(reveal);
  }
  card.replaceChildren(front);card.scrollTop=0;
  $('ratings').hidden=game.rated;
  $('next').hidden=!game.rated;
}
function stop(){
  if(!game)return;
  if(game.busy){game.exit=true;return}
  clearTimeout(auto);
  const scroll=game.scroll;game=null;study.hidden=true;page.hidden=false;window.scrollTo(0,scroll);
  window.speechSynthesis?.cancel();
  renderList();
  if(location.hash==='#review')history.back();
}
$('start').onclick=()=>{
  const pool=filtered().map(r=>r.word);
  if(!pool.length||game)return;
  if(waiting){cancel();query('')}
  game={pool,deck:[],count:0,busy:false,scroll:window.scrollY};
  window.speechSynthesis?.cancel();
  history.pushState(null,'','#review');
  page.hidden=true;study.hidden=false;$('toast').hidden=true;
  draw();
};
window.addEventListener('popstate',()=>{
  if(game)stop();
  else if(location.hash==='#review')history.replaceState(null,'',location.pathname);
});
$('exit').onclick=stop;
function next(){if(!game||game.busy||!game.rated)return;clearTimeout(auto);draw()}
$('next').onclick=next;
async function rate(grade){
  if(!game||game.busy||game.rated)return;
  const old=saved.get(game.word);
  game.busy=true;
  try{
    const updated=await update(old,'rate',grade);
    saved.set(old.word,updated);
    game.undo={old,updated};game.count++;game.rated=game.revealed=true;
    if(grade===2)auto=setTimeout(next,1100);
  }catch(error){issue(error);game.exit=true}
  game.busy=false;
  if(game.exit){stop();await refresh();return}
  drawCard();
}
$('ratings').onclick=e=>{if(e.target.dataset.rate!==undefined)rate(+e.target.dataset.rate)};
async function undo(){
  if(!game||game.busy||!game.undo)return;
  clearTimeout(auto);game.busy=true;
  const {old,updated}=game.undo;
  try{
    const restored=await update(updated,'undo',old);
    saved.set(old.word,restored);
    if(!game.rated)game.deck.push(game.word);
    game.word=old.word;game.undo=null;game.revealed=game.rated=false;game.count--;
  }catch(error){issue(error);game.exit=true}
  game.busy=false;
  if(game.exit){stop();await refresh();return}
  drawCard();
}
$('undo').onclick=undo;
document.addEventListener('keydown',e=>{
  if($('editor').open||e.isComposing||e.repeat)return;
  if(e.key==='Escape'){if(game)stop();else if(field.value)query('');return}
  if(!game)return;
  if(['1','2','3'].includes(e.key)){rate(+e.key-1);return}
  if(e.key===' '&&!e.target.closest('button')){
    e.preventDefault();
    if(game.rated)next();else{game.revealed=true;drawCard()}
  }
});
function guard(){
  if(owner()!==account){page.hidden=study.hidden=true;location.reload()}
}
addEventListener('storage',guard);
addEventListener('pageshow',e=>{guard();if(e.persisted&&!game)refresh().catch(issue)});
addEventListener('pagehide',()=>{cancel();clearTimeout(auto);window.speechSynthesis?.cancel()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){guard();if(!game&&!$('editor').open&&!field.value)refresh().catch(issue)}});
if(location.hash==='#review')history.replaceState(null,'',location.pathname);
refresh().catch(issue);
