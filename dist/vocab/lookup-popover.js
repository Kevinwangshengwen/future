// Mounted only while a definition is open. The shadow tree keeps the answer
// desk and reader dialog's delegated button handlers/styles out of the card.
const template = `
<style>
:host{all:initial;display:block;position:fixed!important;inset:0!important;margin:0!important;padding:0!important;border:0!important;pointer-events:none!important;background:transparent!important;width:100%!important;height:100%!important;overflow:visible!important;z-index:2147483600!important;color:#192333;--blue:#0961be;--soft:#eaf3ff;--line:#dfe5ec;--muted:#5e6c7f;--base:#fff;--sub:#f2f5f8;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;-webkit-tap-highlight-color:transparent}
:host([dark]){color:#f1f4f8;--blue:#92c3ff;--soft:#273f59;--line:#44505e;--muted:#b6c3d2;--base:#212932;--sub:#303945}
:host::backdrop{pointer-events:none;background:transparent}
*{box-sizing:border-box}
[hidden]{display:none!important}
mark{position:absolute;background:#579aff42;border-radius:3px;box-shadow:0 0 0 1px #416cba60}
section{position:absolute;pointer-events:auto;display:flex;flex-direction:column;overflow:auto;overscroll-behavior:contain;background:var(--base);border:1px solid var(--line);border-radius:18px;box-shadow:0 12px 38px #20354f24,0 1px 5px #20354f0d}
header,footer,form{display:flex;flex:none;align-items:center;gap:6px;padding:8px 10px}
header{padding:9px 10px 5px 16px}
header div{flex:1;overflow-wrap:anywhere}
strong{font-size:21px;font-weight:650;line-height:1.22}
small{display:inline-block;font-size:14px;color:var(--muted);padding-left:7px}
button,input{font:inherit;color:inherit;border:0;background:none;margin:0;padding:0}
button{cursor:pointer;border-radius:10px;min-height:36px;padding:0 9px;font-size:14px;color:var(--muted);white-space:nowrap;touch-action:manipulation}
button:focus-visible,input:focus-visible{outline:2px solid var(--blue);outline-offset:-2px}
button:enabled:active{background:var(--sub)}
button:disabled{cursor:default}
header button{font:22px/1 system-ui;width:36px;padding:0;align-self:flex-start}
form{padding:4px 12px 8px}
input{flex:1;min-width:0;border-radius:10px;background:var(--sub);padding:8px 10px}
main{overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;max-height:164px;min-height:34px;padding:0 16px 11px;line-height:1.55;overflow-wrap:anywhere}
p{margin:0}
p+p{margin-top:5px}
details{margin-top:8px;border-top:1px solid var(--line);padding-top:5px;font-size:14px}
summary{color:var(--blue);cursor:pointer;padding:4px 0}
.pair{margin:6px 0 12px}
.target{color:var(--blue)}
.zh,.credit,.credit a{color:var(--muted)}
.credit{font-size:11px;margin-top:6px}
.pair i{margin-right:6px;color:var(--muted)}
em{font-style:normal;font-size:14px;color:var(--muted);margin-right:8px}
footer{border-top:1px solid var(--line);padding:7px 9px;flex-wrap:wrap;gap:2px}
#save,form button{margin-left:auto;background:var(--soft);color:var(--blue);font-weight:550;padding:0 12px}
#save:disabled{background:var(--sub);color:var(--muted)}
#phrase[aria-expanded=true]{color:var(--blue)}
#words{padding:4px 12px 8px;display:flex;gap:4px;flex-wrap:wrap;max-height:108px;overflow:auto;overscroll-behavior:contain}
#words button{min-height:30px;max-width:100%;overflow:hidden;text-overflow:ellipsis;background:var(--sub)}
#words button[aria-pressed=true]{color:var(--blue);background:var(--soft)}
@media(hover:hover){button:enabled:hover{background:var(--sub);color:var(--blue)}}
@media print{:host{display:none!important}}
</style>
<mark hidden></mark>
<section role="region" aria-label="划词释义">
  <header><div><strong lang="en"></strong><small></small></div><button id="close" type="button" aria-label="关闭释义">×</button></header>
  <form hidden><input type="search" lang="en" aria-label="输入英文单词或短语" placeholder="输入英文单词或短语" maxlength="90" autocomplete="off" autocapitalize="off" spellcheck="false" required><button type="submit">查询</button></form>
  <div id="words" hidden></div>
  <main role="status"></main>
  <footer><button id="copy" type="button">复制</button><button id="phrase" type="button" aria-expanded="false" aria-controls="words" hidden>选短语</button><button id="save" type="button" disabled>加入单词本</button></footer>
</section>`;

function context(anchor) {
  const card = anchor.closest('.question-card');
  const title = card?.querySelector('.q-id')?.textContent || anchor.closest('[data-title]')?.dataset.title ||
    anchor.closest('dialog')?.querySelector('#reader-title,#book-title,.ba-bar strong')?.textContent ||
    anchor.closest('#paper')?.querySelector('#paper-meta')?.textContent || document.title;
  const page = anchor.closest('.continuous-pdf-page')?.dataset.page;
  const source = (title + (page ? ' · 第 '+page+' 页' : '')).trim().slice(0,110);
  // Retain only public route parameters, never authentication fragments.
  const url = new URL(location.pathname,location.origin);
  for (const [name,value] of new URLSearchParams(location.search))
    if (/^(subject|course|q|year|stage|view|unit|paper)$/.test(name) && /^[\w-]{1,66}$/.test(value))
      url.searchParams.set(name,value);
  if (card?.id) url.hash = card.id;
  const original = anchor.closest('.part-body,.stem,.exam-text,.question-text,.mcq-question,.solution-steps li');
  const sentence = original?.textContent?.replace(/\s+/g,' ').trim().slice(0,220) || '';
  return {source,sentence,url:url.href};
}

// Keep only the nearest line fragment. A line gap or a wide column gap is a
// boundary, so a selection cannot jump into an adjacent table or question.
function hitTest(rows,anchor,point,touch) {
  const rect = anchor.getBoundingClientRect();
  const px = (point.left-rect.left)/rect.width;
  const py = (point.top-rect.top)/rect.height;
  const slop = touch ? 9 : 3;
  let nearest, best = Infinity;
  for (const row of rows) {
    const {x,y,w,h} = row;
    const dx = Math.max(0,x-px,px-x-w)*rect.width;
    const dy = Math.max(0,y-py,py-y-h)*rect.height;
    const score = dx*dx+dy*dy + .015*Math.abs(py-y-h/2)*rect.height;
    if (score<best && dx<=slop && dy<=slop) { nearest=row; best=score; }
  }
  if (!nearest) return null;
  const cy = nearest.y+nearest.h/2;
  const line = rows.filter(row=>Math.abs(row.y+row.h/2-cy)<.48*Math.min(row.h,nearest.h))
    .sort((a,b)=>a.x-b.x);
  const index = line.indexOf(nearest);
  const adjacent = (a,b) => (b.x-a.x-a.w)*rect.width < 1.35*nearest.h*rect.height;
  let first=index, last=index;
  while (first>0 && index-first<4 && adjacent(line[first-1],line[first])) first--;
  while (last<line.length-1 && last-index<4 && adjacent(line[last],line[last+1])) last++;
  return {line:line.slice(first,last+1),at:index-first,rect};
}

async function translateOnDevice(term) {
  // Never trigger a language pack download or send paper text to a service.
  const opts={sourceLanguage:'en',targetLanguage:'zh'};
  if (await window.Translator?.availability?.(opts)!=='available') return null;
  const translator=await window.Translator.create(opts);
  try {
    const text = (await translator.translate(term)).trim();
    if (/[\u3400-\u9fff]/.test(text))
      return {word:term,phonetic:'设备翻译',senses:[text],related:[],phrases:[]};
  } finally { translator.destroy?.(); }
}

export async function openLookup({anchor,box,term,touch,signal,close,onManual}) {
  const host = document.createElement('pp-word-lookup');
  const root = host.attachShadow({mode:'open'});
  root.innerHTML = template;
  const get = selector => root.querySelector(selector);
  const [panel,title,phonetic,body,copy,save,phrase,words,mark,form,input] =
    ['section','strong','small','main','#copy','#save','#phrase','#words','mark','form','input'].map(get);
  const info = context(anchor);
  if (document.documentElement.dataset.ppTheme==='dark') host.setAttribute('dark','');
  if (host.showPopover) host.popover='manual';
  (anchor.closest('dialog[open]') || document.fullscreenElement || document.body).append(host);
  try { host.showPopover?.(); } catch { host.removeAttribute('popover'); }
  signal.addEventListener('abort',()=>host.remove(),{once:true});
  get('#close').onclick=close;

  function place() {
    if (signal.aborted) return;
    if (!anchor.isConnected) return close();
    const v=window.visualViewport;
    const x=(v?.offsetLeft || 0)+9, y=(v?.offsetTop || 0)+10;
    const width=(v?.width || innerWidth)-18, height=(v?.height || innerHeight)-20;
    panel.style.width=Math.min(320,width)+'px';
    const above=box.top-y-15, belowSpace=y+height-box.bottom-15;
    // Keep the selected word in sight, even in landscape. Long entries scroll
    // inside the definition, leaving the controls at the bottom of the card.
    const minimum=form.hidden && words.hidden ? 150 : 200;
    panel.style.maxHeight=Math.min(height,Math.max(minimum,above,belowSpace))+'px';
    const left=Math.max(x,Math.min(x+width-panel.offsetWidth,(box.left+box.right-panel.offsetWidth)/2));
    const h=panel.offsetHeight;
    const below=box.bottom+15;
    const top=belowSpace>=Math.max(h,165) || above<belowSpace ? below : box.top-15-h;
    panel.style.left=left+'px';
    panel.style.top=Math.max(y,Math.min(top,y+height-h))+'px';
  }
  window.visualViewport?.addEventListener('resize',place,{signal});
  window.visualViewport?.addEventListener('scroll',()=>{
    if (manualMode) place();
    else close();
  },{signal});
  let serial=0, manualMode=false,queryController;
  signal.addEventListener('abort',()=>queryController?.abort(),{once:true});
  function status(message) {
    body.textContent=message;
    place();
  }
  function manual(message) {
    manualMode=true;
    onManual?.();
    input.value=term;
    form.hidden=false;
    copy.hidden=save.hidden=!term;
    panel.querySelector('footer').hidden=!term;
    status(message);
  }
  async function search(text) {
    queryController?.abort();
    queryController=new AbortController();
    const lookupSignal=queryController.signal;
    const ticket=++serial;
    const current=()=>!signal.aborted && ticket===serial;
    term=text;
    title.textContent=text;
    phonetic.textContent='';
    form.hidden=save.disabled=true;
    copy.hidden=save.hidden=panel.querySelector('footer').hidden=false;
    copy.textContent='复制';
    save.textContent='加入单词本';
    status('正在查词…');
    let entry;
    try {
      const {lookup}=await import('./dict.js');
      entry=await lookup(text,{signal:lookupSignal}).catch(()=>null);
      if (!current()) return;
      if (!entry?.senses?.length) entry=await translateOnDevice(text).catch(()=>null);
    } catch {
      if (current()) manual('暂时无法查词，请稍后重试。');
      return;
    }
    if (!current()) return;
    if (!entry?.senses?.length) return manual('未找到释义，可以修改后再查。');
    title.textContent=entry.word;
    phonetic.textContent=entry.phonetic ? entry.phonetic==='设备翻译' ? entry.phonetic : '/'+entry.phonetic+'/' : '';
    body.replaceChildren();
    body.scrollTop=0;
    const all=entry.senses,brief=all.slice(0,3).map(s=>s.split('；').slice(0,4).join('；'));
    for (const sense of brief) {
      const line=document.createElement('p');
      const match=sense.match(/^([a-z]{1,8}\.)(?:\s*)/i);
      if (match) {
        const part=document.createElement('em');
        part.textContent=match[1];
        line.append(part);
      }
      line.append(sense.slice(match?.[0].length || 0));
      body.append(line);
    }
    if(brief.join()!==all.join()){
      const full=document.createElement('details'),heading=document.createElement('summary');
      heading.textContent='完整释义';full.append(heading);
      for(const sense of all){
        const p=document.createElement('p');p.textContent=sense;full.append(p);
      }
      full.ontoggle=place;body.append(full);
    }
    const more=document.createElement('details'),summary=document.createElement('summary');
    const samples=document.createElement('div');
    summary.textContent='查看例句';
    more.append(summary,samples);
    body.append(more);
    const view=import('./reading-view.js');
    view.then(({attribution})=>{
      if(current()&&entry.provider)body.append(attribution(entry.word,entry.provider));
      if(current())place();
    }).catch(()=>{});
    let loaded=false;
    more.ontoggle=async()=>{
      if(!current())return;
      place();
      summary.textContent=more.open?'收起例句':'查看例句';
      if(!more.open||loaded)return;
      loaded=true;
      try{
        const {showExamples}=await view;
        if(!current())return;
        showExamples(samples,entry,{compact:true,online:true,signal:lookupSignal,updated:()=>{
          if(current()&&more.open){place();body.scrollTop=more.offsetTop-body.offsetTop}
        }});
      }catch{samples.textContent='暂时无法加载例句。'}
    };
    place();
    try {
      const {has,add}=await import('./book.js');
      const saved=await has(entry.word);
      if (!current()) return;
      if (saved) { save.textContent='已加入'; return; }
      save.disabled=false;
      save.onclick=async()=>{
        save.disabled=true;
        try {
          await add(entry,info);
          if (current()) save.textContent='已加入';
        } catch (error) {
          if (!current()) return;
          save.disabled=false;
          status(error?.message || '未能保存，请重试。');
        }
      };
    } catch { if (current()) save.textContent='暂时无法保存'; }
  }
  form.onsubmit=e=>{
    e.preventDefault();
    const text=input.value.trim().replace(/\s+/g,' ');
    if (!text || !/^[A-Za-z]+(?:[-'’ ][A-Za-z]+)*$/.test(text)) return status('请输入英文单词或短语。');
    input.blur();
    search(text);
  };
  copy.onclick=async()=>{
    const id=serial;
    try { await navigator.clipboard.writeText(term); if (serial===id) copy.textContent='已复制'; }
    catch { if (serial===id) copy.textContent='复制失败'; }
    setTimeout(()=>{ if (serial===id) copy.textContent='复制'; },1350);
  };
  if (term) return search(term);

  title.textContent='正在识别…';
  panel.querySelector('footer').hidden=true;
  place();
  let rows;
  try {
    const {positions}=await import('./positions.js');
    if (signal.aborted) return;
    rows=await positions(anchor);
  } catch { rows=[]; }
  if (signal.aborted) return;
  if (!anchor.isConnected) return close();
  const hit=hitTest(rows,anchor,box,touch);
  if (!hit) {
    title.textContent='查词';
    return manual(rows.length ? '请长按单词，也可以直接输入。' : '这张图片没有可选文字，请输入单词。');
  }
  const {line,at,rect}=hit;
  info.sentence=line.map(w=>w.text).join(' ').slice(0,220);
  function choose(index) {
    const start=Math.min(index,at), end=Math.max(index,at);
    const selection=line.slice(start,end+1);
    const text=selection.map(w=>w.text).join(' ');
    if (text.length>90) return;
    const x=rect.left+line[start].x*rect.width;
    const y=rect.top+Math.min(...selection.map(w=>w.y))*rect.height;
    const right=rect.left+(line[end].x+line[end].w)*rect.width;
    const bottom=rect.top+Math.max(...selection.map(w=>w.y+w.h))*rect.height;
    box=new DOMRect(x,y,right-x,bottom-y);
    Object.assign(mark.style,{left:x+'px',top:y+'px',width:box.width+'px',height:box.height+'px'});
    mark.hidden=false;
    Array.from(words.children).forEach((button,i)=>button.setAttribute('aria-pressed',i>=start && i<=end));
    search(text);
  }
  if (line.length>1) {
    phrase.hidden=false;
    phrase.onclick=()=>{
      words.hidden=!words.hidden;
      phrase.setAttribute('aria-expanded',!words.hidden);
      place();
    };
    line.forEach((w,index)=>{
      const button=document.createElement('button');
      button.textContent=w.text;
      button.type='button';
      button.onclick=()=>choose(index);
      words.append(button);
    });
  }
  choose(at);
}
