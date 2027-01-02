// Two coordinates per sample, stored as printable characters to keep long papers small.
// Keep the original 840-unit width. Negative part-local Y (crossing upwards)
// uses a reserved range which never occurs in legacy 246/480-unit pads.
const width=840;
export const encode=points=>points.map(([x,y])=>String.fromCharCode(256+x,y<0?32768-y:256+y)).join('');
export function unpack(line){
  const points=[];
  if(typeof line==='string')for(let i=0;i+1<line.length;i+=2)
    points.push([line.charCodeAt(i)-256,line.charCodeAt(i+1)>=32768?32768-line.charCodeAt(i+1):line.charCodeAt(i+1)-256]);
  return points;
}
function stroke(svg,points){
  const el=document.createElementNS('http://www.w3.org/2000/svg','polyline');
  el.setAttribute('points',points.length===1?[points[0],points[0]].join(' '):points.join(' '));
  svg.append(el);
  return el;
}
function segmentDistance([x,y],[a,b],[c,d]){
  const u=c-a,v=d-b,t=Math.min(1,Math.max(0,((x-a)*u+(y-b)*v)/(u*u+v*v||1)));
  return Math.hypot(a+t*u-x,b+t*v-y);
}
function simplify(points) {
  if(points.length<=2)return points;
  const keep=new Set([0,points.length-1]),stack=[[0,points.length-1]];
  while(stack.length){
    const [a,b]=stack.pop();
    let best=1.15,index;
    for(let j=a+1;j<b;j++){
      const d=segmentDistance(points[j],points[a],points[b]);
      if(d>best){best=d;index=j}
    }
    if(index!==undefined){keep.add(index);stack.push([a,index],[index,b])}
  }
  return points.filter((_,i)=>keep.has(i));
}
const symbols={
  pan:'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',
  add:'M4 6h16M12 10v11M7 16h10',
  undo:'M8 4 3 9l5 5M4 9h11a6 6 0 0 1 0 12H9',
  redo:'M16 4l5 5-5 5m4-5H9a6 6 0 0 0 0 12h6',
  eraser:'m3 13 10-10 8 8-10 10H8l-5-5zm4-4 8 8m-4 4h10',
  zoom:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
  close:'m5 13 5 5L20 6',
  pen:'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4'
};
const icon=name=>'<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+symbols[name]+'"/></svg>';
const tool=(action,label)=>'<button type="button" data-pad="'+action+'" title="'+label+'" aria-label="'+label+'">'+icon(action)+'</button>';

export function toggleHand(){
  return '<button type="button" class="toggle-hand" data-writing>'+icon('pen')+'手写</button>';
}
function extent(paths){
  let top=Infinity,bottom=-Infinity;
  for(const path of paths)for(const [,y] of path){top=Math.min(top,y);bottom=Math.max(bottom,y)}
  return {top,bottom};
}
export function showScript(host,answer){
  const pages=[['手写答案',answer.hand?.answer],...(answer.hand?.work||[]).map((p,i)=>['过程 '+(i+1),p])];
  for(const [name,lines] of pages){
    if(!lines?.length)continue;
    const paths=lines.map(unpack),{top,bottom}=extent(paths);
    if(!Number.isFinite(top))continue;
    const box=document.createElement('figure');
    box.className='hand-copy';
    box.innerHTML='<figcaption></figcaption><svg></svg>';
    box.firstChild.textContent=name;
    const svg=box.lastChild;
    svg.setAttribute('viewBox',[-5,top-20,width+10,Math.max(90,bottom-top+40)].join(' '));
    for(const path of paths)if(path.length)stroke(svg,path);
    host.append(box);
  }
}

export function readingMode(subject,kind){
  if(kind==='choice')return 'choice';
  if(kind==='truth')return 'digits';
  if(subject==='cs' && ['text','short','code','table'].includes(kind))return 'cs';
  return kind==='short'?'digits':kind==='number'?'math':null;
}

// Truth table outputs can be written down a column or across a row.
// Split only non-overlapping rows and never coerce a different digit to a bit.
export function readBits(paths,recognize){
  const boxes=paths.map(path=>({path,...extent([path])})).sort((a,b)=>a.top-b.top);
  const rows=[];
  for(const {top,bottom,path} of boxes){
    let row=rows.at(-1);
    if(!row||top>row.bottom){row={paths:[],bottom};rows.push(row)}
    row.bottom=Math.max(row.bottom,bottom);row.paths.push(path);
  }
  if(!rows.length||rows.length>64)return null;
  let text='',confident=true;
  for(const row of rows){
    const r=recognize(row.paths,'digits');
    if(!r||!/^[01]+$/.test(r.text))return null;
    text+=r.text;confident&&=r.confident;
  }
  return {text,confident,alternatives:[]};
}

let penSeen=false;
// All subparts share one SVG. Ownership follows the point of pen-down,
// never the end of a stroke. The marks in the margin do not intercept input.
export function mountPad(host,{parts,subject,start,change,select,apply,keyboard}){
  let side='answer',index=start,mode='pen',drag=null,timer,version=0,disposed=false;
  let lastPen=-Infinity;
  const undo=[],redo=[];
  host.innerHTML='<div class="pad-tools"><select aria-label="定位小问"></select>'+
    '<select aria-label="书写内容"><option value="answer">答案</option><option value="work">过程</option></select>'+
    tool('undo','撤销')+tool('redo','重做')+tool('eraser','整笔擦除')+tool('pan','拖动纸面')+
    tool('add','为当前小问加长纸面')+tool('zoom','放大书写')+'</div>'+
    '<div class="pad-scroll" tabindex="0"><div class="ink-page"><div class="ink-labels"></div>'+
    '<svg class="notebook" role="img" aria-label="整页手写区"></svg></div></div>'+
    '<div class="pad-bottom"><div class="pad-read" role="status"></div><button data-pad="type">键入</button></div>';
  const get=s=>host.querySelector(s),button=name=>get('[data-pad="'+name+'"]');
  const [picker,layer]=host.querySelectorAll('select');
  const scroll=get('.pad-scroll'),svg=get('.notebook'),labels=get('.ink-labels'),status=get('.pad-read');
  const rows=parts.map(({label,kind,answer,marks},i)=>{
    picker.add(new Option(label,i));
    const tag=document.createElement('span');tag.textContent=label;labels.append(tag);
    return {i,tag,kind,answer,marks,label,top:0,size:0};
  });
  const current=()=>rows[index];
  const hand=row=>row.answer.hand??={answer:[],work:[[]]};
  const lines=row=>side==='answer'?row.answer.hand?.answer||[]:row.answer.hand?.work?.[0]||[];
  let total=0;
  function layout(){
    total=0;
    for(const row of rows){
      row.top=total;
      const h=row.answer.hand;
      const base=side==='work'?Math.max(1,h?.work?.length||0)*480:
        ['text','code','draw','table','truth'].includes(row.kind)?Math.min(1500,480+90*(row.marks||1)):360;
      row.size=Math.max(base,h?.space?.[side]||0);
      total+=row.size;
    }
    // Cover even a tall split panel down to the last pixel. Only the last
    // part gains space, so no existing answer moves on rotation.
    const fit=Math.ceil(width*scroll.clientHeight/Math.max(1,scroll.clientWidth));
    total=Math.max(total,Math.min(18000,fit));
    const last=rows.at(-1);
    last.size=total-last.top;
    svg.setAttribute('viewBox','0 0 '+width+' '+total);
    for(const row of rows)row.tag.style.top=(100*row.top/total)+'%';
  }
  function paint(){
    svg.replaceChildren();
    layout();
    for(const row of rows){
      const pages=side==='answer'?[row.answer.hand?.answer]:row.answer.hand?.work;
      row.paths=[];
      pages?.forEach((page,k)=>page?.forEach((line,j)=>{
        const pts=unpack(line).map(([x,y])=>[x,row.top+480*k+y]);
        if(pts.length)row.paths.push({pts,k,j,el:stroke(svg,pts)});
      }));
    }
    controls();
  }
  function controls(){
    button('undo').disabled=!undo.length;
    button('redo').disabled=!redo.length;
    for(const name of ['eraser','pan'])button(name).setAttribute('aria-pressed',mode===name);
    svg.dataset.mode=mode;
    picker.value=index;
    for(const row of rows)row.tag.classList.toggle('here',row===current());
  }
  function choose(i){
    index=i;select(i);controls();
  }
  function jump(i){
    choose(i);
    scroll.scrollTop=rows[i].top*svg.getBoundingClientRect().width/width;
    suggest();
  }
  function cancelReading(){clearTimeout(timer);version++}
  function suggest(delay=0){
    cancelReading();
    const v=version,row=current(),a=row.answer,kind=row.kind;
    const reading=readingMode(subject,kind);
    status.replaceChildren();
    if(mode!=='pen'){status.textContent=mode==='pan'?'拖动纸面，再点移动图标继续写':'划过笔迹擦除，再点橡皮继续写';return}
    if(side==='work'){status.textContent='过程保留原稿，切回「答案」识别';return}
    if(!lines(row).length){
      status.textContent=a.text||a.choice||(
        reading==='cs'?'英文请用正楷，字母和数字稍留间距':reading==='choice'?'写一个选项字母 A–D':
        reading?'可写数字或分数，点候选填入':'可在整页书写，原稿随题保存');
      return;
    }
    if(a.hand.confirmed){status.textContent='已确认 · '+(a.text||a.choice||'已填入');return}
    if(!reading){status.textContent='原稿会保留，点「键入」填写答题卡';return}
    status.textContent='识别中…';
    timer=setTimeout(async()=>{
      try{
        const {recognize}=await import('./ink-recognizer.js?v=2');
        if(disposed||v!==version||!host.isConnected)return;
        const paths=lines(row).map(unpack);
        const result=kind==='truth'?readBits(paths,recognize):recognize(paths,reading);
        if(!result){status.textContent='未读清，已保留笔迹，可点「键入」补充';return}
        status.textContent=result.confident?'填入':'请核对';
        for(const text of [result.text,...result.alternatives]){
          const b=document.createElement('button');
          b.type='button';b.textContent=text;b.title=text;
          b.setAttribute('aria-label','确认填入 '+row.label+' '+text);
          b.onclick=()=>{
            if(disposed||v!==version||drag)return;
            if(apply(index,text)){a.hand.confirmed=true;change();suggest()}
          };
          status.append(b);
        }
      }catch{if(v===version)status.textContent='识别暂不可用，已保留笔迹'}
    },delay);
  }
  // Capture only the affected rows and keep the last 45 edits reversible.
  function snapshot(row){
    const h=row.answer.hand;
    return {row,content:side==='answer'?lines(row).slice():(h?.work||[[]]).map(p=>p.slice())};
  }
  function toAnswer(i){
    if(side!=='answer'){
      layer.value='answer';layer.onchange();
    }
    mode='pen';jump(i);
  }
  function updated(){
    controls();suggest(330);change();
  }
  function restore(stack,target){
    const edits=stack.pop();if(!edits)return;
    target.push(edits.map(({row})=>snapshot(row)));
    for(const {row,content} of edits){
      const h=hand(row);
      h[side]=content;
      if(side==='answer')h.confirmed=false;
    }
    choose(edits[0].row.i);paint();updated();
  }
  picker.onchange=()=>jump(+picker.value);
  layer.onchange=()=>{
    side=layer.value;undo.length=redo.length=0;mode='pen';paint();jump(index);
  };
  host.onclick=e=>{
    const name=e.target.closest('button')?.dataset.pad;
    if(!name||drag)return;
    if(name==='type'){keyboard(index);return}
    if(name==='undo')restore(undo,redo);
    if(name==='redo')restore(redo,undo);
    if(name==='eraser'||name==='pan'){
      mode=mode===name?'pen':name;controls();suggest();
    }
    if(name==='zoom'){
      const big=host.classList.toggle('enlarged');
      const b=button('zoom');
      b.innerHTML=icon(big?'close':'zoom');
      b.title=big?'完成':'放大书写';b.setAttribute('aria-label',b.title);
      layout();jump(index);
    }
    if(name==='add'){
      const row=current(),h=hand(row);
      if(row.size>=18000){status.textContent='本问纸面已达上限';return}
      (h.space??={})[side]=row.size+480;
      paint();change();
      scroll.scrollTop=Math.max(0,(row.top+row.size)*scroll.clientWidth/width-scroll.clientHeight);
    }
  };
  function draw(e){
    const d=drag;
    const x=Math.round(Math.min(width,Math.max(0,(e.clientX-d.left)*d.scale)));
    const y=Math.round(Math.min(total,d.owner.top+22000,Math.max(0,d.owner.top-22000,(e.clientY-d.top)*d.scale)));
    const pt=[x,y];
    if(d.erase){
      const radius=12*d.scale;
      for(const row of rows)for(const item of row.paths){
        if(item.removed||!item.pts.some((p,j)=>segmentDistance(pt,item.pts[j-1]||p,p)<=radius))continue;
        item.removed=true;item.el.remove();d.touched.add(row);
      }
      return;
    }
    const last=d.points.at(-1);
    if(last&&Math.hypot(x-last[0],y-last[1])<1.1)return;
    d.points.push(pt);
    if(!d.path)d.path=stroke(svg,[pt]);
    else{
      const p=svg.createSVGPoint();p.x=x;p.y=y;d.path.points.appendItem(p);
    }
  }
  function end(e){
    if(!drag||drag.id!==e.pointerId)return;
    const d=drag;
    picker.disabled=layer.disabled=false;
    if(d.pan){drag=null;return}
    if(e.type==='pointerup')draw(e);
    drag=null;
    const row=d.owner;
    if(!d.erase)d.touched.add(row);
    if(d.touched.size){
      undo.push([...d.touched].map(snapshot));if(undo.length>45)undo.shift();
      redo.length=0;
      for(const r of d.touched)if(side==='answer')hand(r).confirmed=false;
      if(d.erase){
        for(const r of d.touched)for(const item of r.paths.slice().reverse()){
          if(item.removed)(side==='answer'?hand(r).answer:hand(r).work[item.k]).splice(item.j,1);
        }
        paint();
      }else{
        const h=hand(row),pts=simplify(d.points);
        const page=side==='answer'?h.answer:(h.work[0]??=[]);
        const j=page.push(encode(pts.map(([x,y])=>[x,y-row.top])))-1;
        const bottom=extent([pts]).bottom;
        if(row===rows.at(-1)&&bottom-row.top>(h.space?.[side]||0))
          (h.space??={})[side]=bottom-row.top+4;
        d.path.setAttribute('points',pts.length===1?[pts[0],pts[0]].join(' '):pts.join(' '));
        row.paths.push({pts,k:0,j,el:d.path});
      }
      updated();
    }else suggest();
  }
  svg.onpointerdown=e=>{
    if(e.pointerType==='pen'){penSeen=true;lastPen=performance.now()}
    const finger=e.pointerType==='touch';
    if(drag?.pan&&e.pointerType==='pen')drag=null;
    if(drag||!e.isPrimary||![0,5].includes(e.button))return;
    if(finger&&penSeen&&performance.now()-lastPen<350)return;
    e.preventDefault();
    svg.setPointerCapture(e.pointerId);
    if(mode==='pan'||finger&&penSeen){
      drag={pan:true,id:e.pointerId,y:e.clientY,scroll:scroll.scrollTop};return;
    }
    const rect=svg.getBoundingClientRect(),scale=width/rect.width;
    const y=(e.clientY-rect.top)*scale;
    const row=rows.find(r=>y<r.top+r.size)||rows.at(-1);
    cancelReading();status.replaceChildren();choose(row.i);
    picker.disabled=layer.disabled=true;
    drag={id:e.pointerId,left:rect.left,top:rect.top,scale,owner:row,points:[],touched:new Set(),erase:mode==='eraser'||e.button===5};
    draw(e);
  };
  svg.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(drag.pan){scroll.scrollTop=drag.scroll+drag.y-e.clientY;return}
    if(e.pointerType==='pen')lastPen=performance.now();
    for(const sample of e.getCoalescedEvents?.()||[])draw(sample);
    draw(e);
  };
  svg.onpointerup=svg.onpointercancel=svg.onlostpointercapture=end;
  svg.oncontextmenu=e=>e.preventDefault();
  const observer=new ResizeObserver(()=>{if(!disposed&&!drag)layout()});
  observer.observe(scroll);
  paint();jump(index);
  return {jump:toAnswer,dispose(){disposed=true;cancelReading();observer.disconnect();host.onclick=null;host.classList.remove('enlarged');host.replaceChildren()}};
}
