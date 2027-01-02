// Shared between the paper, the answer pads and the independent scratchpad.
const colours = {'#19283d':'墨黑','#1369cd':'蓝色','#d43640':'红色','#14795b':'绿色'};
const widths = [1.35,2.1,3.2,4.6];
const storageKey = 'pp.pen.v1';
const pen = {type:'b',size:1,colour:'#19283d'};
export const currentPen=()=>({...pen});
const controls = new Set();
try {
  const p=JSON.parse(localStorage.getItem(storageKey));
  if(p && Number.isInteger(p.size) && widths[p.size] && /^#[\da-f]{6}$/i.test(p.colour))
    Object.assign(pen,{size:p.size,colour:p.colour.toLowerCase()});
} catch {}

// The pen, four stroke samples and ink wells remain accessible with one tap.
// Use the same toolbar on a small scratchpad or on a full-width answer page.
const toolbar = `
<style>
:host {display:block;min-width:0;color:var(--pp-ink,inherit);line-height:normal;--accent:var(--pp-blue,#1466cb);--soft:var(--pp-soft,#edf2f7)}
:host([hidden]) {display:none}
* {box-sizing:border-box}
.bar {display:flex;align-items:center;gap:3px;min-width:0;padding:2px;overflow-x:auto;scrollbar-width:none;user-select:none;-webkit-user-select:none;overscroll-behavior:contain}
.bar::-webkit-scrollbar {display:none}
label,button {position:relative;display:flex;align-items:center;justify-content:center;height:36px;min-width:24px;flex:1 1 32px;border:0;border-radius:9px;color:inherit;cursor:pointer;background:none;padding:0;touch-action:manipulation}
label:focus-within,button:focus-visible {outline:2px solid #4589df;outline-offset:-2px}
button:active {transform:scale(.94)}
@media(hover:hover){button:hover,label:hover{background:var(--soft)}}
.nib {flex:0 1 36px;min-width:28px}
:host(:not([inactive])) .nib {background:var(--soft);color:var(--accent)}
.nib svg {height:23px;width:23px}
.sizes,.colours {display:flex;align-items:center;min-width:0}
.sizes {flex:1 1 128px;min-width:96px;max-width:144px}
.sizes button::before {content:'';width:62%;border-radius:8px;height:var(--w);background:currentColor}
.sizes button[aria-pressed=true] {color:var(--accent);background:var(--soft)}
.sep {height:22px;width:1px;flex:none;background:currentColor;opacity:.14}
.colours {flex:1 1 164px;min-width:120px;max-width:184px}
.colours :is(button,label)::before {content:'';height:18px;width:18px;border-radius:50%;background:var(--ink);box-shadow:inset 0 0 0 1px #61728730}
.colours button[aria-pressed=true]::after,.custom.active::after {content:'';position:absolute;width:21px;height:21px;border:1.75px solid currentColor;border-radius:50%}
.custom input {position:absolute;inset:0;opacity:0;width:100%;height:100%;padding:0;margin:0;cursor:pointer;font-size:16px}
.custom:not(.active)::before {background:conic-gradient(#ed5651,#edc746,#54ac68,#3fbfc8,#4472e6,#c260ce,#ed5651)}
.custom:not(.active)::after {content:'';position:absolute;background:white;height:10px;width:10px;pointer-events:none;border-radius:50%}
@media (max-height:500px){label,button{height:30px}.bar{padding-block:0}}
</style>
<div class="bar" role="group" aria-label="圆珠笔设置">
<button class="nib" type="button" title="圆珠笔" aria-label="圆珠笔">
<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="M5 14 16 3a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L10 19l-7 2zM5 14l5 5M14 5l5 5"/><path d="M13 21h8" stroke="var(--ink)" stroke-width="2.4"/></svg>
</button>
<div class="sizes" role="group" aria-label="笔画粗细">${['细','中','粗','特粗'].map((v,i)=>'<button type="button" data-size="'+i+'" title="'+v+'" aria-label="'+v+'" style="--w:'+widths[i]+'px"></button>').join('')}</div>
<div class="sep"></div>
<div class="colours" role="group" aria-label="墨水颜色">${Object.entries(colours).map(([k,v])=>'<button type="button" title="'+v+'" aria-label="'+v+'" data-colour="'+k+'" style="--ink:'+k+'"></button>').join('')}
<label class="custom" title="自定义颜色"><input aria-label="自定义颜色" type="color"></label>
</div>
</div>`;

// Each mounted bar observes the same preference. Moving a pad into a modal or
// changing questions disconnects its controls without retaining the old view.
export function mountPen(host,onSelect){
  if(!customElements.get('pp-pen'))customElements.define('pp-pen',class extends HTMLElement {
    constructor(){
      super();
      const root=this.attachShadow({mode:'open'});
      root.innerHTML=toolbar;
      const set=(k,v)=>{
        pen[k]=v;
        try{localStorage.setItem(storageKey,JSON.stringify(pen))}catch{}
        controls.forEach(bar=>bar.update());
        this.onPick?.();
      };
      root.querySelector('.nib').onclick=()=>this.onPick?.('pen');
      root.querySelector('input').oninput=e=>set('colour',e.target.value);
      for(const b of root.querySelectorAll('[data-size]'))b.onclick=()=>set('size',+b.dataset.size);
      for(const b of root.querySelectorAll('[data-colour]'))b.onclick=()=>set('colour',b.dataset.colour);
    }
    static get observedAttributes(){return ['inactive']}
    attributeChangedCallback(){
      this.shadowRoot.querySelector('.nib').setAttribute('aria-pressed',!this.hasAttribute('inactive'));
    }
    connectedCallback(){controls.add(this);this.update()}
    disconnectedCallback(){controls.delete(this)}
    update(){
      const $=q=>this.shadowRoot.querySelector(q);
      this.attributeChangedCallback();
      $('.nib').style.setProperty('--ink',pen.colour);
      for(const b of this.shadowRoot.querySelectorAll('[data-size]'))b.setAttribute('aria-pressed',+b.dataset.size===pen.size);
      for(const b of this.shadowRoot.querySelectorAll('[data-colour]'))b.setAttribute('aria-pressed',b.dataset.colour===pen.colour);
      $('.custom').style.setProperty('--ink',pen.colour);
      $('.custom').classList.toggle('active',!colours[pen.colour]);
      $('input').value=pen.colour;
    }
  });
  const bar=document.createElement('pp-pen');
  bar.onPick=onSelect;
  host.append(bar);
  return bar;
}

// Legacy lines are pairs of printable coordinate characters. New lines carry
// a short style prefix. Only the fountain pen adds one pressure sample per pair.
const prefix=/^!([bfh])([0-3])(#[\da-f]{6})/i;
// Preserve the signed Y convention for strokes crossing upward between parts.
// Calling paths.map(encode) passes a numeric index as the second parameter.
export function encode(points,style){
  const header=style?.type?'!'+style.type+style.size+style.colour:'';
  return header+points.map(([x,y,p=8])=>String.fromCharCode(256+x,y<0?32768-y:256+y)+(style?.type==='f'?String.fromCharCode(65+p):'')).join('');
}
function decode(line){
  const points=[],match=typeof line==='string'&&line.match(prefix);
  const style=match?{type:match[1],size:+match[2],colour:match[3]}:null;
  const stride=style?.type==='f'?3:2;
  if(typeof line==='string')for(let i=match?match[0].length:0;i+stride<=line.length;i+=stride){
    const y=line.charCodeAt(i+1);
    const pt=[line.charCodeAt(i)-256,y>=32768?32768-y:y-256];
    if(stride===3)pt.push(Math.max(0,Math.min(15,line.charCodeAt(i+2)-65)));
    points.push(pt);
  }
  return {points,style};
}
// Keep pressure metadata out of character recognition, including Array.map calls.
export const unpack=line=>decode(line).points.map(([x,y])=>[x,y]);
const element=name=>document.createElementNS('http://www.w3.org/2000/svg',name);
const xy=p=>p[0]+' '+p[1];
const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
// Keep corners of graphs and radicals in place even after point compression.
function handle(p,target){
  const dx=target[0]-p[0],dy=target[1]-p[1],len=Math.hypot(dx,dy);
  return len<=5?target:[p[0]+Math.round(5*dx/len),p[1]+Math.round(5*dy/len)];
}

// A live stroke only changes at its tail. Freeze complete runs of curves so
// a long flourish does not re-parse every earlier point at each display frame.
// Keep original pressure and translucent rendering for previously saved ink.
const live=new WeakMap();
const stride=64;
function strokePath(group,n,d,w){
  const path=group.children[n]||group.appendChild(element('path'));
  path.setAttribute('stroke-width',w);
  path.setAttribute('vector-effect','non-scaling-stroke');
  path.setAttribute('d',d);
}
export function paint(group,points,style,writing=false){
  if(!points.length)return;
  const base=widths[style.size], old=writing&&live.get(group);
  if(!old){
    group.setAttribute('stroke',style.colour);
    group.setAttribute('fill','none');
    group.setAttribute('opacity',style.type==='h'?'.37':'1');
    group.setAttribute('stroke-linecap','round');
    group.setAttribute('stroke-linejoin','round');
  }
  const start=old?.index||0;
  let from=start?mid(points[start-1],points[start]):points[0];
  let d='M'+xy(from), n=start/stride;
  const bands=style.type==='f'?new Map():null;
  for(let i=start;i<points.length;i++){
    const p=points[i],to=i+1<points.length?mid(p,points[i+1]):p;
    const a=handle(p,from),b=handle(p,to);
    const curve=(a===from?'':'L'+xy(a))+'Q'+xy(p)+' '+xy(b)+(b===to?'':'L'+xy(to));
    if(bands){
      const pressure=p[2]??8;
      bands.set(pressure,(bands.get(pressure)||'')+'M'+xy(from)+curve);
    }else{
      d+=curve;
      if(writing&&(i+1)%stride===0&&i+1<points.length){
        strokePath(group,n++,d,base);
        live.set(group,{index:i+1});
        d='M'+xy(to);
      }
    }
    from=to;
  }
  if(bands){
    for(const [level,path] of bands)strokePath(group,n++,path,base*(.42+level*.09));
  }else strokePath(group,n++,d,base*(style.type==='h'?5:1));
  if(!writing)live.delete(group);
  while(group.children.length>n)group.lastChild.remove();
}
export function drawStroke(svg,line,yOffset=0){
  const {points,style}=decode(line);
  if(yOffset)for(const pt of points)pt[1]+=yOffset;
  const el=element(style?'g':'polyline');
  if(style)paint(el,points,style);
  else el.setAttribute('points',points.length===1?[points[0],points[0]].join(' '):points.join(' '));
  svg.append(el);
  return el;
}
export function distance([x,y],[a,b],[c,d]){
  const u=c-a,v=d-b,t=Math.min(1,Math.max(0,((x-a)*u+(y-b)*v)/(u*u+v*v||1)));
  return Math.hypot(a+t*u-x,b+t*v-y);
}
export function simplify(points){
  if(points.length<=2)return points;
  const keep=new Set([0,points.length-1]),stack=[[0,points.length-1]];
  while(stack.length){
    const [a,b]=stack.pop();
    let best=.72,index;
    for(let j=a+1;j<b;j++){
      const d=distance(points[j],points[a],points[b]);
      if(d>best){best=d;index=j}
    }
    if(index!==undefined){keep.add(index);stack.push([a,index],[index,b])}
  }
  return points.filter((_,i)=>keep.has(i));
}

// A Pencil wins over a touch in progress and suppresses palm events across
// paper, answer and scratch layers. Mouse and single-finger use stay available.
let stylusUntil=0;
export function markPen(e){
  if(e.pointerType==='pen')stylusUntil=performance.now()+650;
}
export function isPalm(e){
  return e.pointerType==='touch'&&(performance.now()<stylusUntil||Math.max(e.width,e.height)>40);
}
export function bindInk(svg,{lines,erase=()=>false,start,change,finish,enabled=()=>true}){
  let drag=null,frame=0;
  function redraw(){
    cancel();
    svg.replaceChildren();
    for(const line of lines())drawStroke(svg,line);
  }
  function cancel(){
    if(!drag)return;
    cancelAnimationFrame(frame);frame=0;
    drag.group?.remove();
    if(drag.erased){
      drag.list.splice(0,drag.list.length,...drag.before);
      svg.replaceChildren();
      for(const line of drag.list)drawStroke(svg,line);
    }
    drag=null;
    finish?.();
  }
  function sample(e){
    const d=drag;
    markPen(e);
    const point=[Math.round(Math.max(0,Math.min(d.w,(e.clientX-d.rect.left)*d.sx))),
                 Math.round(Math.max(0,Math.min(d.h,(e.clientY-d.rect.top)*d.sy)))];
    if(d.erase){
      const cursor=[point[0]/d.sx,point[1]/d.sy];
      for(let i=d.list.length-1;i>=0;i--){
        const pts=d.hit[i];
        if(pts.some((b,j)=>distance(cursor,pts[j-1]||b,b)<=11)){
          d.hit.splice(i,1);d.list.splice(i,1);svg.children[i].remove();d.erased=true;
        }
      }
      return;
    }
    const last=d.points.at(-1);
    if(last&&point[0]===last[0]&&point[1]===last[1])return;
    d.points.push(point);
  }
  function down(e){
    if(!enabled(e)||!e.isPrimary||![0,5].includes(e.button)||isPalm(e))return;
    markPen(e);
    if(e.pointerType==='pen'&&drag?.touch)cancel();
    if(drag)return;
    const rect=svg.getBoundingClientRect(),{width:w,height:h}=svg.viewBox.baseVal;
    if(!rect.width||!rect.height||!w||!h)return;
    e.preventDefault();svg.setPointerCapture(e.pointerId);
    const list=lines(),sx=w/rect.width,sy=h/rect.height;
    const removing=erase() || e.button===5;
    const hit=removing?list.map(line=>unpack(line).map(([x,y])=>[x/sx,y/sy])):null;
    drag={rect,w,h,sx,sy,id:e.pointerId,touch:e.pointerType==='touch',points:[],style:{...pen},list,
      before:list.slice(),erase:removing,hit};
    start?.();
    if(!removing)drag.group=svg.appendChild(element('g'));
    sample(e);
    if(!removing)paint(drag.group,drag.points,drag.style,true);
  }
  function move(e){
    if(!drag||drag.id!==e.pointerId)return;
    if(isPalm(e)){cancel();return}
    const batch=e.getCoalescedEvents?.();
    if(batch?.length)for(const point of batch)sample(point);
    else sample(e);
    if(!drag.erase&&!frame)frame=requestAnimationFrame(()=>{
      frame=0;
      if(drag)paint(drag.group,drag.points,drag.style,true);
    });
  }
  function end(e){
    if(!drag||drag.id!==e.pointerId)return;
    markPen(e);
    if(e.type==='pointercancel'||isPalm(e)){cancel();return}
    const d=drag;
    if(e.type==='pointerup')sample(e);
    cancelAnimationFrame(frame);frame=0;drag=null;
    if(!d.erase){
      const points=simplify(d.points);
      paint(d.group,points,d.style);
      d.list.push(encode(points,d.style));
    }
    if(!d.erase||d.erased)change?.(d.before);
    finish?.();
  }
  const handlers={pointerdown:down,pointermove:move,pointerup:end,pointercancel:end,lostpointercapture:end};
  for(const [event,fn] of Object.entries(handlers))svg.addEventListener(event,fn);
  redraw();
  return {redraw,cancel,get active(){return !!drag},destroy(){
    cancel();
    for(const [event,fn] of Object.entries(handlers))svg.removeEventListener(event,fn);
  }};
}
