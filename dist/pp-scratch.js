import {mountPen,bindInk,isPalm} from './pp-pen.js?v=2';

// Keep changes to the view independent of the 840 × 960 writing coordinates.
const icons={
  undo:'M9 5 3 11l6 6M4 11h11a5 5 0 0 1 0 10h-3',
  redo:'m15 5 6 6-6 6m5-6H9a5 5 0 0 0 0 10h3',
  erase:'m3 13 10-10a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3L11 21H8l-5-5a2 2 0 0 1 0-3ZM8 8l8 8m-5 5h10',
  pan:'M7 12V5a1.6 1.6 0 0 1 3.2 0v6-7.5a1.6 1.6 0 0 1 3.2 0V11 5.5a1.6 1.6 0 0 1 3.2 0V12 8a1.6 1.6 0 0 1 3.2 0v6a8 8 0 0 1-8 8q-4 0-6-4L2 12q-1-3 2-2l3 3Z',
  clear:'M4 6h16m-11 0V3h6v3m3 0-.8 14q0 1-1 1H7.8q-1 0-1-1L6 6m4 4v7m4-7v7',
  prev:'m15 5-7 7 7 7',next:'m9 5 7 7-7 7',plus:'M5 12h14M12 5v14',minus:'M5 12h14',
  add:'M4 4q0-1 1-1h10l5 5v12q0 1-1 1H5q-1 0-1-1ZM14 3v6h6m-11 5h6m-3-3v6'
};
const button=(id,title,text='')=>`<button type="button" class="${id}" aria-label="${title}" title="${title}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[id]}"/></svg>${text}</button>`;
const backgrounds=['dots','squares','lines','plain'];
const styles=`
.note.full .content{flex:1 1 auto}
.draft{outline:none;display:flex;flex-direction:column;flex:1 1 auto;min-height:0;color:var(--text,#26394f);--pp-ink:currentColor;--pp-soft:var(--hover,#eef3f9);container:pad / inline-size}
.draft button,.draft .grid{position:relative;display:inline-flex;align-items:center;justify-content:center;min-width:36px;height:36px;border-radius:9px;color:inherit;cursor:pointer;touch-action:manipulation;background:none;border:0;font-weight:550;line-height:1}
.draft button svg{display:block;pointer-events:none;width:19px;height:19px;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round;fill:none}
.draft button:disabled{opacity:.3;cursor:default}
@media(hover:hover){.draft button:enabled:hover,.draft .grid:hover{background-color:var(--hover,#e6edf6)}.draft .clear:enabled:hover{color:#ce4542}}
.draft button[aria-pressed=true]{background-color:#deecff;color:#145ead}
.draft .bar,.draft .foot,.draft .turn,.draft .control,.draft .zoom,.draft .tips{display:flex;align-items:center}
.draft .bar,.draft .foot{padding:4px 9px;flex:none;gap:4px;font-size:13px}
.draft .bar{flex-wrap:wrap;row-gap:2px;justify-content:center}
.draft .pen{flex:1 1 259px;min-width:0;max-width:378px}
.draft .control{flex:1 1 260px;justify-content:space-between;gap:3px}
.draft .tips{flex:auto;gap:1px}
.draft .grid{gap:7px;padding:0 9px;white-space:nowrap;font-size:13px;margin-right:auto}
.draft .grid::after{content:'';width:5px;height:5px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:translateY(-1px) rotate(45deg)}
.draft .grid select{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;font-size:16px}
.draft .grid:focus-within{outline:2px solid #397ed8;outline-offset:-2px}
.draft .sample{display:block;width:16px;height:20px;border-radius:2.5px;border:1px solid currentColor;background-position:center}
.draft .zoom{font-size:12px;font-variant-numeric:tabular-nums;gap:1px}
.draft .zoom .reset{min-width:43px;color:var(--accent)}
.draft .zoom button svg,.draft .turn .next svg,.draft .turn .prev svg{width:16px;height:16px}
.draft .foot{border-top:1px solid var(--line);padding:3px 9px 4px 13px}
.draft .turn{font-variant-numeric:tabular-nums;margin-left:auto}
.draft .turn .add{gap:5px;color:var(--accent);font-weight:550;min-width:66px;margin-left:4px}
.draft .status{color:var(--muted);font-size:11px}
.draft .status.error{color:#ae491f}
@container pad (min-width:444px){
  .draft .status:not(.error)::after{content:'双指缩放或移动';padding-inline-start:14px}
}
@media(max-height:500px){
  .draft button,.draft .grid{height:30px}
  .draft .foot{padding-block:2px}
}
.draft .paper{position:relative;aspect-ratio:7 / 8;min-height:0;flex:1 1 auto;overflow:hidden;touch-action:none;overscroll-behavior:contain;background:#e5ebf2;box-shadow:inset 0 1px 3px #4f67821c;cursor:grab;-webkit-touch-callout:none}
:host([data-dark]) .draft .paper{background:#344156}
.draft .leaf{position:absolute;top:0;left:0;transform-origin:0 0;box-shadow:0 1px 2px #2d3f5826,0 3px 8px #354d6b16;overflow:hidden;border-radius:3px;background:#fffefa}
.draft .page{display:block;width:100%;height:100%;cursor:crosshair;touch-action:none}
.draft .page[data-grid=dots],.draft .sample[data-grid=dots]{background-image:radial-gradient(#a5b4ca .65px,#b9c6da 1px,transparent 1.1px);background-size:calc(100% / 21) calc(100% / 24)}
.draft .page[data-grid=lines],.draft .sample[data-grid=lines]{background-image:linear-gradient(to top,#cfdaed 1px,transparent 1px);background-size:100% calc(100% / 18)}
.draft .page[data-grid=squares],.draft .sample[data-grid=squares]{background-image:linear-gradient(to top,#d9e2ed 1px,transparent 1px),linear-gradient(to right,#d9e2ed 1px,transparent 1px);background-size:calc(100% / 21) calc(100% / 24)}
.draft i.sample[data-grid]{background-size:5px 5px;background-color:#fffefa}
.draft .page>*{pointer-events:none}
.draft .page.erasing{cursor:cell}
.draft .page.moving{cursor:grab}
.draft .paper.dragging,.draft .paper.dragging .page{cursor:grabbing}
@container pad (max-width:445px){
  .draft .bar{padding:3px 5px;gap:1px}
  .draft .pen{max-width:none}
  .draft .control{flex-basis:100%}
}
@container pad (max-width:343px){
  .draft .pan{order:2}
  .draft .control{order:1;flex:1 1 240px}
  .draft .grid{padding:0 3px;gap:4px}
  .draft .control,.draft .zoom,.draft .tips{gap:0}
  .draft .sample{display:none}
  .draft button{min-width:32px}
  .draft .turn .add{min-width:43px;margin-left:0}
  .draft .turn .add span{display:none}
}
@container pad (min-width:446px) and (max-width:740px){
  .draft .pen{margin-right:auto}
  .draft .control{flex-basis:100%}
  .draft .tips{gap:6px}
}
@container pad (min-width:741px){
  .draft .bar{justify-content:start;gap:3px}
  .draft .control{flex:1 1 auto;margin-left:5px}
  .draft .grid{min-width:76px}
}
`;

// Only the active tab can see these pages. The account and practice scope
// are supplied by the tools host, and never used as a submission target.
export function scratchPaper(host,key){
  host.innerHTML=`<style>${styles}</style>
    <section class="draft" tabindex="-1" aria-label="草稿纸工具和画布">
      <div class="bar" role="group" aria-label="书写工具">
        <div class="pen"></div>${button('erase','整笔擦除')}${button('pan','拖动纸面')}
        <div class="control">
          <div class="tips">
            <label class="grid"><i class="sample"></i><span></span><select aria-label="纸张样式">
              <option value="dots">点阵</option><option value="squares">方格</option><option value="lines">横线</option><option value="plain">空白</option>
            </select></label>
            ${button('undo','撤销')}${button('redo','重做')}${button('clear','清空本页，可撤销')}
          </div>
          <div class="zoom">${button('minus','缩小纸张')}<button class="reset" aria-label="恢复原始大小" title="恢复原始大小">100%</button>${button('plus','放大纸张')}</div>
        </div>
      </div>
      <div class="paper" title="双指缩放或移动纸张"><div class="leaf"><svg class="page" viewBox="0 0 840 960" role="img" aria-label="草稿书写区"></svg></div></div>
      <div class="foot"><span class="status" role="status">仅本标签页 · 不交卷</span><div class="turn">
        ${button('prev','上一页')}<span class="number"></span>${button('next','下一页')}${button('add','加一页','<span>加页</span>')}
      </div></div>
    </section>`;
  const get=s=>host.querySelector('.'+s), sheet=get('page'), grid=get('grid select');
  const paper=get('paper'), leaf=get('leaf'), stacks=new Map();
  let pages=[[]], at=0, erasing=false,moving=false;
  try{
    const stored=JSON.parse(sessionStorage.getItem(key));
    if(Array.isArray(stored?.pages)&&stored.pages.length&&stored.pages.every(p=>Array.isArray(p)&&p.every(v=>typeof v==='string'))){
      pages=stored.pages;
      if(Number.isInteger(stored.at)&&pages[stored.at])at=stored.at;
      if(backgrounds.includes(stored.grid))grid.value=stored.grid;
    }
  }catch{}
  function stack(){
    if(!stacks.has(at))stacks.set(at,{past:[],future:[]});
    return stacks.get(at);
  }
  function sync(){
    const {past,future}=stack();
    get('undo').disabled=!past.length;
    get('redo').disabled=!future.length;
    get('clear').disabled=!pages[at].length;
    get('erase').setAttribute('aria-pressed',erasing);
    sheet.classList.toggle('erasing',erasing);
    get('pan').setAttribute('aria-pressed',moving);
    sheet.classList.toggle('moving',moving);
    pen.toggleAttribute('inactive',erasing||moving);
    sheet.dataset.grid=get('sample').dataset.grid=grid.value;
    get('grid span').textContent=grid.selectedOptions[0].textContent;
    get('prev').disabled=at===0;
    get('next').disabled=at===pages.length-1;
    get('number').textContent=(at+1)+' / '+pages.length;
  }
  function save(){
    sync();
    const status=get('status');
    try{
      sessionStorage.setItem(key,JSON.stringify({at,pages,grid:grid.value}));
      if(status.classList.contains('error')){
        status.textContent='仅本标签页 · 不交卷';
        status.classList.remove('error');
      }
    }catch{
      status.textContent='临时草稿 · 刷新会丢失';
      status.classList.add('error');
    }
  }
  function record(before){
    const {past,future}=stack();
    past.push(before);
    if(past.length>40)past.shift();
    future.length=0;
    save();
  }

  const pen=mountPen(get('pen'),()=>{moving=erasing=false;sync()});
  const pad=bindInk(sheet,{lines:()=>pages[at],erase:()=>erasing,change:record,
    enabled:e=>!moving&&!gesture&&(stylus===null||e.pointerType==='pen')});
  const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
  const gap=10,reset=get('reset'),minus=get('minus'),plus=get('plus');
  const contacts=new Map();
  let gesture=null,stylus=null;
  let width=0,height=0,w=0,h=0,zoom=1,minZoom=1,x=gap,y=gap;
  function position(){
    const across=(pos,len,space)=>len+gap*2<=space?(space-len)/2:clamp(pos,space-len-gap,gap);
    x=across(x,w*zoom,width);
    y=across(y,h*zoom,height);
    leaf.style.transform=`translate(${x}px,${y}px) scale(${zoom})`;
    const percent=Math.round(zoom*100)+'%';
    if(reset.textContent!==percent)reset.textContent=percent;
    if(minus.disabled!==(zoom<=minZoom))minus.disabled=zoom<=minZoom;
    if(plus.disabled!==(zoom>=4))plus.disabled=zoom>=4;
  }
  let expanded=false, originalZoom=1;
  function measure(){
    if(!paper.clientWidth||!paper.clientHeight)return;
    const ox=(width/2-x)/(w*zoom),oy=(height/2-y)/(h*zoom);
    width=paper.clientWidth;height=paper.clientHeight;
    w=Math.max(1,width-2*gap);h=w*8/7;
    leaf.style.width=w+'px';leaf.style.height=h+'px';
    minZoom=Math.max(.2,Math.min(1,(height-2*gap)/h));
    const full=!!host.closest('.panel.full');
    if(full!==expanded){
      if(full){
        originalZoom=zoom;
        const fill=(height-2*gap)/h;
        if(fill>1.15)zoom=Math.max(zoom,fill);
      }
      else zoom=originalZoom;
      expanded=full;
    }
    zoom=clamp(zoom,minZoom,4);
    if(zoom===1||!Number.isFinite(ox)){x=y=gap}
    else{x=width/2-ox*w*zoom;y=height/2-oy*h*zoom}
    position();
  }
  const size=new ResizeObserver(measure);
  size.observe(paper);
  function scale(amount,cx=width/2,cy=height/2){
    if(pad.active||gesture)return;
    const z=clamp(amount,minZoom,4);
    x=cx-(cx-x)*z/zoom;y=cy-(cy-y)*z/zoom;
    zoom=z;position();
  }
  function step(up){
    const levels=[.5,.75,1,1.25,1.5,2,2.5,3,4];
    if(up)scale(levels.find(z=>z>zoom+.001)??4);
    else scale(levels.reverse().find(z=>z<zoom-.001)??minZoom);
  }
  minus.onclick=()=>step(false);
  plus.onclick=()=>step(true);
  reset.onclick=()=>scale(1);
  paper.addEventListener('wheel',e=>{
    e.preventDefault();e.stopPropagation();
    if(pad.active||gesture)return;
    if(e.ctrlKey||e.metaKey){
      const box=paper.getBoundingClientRect();
      scale(zoom*Math.exp(-e.deltaY*.008),e.clientX-box.left,e.clientY-box.top);
    }else{x-=e.deltaX;y-=e.deltaY;position()}
  },{passive:false});

  // Use pointer capture on the SVG so that a second finger can take over
  // the existing stroke without committing ink or an accidental erasure.
  function centre(){
    const [a,b=a]=contacts.values();
    return {cx:(a.x+b.x)/2,cy:(a.y+b.y)/2,dist:Math.max(10,Math.hypot(a.x-b.x,a.y-b.y))};
  }
  function panStart(){
    pad.cancel();
    const bounds=paper.getBoundingClientRect(), {cx,cy,dist}=centre();
    gesture={left:bounds.left,top:bounds.top,dist,zoom,u:(cx-bounds.left-x)/zoom,v:(cy-bounds.top-y)/zoom};
    paper.classList.add('dragging');
  }
  function stop(){
    contacts.clear();gesture=stylus=null;
    paper.classList.remove('dragging');
  }
  paper.addEventListener('pointerdown',e=>{
    if(e.pointerType==='pen'){stop();stylus=e.pointerId}
    if(e.button!==0||e.pointerType==='touch'&&(stylus!==null||isPalm(e)))return;
    if(e.isPrimary&&!contacts.size)get('draft').focus({preventScroll:true});
    if(e.pointerType==='mouse'&&!moving&&sheet.contains(e.target))return;
    if(contacts.size>1)return;
    contacts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    sheet.setPointerCapture(e.pointerId);
    if(moving||contacts.size>1||!sheet.contains(e.target)){
      e.preventDefault();panStart();
    }
  },true);
  paper.addEventListener('pointermove',e=>{
    if(!contacts.has(e.pointerId))return;
    contacts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(!gesture)return;
    const {cx,cy,dist}=centre(),g=gesture;
    zoom=clamp(g.zoom*dist/g.dist,minZoom,4);
    x=cx-g.left-g.u*zoom;y=cy-g.top-g.v*zoom;
    position();
  },true);
  function lift(e){
    if(stylus===e.pointerId)stylus=null;
    if(!contacts.delete(e.pointerId))return;
    if(!contacts.size)stop();
    else if(gesture)panStart();
  }
  for(const ev of ['pointercancel','pointerup','lostpointercapture'])paper.addEventListener(ev,lift,true);

  function restore(from,to){
    if(!from.length||pad.active||gesture)return;
    to.push(pages[at]);
    pages[at]=from.pop();
    pad.redraw();save();
  }
  function turn(next){
    if(pad.active||gesture||next<0||next>pages.length)return;
    if(next===pages.length)pages.push([]);
    at=next;moving=erasing=false;
    x=y=gap;position();pad.redraw();save();
  }
  get('prev').onclick=()=>turn(at-1);
  get('next').onclick=()=>turn(at+1);
  get('add').onclick=()=>turn(pages.length);
  get('undo').onclick=()=>restore(stack().past,stack().future);
  get('redo').onclick=()=>restore(stack().future,stack().past);
  get('clear').onclick=()=>{
    if(pad.active||gesture)return;
    const previous=pages[at];pages[at]=[];
    pad.redraw();record(previous);
  };
  get('pan').onclick=()=>{moving=!moving;erasing=false;sync()};
  get('erase').onclick=()=>{erasing=!erasing;moving=false;sync()};
  grid.onchange=save;
  get('draft').addEventListener('keydown',e=>{
    if(!e.metaKey&&!e.ctrlKey)return;
    const id={'+':'plus','=':'plus','-':'minus','0':'reset','z':e.shiftKey?'redo':'undo','y':'redo'}[e.key.toLowerCase()];
    if(id){e.preventDefault();get(id).click()}
  });
  sync();measure();
  return {cancel(){stop();pad.cancel()},destroy(){stop();size.disconnect();pad.destroy()}};
}
