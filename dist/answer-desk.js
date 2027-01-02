// Only presentation preferences are shared across attempts on this device.
export function mountDesk() {
  const get=id=>document.getElementById(id);
  const desk=get('desk'), handle=get('divider'), panel=get('settings');
  const fields=get('fields'), range=get('ratio');
  const key='pp.answer-layout.v1';
  const defaults={rows:50,columns:56,axis:'columns',gap:'regular'};
  const pref={...defaults};
  try{
    const saved=JSON.parse(localStorage.getItem(key));
    for(const name of ['rows','columns']){
      if(Number.isFinite(saved?.[name]))pref[name]=saved[name];
    }
    if(saved?.axis==='rows')pref.axis='rows';
    if(['tight','loose'].includes(saved?.gap))pref.gap=saved.gap;
  }catch{}
  function persist(){
    try{localStorage.setItem(key,JSON.stringify(pref))}catch{}
  }

  const viewport=window.visualViewport;
  let axis, size, lo, hi, position, drag, frame, reduced=false, editingRatio;
  const editing=()=>fields.contains(document.activeElement) &&
    document.activeElement.matches('textarea:not([readonly]),input[type=text]:not([readonly])');
  function fitEditor(){
    if(!editing())return;
    const box=fields.getBoundingClientRect(), entry=document.activeElement.getBoundingClientRect();
    // Do not scroll the whole page (or a zoomed paper) to reveal the caret.
    if(entry.height>box.height-12 || entry.top<box.top+6)fields.scrollTop+=entry.top-box.top-6;
    else if(entry.bottom>box.bottom-6)fields.scrollTop+=entry.bottom-box.bottom+6;
  }
  function set(value){
    position=Math.round(Math.max(lo,Math.min(hi,value)));
    desk.style.setProperty('--paper-size',Math.round(size*position/100)+'px');
    handle.setAttribute('aria-valuenow',position);
    handle.setAttribute('aria-valuetext','题面 '+position+'%');
    range.value=position;
    get('percent').textContent=position+'%';
  }
  function remember(){
    if(reduced)editingRatio=position;
    else {pref[axis]=position;persist()}
  }
  function layout(){
    frame=0;
    if(desk.hidden || (viewport && Math.abs(viewport.scale-1)>.015))return;
    const height=Math.floor(viewport?.height||innerHeight);
    const body=document.body;
    body.style.setProperty('--desk-height',height+'px');
    body.style.setProperty('--desk-top',(viewport?.offsetTop||0)+'px');
    body.classList.toggle('short-view',height<540);
    const keyboard=editing() && height<innerHeight-100;
    body.classList.toggle('keyboard',keyboard);
    body.classList.toggle('typing',editing() && height<480);
    body.classList.toggle('tiny',editing() && height<315);
    const width=desk.clientWidth;
    const wide=width>=800 || (width>=630 && height<=510);
    axis=wide?pref.axis:'rows';
    const vertical=axis==='columns';
    desk.dataset.axis=axis;
    desk.dataset.gap=pref.gap;
    const cut=vertical?handle.offsetWidth:handle.offsetHeight;
    size=Math.max(1,(vertical?width:desk.clientHeight)-cut);
    // Keep both independent scrolling surfaces usable, even in landscape.
    const min=vertical?Math.min(308,size*.48):Math.min(height<360?62:100,size*.39);
    lo=Math.max(18,Math.ceil(100*min/size));
    hi=Math.min(82,Math.floor(100*(size-(vertical?min:Math.min(151,size*.46)))/size));
    handle.setAttribute('aria-orientation',vertical?'vertical':'horizontal');
    handle.setAttribute('aria-valuemin',range.min=lo);
    handle.setAttribute('aria-valuemax',range.max=hi);
    const typing=!vertical && editing() && height<555;
    if(!typing)editingRatio=undefined;
    reduced=typing;
    set(typing?(editingRatio??Math.min(31,pref.rows)):pref[axis]);
    get('orientation').hidden=!wide;
    for(const b of panel.querySelectorAll('[data-axis],[data-gap]')){
      b.setAttribute('aria-pressed',b.dataset.axis?b.dataset.axis===axis:b.dataset.gap===pref.gap);
    }
    desk.style.setProperty('--editor-max',Math.max(44,fields.clientHeight-16)+'px');
    if(!drag)fitEditor();
  }
  function schedule(){
    if(!frame)frame=requestAnimationFrame(layout);
  }
  new ResizeObserver(schedule).observe(desk);
  for(const target of [window,viewport])target?.addEventListener('resize',schedule);
  viewport?.addEventListener('scroll',schedule,{passive:true});
  fields.addEventListener('focusin',schedule);
  fields.addEventListener('focusout',schedule);
  fields.addEventListener('input',()=>{if(editing())requestAnimationFrame(fitEditor)});

  const point=e=>axis==='columns'?e.clientX:e.clientY;
  handle.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0 || !size)return;
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,start:point(e),value:position,axis};
    desk.classList.add('resizing');
  };
  handle.onpointermove=e=>{
    if(!drag || e.pointerId!==drag.id || drag.axis!==axis)return;
    set(drag.value+(point(e)-drag.start)*100/size);
  };
  function release(e){
    if(!drag||e.pointerId!==drag.id)return;
    if(drag.axis===axis && e.type!=='pointercancel')remember();
    drag=null;
    desk.classList.remove('resizing');
    schedule();
  }
  handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=release;
  handle.ondblclick=()=>{set(defaults[axis]);remember();schedule()};
  handle.onkeydown=e=>{
    const values={ArrowLeft:position-5,ArrowUp:position-5,ArrowDown:position+5,ArrowRight:position+5,
      Home:lo,End:hi,Enter:defaults[axis]};
    if(!Object.hasOwn(values,e.key))return;
    e.preventDefault();set(values[e.key]);remember();schedule();
  };
  get('layout').onclick=()=>{layout();panel.showModal()};
  range.oninput=()=>{set(+range.value);remember();schedule()};
  panel.onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.id==='apply-layout'){panel.close();return}
    if(b.id==='reset-layout')Object.assign(pref,defaults);
    else if(b.dataset.axis)pref.axis=b.dataset.axis;
    else if(b.dataset.gap)pref.gap=b.dataset.gap;
    else return;
    persist();layout();
  };
  schedule();
}
