import {calculatorAllowed} from './pp-tool-rules.js?v=1';

// Non-modal tools stay clear of the site's swipe-to-change-question areas.
// A native reader dialog is in the browser's top layer. Move the same host
// into it so that mounted tools and their state survive closing the reader.
const file=location.pathname.split('/').pop(), params=new URLSearchParams(location.search);
const desk=document.querySelector('#desk'), bank=document.querySelector('#papers');
const readers='dialog:is(.mcq,.ink-window,.ba-reader,#past-reader,#cs-reader,#physics-reader,#book-reader,#exam-review)[open]';
const icons={
  calc:'M6 2.5h12a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2ZM8 7h8M8 12h.2m3.7 0h.2m3.7 0h.2M8 16.5h.2m3.7 0h.2m3.7 0h.2',
  note:'M20 13v5a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h5m-3 9L18.5 2.5l3 3L11 16l-4 1zM16.5 4.5l3 3',
  close:'m6 6 12 12M18 6 6 18',
  wide:'M4 10V4h6m4 0h6v6M4 14v6h6m4 0h6v-6',
  small:'M10 4v6H4m16 0h-6V4m-4 16v-6H4m16 0h-6v6'
};
const icon=id=>'<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[id]+'"/></svg>';
const labels={calc:'计算器',note:'草稿纸'};
const host=document.createElement('pp-study-tools');
const root=host.attachShadow({mode:'open'});
const style=`
:host{all:initial;display:block;position:fixed!important;inset:0!important;pointer-events:none!important;z-index:2147483500!important;overflow:hidden;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;font:14px/1.4 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft Yahei",sans-serif;--base:#f8fafdf7;--text:#243449;--muted:#617187;--line:#91a3bc4d;--hover:#e6eef8;--accent:#135db9;color:var(--text)}
:host([hidden]),[hidden]{display:none!important}
:host([data-dark]){--base:#202936f7;--text:#f2f5f8;--muted:#b9c6d6;--line:#ffffff29;--hover:#344259;--accent:#89beff}
*{box-sizing:border-box}
button{border:0;padding:0;color:inherit;font:inherit;cursor:pointer;background:transparent;touch-action:manipulation}
button:focus-visible,select:focus-visible{outline:2px solid #397ed8;outline-offset:-2px}
.dock,.panel{position:absolute;pointer-events:auto;box-shadow:0 2px 5px #31435c0c,0 10px 32px #2239511c,inset 0 1px 0 #ffffff70;border:1px solid var(--line);background:var(--base)}
.dock{right:max(4px,env(safe-area-inset-right));top:34%;padding:3px;border-radius:21px;display:flex;flex-direction:column;align-items:center;gap:3px;backdrop-filter:blur(18px)}
.dock::before{content:'';width:13px;height:2px;border-radius:2px;background:var(--line);margin:3px 0 0}
.tab,.cap button{display:grid;place-items:center;border-radius:50%;width:36px;height:36px}
.tab{touch-action:none;height:43px;width:34px;border-radius:16px;gap:1px;align-content:center}
.tab span{font-weight:550;font-size:10px;line-height:13px;white-space:nowrap}
.tab[aria-expanded=true],.cap button:active,.tab:active{background:var(--hover);color:var(--accent)}
@media(hover:hover){.tab:hover,.cap button:hover{background:var(--hover);color:var(--accent)}}
.tab svg,.cap svg,.actions svg{pointer-events:none;stroke:currentColor;stroke-width:1.75;stroke-linejoin:round;stroke-linecap:round;fill:none}
.panel{display:flex;flex-direction:column;max-height:100%;width:var(--panel-w);max-width:var(--max-w);border-radius:22px;overflow:hidden;box-shadow:0 16px 48px #1d33532e,0 2px 9px #30425f19;backdrop-filter:blur(18px)}
.panel.calc{--panel-w:398px}
@media(max-height:510px) and (min-width:640px){.panel.calc{--panel-w:735px}}
.panel.note{--panel-w:min(544px,max(380px,calc((var(--max-h) - 170px)*.875 + 26px)))}
.panel.note.full{height:var(--max-h);--panel-w:min(900px,var(--max-w))}
.panel.note .cap{border-bottom:0;height:38px}
.cap{display:flex;align-items:center;padding:3px 6px 3px 14px;border-bottom:1px solid var(--line);flex:none;touch-action:none;cursor:grab;position:relative;height:39px;gap:2px}
.cap:active{cursor:grabbing}
.cap strong{font-size:14px;font-weight:600;margin-right:auto;letter-spacing:.025em}
.cap::before{content:'';height:4px;width:39px;border-radius:4px;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:var(--line)}
.cap button{color:var(--muted)}
.cap .switcher{color:var(--accent)}
.cap button svg{width:18px;height:18px}
.content{min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
.calc .content{padding:4px 4px 0}
.note .content{display:flex;flex-direction:column;flex:1 1 auto}
.terms{display:block;font-size:11px;color:var(--muted);text-align:center;padding:4px 3px 6px;flex:none}
@media(max-height:614px){.calc .terms{display:none}.calc .cap{height:34px}}
.wait{text-align:center;padding:35px;font-size:13px;color:var(--muted)}
@media(max-width:370px){.cap::before{left:43%}}
@media(max-height:520px){.cap{height:38px}.terms{display:none}}
@media print{:host{display:none!important}}
`;
const panelHTML=id=>{
  const other=id==='calc'?'note':'calc';
  return `<section class="panel ${id}" id="${id}" role="region" aria-label="${labels[id]}" hidden>
    <header class="cap" title="拖动移动，向右拖出边缘收起">
      <strong>${labels[id]}</strong>
      <button class="switcher" aria-label="打开${labels[other]}" title="打开${labels[other]}">${icon(other)}</button>
      ${id==='note'?'<button class="expand" title="放大草稿纸" aria-label="放大草稿纸">'+icon('wide')+'</button>':''}
      <button class="close" title="收起" aria-label="收起${labels[id]}">${icon('close')}</button>
    </header><div class="content"></div>
    ${id==='calc'?'<small class="terms">仅供练习，使用限制以题目要求为准</small>':''}</section>`;
};
root.innerHTML='<style>'+style+'</style><div class="dock" role="group" aria-label="练习工具">'+
  Object.keys(labels).map(id=>`<button class="tab" aria-controls="${id}" aria-expanded="false" aria-label="${labels[id]}" title="点按或向左拖出${labels[id]}，上下拖动可移位">${icon(id)}<span>${labels[id]}</span></button>`).join('')+
  '</div>'+panelHTML('calc')+panelHTML('note');
const $=q=>root.querySelector(q), dock=$('.dock'), all=[];
const clamp=(x,a,b)=>Math.min(Math.max(a,x),Math.max(a,b));
const narrow=()=>host.clientWidth<1020||host.clientHeight<=510;
let depth=0,context='',edge=.34,archive=null;
function viewport(){
  const v=window.visualViewport, x=v?.offsetLeft||0,y=v?.offsetTop||0;
  const w=v?.width||innerWidth,h=v?.height||innerHeight;
  return {x:x+7,y:y+9,w:w-14,h:h-18};
}
function layout(){
  if(!host.isConnected || host.hidden)return;
  const {x,y,w,h}=viewport();
  host.style.setProperty('--max-w',w+'px');
  host.style.setProperty('--max-h',h+'px');
  dock.style.right='max(4px,env(safe-area-inset-right),'+(host.clientWidth-w-x-3)+'px)';
  dock.style.top=clamp(y+edge*h,y,y+h-dock.offsetHeight)+'px';
  for(const t of all){
    if(t.box.hidden)continue;
    t.box.style.maxHeight=h+'px';
    const width=t.box.offsetWidth,height=t.box.offsetHeight;
    const end=x+w-width;
    const dx=narrow()?0:(t.id==='calc'?49:all[0]?.open?458:49);
    const left=clamp(t.x??(t.box.classList.contains('full')?x+(w-width)/2:end-dx),x,end), top=clamp(t.y??y+(h-height)/2,y,y+h-height);
    t.box.style.left=left+'px';t.box.style.top=top+'px';

  }
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
function slide(t,dx=0){
  if(!t.box.animate||reduced.matches||!dx)return;
  t.animation?.cancel();
  t.animation=t.box.animate([{transform:'translateX('+dx+'px)'},{transform:'translateX(0)'}],
    {duration:210,easing:'cubic-bezier(.18,.78,.23,1)'});
}
function raise(t){t.box.style.zIndex=++depth}
function close(t,focus=false){
  t.animation?.cancel();
  t.tool?.cancel?.();
  t.box.hidden=true;
  t.box.style.transform='';
  t.open=false;
  t.tab.setAttribute('aria-expanded','false');
  if(focus&&!t.tab.hidden)t.tab.focus({preventScroll:true});
}
function reset(t){
  close(t);
  t.token++;t.tool?.destroy?.();t.tool=null;t.loading=false;
  t.body.replaceChildren();
}
async function load(t){
  if(t.loading||t.tool)return;
  const token=++t.token;
  t.loading=true;
  t.body.innerHTML='<div class="wait">正在打开…</div>';
  try{
    const module=await (t.id==='calc'?import('./pp-scientific.js?v=2'):import('./pp-scratch.js?v=2'));
    if(token!==t.token)return;
    t.body.replaceChildren();
    t.tool=t.id==='calc'?module.mount(t.body):module.scratchPaper(t.body,context);
    if(t.open&&t.id==='calc'&&root.activeElement===t.tab)t.body.querySelector('.pp-sci')?.focus({preventScroll:true});
  }catch{
    if(token!==t.token)return;
    t.body.innerHTML='<div class="wait">工具加载失败，请检查网络后重新打开。</div>';
  }finally{
    if(token===t.token){t.loading=false;layout()}
  }
}
function show(t,dragging=false){
  if(t.tab.hidden||host.hidden)return;
  if(narrow())for(const other of all)if(t!==other)close(other);
  const was=t.open;
  t.open=true;
  t.box.hidden=false;
  t.tab.setAttribute('aria-expanded','true');raise(t);
  load(t);layout();
  if(!was&&!dragging)slide(t,innerWidth-t.box.offsetLeft);
  if(!dragging&&t.id==='calc')t.body.querySelector('.pp-sci')?.focus({preventScroll:true});
}
function gesture(el,start,move,finish){
  let p;
  el.addEventListener('pointerdown',e=>{
    if(p||!e.isPrimary||e.button!==0||e.target.closest('button')&&e.target.closest('button')!==el)return;
    p={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0};
    el.setPointerCapture(e.pointerId);
    start(p);
  });
  el.addEventListener('pointermove',e=>{
    if(!p||e.pointerId!==p.id)return;
    p.dx=e.clientX-p.x;p.dy=e.clientY-p.y;
    if(!p.moved&&Math.hypot(p.dx,p.dy)>5)p.moved=true;
    if(p.moved)move(p);
  });
  const end=e=>{
    if(!p||e.pointerId!==p.id)return;
    const old=p;p=null;
    finish(old,e.type!=='pointerup');
  };
  for(const name of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(name,end);
}
const sizeObserver=new ResizeObserver(layout);
for(const tab of root.querySelectorAll('.tab')){
  const id=tab.getAttribute('aria-controls'),box=$('#'+id);
  const t={tab,id,box,body:box.querySelector('.content'),token:0,open:false};
  all.push(t);
  sizeObserver.observe(box);
  box.addEventListener('pointerdown',()=>raise(t),true);
  box.querySelector('.close').onclick=()=>close(t,true);
  box.querySelector('.switcher').onclick=()=>show(all.find(o=>o!==t));
  const expand=box.querySelector('.expand');
  if(expand)expand.onclick=()=>{
    const wide=box.classList.toggle('full');
    expand.innerHTML=icon(wide?'small':'wide');
    expand.title=wide?'还原草稿纸':'放大草稿纸';
    expand.setAttribute('aria-label',expand.title);
    t.x=t.y=null;layout();
  };
  let suppress=false;
  tab.onclick=e=>{
    if(suppress&&e.detail!==0)return;
    if(t.open)close(t);else show(t);
  };
  gesture(tab,p=>{suppress=false;p.edge=edge;p.open=t.open},p=>{
    suppress=true;
    p.axis??=Math.abs(p.dx)>Math.abs(p.dy)?'x':'y';
    if(p.axis==='y'){
      edge=clamp(p.edge+p.dy/viewport().h,0,.94);layout();
    }else if(p.dx<0&&!p.open){
      if(!t.open)show(t,true);
      p.slide=Math.max(0,innerWidth-box.offsetLeft+p.dx);
      box.style.transform='translateX('+p.slide+'px)';
    }
  },(p,cancel)=>{
    if(p.axis!=='x'||p.open)return;
    box.style.transform='';
    if(!cancel&&p.dx< -24){show(t,true);slide(t,p.slide)}
    else close(t);
  });
  gesture(box.querySelector('.cap'),p=>{
    t.animation?.cancel();
    p.left=box.offsetLeft;p.top=box.offsetTop;
  },p=>{
    const {x,y,w,h}=viewport();
    t.x=clamp(p.left+p.dx,x,x+w-box.offsetWidth);
    t.y=clamp(p.top+p.dy,y,y+h-box.offsetHeight);
    p.overflow=Math.max(0,p.left+p.dx-t.x);
    box.style.transform='translateX('+p.overflow+'px)';
    layout();
  },(p,cancel)=>{
    box.style.transform='';
    if(!cancel&&p.overflow>48)close(t,true);
    else if(p.overflow)slide(t,p.overflow);
  });
}
root.addEventListener('keydown',e=>e.stopPropagation());
window.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||e.isComposing||host.hidden||!host.isConnected)return;
  const top=all.filter(t=>t.open).sort((a,b)=>+b.box.style.zIndex- +a.box.style.zIndex)[0];
  if(!top||document.querySelector('dialog[open]:not(:has(pp-study-tools))'))return;
  if(host.closest('dialog')&&!host.closest('dialog').open)return;
  e.preventDefault();e.stopPropagation();close(top,true);
},true);
function resize(){
  if(narrow()&&all.every(t=>t.open))close(+all[0].box.style.zIndex>+all[1].box.style.zIndex?all[1]:all[0]);
  layout();
}
window.addEventListener('resize',resize);
window.visualViewport?.addEventListener('resize',resize);
window.visualViewport?.addEventListener('scroll',layout);
function owner(){
  try{return JSON.parse(localStorage.getItem('pure-account-session-v1'))?.user_id||'guest'}catch{return 'guest'}
}
const account=owner();
function read(el){
  try{return JSON.parse(el?.dataset.studyTools||'null')}catch{return null}
}
function refresh(){
  const dialog=[...document.querySelectorAll(readers)].at(-1);
  const parent=dialog||document.body;
  if(host.parentNode!==parent)parent.append(host);
  host.toggleAttribute('data-dark',document.documentElement.dataset.ppTheme==='dark');
  if(dialog?.matches('.mcq'))dialogChanges.observe(dialog,{childList:true});
  else dialogChanges.disconnect();
  const current=read(desk);
  let subject=current?.subject;
  if(file==='past.html')subject=document.querySelector('#past-stage')?.value||'P1';
  if(file==='cs-bank.html'||file==='physics-bank.html')subject=file.split('-')[0];
  if(file==='books.html'||file==='analysis.html')subject=params.get('unit')||'P1';
  if(file==='extra-papers.html')subject=params.get('unit')||params.get('subject');
  const paper=dialog?.matches('.ba-reader')?archive:null;
  const active=!!subject&&(!desk||!desk.hidden)&&(!['books.html','analysis.html'].includes(file)||!!dialog);
  host.hidden=!active||account!==owner();
  if(host.hidden){for(const t of all)close(t);return}
  const key='pp.draft.v1:'+JSON.stringify([account,subject,current?.attempt||paper?.paper||'practice']);
  if(key!==context){
    context=key;for(const t of all)reset(t);
  }
  const allowed=current?.calculator??paper?.calculator??(subject==='addmaths'?bank?.dataset.studyTools==='true':calculatorAllowed(subject));
  if(!allowed&&all[0].open)close(all[0]);
  all[0].tab.hidden=!allowed;
  all[1].box.querySelector('.switcher').hidden=!allowed;
  layout();
}
if(file==='extra-papers.html')document.addEventListener('click',e=>{
  const row=e.target.closest('.pa-paper');
  if(row)archive=read(row);
},true);
// Observe just the shell, tool context and existing dialogs, never ink movements.
const updates=new MutationObserver(refresh);
updates.observe(document.body,{childList:true});
updates.observe(document.documentElement,{attributes:true,attributeFilter:['data-pp-theme']});
for(const el of [desk,bank,document.querySelector('#past-all-nav')])if(el)
  updates.observe(el,{attributes:true,attributeFilter:['hidden','data-study-tools','href']});
for(const el of document.querySelectorAll('dialog'))
  updates.observe(el,{attributes:true,attributeFilter:['open']});
const dialogChanges=new MutationObserver(events=>{
  if(events.some(e=>e.target.matches('dialog.mcq[open]')&&!host.isConnected))refresh();
});

document.addEventListener('toggle',e=>{if(e.target.matches('dialog'))refresh()},true);
document.addEventListener('close',refresh,true);
document.querySelector('#past-stage')?.addEventListener('change',refresh);
window.addEventListener('pageshow',refresh);
window.addEventListener('storage',e=>{if(!e.key||e.key==='pure-account-session-v1')refresh()});
refresh();
