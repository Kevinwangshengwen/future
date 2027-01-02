import {mountPen,bindInk} from './pp-pen.js?v=1';

// Scratch work lives in this tab only, outside answer records and cloud sync.
// A fixed coordinate space preserves geometry when the viewport changes.
export function scratchPaper(host, key) {
  host.innerHTML=`
    <style>
      .draft{display:flex;flex-direction:column;flex:1;min-height:0;color:#24344a;background:#f7f9fc;--pp-ink:#24344a;--pp-soft:#e9eef5}
      .draft .bar{display:flex;align-items:center;gap:2px;padding:1px 7px;flex-wrap:wrap}
      .draft .pen{flex:1 0 min(100%,300px);min-width:0}
      .draft .actions,.draft .turn{display:flex;align-items:center;gap:1px}
      .draft .actions{margin-left:auto}
      .draft button,.draft select{appearance:none;border:0;background:transparent;border-radius:9px;font:inherit;font-weight:550;font-size:13px;color:inherit;min-height:36px;min-width:34px;padding:0 6px;cursor:pointer}
      .draft select{font:inherit;font-size:13px;padding:0 7px}
      .draft button{display:inline-flex;align-items:center;justify-content:center}
      .draft button:disabled{opacity:.32;cursor:default}
      .draft button:enabled:hover,.draft select:hover{background:#e9eef5}
      .draft button[aria-pressed=true]{background:#dbeaff!important;color:#155aac}
      .draft .foot{padding:3px 8px 4px 13px;font-size:12px;color:#52647b;display:flex;align-items:center;justify-content:space-between;gap:2px;flex-wrap:wrap}
      .draft .turn{font-variant-numeric:tabular-nums;font-size:13px;margin-left:auto}
      .draft .turn button{font-size:22px}
      .draft .turn .add{font-size:14px;color:#1459ad}
      .draft .status{font-size:11px}
      .draft .status.error{color:#ac451a}
      .draft .paper{min-height:0;flex:1;overflow:auto;overscroll-behavior:contain;padding:0 10px;scrollbar-width:thin}
      .draft .page{display:block;width:100%;aspect-ratio:840/960;background:white;outline:1px solid #94abc63d;outline-offset:-1px;border-radius:8px;touch-action:none;cursor:crosshair;-webkit-touch-callout:none}
      .draft .page[data-grid=dots]{background-image:radial-gradient(#a9bdd3a6 .85px,transparent 1px);background-size:calc(100% / 21) calc(100% / 24)}
      .draft .page[data-grid=lines]{background-image:linear-gradient(to top,#ccdcf0 1px,transparent 1px);background-size:100% calc(100% / 18)}
      .draft .page[data-grid=squares]{background-image:linear-gradient(to top,#d8e5f5 1px,transparent 1px),linear-gradient(to right,#d8e5f5 1px,transparent 1px);background-size:calc(100% / 21) calc(100% / 24)}
      .draft .page.erasing{cursor:cell}
      .draft .page.moving{cursor:grab}
      .draft .pan{display:none}
      .draft.scrollable .pan{display:inline-flex}
      .draft .actions svg{width:18px;height:18px}
      .draft .bar .grid{margin-right:auto;position:relative}
      .draft .grid::after{content:'⌄';position:absolute;right:6px;top:6px;pointer-events:none}
      .draft .grid select{padding-right:21px}
      .draft .more{display:flex;align-items:center;flex:auto;flex-wrap:nowrap}
      @media (max-height:500px){.draft .paper{padding-right:26px}.draft .foot{padding-block:0}.draft .bar{padding-block:0}}
    </style>
    <section class="draft">
      <div class="bar"><div class="pen"></div><div class="more">
        <label class="grid"><select aria-label="纸张样式">
          <option value="dots">点阵</option><option value="squares">方格</option><option value="lines">横线</option><option value="plain">空白</option>
        </select></label>
        <div class="actions">
          <button class="undo" aria-label="撤销" title="撤销"><svg viewBox="0 0 24 24"><path d="m9 4-6 6 6 6M4 10h11a5 5 0 0 1 0 10h-4"/></svg></button>
          <button class="redo" aria-label="重做" title="重做"><svg viewBox="0 0 24 24"><path d="m15 4 6 6-6 6m5-6H9a5 5 0 0 0 0 10h4"/></svg></button>
          <button class="pan" title="拖动纸面" aria-label="拖动纸面" aria-pressed="false"><svg viewBox="0 0 24 24"><path d="M12 3v18m-4-14 4-4 4 4m-8 10 4 4 4-4M3 12h18M7 8l-4 4 4 4m10-8 4 4-4 4"/></svg></button>
          <button class="erase" aria-label="整笔擦除" title="整笔擦除"><svg viewBox="0 0 24 24"><path d="m3 14 11-11 7 7-11 11H9l-6-6zm5-5 7 7m-5 5h11"/></svg></button>
          <button class="clear">清页</button>
        </div>
      </div></div>
      <div class="paper"><svg class="page" viewBox="0 0 840 960" role="img" aria-label="草稿书写区"></svg></div>
      <div class="foot"><span class="status">仅本标签页 · 不交卷</span><div class="turn">
        <button class="prev" aria-label="上一页">‹</button><span class="number"></span>
        <button class="next" aria-label="下一页">›</button><button class="add" aria-label="加一页">＋ 加页</button>
      </div></div>
    </section>`;
  const get=s=>host.querySelector('.'+s), sheet=get('page'), grid=get('grid select');
  let pages=[[]], at=0, erasing=false,moving=false;
  const stacks=new Map();
  try {
    const stored=JSON.parse(sessionStorage.getItem(key));
    if(Array.isArray(stored?.pages)&&stored.pages.length&&stored.pages.every(p=>Array.isArray(p)&&p.every(v=>typeof v==='string'))){
      pages=stored.pages;
      if(Number.isInteger(stored.at)&&pages[stored.at])at=stored.at;
      if(['dots','squares','lines','plain'].includes(stored.grid))grid.value=stored.grid;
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
    sheet.dataset.grid=grid.value;
    get('prev').disabled=at===0;
    get('next').disabled=at===pages.length-1;
    get('number').textContent=(at+1)+' / '+pages.length;
  }
  function save(){
    sync();
    const status=get('status');
    try{
      sessionStorage.setItem(key,JSON.stringify({at,pages,grid:grid.value}));
      status.textContent='仅本标签页 · 不交卷';
      status.classList.remove('error');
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
  const paper=get('paper');
  const size=new ResizeObserver(()=>{
    const over=paper.scrollHeight>paper.clientHeight+2;
    get('draft').classList.toggle('scrollable',over);
    if(!over&&moving){moving=false;sync()}
  });
  size.observe(paper);
  const pad=bindInk(sheet,{lines:()=>pages[at],erase:()=>erasing,change:record,enabled:()=>!moving});
  mountPen(get('pen'),()=>{moving=erasing=false;sync()});
  let pan;
  sheet.addEventListener('pointerdown',e=>{
    if(!moving||!e.isPrimary)return;
    sheet.setPointerCapture(e.pointerId);
    pan={id:e.pointerId,y:e.clientY,scroll:paper.scrollTop};
  });
  sheet.addEventListener('pointermove',e=>{
    if(pan?.id===e.pointerId)paper.scrollTop=pan.scroll+pan.y-e.clientY;
  });
  sheet.addEventListener('lostpointercapture',()=>pan=null);
  function restore(from,to){
    if(!from.length||pad.active)return;
    to.push(pages[at]);
    pages[at]=from.pop();
    pad.redraw();save();
  }
  function turn(next){
    if(pad.active||next<0||next>pages.length)return;
    if(next===pages.length)pages.push([]);
    at=next;moving=erasing=false;
    get('paper').scrollTop=0;
    pad.redraw();save();
  }
  get('prev').onclick=()=>turn(at-1);
  get('next').onclick=()=>turn(at+1);
  get('add').onclick=()=>turn(pages.length);
  get('undo').onclick=()=>restore(stack().past,stack().future);
  get('redo').onclick=()=>restore(stack().future,stack().past);
  get('clear').onclick=()=>{
    if(pad.active)return;
    const previous=pages[at];pages[at]=[];
    pad.redraw();record(previous);
  };
  get('pan').onclick=()=>{moving=!moving;erasing=false;sync()};
  get('erase').onclick=()=>{erasing=!erasing;moving=false;sync()};
  grid.onchange=save;
  sync();
  return {cancel:pad.cancel,destroy(){size.disconnect();pad.destroy()}};
}
