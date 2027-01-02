// Shared between the paper, the answer pads and the independent scratchpad.
const types = {b:'圆珠笔', f:'钢笔', h:'荧光笔'};
const colours = {'#19283d':'墨黑','#1369cd':'蓝色','#d43640':'红色','#14795b':'绿色'};
const widths = [1.35,2.1,3.2,4.6];
const storageKey = 'pp.pen.v1';
const pen = {type:'b',size:1,colour:'#19283d'};
export const currentPen=()=>({...pen});
const controls = new Set();
try {
  const p=JSON.parse(localStorage.getItem(storageKey));
  if(p && Object.hasOwn(types,p.type) && Number.isInteger(p.size) && widths[p.size] && /^#[\da-f]{6}$/i.test(p.colour))
    Object.assign(pen,{type:p.type,size:p.size,colour:p.colour});
} catch {}

const toolbar = `
<style>
:host {display:block;min-width:0;color:var(--pp-ink,inherit);line-height:normal}
:host([hidden]) {display:none}
* {box-sizing:border-box}
.bar {display:flex;align-items:center;gap:3px;min-width:0;overflow-x:auto;scrollbar-width:none;padding:2px 5px;user-select:none;-webkit-user-select:none;overscroll-behavior:contain}
.bar::-webkit-scrollbar {display:none}
label,button {position:relative;display:flex;align-items:center;justify-content:center;height:34px;border:0;border-radius:8px;color:inherit;cursor:pointer;font:550 14px/1.3 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;background:none;flex:none;padding:0;touch-action:manipulation}
label:not(.custom) {padding:0 8px;gap:5px;background:var(--pp-soft,rgba(125,145,165,.11));white-space:nowrap}
label:not(.custom)::after {content:'';width:5px;height:5px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:translateY(-1px) rotate(45deg);opacity:.65}
select,input {position:absolute;inset:0;opacity:0;width:100%;height:100%;padding:0;margin:0;cursor:pointer;font-size:16px}
label:focus-within,button:focus-visible {outline:2px solid #4589df;outline-offset:-2px}
.type span {min-width:42px;text-align:center}
.thickness i {width:20px;border-radius:5px;background:currentColor}
.colours {display:flex;justify-content:center;align-items:center;margin-left:3px}
button,.custom {width:32px}
button::before,.custom::before {content:'';width:18px;height:18px;border-radius:50%;background:var(--ink);box-shadow:inset 0 0 0 1px #6b7d8e30}
button[aria-pressed=true]::after,.custom.active::after {content:'';position:absolute;width:22px;height:22px;border:1.6px solid currentColor;border-radius:50%}
.custom:not(.active)::before {background:conic-gradient(#ec5252,#eccf4a,#5bad6a,#45b7cb,#4871e0,#bb66cc,#ec5252)}
</style>
<div class="bar" role="group" aria-label="画笔设置">
<label class="type"><span></span><select aria-label="笔型">${Object.entries(types).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')}</select></label>
<label class="thickness" title="笔画粗细"><i></i><select aria-label="笔画粗细">${['细','中','粗','特粗'].map((v,i)=>'<option value="'+i+'">'+v+'</option>').join('')}</select></label>
<div class="colours">${Object.entries(colours).map(([k,v])=>'<button type="button" title="'+v+'" aria-label="'+v+'" data-colour="'+k+'" style="--ink:'+k+'"></button>').join('')}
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
      root.querySelector('.type select').onchange=e=>set('type',e.target.value);
      root.querySelector('.thickness select').onchange=e=>set('size',+e.target.value);
      root.querySelector('input').oninput=e=>set('colour',e.target.value);
      for(const b of root.querySelectorAll('button'))b.onclick=()=>set('colour',b.dataset.colour);
    }
    connectedCallback(){controls.add(this);this.update()}
    disconnectedCallback(){controls.delete(this)}
    update(){
      const $=q=>this.shadowRoot.querySelector(q);
      $('.type span').textContent=types[pen.type];
      $('.type select').value=pen.type;
      $('.thickness select').value=pen.size;
      $('.thickness i').style.height=widths[pen.size]+'px';
      for(const b of this.shadowRoot.querySelectorAll('button'))b.setAttribute('aria-pressed',b.dataset.colour===pen.colour);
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

// Midpoint Béziers smooth jitter. Pressure bands share paths so even a long
// pressure-sensitive stroke creates at most 16 SVG paths. Non-scaling widths
// keep the nib round on the non-square viewBox used for original paper images.
export function paint(group,points,style){
  const paths=new Map(),base=widths[style.size];
  if(!points.length)return;
  let from=points[0];
  for(let i=0;i<points.length;i++){
    const p=points[i],to=i+1<points.length?mid(p,points[i+1]):p;
    const pressure=style.type==='f'?(p[2]??8):8;
    const a=handle(p,from),b=handle(p,to);
    const curve='M'+xy(from)+(a===from?'':'L'+xy(a))+'Q'+xy(p)+' '+xy(b)+(b===to?'':'L'+xy(to));
    paths.set(pressure,(paths.get(pressure)||'')+curve);
    from=to;
  }
  group.setAttribute('stroke',style.colour);
  group.setAttribute('fill','none');
  group.setAttribute('opacity',style.type==='h'?'.37':'1');
  group.setAttribute('stroke-linecap','round');
  let n=0;
  for(const [level,d] of paths){
    const path=group.children[n++]||group.appendChild(element('path'));
    const multiplier=style.type==='h' ? 5 : style.type==='f' ? 0.42+level*.09 : 1;
    path.setAttribute('stroke-width',base*multiplier);
    path.setAttribute('vector-effect','non-scaling-stroke');
    path.setAttribute('d',d);
  }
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
export function simplify(points,variable){
  if(points.length<=2)return points;
  const keep=new Set([0,points.length-1]),stack=[[0,points.length-1]];
  while(stack.length){
    const [a,b]=stack.pop();
    let best=1.05,index;
    for(let j=a+1;j<b;j++){
      let d=distance(points[j],points[a],points[b]);
      if(variable){
        const estimate=points[a][2]+(points[b][2]-points[a][2])*(j-a)/(b-a);
        d=Math.max(d,Math.abs(estimate-points[j][2])*.55);
      }
      if(d>best){best=d;index=j}
    }
    if(index!==undefined){keep.add(index);stack.push([a,index],[index,b])}
  }
  return points.filter((_,i)=>keep.has(i));
}

// Pressure samples use four bits of precision. On a finger or mouse, a
// diagonal nib and writing speed shape the stroke. dx/dy are measured in CSS px.
export function samplePressure(e,lastPressure,dx=0,dy=0,dt=1){
  const tilt=Math.abs(dx+dy)/(Math.SQRT2*Math.hypot(dx,dy)||1);
  const speed=Math.hypot(dx,dy)/Math.max(1,dt);
  let pressure=lastPressure!=null ? .36+.43*tilt-.1*Math.min(1,speed) : .42;
  if(e.pointerType==='pen'&&e.pressure>0)pressure=e.pressure;
  if(e.type==='pointerup')pressure=.1;
  return Math.round(lastPressure!=null ? lastPressure*.4+9*pressure : 15*pressure);
}

// A Pencil wins over a touch in progress and suppresses palm events across
// paper, answer and scratch layers. Mouse and single-finger use stay available.
let stylusUntil=0;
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
    if(e.pointerType==='pen')stylusUntil=performance.now()+600;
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
    if(last&&Math.hypot(point[0]-last[0],point[1]-last[1])<1.2)return;
    const dx=last?(point[0]-last[0])/d.sx:0,dy=last?(point[1]-last[1])/d.sy:0;
    point.push(samplePressure(e,last?.[2],dx,dy,e.timeStamp-d.at));
    d.at=e.timeStamp;
    d.points.push(point);
  }
  function down(e){
    if(!enabled()||!e.isPrimary||![0,5].includes(e.button))return;
    if(e.pointerType==='touch'&&(performance.now()<stylusUntil||Math.max(e.width,e.height)>40))return;
    if(e.pointerType==='pen'&&drag?.touch)cancel();
    if(drag)return;
    const rect=svg.getBoundingClientRect(),{width:w,height:h}=svg.viewBox.baseVal;
    if(!rect.width||!rect.height||!w||!h)return;
    e.preventDefault();svg.setPointerCapture(e.pointerId);
    const list=lines(),sx=w/rect.width,sy=h/rect.height;
    const removing=erase() || e.button===5;
    const hit=removing?list.map(line=>unpack(line).map(([x,y])=>[x/sx,y/sy])):null;
    drag={rect,w,h,sx,sy,id:e.pointerId,touch:e.pointerType==='touch',points:[],style:{...pen},list,
      before:list.slice(),at:e.timeStamp,erase:removing,hit};
    start?.();
    if(!removing)drag.group=svg.appendChild(element('g'));
    sample(e);
    if(!removing)paint(drag.group,drag.points,drag.style);
  }
  function move(e){
    if(!drag||drag.id!==e.pointerId)return;
    if(drag.touch&&performance.now()<stylusUntil){cancel();return}
    const batch=e.getCoalescedEvents?.();
    if(batch?.length)for(const point of batch)sample(point);
    else sample(e);
    if(!drag.erase&&!frame)frame=requestAnimationFrame(()=>{
      frame=0;
      if(drag)paint(drag.group,drag.points,drag.style);
    });
  }
  function end(e){
    if(!drag||drag.id!==e.pointerId)return;
    if(e.type==='pointercancel'){cancel();return}
    const d=drag;
    if(e.type==='pointerup')sample(e);
    cancelAnimationFrame(frame);frame=0;drag=null;
    if(!d.erase){
      const points=simplify(d.points,d.style.type==='f');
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
