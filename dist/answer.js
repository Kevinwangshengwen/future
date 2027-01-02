import {calculatorAllowed} from './pp-tool-rules.js?v=1';
import {mountPen,currentPen,paint,samplePressure,encode,drawStroke} from './pp-pen.js?v=1';
import {mountDesk} from './answer-desk.js?v=1';
import {edition} from './paper-edition.js';
import {practiceStore,recordId,recordDate,isWholePaper,confirmRemoval,exitPractice} from './practice-records.js?v=1';
import {mountSetup} from './answer-setup.js?v=3';
import {sessionItems,shuffledDeck} from './practice-range.js?v=1';
import {loadPracticeData} from './practice-data.js?v=5';
import {cropMarkup,createCropLoader} from './pdf-crops.js?v=7';
import {evaluate,total,hasAnswer,hasWriting,needsConfirmation,missingRows} from './answer-marking.js?v=3';
import {subjects,loadCatalog} from './answer-catalog.js?v=1';
import {mountHub} from './answer-hub.js?v=1';
import {mountPad,showScript,toggleHand} from './answer-ink.js?v=3';
import {structure} from './answer-maths.js?v=1';

const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=(paths)=>'<svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+paths+'</svg>';
const flagIcon=icon('<path d="M5 21V4c5-5 9 4 15 0v11c-6 4-10-5-15 0"/>');
const pauseIcon=icon('<path d="M8 5v14M16 5v14" stroke-width="4"/>');
const params=new URLSearchParams(location.search);
const requested=params.get('subject');
const additional=Object.hasOwn(subjects,requested);
const subject=additional||requested==='physics'?requested:'cs';
const unit=/^(?:P[1-4]|S1|M1)$/.test(subject);
const maths=unit||['cambridge-maths','edexcel-further','addmaths'].includes(subject);
let catalogKeys;
const physics=subject==='physics';
const season={m:'2–3 月',s:'5–6 月',w:'10–11 月'};
const name=additional?subjects[subject]:physics?'物理 0625':'计算机科学 0478';
const archive='extra-papers.html?'+(unit?'unit=':'subject=')+subject+'&view=archive';
const home='answer.html?subject='+subject;
const title=p=>additional?p.title:p.year+' 年 '+season[p.session]+' · Paper '+p.paper;
const paperKey=p=>additional?p.id:[p.year,p.session,p.paper].join('-');
const types={text:'简答',short:'填空',number:'计算',choice:'单选',ticks:'勾选',table:'填表',checks:'勾选表',truth:'真值表',code:'代码',draw:'作图'};
const pad=n=>String(n).padStart(2,'0');
const elapsed=ms=>[...(ms>=3600000?[Math.floor(ms/3600000)]:[]),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(pad).join(':');
const toCheck=t=>t.review;
const scoreText=t=>t.unknown?'分值待核':t.pending&&t.pending===t.max?'待核 · '+t.max+' 分':(t.review?'暂计 ':'')+t.score+' / '+t.max;
const questionName=q=>'Q'+q.number;
const crops=createCropLoader();
const store=practiceStore(subject);
const origin=['archive','saved'].includes(params.get('from'))?params.get('from'):'bank';
const from='&from='+origin;
const subjectName=physics?'物理':'计算机';
const bankURL=unit?'past.html?stage='+subject:'extra-papers.html?subject='+subject;
const bankTarget=origin==='archive'?{label:'整卷列表',href:archive}:
  additional?{label:origin==='saved'?'真题收藏':'题库',href:bankURL+(origin==='saved'?(unit?'&record=saved':'&view=saved'):'')}:
  origin==='saved'?{label:'真题收藏',href:subject+'-bank.html?record=saved'}:
  {label:subjectName+'题库',href:subject+'-bank.html'};
const setupTarget={label:'选题页',href:home+from};
const historyTarget=whole=>({label:whole?'整卷记录':'作答记录',href:home+from+'&history=1'+(whole?'&whole=1':'')});
let via=params.get('via')||'', wholeOnly=params.has('whole'), leaving=false, savingError='';
function destination(){
  if(via==='history'||via==='whole')return historyTarget(via==='whole');
  if(via==='paper')return {label:'整卷选题',href:home+from+'&mode=paper&suggest='+encodeURIComponent(run.paper||'')};
  return bankTarget;
}
function updateBack(){
  const target=run?destination():bankTarget;
  const caption=(run&&!run.finished?'退出到':'返回')+target.label;
  $('back').setAttribute('aria-label',caption);
  $('back').innerHTML=run?'<span>'+esc(caption)+'</span><span>'+(run.finished?'返回':'退出')+'</span>':esc(caption);
  $('back').href=target.href;
}
let taxonomy,items=[],bank,forms={},keys={},lookup,series=[],run=null,scrolls=[],zoom=100,reference=false,pen=false,active=0;
let previous=0,paused=false,saveTimer,noticeTimer,canSave=true,keysReady=false;
const qs=()=>items;
const current=()=>items[run.at];
const slot=q=>q.slot||q.id;
const continuous=()=>run.draw?.limit===null;
const partId=(q,i)=>slot(q)+':'+i;
const value=(q,i)=>run.answers[partId(q,i)]||{};
const edit=(q,i)=>run.answers[partId(q,i)]??={};
const hasInk=()=>forms[current().id].some((_,i)=>value(current(),i).ink?.length);
function notify(text){
  $('notice').textContent=text;$('notice').hidden=false;
  clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').hidden=true,3200);
}
function dialog(heading,body,actions=''){
  $('modal').innerHTML='<header><h2 id="popup-title">'+esc(heading)+'</h2><button aria-label="关闭" data-action="close" class="square">×</button></header>'+
    '<div class="modal-body">'+body+'</div>'+(actions?'<footer>'+actions+'</footer>':'');
  if (!$('popup').open) $('popup').showModal();
  $('popup').scrollTop=0;
}
function action(id,text,primary=false){return '<button data-action="'+id+'" class="'+(primary?'primary':'')+'">'+esc(text)+'</button>'}
function tick(){
  const now=Date.now();
  if(run && !run.finished && !paused && !document.hidden && previous)run.ms+=Math.max(0,now-previous);
  previous=now;
  if(run)$('clock').textContent=elapsed(run.ms);
}
function saveNow(){
  clearTimeout(saveTimer);
  if(!run||leaving)return false;
  tick();
  try{
    store.save(run);
    canSave=true;
    $('save').textContent='本机已保存';
    $('save').classList.remove('warn');
    return true;
  }catch(error){
    canSave=false;savingError=error.message;
    $('save').textContent='保存失败，请保留本页';$('save').classList.add('warn');
    return false;
  }
}
function save(){
  clearTimeout(saveTimer);
  if(canSave)$('save').textContent='保存中…';
  saveTimer=setTimeout(saveNow,230);
}
const available=row=>row.ids.every(id=>lookup.has(id));
function histories(all,whole,fullSetup=false){
  const rows=all.filter(r=>!whole||isWholePaper(r));
  const path=home+from+'&via='+(fullSetup?'paper':whole?'whole':'history')+'&run=';
  return rows.map(r=>{
    const url=esc(path+encodeURIComponent(r.id));
    const count=Object.values(r.answers||{}).filter(a=>a&&hasAnswer(a)).length;
    const status=r.finished?'已交卷':'未交卷 · 第 '+(r.at+1)+' 题';
    // A catalogue change must not hide a record or its delete control.
    const usable=available(r);
    return '<div class="history-row"><a'+(usable?' href="'+url+'"':'')+'><strong>'+esc(r.title)+'</strong>'+
      '<small>'+status+' · '+r.ids.length+' 题 · '+count+' 小问已答</small>'+
      '<small>'+esc(recordDate(r))+' · 用时 '+elapsed(r.ms)+'</small>'+
      (usable?'</a><a class="continue" href="'+url+'">'+(r.finished?'查看批改':'继续作答')+'</a>':
        '<small>部分原题暂不可用，记录仍保留在本机。</small></a>')+
      '<button data-remove="'+esc(r.id)+'" class="plain" aria-label="删除 '+esc(r.title)+' 的记录">删除</button></div>';
  }).join('')||'<p class="no-sessions">暂无'+(whole?'整卷':'作答')+'记录。</p>';
}
function refreshRecords(){
  const all=store.list();
  $('session-rows').innerHTML=histories(all,wholeOnly);
  $('whole-rows').innerHTML=histories(all,true,true);
  for(const b of $('lobby').querySelectorAll('[data-history-filter]')){
    b.setAttribute('aria-pressed',String((b.dataset.historyFilter==='whole')===wholeOnly));
  }
  const draft=all.find(r=>!r.finished&&isWholePaper(r)&&available(r)&&
    (r.paper||paperKey(bank.papers.find(p=>p.id===lookup.get(r.ids[0]).paper)))===$('series').value);
  $('full').textContent=draft?'继续整卷 · 第 '+(draft.at+1)+' 题':'开始整卷';
}
function lobby(message=''){
  $('lobby').hidden=false;
  updateBack();
  (additional?mountHub:mountSetup)($('lobby'),{subject,params,name,bankTarget,questions:[...lookup.values()],forms,taxonomy,series,season,title,
    paperKey,openPaper,start:startDraw,message,direct:params.has('draw')&&!message});
  $('series').onchange=refreshRecords;
  refreshRecords();
}
function startDraw(pool,limit,description){
  const deck=shuffledDeck([...new Set(pool)].filter(id=>lookup.has(id)));
  if(!deck.length)return;
  const ids=deck.slice(0,limit??1);
  begin(ids,'随机抽题 · '+(limit===null?'不限题量':ids.length+' 题'),true,
    {deck,index:ids.length,limit,description});
}
function drawNext(){
  const d=run.draw;
  if(d.index>=d.deck.length){
    d.deck=shuffledDeck(d.deck,run.ids.at(-1));d.index=0;
    notify('所选范围已抽完，已重新打乱。');
  }
  run.ids.push(d.deck[d.index++]);
  items=sessionItems(run.ids,lookup);
  showQuestion(items.length-1);
}
function openPaper(code){
  const p=series.find(item=>paperKey(item)===code);
  if(!p){lobby('这套试卷还没有完整的逐题资料，请从列表中选择已收录试卷。');return;}
  const rows=bank.questions.filter(q=>q.paper===p.id).sort((a,b)=>a.number-b.number);
  if(!params.has('paper'))via='paper';
  begin(rows.map(q=>q.id),title(p),false,null,code);
}
function begin(ids,label,fresh=false,draw=null,paper=null){
  const existing=!fresh && store.list().find(r=>!r.finished && !r.draw && available(r) && r.ids.join(',')===ids.join(','));
  enter(existing||{id:recordId(),paper,kind:paper?'paper':draw?'draw':fresh?'retry':'single',
    ids,draw,title:label,answers:{},flags:{},marks:{},at:0,ms:0,finished:false});
}
async function loadKeys(){
  if(keysReady)return;
  try{keys=additional?catalogKeys:await readData('keys');keysReady=true}
  catch{notify('评分数据载入失败，可查看评分原图并重新加载。')}
}
async function enter(session){
  run=session;reference=false;
  items=sessionItems(run.ids,lookup);
  if(run.draw?.deck && !run.draw.deck.every(id=>lookup.has(id))){
    run.draw.deck=run.draw.deck.filter(id=>lookup.has(id));run.draw.index=run.draw.deck.length;
    if(!run.draw.deck.length)run.draw=null;
  }
  if(isWholePaper(run)&&!run.paper)run.paper=paperKey(bank.papers.find(p=>p.id===lookup.get(run.ids[0]).paper));
  const route=home+'&run='+encodeURIComponent(run.id)+from+(via?'&via='+encodeURIComponent(via):'');
  history.replaceState(null,'',route);
  $('lobby').hidden=true;
  $('desk').hidden=$('nav').hidden=$('timer').hidden=$('submit').hidden=false;
  $('session-title').textContent=run.title;
  document.title=run.title+' · '+name+' · Pure Practice';
  $('popup').close();
  if(run.finished)await loadKeys();
  previous=Date.now();paused=false;
  showQuestion(run.at);
  saveNow();
}
function progress(q) {
  const parts=forms[q.id];
  let answered=0, started=0, missing=-1;
  parts.forEach((f,i)=>{
    const a=value(q,i);
    if(!hasAnswer(a)&&f.marks!==0){if(missing<0)missing=i;return}
    started++;
    if(!a.ink?.length && missingRows(f,a)){if(missing<0)missing=i;return}
    answered++;
  });
  return {answered,started,count:parts.length,missing};
}
function scoredForm(q,i,form){
  const maximum=run.maxima?.[partId(q,i)];
  if(form.marks===null && Number.isInteger(maximum)&&maximum>0&&maximum<=100)return {...form,marks:maximum};
  return form;
}
function report(q){
  return forms[q.id].map((form,i)=>evaluate(scoredForm(q,i,form),keys[q.id]?.[i]||{manual:true},value(q,i),run.marks[partId(q,i)]));
}
function skipped(q){return !progress(q).started}
function excluded(q){return Boolean(run.draw)&&skipped(q)}
function totals(){return total(qs().filter(q=>!excluded(q)).flatMap(report))}
function scoreTitle(t){return run.draw&&!t.max&&!t.unknown?'暂无已答题目':scoreText(t)}
function state(q){
  if(!run.finished){
    const p=progress(q);return p.answered===p.count?'complete':p.started?'partial':'empty';
  }
  if(excluded(q))return 'skipped';
  const t=total(report(q));
  return t.review?'check':t.score===t.max?'correct':'miss';
}
function navigation(){
  const all=qs(),q=current();
  const items=all.map((v,i)=>{
    const type=state(v);
    return '<button data-to="'+i+'" class="index '+type+(run.flags[slot(v)]?' marked':'')+'" '+(run.at===i?'aria-current="step"':'')+
    ' aria-label="第 '+(i+1)+' 题，'+({complete:'已答',partial:'部分作答',empty:'未答',check:'需复核',correct:'满分',miss:'有失分',skipped:'已跳过'}[type])+(run.flags[slot(v)]?'，已标记':'')+'">'+(i+1)+'</button>';
  });
  const old=$('rail').scrollLeft;
  $('rail').innerHTML=items.join('');
  $('rail').scrollLeft=old;
  const chip=$('rail').children[run.at];
  if(chip.offsetLeft<old || chip.offsetLeft+chip.offsetWidth>old+$('rail').clientWidth)$('rail').scrollLeft=chip.offsetLeft-50;
  if(!run.finished)for(const button of $('fields').querySelectorAll('[data-erase]')){
    button.hidden=!hasAnswer(value(q,+button.dataset.erase));
  }
  const done=all.filter(v=>{const p=progress(v);return p.answered===p.count}).length;
  const overall=run.finished?totals():null;
  const pending=overall?toCheck(overall):0;
  $('sum').hidden=!run.finished;
  $('sum').textContent=run.finished?scoreTitle(overall):'';
  $('progress').textContent=run.finished?(pending?'待核 '+pending+' 问':'成绩总览'):'答题卡  '+done+' / '+all.length;
  $('overview').setAttribute('aria-label',pending?'下一待核小问，还剩 '+pending+' 问':$('progress').textContent);
  $('flag').setAttribute('aria-pressed',Boolean(run.flags[slot(q)]));
  $('flag').innerHTML=flagIcon+'<span>'+(run.flags[slot(q)]?'已标记':'标记')+'</span>';
  $('prev').disabled=run.at===0;
  const p=progress(q),t=total(report(q)),last=run.at===all.length-1;
  $('next').textContent=run.finished?(last?'查看总览':'下一题'):
    last?(continuous()?(p.started?'再抽一题':'跳过并再抽'):'检查交卷'):'下一题';
  $('title').innerHTML=(run.paper?esc(questionName(q)):'第 '+(run.at+1)+' 题')+' <span>'+(run.finished?(excluded(q)?'已跳过':scoreText(t)):p.count>1?p.answered+' / '+p.count+' 小问':p.answered?'已作答':p.started?'还未填完':'待作答')+'</span>';
  updateBack();
  $('submit').textContent=run.finished?'总览':'交卷';
  $('timer').disabled=run.finished;
  $('timer').setAttribute('aria-label',run.finished?'作答用时':'暂停计时');
  $('pause-icon').innerHTML=run.finished?'':pauseIcon;
}
function showQuestion(index){
  if(!Number.isInteger(index)||index<0||index>=run.ids.length)return;
  run.at=index;active=run.finished?-1:0;zoom=100;scrolls=[];pen=false;
  if(!run.finished)reference=false;
  document.body.classList.toggle('reviewing',run.finished);
  $('ms').hidden=!run.finished;
  $('qp').title='原题与笔迹';
  $('fields').scrollTop=0;
  renderPaper();
  renderFields();
  navigation();
  save();
}
function renderPaper(){
  const q=current(),p=bank.papers.find(p=>p.id===q.paper);
  $('desk').dataset.studyTools=JSON.stringify({subject,attempt:run.id,
    calculator:calculatorAllowed(subject,p,q.searchText)});
  const pages=reference?q.markSchemePages:q.pages;
  const file=edition(p,q.pages[0]?.page||1);
  $('source').href=reference?p.ms+'#page='+(pages[0]?.sourcePage||pages[0]?.page||1):file.href;
  $('source').setAttribute('aria-label',reference?'打开评分标准 PDF':'打开试卷 PDF');
  $('source').title=$('source').getAttribute('aria-label');
  $('qp').setAttribute('aria-pressed',!reference);
  $('ms').setAttribute('aria-pressed',reference);
  $('pen').hidden=$('undo').hidden=run.finished;
  const max=total(report(q));
  $('paper-meta').innerHTML='<div><b>'+esc(questionName(q))+'</b><span>'+esc(title(p))+'</span></div><span>'+(max.unknown?'分值见原题':max.max?max.max+' 分':'取消计分')+'</span>';
  crops.disconnect();
  $('sheets').innerHTML=pages.map((page,i)=>{
    const sourcePage=page.sourcePage||page.page;
    const label=esc((reference?'评分标准':'原题')+' '+questionName(q)+' 第 '+sourcePage+' 页');
    const fallback=reference?{href:p.ms+'#page='+sourcePage,start:sourcePage}:edition(p,page.page);
    return '<figure>'+cropMarkup(page,label)+'<a class="fallback" target="_blank" rel="noopener" href="'+esc(fallback.href)+'" data-crop-fallback hidden>图片未能显示，打开 PDF 第 '+fallback.start+' 页</a>'+(reference?'':'<svg class="ink" data-page="'+i+'" aria-label="原图书写区"></svg>')+'</figure>';
  }).join('')||'<p>本题请打开上方 PDF 查看。</p>';
  if(!reference && q.id==='PHY-2025-S-42-Q10' && !pages.some(v=>v.page===20)){
    const link=document.createElement('a');
    link.href=edition(p,20).href;link.rel='noopener';link.target='_blank';
    link.className='link';link.textContent='第 10(b) 题续页 · 查看续页（5 分）';
    $('sheets').append(link);
  }
  for(const el of $('sheets').querySelectorAll('[data-pdf-crop]'))crops.observe(el);
  for(const el of $('sheets').querySelectorAll('img:not([data-pdf-crop])'))el.onerror=()=>{el.hidden=true;el.parentElement.querySelector('.fallback').hidden=false};
  wireDrawing([...$('sheets').querySelectorAll('.ink')]);
  $('paper-hint').textContent=reference?'本题评分标准原图。分档、同义答案和过程分请以原表为准。':q.contextPages?'本题含预发布材料，请向下滑动查看全部题干。':'';
  $('paper-scroll').scrollTop=scrolls[+reference]||0;
  $('paper-scroll').scrollLeft=0;
  resizeSheet(zoom);
  showInk();
  syncTargets();
}
function syncTargets(){
  if(reference)return;
  const q=current();
  $('sheets').querySelectorAll('.printed-tick').forEach(el=>el.remove());
  forms[q.id].forEach((f,i)=>{
    const a=value(q,i);
    if(!f.targets || (a.kind||f.kind)!=='choice')return;
    f.targets.forEach(([index,x,y,w,h],j)=>{
      const page=$('sheets').children[index];
      if(!page)return;
      const t=document.createElement('button'),letter='ABCD'[j];
      t.className='printed-tick';
      const chosen=a.choice===letter;
      t.setAttribute('aria-label',questionName(q)+f.label+' 原题选项 '+letter);
      t.setAttribute('aria-pressed',chosen);
      t.style.cssText='left:'+x+'%;top:'+y+'%;width:'+w+'%;height:'+h+'%';
      if(chosen)t.innerHTML=icon('<path d="M4 12l5 6L21 5" stroke-width="3"/>');
      t.disabled=run.finished;
      t.onclick=()=>{
        if(pen||run.finished)return;
        if(board)useKeyboard(i);
        const part=$('fields').querySelector('[data-index="'+i+'"]');
        part.querySelector('[data-choice="'+letter+'"]').click();
        $('fields').scrollTop+=part.getBoundingClientRect().top-$('fields').getBoundingClientRect().top;
      };
      page.append(t);
    });
  });
}
function switchSource(ms){
  if((ms&&!run.finished)||reference===ms)return;
  scrolls[+reference]=$('paper-scroll').scrollTop;
  reference=ms;pen=false;renderPaper();
}
function resizeSheet(n){
  zoom=Math.max(75,Math.min(250,n));
  $('sheets').style.width=zoom+'%';
  $('scale').textContent=zoom+'%';$('minus').disabled=zoom<=75;$('plus').disabled=zoom>=250;
}
const paperPen=mountPen($('paper'));
paperPen.hidden=true;
$('paper-scroll').before(paperPen);
function showInk(){
  paperPen.hidden=!pen||run.finished;
  const q=current();
  $('sheets').classList.toggle('writing',pen);
  $('pen').setAttribute('aria-pressed',pen);
  $('undo').disabled=!hasInk();
  const layers=$('sheets').querySelectorAll('.ink');
  for(const layer of layers){
    layer.setAttribute('viewBox','0 0 1000 1000');layer.setAttribute('preserveAspectRatio','none');
    layer.replaceChildren();
  }
  if(layers.length)forms[q.id].forEach((_,i)=>{
    for(const stroke of value(q,i).ink || []){
      if(layers[stroke.page])drawLine(layers[stroke.page],stroke);
      for(const part of stroke.continuation||[])if(layers[part.page])drawLine(layers[part.page],part);
    }
  });
  if(pen)$('paper-hint').textContent='正在为 '+questionName(q)+forms[q.id][active].label+' 书写，可跨页连写。再点笔可滚动。';
  else if(!run.finished)$('paper-hint').textContent='点笔可在原题上画图、连线或标注。';
}
function drawLine(layer,stroke){
  if(stroke.line)return drawStroke(layer,stroke.line);
  const line=document.createElementNS('http://www.w3.org/2000/svg','polyline');
  line.setAttribute('points',stroke.d);layer.append(line);
  return line;
}
function wireDrawing(layers){
  // Capture on the starting page throughout. Each fragment uses its own
  // page's coordinates so a resize or a new PDF preview won't shift the ink.
  let drag=null, frame=0, lastStylus=-Infinity;
  const unit=n=>Math.round(1000*Math.min(1,Math.max(0,n)));
  function render(){
    frame=0;
    if(drag)paint(drag.group,drag.points,drag.style);
  }
  function commitPart(){
    if(frame)cancelAnimationFrame(frame);
    render();
    const {part,points,style}=drag;
    part.line=encode(points,style);
    // Legacy viewers still accept the plain coordinate list.
    part.d=points.map(([x,y])=>x+','+y).join(' ');
    if(points.length===1)part.d+=' '+part.d;
    drag.group=null;drag.points=[];
  }
  function point(x,y){
    const {part,rects,points}=drag,box=rects[part.page],svg=layers[part.page];
    const px=unit((x-box.left)/(box.width||1)),py=unit((y-box.top)/(box.height||1));
    if(!drag.group)drag.group=svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg','g'));
    const last=points.at(-1);
    if(last&&px===last[0]&&py===last[1])return;
    points.push([px,py,drag.pressure]);
    if(!frame)frame=requestAnimationFrame(render);
  }
  function move(e){
    const d=drag,{clientX:x,clientY:y}=e;
    if(e.pointerType==='pen')lastStylus=performance.now();
    d.pressure=samplePressure(e,d.pressure,x-d.x,y-d.y,e.timeStamp-d.at);
    d.at=e.timeStamp;
    // Interpolate both ends of every crossed seam, even in a fast flick.
    while(true){
      const page=d.part.page,box=d.rects[page];
      const dir=y>d.y&&y>box.bottom?1:y<d.y&&y<box.top?-1:0;
      if(!dir||!d.rects[page+dir])break;
      const edge=dir===1?box.bottom:box.top;
      const cut=d.x+(x-d.x)*Math.max(0,(edge-d.y)/(y-d.y));
      point(cut,edge);commitPart();
      d.part={page:page+dir};
      (d.stroke.continuation??=[]).push(d.part);
      point(cut,edge);
    }
    point(x,y);d.x=x;d.y=y;
  }
  function finish(e){
    if(!drag||drag.id!==e.pointerId)return;
    if(e.type==='pointerup')move(e);
    const {owner,question,stroke}=drag;
    commitPart();
    drag=null;
    if(question!==current()||run.finished)return;
    (edit(question,owner).ink??=[]).push(stroke);
    $('undo').disabled=false;navigation();save();
    const info=$('ink-'+owner);if(info)info.textContent='已在原图书写';
  }
  layers.forEach((layer,page)=>{
    layer.onpointerdown=e=>{
      if(!pen||run.finished||!e.isPrimary||e.button!==0)return;
      if(e.pointerType==='touch'&&(performance.now()-lastStylus<600||Math.max(e.width,e.height)>40))return;
      if(e.pointerType==='pen'&&drag?.touch){
        cancelAnimationFrame(frame);frame=0;drag=null;showInk();
      }
      if(drag)return;
      e.preventDefault();
      layer.setPointerCapture(e.pointerId);
      const stroke={page,time:Date.now()};
      drag={stroke,part:stroke,id:e.pointerId,owner:active,x:e.clientX,y:e.clientY,
        points:[],question:current(),style:currentPen(),touch:e.pointerType==='touch',at:e.timeStamp,
        rects:layers.map(el=>el.getBoundingClientRect())};
      move(e);
    };
    layer.onpointermove=e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const samples=e.getCoalescedEvents?.();
      if(samples?.length)for(const sample of samples)move(sample);else move(e);
    };
    layer.onpointerup=layer.onpointercancel=layer.onlostpointercapture=finish;
  });
}
function undo(){
  const q=current();let newest=0,part;
  forms[q.id].forEach((_,i)=>{
    const t=value(q,i).ink?.at(-1)?.time;
    if(t>newest){newest=t;part=i}
  });
  if(part===undefined || run.finished)return;
  const a=edit(q,part);a.ink.pop();
  const info=$('ink-'+part);if(info&&!a.ink.length)info.textContent='';
  showInk();navigation();save();
}

function table(form,a,kind,i,result,key){
  const truth=kind==='truth',checks=kind==='checks';
  const rows=truth?form.given.length:a.rows || form.rows || 4;
  const cols=truth?1:a.cols || form.cols || 2;
  const letters='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const correct=result?.correct;
  const labelled=kind===form.kind && form.labels;
  let html='<div class="grid-scroll"><table class="'+(truth?'truth':checks?'checks':'')+'"><thead><tr><th scope="col">'+(labelled?esc(form.axis):'#')+'</th>';
  for(let c=0;c<(truth?form.heads.length:cols);c++){
    const heading=kind===form.kind && form.heads?.[c] || letters[c];
    html+='<th scope="col">'+esc(heading)+'</th>';
  }
  html+='</tr></thead><tbody>';
  for(let r=0;r<rows;r++){
    const state=correct?.[r];
    html+='<tr class="'+(state===true?'right':state===false?'wrong':'')+'"><th scope="row">'+(labelled?esc(form.labels[r]):r+1)+'</th>';
    if(truth)html+=form.given[r].map(v=>'<td>'+esc(v)+'</td>').join('');
    for(let c=0;c<cols;c++){
      const pos=r+'-'+c,v=a.cells?.[pos];
      const label=labelled?esc(form.labels[r]+' · '+form.heads[0]):'第 '+(r+1)+' 行第 '+(c+1)+' 个空';
      const attr=' aria-label="'+label+'" data-cell="'+pos+'" ';
      let input;
      if(checks){
        input='<label><input type="checkbox" '+attr+(v?'checked ':'')+(run.finished?'disabled':'')+'></label>';
      }else{
        input='<input type="text" autocomplete="off" '+attr+' value="'+esc(v)+'" '+(truth?'maxlength="1" inputmode="numeric" ':'maxlength="600" ')+(run.finished?'readonly':'')+'>';
      }
      const expected=!run.finished || state!==false?'':checks?(key.checks?.[r]?.includes(c)?'✓':''):key.cells?.[r];
      html+='<td>'+input+(expected?'<small>应填 '+esc(expected)+'</small>':'')+'</td>';
    }
    html+='</tr>';
  }
  html+='</tbody></table></div>';
  if(!truth&&!run.finished&&!form.fixed){
    html+='<div class="grid-actions">'+['row-','row+','col-','col+'].map((name,n)=>'<button data-size="'+name+'" aria-label="'+['减少一行','增加一行','减少一列','增加一列'][n]+'">'+['− 行','+ 行','− 列','+ 列'][n]+'</button>').join('')+'</div>';
  }
  return html;
}
function textField(attr,content,placeholder,rows=3,classes=''){
  if(run.finished)return '<div class="answer-copy '+classes+(content?.trim()?'':' empty')+'">'+esc(content?.trim()?content:'未填写')+'</div>';
  return '<textarea class="'+classes+'" data-field="'+attr+'" rows="'+rows+'" maxlength="30000" autocapitalize="off" spellcheck="false" aria-label="'+esc(placeholder)+'" placeholder="'+esc(placeholder)+'">'+esc(content)+'</textarea>';
}
function widget(form,a,kind,i,result,key){
  const readonly=run.finished;
  const label='Q'+current().number+form.label;
  if(kind==='choice'){
    return '<div class="options" role="group" aria-label="'+esc(label)+' 选择答案">'+['A','B','C','D'].map(letter=>{
      const selected=a.choice===letter,correct=readonly && key.choice===letter;
      const state=correct?'right':readonly&&selected&&key.choice?'wrong':'';
      return '<button class="'+state+'" data-choice="'+letter+'" aria-pressed="'+selected+'" '+(readonly?'disabled':'')+'><span class="box">'+(selected?'✓':'')+'</span>'+letter+'</button>';
    }).join('')+'</div>';
  }
  if(kind==='ticks'){
    const count=a.count||form.count||4;
    return '<p class="guide">按题面选项的先后顺序勾选，可多选。</p><div class="options multi">'+Array.from({length:count},(_,c)=>
      '<label><input type="checkbox" data-cell="0-'+c+'" '+(a.cells?.['0-'+c]?'checked ':'')+(readonly?'disabled':'')+'>'+String.fromCharCode(c+65)+'</label>').join('')+'</div>'+
      (readonly?'':'<div class="grid-actions"><button data-size="count-">− 选项</button><button data-size="count+">+ 选项</button></div>');
  }
  if(['table','checks','truth'].includes(kind)){
    return '<p class="guide">'+(kind==='truth'?'按原表顺序填入 0 或 1。':kind==='checks'?'按原表顺序勾选。A、B、C 对应从左到右的选项列。':form.fixed?'按原表顺序填写，每行填一个答案。':'按题面顺序填入空格，行列数可调整。')+'</p>'+table(form,a,kind,i,result,key);
  }
  let content='';
  if(kind==='draw'&&!readonly)content='<button class="draw-here" data-draw="'+i+'">在原图上书写</button>';
  if(kind==='code'&&!readonly)content='<div class="keys">'+['缩进','退格缩进','←','≤','≥','≠','[ ]'].map(s=>'<button data-insert="'+s+'">'+s+'</button>').join('')+'</div>';
  if(kind==='number'){
    if(readonly)return (a.work?textField('work',a.work):'')+'<div class="final-answer">最终答案 '+esc(a.text||'未填写')+'</div>';
    const working=textField('work',a.work,'计算过程与公式',3);
    content+=working;
    content+='<label class="result-line">最终答案<input type="text" data-field="text" autocomplete="off" maxlength="250" placeholder="'+(maths?'可直接输入或确认手写结果':'数值和单位，可用科学计数法')+'" value="'+esc(a.text)+'"></label>';
  }else{
    const rows=kind==='code'?Math.max(9,Math.min(20,(form.marks||4)+5)):kind==='short'?2:kind==='draw'?2:Math.min(10,(form.marks||2)+2);
    content+=textField('text',a.text,kind==='code'?'输入伪代码、程序或 SQL':kind==='draw'?'可补充说明或文字答案':kind==='short'?'填写答案':'分点作答，每个要点可单独换行',rows,kind==='code'?'code':'');
  }
  return content;
}
function award(q,form,i,r){
  if(excluded(q))return '<span>已跳过</span>';
  if(!r.max)return '<span>'+(r.max===0?'不计分':'分值见原题')+'</span>';
  const picked=run.marks[partId(q,i)];
  const status=r.review?'pending':r.score===r.max?'positive':'loss';
  const label=r.score===null?'待核 · '+r.max+' 分':(r.manual?'已核 ':r.review?'估分 ':'')+r.score+' / '+r.max;
  const options=Array.from({length:r.max+1},(_,n)=>'<option value="'+n+'" '+(n===picked?'selected':'')+'>'+n+' 分</option>').join('');
  return '<strong class="grade '+status+'">'+label+'</strong><label class="mark-menu">核分<select aria-label="'+esc(questionName(q)+form.label)+' 核分" data-manual><option value="">自动</option>'+options+'</select></label>';
}
function feedback(a,r,key){
  const pts=r.hits?.length?key.points:[];
  let s='<div class="feedback">';
  if(!r.manual||r.comparison)s+='<p>'+esc(r.reason)+'</p>';
  if(key.choice && (!hasAnswer(a)||r.manual||r.review) && r.max)s+='<p>正确选项 '+esc(key.choice)+'</p>';
  if(key.exact && (r.manual||!r.reason.startsWith('参考答案')))s+='<p>参考答案 <b>'+esc(key.exact)+'</b></p>';
  if(key.numbers?.length)s+='<p>参考结果 <b>'+esc(key.numbers.join(' 或 '))+'</b></p>';
  if(pts.length)s+='<details '+(r.review&&pts.length<=5?'open':'')+'><summary>参考得分点</summary><ul>'+pts.map((p,j)=>'<li class="'+(r.hits[j]?'hit':'')+'"><span>'+(r.hits[j]?'匹配':'核对')+'</span>'+esc(p)+'</li>').join('')+'</ul></details>';
  if(key.page)s+='<button class="plain" data-scheme="'+key.page+'">评分表 · 第 '+key.page+' 页</button>';
  return s+'</div>';
}
let board=null;
function part(q,i){
  const form=forms[q.id][i],a=value(q,i),kind=a.kind||form.kind;
  const key=run.finished?keys[q.id]?.[i]||{manual:true}:{};
  const result=run.finished?evaluate(scoredForm(q,i,form),key,a,run.marks[partId(q,i)]):null;
  const label=esc(questionName(q)+form.label);
  let html='<div class="part-heading"><h2>'+label+'</h2>';
  if(run.finished)html+='<div class="space"></div>'+award(q,form,i,result);
  else html+='<span>'+(form.marks===null?'见原题':form.marks+' 分')+'</span><div class="space"></div>'+
    '<button class="plain erase" data-erase="'+i+'" aria-label="清空 '+label+'" '+(hasAnswer(a)?'':'hidden')+'>清空</button>'+
    toggleHand()+'<select class="format" aria-label="'+esc(questionName(q)+form.label)+' 答题方式" data-kind>'+Object.keys(types).filter(k=>k!=='truth'||form.kind==='truth').map(k=>'<option value="'+k+'" '+(k===kind?'selected':'')+'>'+types[k]+'</option>').join('')+'</select>';
  html+='</div>';
  if(run.finished&&form.marks===null)html+='<button class="plain" data-maximum>按原卷设置满分'+(result.max?' · '+result.max:'')+'</button>';
  const ink=run.finished && a.ink?.length;
  if(form.checkable&&!run.finished)html+='<div class="hand-hint">交卷后核对数值'+(form.dp!=null?' · '+form.dp+' 位小数':form.sf!=null?' · '+form.sf+' 位有效数字':'')+(form.unit?' · '+esc(form.unit):'')+'</div>';
  if(run.finished&&hasWriting(a))html+='<div class="pad-host"></div>';
  else if(hasWriting(a))html+='<button class="plain hand-reminder" data-writing>'+(needsConfirmation(a)?'手写答案待确认':'已保留手写稿')+'</button>';
  if(ink)html+='<button class="plain" data-ink>查看原题笔迹</button>';
  if(!(ink||run.finished&&hasWriting(a))||hasAnswer({...a,ink:null,hand:null}))html+=widget(form,a,kind,i,result,key);
  if(['ticks','checks','table','truth'].includes(kind)&&(!run.finished||a.text)){
    html+='<details class="supplement" '+(a.text?'open':'')+'><summary>补充说明或解题过程</summary>'+textField('text',a.text,'补充理由、计算或其他答案',2)+'</details>';
  }
  if(run.finished)html+=feedback(a,result,key);
  else html+='<span class="ink-note" id="ink-'+i+'">'+(a.ink?.length?'已在原图书写':'')+'</span>';
  return html;
}
function bindPads(container,i){
  const host=container.querySelector('.pad-host');
  if(host)showScript(host,value(current(),i));
}
function closeBoard(){
  board?.dispose();board=null;
  $('whole-pad').hidden=true;
  $('fields').hidden=false;
  $('write-page').hidden=run.finished;
  $('write-page').textContent='整页手写';
}
function useKeyboard(i){
  run.fullPage=false;
  closeBoard();
  renderEntries();navigation();save();
  goPart(run.at,i);
}
function useBoard(i=0){
  if(run.finished)return;
  if(board){board.jump(i);return}
  const q=current();
  const parts=forms[q.id].map((f,k)=>{
    const answer=edit(q,k);
    return {answer,kind:answer.kind||f.kind,marks:f.marks,label:questionName(q)+f.label};
  });
  $('fields').hidden=true;
  $('whole-pad').hidden=false;
  $('write-page').textContent='答题卡';
  board=mountPad($('whole-pad'),{parts,subject,start:i,keyboard:useKeyboard,
    select:k=>{active=k;if(pen)showInk()},
    change:()=>{navigation();save()},
    apply:(k,text)=>{
      if(run.finished||q!==current()||!board)return false;
      const {answer:a,kind}=parts[k],container=$('fields').children[k];
      if(kind==='choice'){
        if(a.choice&&a.choice!==text&&!confirm('用 '+text+' 替换当前选项 '+a.choice+'？'))return false;
        a.choice=text;syncTargets();return true;
      }
      if(kind==='truth'){
        const bits=text.replace(/\s/g,'');
        const inputs=[...container.querySelectorAll('input[data-cell]')];
        if(!/^[01]+$/.test(bits)||bits.length!==inputs.length){
          notify('请按行写满 '+inputs.length+' 个 0 或 1，或点「键入」逐格填写');return false;
        }
        if(inputs.some((el,n)=>el.value&&el.value!==bits[n])&&!confirm('用识别结果替换当前真值表？'))return false;
        inputs.forEach((el,n)=>{el.value=bits[n];(a.cells??={})[el.dataset.cell]=bits[n]});
        return true;
      }
      let target=container.querySelector('[data-field="text"]');
      if(kind==='table'){
        target=[...container.querySelectorAll('input[data-cell]')].find(el=>!el.value);
        if(!target){notify('表格已填满，点「键入」可修改');return false}
      }
      if(!target)return false;
      if(target.value.trim()&&target.value!==text&&!confirm('用识别结果替换本问已有的文字答案？'))return false;
      target.value=text;
      target.dispatchEvent(new Event('input',{bubbles:true}));
      return true;
    }
  });
}
$('write-page').onclick=()=>{
  if(board)useKeyboard(active);
  else{run.fullPage=true;useBoard(active);save()}
};
function renderFields(){
  closeBoard();renderEntries();
  if(run.finished)return;
  const q=current(),fs=forms[q.id];
  const resume=fs.some((_,i)=>hasWriting(value(q,i)));
  const fresh=(maths||subject==='cs')&&fs.some(f=>!['choice','table','truth','checks','ticks'].includes(f.kind))
    &&!fs.some((_,i)=>hasAnswer(value(q,i)));
  if(run.fullPage??(resume||fresh))useBoard();
}
function renderEntries(){
  const q=current();
  $('fields').innerHTML=forms[q.id].map((_,i)=>'<section class="part" data-index="'+i+'">'+part(q,i)+'</section>').join('');
  Array.from($('fields').children).forEach(bindPads);
}
function refreshPart(i){
  const container=$('fields').querySelector('[data-index="'+i+'"]');
  container.innerHTML=part(current(),i);
  bindPads(container,i);
  navigation();
  if(!run.finished)syncTargets();
  save();
}
function resizeGrid(i,cmd){
  const a=edit(current(),i),f=forms[current().id][i];
  const field=cmd.startsWith('row')?'rows':cmd.startsWith('col')?'cols':'count';
  const old=a[field]||f[field]||(field==='cols'?2:4);
  const n=old+(cmd.endsWith('+')?1:-1);
  if(n<1||n>(field==='rows'?50:16)){notify('已达可调整范围');return}
  if(n<old && Object.entries(a.cells||{}).some(([key,v])=>v&&+key.split('-')[field==='rows'?0:1]>=n)){
    notify('请先清空末行或末列的答案');return;
  }
  a[field]=n;refreshPart(i);
}
function setFormat(i,kind){
  const q=current(),a=value(q,i);
  if(kind===(a.kind||forms[q.id][i].kind))return;
  if(hasAnswer({...a,ink:null,hand:null})&&!confirm('切换题型会清空本问的文字和选项，保留手写稿和图上笔迹。继续吗？')){refreshPart(i);return;}
  if(a.hand)a.hand.confirmed=false;
  run.answers[partId(q,i)]={kind,ink:a.ink,hand:a.hand,writing:a.writing};refreshPart(i);
}
function insert(area,s){
  const start=area.selectionStart,end=area.selectionEnd;
  if(s==='退格缩进'){
    const index=area.value.lastIndexOf('\n',start-1)+1;
    const size=area.value.slice(index).match(/^ {1,4}/)?.[0].length||0;
    if(size)area.setRangeText('',index,index+size,'preserve');
  }else area.setRangeText(s==='缩进'?'    ':s,start,end,'end');
  area.focus();area.dispatchEvent(new Event('input',{bubbles:true}));
}
$('fields').addEventListener('keydown',e=>{
  if(e.target.matches('textarea.code:not([readonly])') && e.key==='Tab' && !e.ctrlKey && !e.metaKey){
    e.preventDefault();insert(e.target,e.shiftKey?'退格缩进':'缩进');
  }
});
$('fields').addEventListener('focusin',e=>{
  const node=e.target.closest('[data-index]');
  if(node){active=+node.dataset.index;if(pen)showInk()}
});
function confirmEntry(container,a){
  if(!a.hand?.answer?.length)return;
  a.hand.confirmed=Boolean(a.choice||a.text?.trim()||Object.values(a.cells||{}).some(Boolean));
  const reminder=container.querySelector('.hand-reminder');
  if(reminder)reminder.textContent=a.hand.confirmed?'已保留手写稿':'手写答案待确认';
}
$('fields').addEventListener('input',e=>{
  const t=e.target,container=t.closest('[data-index]');
  if(!container || run.finished)return;
  const i=+container.dataset.index,a=edit(current(),i);
  if(t.dataset.field)a[t.dataset.field]=t.value;
  else if(t.dataset.cell){
    if((a.kind||forms[current().id][i].kind)==='truth')t.value=t.value.replace(/[^01]/g,'');
    (a.cells??={})[t.dataset.cell]=t.type==='checkbox'?t.checked:t.value;
  }else return;
  if(t.dataset.field==='text'||t.dataset.cell)confirmEntry(container,a);
  navigation();save();
});
$('fields').addEventListener('change',e=>{
  const t=e.target,container=t.closest('[data-index]');
  if(!container)return;
  const i=+container.dataset.index;
  if(!run.finished && t.hasAttribute('data-kind'))setFormat(i,t.value);
  if(run.finished && t.hasAttribute('data-manual')){
    active=i;
    const id=partId(current(),i);
    if(t.value==='')delete run.marks[id];else run.marks[id]=+t.value;
    refreshPart(i);
    container.querySelector('[data-manual]')?.focus({preventScroll:true});
  }
});
$('fields').addEventListener('click',e=>{
  const t=e.target.closest('button'),container=t?.closest('[data-index]');
  if(!container)return;
  const i=+container.dataset.index;
  if(t.hasAttribute('data-maximum')&&run.finished){
    const id=partId(current(),i);
    const input=prompt('请按原卷输入本题满分（1–100），留空可撤销。',run.maxima?.[id]??'');
    if(input===null)return;
    if(input&&!/^(?:[1-9]\d?|100)$/.test(input)){notify('满分应为 1 到 100 的整数');return}
    run.maxima??={};
    if(input)run.maxima[id]=+input;else delete run.maxima[id];
    delete run.marks[id];refreshPart(i);renderPaper();return;
  }
  if(t.hasAttribute('data-ink') && run.finished){
    const page=value(current(),i).ink[0].page;
    switchSource(false);
    revealPage(page);
    return;
  }
  if(t.dataset.scheme && run.finished){
    active=i;openScheme(+t.dataset.scheme);
    return;
  }
  if(run.finished)return;
  active=i;
  if(t.hasAttribute('data-writing')){
    run.fullPage=true;useBoard(i);save();
    return;
  }
  if(t.dataset.choice){
    const a=edit(current(),i);
    a.choice=a.choice===t.dataset.choice?'':t.dataset.choice;
    for(const b of container.querySelectorAll('button[data-choice]')){
      const selected=b.dataset.choice===a.choice;
      b.setAttribute('aria-pressed',selected);b.firstElementChild.textContent=selected?'✓':'';
    }
    confirmEntry(container,a);navigation();syncTargets();save();
  }
  if(t.dataset.erase!==undefined && hasAnswer(value(current(),i)) && confirm('清空本小问的答案和笔迹？')){
    delete run.answers[partId(current(),i)];refreshPart(i);showInk();
  }
  if(t.dataset.insert)insert(container.querySelector('textarea.code'),t.dataset.insert);
  if(t.dataset.size)resizeGrid(i,t.dataset.size);
  if(t.dataset.draw!==undefined){pen=true;showInk();notify('已开启书写，直接在原题上落笔，再点笔图标退出。')}
});

function openScheme(page){
  switchSource(true);
  revealPage(current().markSchemePages.findIndex(p=>(p.sourcePage||p.page)===page));
}
function revealPage(at){
  const el=$('sheets').children[at],paper=$('paper-scroll');
  if(el)paper.scrollTop+=el.getBoundingClientRect().top-paper.getBoundingClientRect().top-6;
}
function goPart(index,i){
  $('popup').close();
  if(run.at!==index){
    if(run.finished)reference=true;
    showQuestion(index);
  }
  const part=$('fields').children[i];
  if(!part)return;
  active=i;
  if(!run.finished&&run.fullPage&&!board)useBoard(i);
  if(board){board.jump(i);return}
  if(run.finished)openScheme(keys[current().id]?.[i]?.page);
  const fields=$('fields');
  fields.scrollTop+=part.getBoundingClientRect().top-fields.getBoundingClientRect().top;
  if(run.finished){
    // Mark the target without opening a native picker before the student sees the rubric.
    part.tabIndex=-1;
    part.focus({preventScroll:true});
  }
}
function nextReview(first=false){
  const pending=[];
  qs().forEach((q,index)=>{
    if(!excluded(q))report(q).forEach((r,i)=>{if(r.review && r.max!==0)pending.push({index,i})});
  });
  if(!pending.length){summary();return}
  const next=first?pending[0]:pending.find(({index,i})=>index>run.at ||
    (index===run.at && i>active))||pending[0];
  goPart(next.index,next.i);
}
function summary(){
  const all=qs(),review=run.finished;
  const progressRows=all.map(progress);
  const incomplete=progressRows.reduce((n,p)=>n+p.count-p.answered,0);
  const marked=all.filter(q=>run.flags[slot(q)]).length;
  const blanks=all.filter(skipped).length;
  const overall=review?totals():null;
  const first=progressRows.findIndex(p=>p.answered<p.count);
  const heading=review?scoreTitle(overall):incomplete?'还有 '+incomplete+' 个小问未完成':'全部小问已作答';
  let body='<div class="summary-top"><span>'+esc(run.title)+'</span><strong>'+heading+'</strong>';
  if(run.draw?.description)body+='<small>'+esc(run.draw.description)+'</small>';
  body+='<p>用时 '+elapsed(run.ms)+'　完成 '+progressRows.filter(p=>p.missing<0).length+' / '+all.length+' 题'+(marked?'　标记 '+marked+' 题':'')+'</p>';
  if(!review){
    const check=[];
    all.forEach((q,index)=>forms[q.id].forEach((_,i)=>{if(needsConfirmation(value(q,i)))check.push([index,i])}));
    if(check.length)body+='<p class="review-note">'+check.length+' 个手写答案未确认，直接交卷将保留原稿并列为待核。 <button class="plain" data-handcheck="'+check[0].join('-')+'">去确认</button></p>';
  }
  if(review&&maths){
    const checks=all.filter(q=>!excluded(q)).flatMap(report).filter(r=>r.comparison);
    const count=type=>checks.filter(r=>r.comparison===type).length;
    if(checks.length)body+='<p>数值核对 · '+count('match')+' 问吻合，'+count('different')+' 问不同，'+
      (checks.length-count('match')-count('different'))+' 问需检查写法或精度。</p>';
  }
  if(review&&overall.unknown)body+='<p class="review-note">'+overall.unknown+' 个小问缺少分值，暂不能计算总分。</p>';
  if(review&&toCheck(overall))body+='<p class="review-note">'+toCheck(overall)+' 个小问待核'+
    (overall.pending?'，其中 '+overall.pending+' 分未计入':'，含估分')+'。请对照评分表核分。</p>';
  body+='</div>';
  const rule=run.draw?'整题跳过不计分，已答题中的留空小问计 0 分。':'未答计 0 分。';
  if(!review||run.draw)body+='<p class="explain">'+rule+(review?'':'交卷后不能修改答案。')+'</p>';
  const statuses=all.map(state);
  const counts={all:all.length,skipped:review?blanks:progressRows.filter(p=>p.missing>=0).length,marked,check:statuses.filter(x=>x==='check').length,
    miss:statuses.filter((x,i)=>x==='miss'&&progressRows[i].started).length};
  const filters=Object.entries({all:'全部',skipped:'未答',marked:'标记',check:'待核',miss:'失分'}).filter(([k])=>counts[k]);
  const onePaper=all.every(q=>q.paper===all[0].paper);
  if(filters.length>1)body+='<div class="report-filters">'+filters.map(([k,v])=>'<button data-filter="'+k+'" aria-pressed="'+(k==='all')+'">'+v+' '+counts[k]+'</button>').join('')+'</div>';
  body+='<div class="summary-list">'+all.map((q,i)=>{
    const p=progressRows[i],t=review?total(report(q)):null;
    const source=title(bank.papers.find(item=>item.id===q.paper));
    const isFlag=Boolean(run.flags[slot(q)]);
    const tags=['all',!p.started||(!review&&p.missing>=0)?'skipped':'',statuses[i],isFlag?'marked':''].join(' ');
    const grade=review?(excluded(q)?'不计分':scoreText(t)):p.answered+' / '+p.count+' 小问';
    const detail=review?(excluded(q)?'已跳过':toCheck(t)?toCheck(t)+' 问待核':t.unknown?'分值见原题':!p.started?'未作答':t.max===0?'不计分':t.score===t.max?'满分':'失 '+(t.max-t.score)+' 分'):
      !p.started?'未答':p.answered===p.count?'已答完':'未答完';
    const name=run.paper?questionName(q):'第 '+(i+1)+' 题';
    const origin=run.paper?'':'<small>'+esc(questionName(q)+(onePaper?'':' · '+source))+'</small>';
    return '<button data-to="'+i+'" data-tags="'+tags+'" class="report-row '+statuses[i]+'"><b>'+esc(name)+'</b><span>'+
      detail+(isFlag?flagIcon:'')+origin+
      '</span><strong>'+grade+'</strong></button>';
  }).join('')+'</div>';
  const retry=counts.miss+counts.check;
  if(review)body+='<div class="retry-actions">'+(blanks?action('redo-skipped','补做未答题'):'')+
    (retry?action('mistakes','重做失分与待核题'):'')+action('again','全部重做')+(run.draw?action('redraw','同范围再抽'):'')+'</div>';
  body+='<div class="review-exit">'+action('history','作答记录')+action('new','重新选题')+
    (review?'<button data-remove="'+esc(run.id)+'" class="plain">删除记录</button>':'')+'</div>';
  if(!review)body+='<p class="local-note">手写识别在本机进行。登录后作答记录（含笔迹）沿用账户同步设置。</p>';
  dialog(review?'成绩总览':'答题卡',body,review?
    (toCheck(overall)?action('review-mine','看我的作答')+action('review-next','开始核分',true):
    action('review-ms','官方答案')+action('review-mine','逐题查看',true)):
    (first>=0?'<button data-missing="'+first+'">去未答题</button>':action('close','继续检查'))+action('finish','确认交卷',true));
}
async function finish(){
  if(run.finished)return;
  if(!saveNow()){alert(savingError);return}
  tick();paused=true;
  $('modal').innerHTML='<h2 id="popup-title">正在对照评分表…</h2>';
  await loadKeys();
  if(!keysReady){
    paused=false;previous=Date.now();saveNow();
    dialog('暂时无法载入评分数据','<p>答题内容已保留，请检查网络后再交卷。</p>',action('close','返回')+action('finish','重新交卷',true));return;
  }
  run.finished=true;paused=false;
  showQuestion(Math.max(0,qs().findIndex(q=>!skipped(q))));saveNow();summary();
}
function leave(target){
  clearTimeout(saveTimer);
  leaving=true;
  run=null;
  location.replace(target.href);
}
function requestExit(target, timer=false){
  if(!run||leaving)return;
  if(run.finished){
    if(!saveNow()){alert(savingError);return;}
    leave(target);return;
  }
  tick();paused=true;
  exitPractice({
    destination:target.label, paused:timer,
    detail:run.title+' · 第 '+(run.at+1)+' 题 · 用时 '+elapsed(run.ms),
    hint:'保存后可在「作答记录」继续，不会交卷。',
    save(){if(!saveNow())throw Error(savingError);leave(target)},
    discard(){store.remove(run);leave(target)},
    resume(){paused=false;previous=Date.now()}
  });
}
function removeRecord(id){
  const current=run?.id===id;
  const row=current?run:store.list().find(r=>r.id===id);
  if(!row){refreshRecords();return}
  const target=historyTarget(isWholePaper(row));
  confirmRemoval(row.title+' · '+recordDate(row)+' · '+(row.finished?'已交卷':'未交卷'),
    '将删除这一次的答案、笔迹和批改，无法恢复。'+(current?'删除后回到「'+target.label+'」。':'其他记录和原卷会保留。'),
    ()=>{
      store.remove(row);
      if(current){leave(target);return}
      refreshRecords();
      notify('已删除这条记录');
    });
}
$('popup').addEventListener('cancel',e=>{if(paused)e.preventDefault()});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&run&&!document.querySelector('dialog[open]')){
    e.preventDefault();
    if(board&&$('whole-pad').classList.contains('enlarged'))$('whole-pad').querySelector('[data-pad="zoom"]').click();
    else requestExit(destination());
  }
});
document.addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  const actionName=t.dataset.action;
  if(t.dataset.filter){
    for(const b of $('modal').querySelectorAll('[data-filter]'))b.setAttribute('aria-pressed',String(b===t));
    for(const row of $('modal').querySelectorAll('[data-tags]'))row.hidden=!row.dataset.tags.split(' ').includes(t.dataset.filter);
  }else if(t.dataset.handcheck&&!run.finished){
    const [index,i]=t.dataset.handcheck.split('-').map(Number);
    run.fullPage=true;
    goPart(index,i);
  }else if(t.dataset.missing!==undefined){
    const index=+t.dataset.missing;
    goPart(index,progress(qs()[index]).missing);
  }else if(actionName==='review-next')nextReview(true);
  else if(actionName==='new'||actionName==='history'){
    $('popup').close();requestExit(actionName==='new'?setupTarget:historyTarget(false));
  }else if(actionName==='review-mine'||actionName==='review-ms'){
    $('popup').close();
    switchSource(actionName.endsWith('-ms'));
  }else if(t.dataset.to!==undefined){
    $('popup').close();showQuestion(+t.dataset.to);
  }else if(t.dataset.historyFilter){
    wholeOnly=t.dataset.historyFilter==='whole';
    refreshRecords();
  }else if(t.dataset.remove){
    removeRecord(t.dataset.remove);
  }else if(actionName==='close')$('popup').close();
  else if(actionName==='finish')finish();
  else if(actionName==='redraw'&&run.draw){
    if(!saveNow()){alert(savingError);return}startDraw(run.draw.deck,run.draw.limit,run.draw.description);
  }
  else if(['again','mistakes','redo-skipped'].includes(actionName)){
    if(!saveNow()){alert(savingError);return}
    const all=qs().filter(q=>actionName==='again'||(actionName==='redo-skipped'?skipped(q):!skipped(q)&&['miss','check'].includes(state(q))));
    if(!all.length)return;
    const draw=run.draw?{deck:all.map(q=>q.id),limit:all.length,index:all.length,description:'上次练习中的题目'}:null;
    begin(all.map(q=>q.id),(actionName==='redo-skipped'?'补做未答题':'重做练习')+' · '+all.length+' 题',true,draw);
  }
});
$('prev').onclick=()=>showQuestion(run.at-1);
$('next').onclick=()=>{
  if(run.at<run.ids.length-1)showQuestion(run.at+1);
  else if(!run.finished&&continuous())drawNext();
  else summary();
};
$('submit').onclick=summary;
$('overview').onclick=()=>run.finished?nextReview():summary();
$('flag').onclick=()=>{const id=slot(current());run.flags[id]=!run.flags[id];navigation();save()};

$('qp').onclick=()=>switchSource(false);
$('ms').onclick=()=>switchSource(true);
$('plus').onclick=()=>resizeSheet(zoom+25);
$('minus').onclick=()=>resizeSheet(zoom-25);
$('scale').onclick=()=>resizeSheet(100);
$('layout').innerHTML=icon('<path d="M3 7h3m4 0h11M3 17h11m4 0h3"/><circle cx="8" cy="7" r="2"/><circle cx="16" cy="17" r="2"/>')+'布局';
mountDesk();
$('pen').innerHTML=icon('<path d="m4 16 13-13 4 4L8 20l-5 1zM14 6l4 4"/>');
$('undo').innerHTML=icon('<path d="M4 10h10a6 6 0 1 1 0 12h-2M9 5l-5 5 5 5"/>');
$('undo').onclick=undo;
$('pen').onclick=()=>{
  pen=!pen;showInk();
  if(pen)notify('正在为 '+questionName(current())+forms[current().id][active].label+' 书写，再点笔图标即可滚动。');
};
$('timer').onclick=()=>requestExit(destination(),true);
$('subject').textContent=name;

updateBack();
for(const [link,target] of [[$('back'),destination],
    [document.querySelector('.desk-head .home'),()=>({label:'首页',href:'index.html'})]]){
  link.addEventListener('click',event=>{
    if(!run||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    event.preventDefault();requestExit(target());
  });
}
window.addEventListener('pageshow',event=>{
  if(!event.persisted)return;
  if(run||leaving)location.reload();
  else if(lookup)refreshRecords();
});
window.addEventListener('storage',e=>{
  if(!run&&lookup&&(!e.key||e.key.startsWith('pure-sheets-v1:')))refreshRecords();
});
window.addEventListener('beforeunload',e=>{
  if(run)saveNow();
  if(run&&!canSave&&Object.keys(run.answers).length){e.preventDefault();e.returnValue=true}
});
window.addEventListener('pagehide',()=>{if(run)saveNow()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&run)saveNow();previous=Date.now()});
setInterval(tick,1000);
setInterval(()=>{if(run&&!run.finished&&!paused&&!document.hidden)saveNow()},15000);

async function readData(kind){
  const response=await fetch('data/'+subject+'-answer-'+kind+'.json?v=2');
  if(!response.ok)throw Error('答题卡暂时无法载入');
  return response.json();
}
async function init(){
  try{
    if(additional){
      const [data,reviewed]=await Promise.all([loadCatalog(subject),
        /^P[123]$/.test(subject)?import('./maths-keys.js?v=1'):{}]);
      structure(data,reviewed.mathKeys);
      bank=data.bank;forms=data.forms;catalogKeys=data.keys;
    }else{
    const [loaded,fields,pack]=await Promise.all([
      loadPracticeData(subject,'data/'+subject+'-question-bank.json'),
      readData('forms'),window.practicePack?.(subject)]);
    const local=async file=>{
      const res=await fetch('data/'+subject+'-'+file+'.json');
      if(!res.ok)throw Error('章节数据暂时无法载入');
      return res.json();
    };
    taxonomy=pack?.taxonomy||await local('chapters');
    if(!physics){
      const scope=pack?.scope||await local('past-scope').catch(()=>null);
      for(const q of loaded.bank.questions){
        const ids=scope?.questions?.[q.id]?.requiredSections;
        if(ids?.length)q.requiredSections=ids;
      }
    }
    bank=loaded.bank;forms=fields;
    }
    lookup=new Map(bank.questions.filter(q=>forms[q.id]?.length).map(q=>[q.id,q]));
    const ids=new Set([...lookup.values()].map(q=>q.paper));
    series=bank.papers.filter(p=>ids.has(p.id)).sort((a,b)=>b.year-a.year||(additional?b.month-a.month:0)||'msw'.indexOf(b.session)-'msw'.indexOf(a.session)||String(a.paper).localeCompare(b.paper));
    if(!series.length)throw Error('没有可用试卷');
    if(params.has('run')){
      const session=store.list().find(s=>s.id===params.get('run'));
      if(session&&available(session))await enter(session);
      else {
        params.set('history','1');
        wholeOnly=via==='whole'||Boolean(session&&isWholePaper(session));
        lobby(session?'当前题库缺少部分原题，暂时无法打开这次作答。':'此浏览器没有这份作答记录。');
      }
    }else if(params.has('custom')&&unit){
      const chosen=JSON.parse(sessionStorage.getItem('pp.custom-sheet.'+subject)||'null');
      if(Array.isArray(chosen)&&chosen.length&&chosen.every(id=>lookup.has(id)))begin(chosen,subject+' 自组卷 · '+chosen.length+' 题');
      else lobby('这份组卷已失效，请返回题库重新选题。');
    }else if(params.has('paper'))openPaper(params.get('paper'));
    else if(params.has('q')){
      const q=lookup.get(params.get('q'));
      if(q)begin([q.id],title(bank.papers.find(p=>p.id===q.paper))+' · '+questionName(q));
      else lobby('未找到该题，请从题库重新选择。');
    }else lobby();
  }catch(e){
    console.error(e);
    $('lobby').hidden=false;
    $('lobby').innerHTML='<h1>答题页暂时无法载入</h1><p>可以刷新重试，或先返回题库查看试卷。</p><button id="retry">刷新重试</button>';
    $('retry').onclick=()=>location.reload();
  }
}
init();
