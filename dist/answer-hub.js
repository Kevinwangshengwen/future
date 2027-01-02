import {amountPicker} from './practice-range.js?v=1';

export function mountHub(el,{params,questions,forms,series,title,paperKey,name,bankTarget,openPaper,start,message}){
  const get=id=>el.querySelector('#'+id);
  el.innerHTML='<header class="intro"><h1></h1><p class="warn" role="alert" hidden></p></header>'+
    '<nav class="practice-tabs" aria-label="选择练习方式"><button data-mode="mix">题库抽题</button><button data-mode="paper">整卷作答</button><button data-mode="records">作答记录</button></nav>'+
    '<section data-view="mix" class="scope-card"><h2>抽题范围</h2><p>手写区可以写过程和答案。单个选项或简短数字请写在「答案」区，确认后再交卷。其余题目可对照评分表核分。</p>'+
    '<div class="selects"><label>年份<select id="hub-year"><option value="">全部年份</option></select></label>'+
    '<label>题目<select id="hub-kind"><option value="">全部题目</option></select></label></div>'+
    '<div id="draw-amount"></div><div class="start-row"><span></span><button class="primary" id="mix">开始抽题</button></div>'+
    '<a class="bank-link">回题库选题 ↗</a></section>'+
    '<section class="scope-card full-setup" data-view="paper" hidden><h2>按原卷顺序作答</h2>'+
    '<label class="paper-finder"><input type="search" aria-label="搜索试卷" id="paper-find" placeholder="搜索年份、月份或卷号"><span id="paper-total"></span></label>'+
    '<div class="setup"><select id="series" aria-label="选择试卷"></select><button id="full" class="primary">开始整卷</button></div>'+
    '<h2 class="whole-title">整卷记录</h2><div id="whole-rows"></div></section>'+
    '<section class="scope-card" data-view="records" hidden><header><h2>作答记录</h2><div class="record-filter" role="group" aria-label="记录类型">'+
    '<button data-history-filter="all">全部</button><button data-history-filter="whole">仅整卷</button></div></header>'+
    '<p>未交卷的练习可继续作答。游客的手写和答案保存在本浏览器。</p><div id="session-rows"></div></section>';
  el.querySelector('h1').textContent=name+' · 在线答题';
  const warning=el.querySelector('.warn');
  if(message){warning.hidden=false;warning.textContent=message}
  el.querySelector('.bank-link').href=bankTarget.href;
  function mode(value){
    for(const b of el.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(value===b.dataset.mode));
    for(const s of el.querySelectorAll('[data-view]'))s.hidden=s.dataset.view!==value;
  }
  for(const b of el.querySelectorAll('[data-mode]'))b.onclick=()=>mode(b.dataset.mode);
  mode(params.has('history')?'records':params.has('paper')||params.get('mode')==='paper'?'paper':'mix');
  const list=get('series'),search=get('paper-find'),button=get('full');
  function filter(){
    const terms=search.value.toLowerCase().trim().split(/\s+/);
    const selected=list.value||params.get('suggest');
    const rows=series.filter(p=>terms.every(t=>(title(p)+' '+paperKey(p)).toLowerCase().includes(t)));
    list.replaceChildren(...rows.map(p=>new Option(title(p),paperKey(p),false,paperKey(p)===selected)));
    if(rows.length&&list.selectedIndex<0)list.selectedIndex=0;
    list.disabled=button.disabled=!rows.length;
    get('paper-total').textContent=rows.length+' 套';
    list.onchange?.();
  }
  search.oninput=filter;filter();
  button.onclick=()=>openPaper(list.value);
  const year=get('hub-year'),kind=get('hub-kind');
  for(const y of new Set(series.map(p=>p.year)))year.add(new Option(y+' 年',y));
  const filters={math:q=>forms[q.id].some(f=>f.checkable),choice:q=>forms[q.id][0].kind==='choice'};
  if(questions.some(filters.math))kind.add(new Option('含可自动核对数值的小问','math'));
  if(questions.some(filters.choice))kind.add(new Option('单项选择','choice'));
  if(kind.options.length===1)kind.parentElement.hidden=true;
  const amount=amountPicker(get('draw-amount'));
  let pool;
  year.onchange=kind.onchange=()=>{
    pool=questions.filter(q=>(!year.value||q.year===+year.value)&&(!kind.value||filters[kind.value](q)));
    amount.sync(pool.length);get('mix').disabled=!pool.length;
  };
  year.onchange();
  get('mix').onclick=()=>{
    if(pool.length&&amount.validate())start(pool.map(q=>q.id),amount.value,[year,kind].map(s=>s.selectedOptions[0].text).join(' · '));
  };
}
