// Two coordinates per sample, stored as printable characters to keep long papers small.
// The viewBox never changes, even when the device rotates or the divider moves.
const width=840, heights={answer:246,work:480};
export const encode=points=>points.map(([x,y])=>String.fromCharCode(256+x,256+y)).join('');
export function unpack(line){
  const points=[];
  if(typeof line==='string')for(let i=0;i+1<line.length;i+=2)
    points.push([line.charCodeAt(i)-256,line.charCodeAt(i+1)-256]);
  return points;
}
function stroke(svg,points){
  const el=document.createElementNS('http://www.w3.org/2000/svg','polyline');
  el.setAttribute('points',points.length===1?[points[0],points[0]].join(' '):points.join(' '));
  svg.append(el);
  return el;
}
function redraw(svg,lines,side){
  svg.setAttribute('viewBox','0 0 '+width+' '+heights[side]);
  svg.replaceChildren();
  for(const line of lines)stroke(svg,unpack(line));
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
  undo:'M8 4 3 9l5 5M4 9h11a6 6 0 0 1 0 12H9',
  redo:'M16 4l5 5-5 5m4-5H9a6 6 0 0 0 0 12h6',
  eraser:'m3 13 10-10 8 8-10 10H8l-5-5zm4-4 8 8m-4 4h10',
  zoom:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
  close:'m5 13 5 5L20 6',
  pen:'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4'
};
const icon=name=>'<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+symbols[name]+'"/></svg>';
const tool=(action,label)=>'<button type="button" data-pad="'+action+'" title="'+label+'" aria-label="'+label+'">'+icon(action)+'</button>';
export function toggleHand(on){
  return '<button type="button" class="toggle-hand" data-writing aria-pressed="'+on+'">'+icon('pen')+'手写</button>';
}
export function showScript(host,answer) {
  const pages=[['手写答案',answer.hand?.answer,'answer'],
    ...(answer.hand?.work||[]).map((p,i)=>['过程 '+(i+1),p,'work'])];
  for(const [name,lines,side] of pages){
    if(!lines?.length)continue;
    const box=document.createElement('figure');
    box.className='hand-copy';
    box.innerHTML='<figcaption></figcaption><svg></svg>';
    box.firstChild.textContent=name;
    redraw(box.lastChild,lines,side);
    host.append(box);
  }
}

export function mountPad(host,{label,kind,answer,change,apply,select}) {
  const hand=answer.hand??={answer:[],work:[[]]};
  let side=hand.side || (['text','code','draw','ticks','truth','checks','table'].includes(kind)?'work':'answer');
  let page=hand.page || 0,remove=false,drag=null,timer,revision=0,modal;
  const lines=()=>side==='answer'?hand.answer:hand.work[page];
  const mode=kind==='choice'?'choice':kind==='short'?'digits':'math';
  const hint=mode==='choice'?'单独写一个字母 A、B、C 或 D':mode==='digits'?'单行书写数字，字符稍留间距':'单行书写数字或分数，单位可在下方补充';
  const pad=document.createElement('div');
  pad.className='inkpad';
  pad.innerHTML='<div class="pad-tools"><div class="hand-mode"><button data-pad="answer">答案</button><button data-pad="work">过程</button></div>'+
    tool('undo','撤销')+tool('redo','重做')+tool('eraser','整笔擦除')+tool('zoom','放大书写')+'</div>'+
    '<div class="ink-page"><svg class="notebook" role="img"></svg><span class="pad-ghost" aria-hidden="true"></span></div>'+
    '<div class="pad-bottom"><div role="status" class="pad-read"></div>'+
    '<div class="pad-turn"><button data-pad="prev" aria-label="上一页过程">‹</button><span></span><button data-pad="more"></button></div>'+
    '<button data-pad="clear">清页</button></div>';
  host.append(pad);
  const find=s=>pad.querySelector(s), button=a=>find('[data-pad="'+a+'"]');
  const svg=find('.notebook'),status=find('.pad-read'),ghost=find('.pad-ghost');
  const history=[],future=[];
  function buttons(){
    button('undo').disabled=!history.length;
    button('redo').disabled=!future.length;
    button('eraser').setAttribute('aria-pressed',remove);
    button('answer').setAttribute('aria-pressed',side==='answer');
    button('work').setAttribute('aria-pressed',side==='work');
    button('answer').classList.toggle('filled',hand.answer.length>0);
    button('work').classList.toggle('filled',hand.work.some(p=>p.length));
    button('clear').disabled=!lines().length;
    find('.pad-turn').hidden=side==='answer';
    button('prev').disabled=!page;
    find('.pad-turn span').textContent=page+1+' / '+hand.work.length;
    button('more').textContent=page<hand.work.length-1?'下一页':'＋ 加页';
    button('more').disabled=page>=19;
    svg.classList.toggle('removing',remove);
    svg.setAttribute('aria-label',label+(side==='answer'?' 手写答案':' 手写过程，第 '+(page+1)+' 页'));
    ghost.textContent=side==='answer'?hint:'写下解题过程，可加页';
    ghost.hidden=!!lines().length;
  }
  function suggest(delay=0){
    clearTimeout(timer);const version=++revision;
    status.replaceChildren();
    if(side!=='answer')return;
    if(!hand.answer.length){
      if(answer.choice||answer.text?.trim())status.textContent='按答题栏内容批改';
      return;
    }
    if(hand.confirmed){status.textContent='已确认，按答题栏内容批改';return}
    status.textContent='识别中…';
    timer=setTimeout(async()=>{
      try{
        const {recognize}=await import('./ink-recognizer.js?v=1');
        if(version!==revision||!pad.isConnected)return;
        const result=recognize(hand.answer.map(unpack),mode);
        if(!result){status.textContent='未读清，可重写或直接在答题栏输入';return}
        status.textContent=result.confident?'确认填入':'请核对';
        for(const value of [result.text,...result.alternatives]){
          const b=document.createElement('button');
          b.type='button';b.textContent=value;
          b.setAttribute('aria-label','确认填入 '+value);
          b.onclick=()=>{
            if(version!==revision)return;
            if(apply(value)){
              hand.confirmed=true;change();suggest();
              if(modal)modal.close();
            }
          };
          status.append(b);
        }
      }catch{if(version===revision)status.textContent='识别暂不可用，笔迹已保留'}
    },delay);
  }
  host.confirmHand=()=>{
    if(hand.answer.length){hand.confirmed=!!(answer.choice||answer.text?.trim()||Object.values(answer.cells||{}).some(Boolean));suggest()}
  };
  function render(){
    redraw(svg,lines(),side);buttons();suggest();
  }
  function swap(next,n){
    side=hand.side=next;
    page=hand.page=n;
    history.length=future.length=0;remove=false;render();change();
  }
  function updated(){
    if(side==='answer')hand.confirmed=false;
    buttons();suggest(370);change();
  }
  function checkpoint(before){
    history.push(before);if(history.length>45)history.shift();
    future.length=0;updated();
  }
  function restore(stack,target){
    if(!stack.length)return;
    target.push(lines().slice());
    lines().splice(0,lines().length,...stack.pop());
    redraw(svg,lines(),side);updated();
  }
  function enlarge(){
    if(modal){modal.close();return}
    modal=document.createElement('dialog');
    modal.className='ink-window';modal.setAttribute('aria-label',label+' 放大书写');
    const title=document.createElement('h2');title.textContent=label;
    document.body.append(modal);modal.append(title,pad);
    const b=button('zoom');
    b.innerHTML=icon('close');b.title='完成';b.setAttribute('aria-label','完成');
    modal.onclose=()=>{
      host.append(pad);modal.remove();modal=null;
      b.innerHTML=icon('zoom');b.title='放大书写';b.setAttribute('aria-label',b.title);
      b.focus({preventScroll:true});
    };
    modal.showModal();
  }
  pad.onclick=e=>{
    const action=e.target.closest('button')?.dataset.pad;
    if(!action||drag)return;
    select();
    if(action==='answer'||action==='work'){if(side!==action)swap(action,page)}
    if(action==='prev'&&page>0)swap('work',page-1);
    if(action==='more'&&page<19){
      if(page===hand.work.length-1)hand.work.push([]);
      swap('work',page+1);
    }
    if(action==='eraser'){remove=!remove;buttons()}
    if(action==='zoom')enlarge();
    if(action==='undo')restore(history,future);
    if(action==='redo')restore(future,history);
    if(action==='clear'&&lines().length){
      const old=lines().splice(0);svg.replaceChildren();checkpoint(old);
    }
  };
  function draw(e){
    const d=drag;
    const pt=[Math.round(Math.min(width,Math.max(0,(e.clientX-d.rect.left)*width/d.rect.width))),
      Math.round(Math.min(heights[side],Math.max(0,(e.clientY-d.rect.top)*heights[side]/d.rect.height)))];
    if(d.erase){
      const radius=12*width/d.rect.width;
      for(let i=lines().length-1;i>=0;i--){
        const points=unpack(lines()[i]);
        if(points.some((b,j)=>segmentDistance(pt,points[j-1]||b,b)<=radius)){
          lines().splice(i,1);svg.children[i].remove();d.changed=true;
        }
      }
      return;
    }
    const last=d.points.at(-1);
    if(last&&Math.hypot(pt[0]-last[0],pt[1]-last[1])<1.2)return;
    d.points.push(pt);
    if(!d.path)d.path=stroke(svg,[pt]);
    else{
      const p=svg.createSVGPoint();[p.x,p.y]=pt;d.path.points.appendItem(p);
    }
  }
  function end(e){
    if(!drag||(e.pointerId!=null&&drag.id!==e.pointerId))return;
    const d=drag;
    if(e.type==='pointerup')draw(e);
    drag=null;
    if(!d.erase && d.points.length){
      const pts=simplify(d.points);
      d.path.setAttribute('points',pts.length===1?[pts[0],pts[0]].join(' '):pts.join(' '));
      lines().push(encode(pts));d.changed=true;
    }
    if(d.changed)checkpoint(d.before);else buttons();
  }
  svg.onpointerdown=e=>{
    if(drag||!e.isPrimary||![0,5].includes(e.button))return;
    const rect=svg.getBoundingClientRect();if(!rect.width||!rect.height)return;
    select();e.preventDefault();svg.setPointerCapture(e.pointerId);
    drag={rect,id:e.pointerId,points:[],before:lines().slice(),erase:remove||e.button===5};
    ghost.hidden=true;draw(e);
  };
  svg.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const points=e.getCoalescedEvents?.();
    if(points?.length)for(const pt of points)draw(pt);else draw(e);
  };
  svg.onpointerup=svg.onpointercancel=svg.onlostpointercapture=end;
  render();
}
