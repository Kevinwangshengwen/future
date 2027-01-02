import {extractRecord,paperLabel,reviewPrompt,splitPaper} from './ai-prompt.js?v=2';
import {parseReport,reportTemplate} from './ai-report.js?v=1';
import {parseScore} from './ai-score-parser.js?v=2';
import {readReceipt,reviewReceipts} from './ai-request.js?v=1';

const $=id=>document.getElementById('ai-'+id);
const each=sel=>[...$('entry-form').querySelectorAll(sel)];
const make=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});

export function handEntry({id,catalog,today,solve,check,full,losses,notes,situation,summary}){
  const fields=['ai='+id];
  const loss=[];
  for(const [i,s] of losses.entries()){
    if(s==='')continue;
    if(!/^\d+$/.test(s)||+s>catalog[id][i][0])throw Error('请核对 Q'+(i+1)+' 的扣分，最多扣 '+catalog[id][i][0]+' 分。');
    if(+s)loss.push((i+1)+':'+s);
  }
  if(full&&loss.length)throw Error('已填扣分，请取消勾选整卷满分。');
  if(!full&&!loss.length)throw Error('请填写扣分，或勾选「整卷满分」。');
  fields.push(full?'score=75':'loss='+loss.join(','));
  if(solve)fields.push('time='+solve);
  if(check)fields.push('check='+check);
  notes.forEach((v,i)=>{if(v.trim())fields.push('q'+(i+1)+'='+encodeURIComponent(v.trim()))});
  const report=[situation.trim()&&'【做题情况】\n'+situation.trim(),summary.trim()&&'【整卷复盘】\n'+summary.trim()].filter(Boolean).join('\n\n');
  if(report)fields.push('note='+encodeURIComponent(report));
  return parseScore(fields.join('&'),catalog,today);
}

export function importReview(input,requests,issued,catalog,today) {
  const cleaned=extractRecord(input).split('\n').map(line=>{
    const simple=line.trim().replace(/^(?:#{1,6}|[-*•])\s+/,'').replaceAll('**','');
    return /^(?:试卷|复盘时间)\s*[：:]/.test(simple)?simple:line;
  }).join('\n');
  if(cleaned.includes('【复盘要求】')&&cleaned.includes('【我的口述】'))throw Error('这是发给 AI 的材料。请在 AI 回复后，复制它整理好的复盘。');
  const {body,stamp}=readReceipt(cleaned);
  if(issued&&stamp!==issued.stamp)throw Error('这份回复与本次复盘不匹配。请复制完整的复盘，保留开头两行。');
  if(!stamp){
    if(!/^(?:#?ai=|https:\/\/wk2026\.cn\/.*#ai=|\[[^\]]+\]\(https:\/\/wk2026\.cn\/.*#ai=)/.test(body))
      throw Error('缺少复盘时间，请让 AI 保留原来的开头两行，或点「自己填模板」。');
    return {data:parseScore(body,catalog,today),receipt:null};
  }
  const original=requests.verify(stamp,null,issued?.token);
  if(!/^试卷[ \t]*[：:][ \t]*\S/m.test(body))throw Error('请连同第一行试卷名称一起复制。');
  const data=parseReport(body,original.paper,catalog,today);
  return {data,receipt:requests.bound(stamp,data.paper,original.token)};
}

export function makeDesk({account,catalog,orderedKeys,today,showError,inspect}){
  const requests=reviewReceipts({account,storage:localStorage});
  const next=$('continue'),unit=$('unit'),paper=$('key'),text=$('text');

  let mode,id='',openedFor='',doc=null,loading=false,load,version=0,sending=false;
  const selected=new Set();
  const fields=()=>each('#ai-manual input,#ai-manual textarea');
  const values=sel=>each(sel).map(el=>el.value);
  const dirty=()=>fields().some(el=>el.type==='checkbox'?el.checked:!!el.value)||!!$('spoken').value;
  const manual=()=>handEntry({id,catalog,today:today(),solve:$('solve').value,check:$('check').value,
    full:$('full').checked,losses:values('[data-loss]'),notes:values('[data-note]'),
    situation:$('situation').value,summary:$('summary').value});

  function resetCopy(){
    $('copy-fallback').hidden=true;$('copy-fallback').value='';$('message').textContent='';
  }
  function refresh(){
    const send=mode==='coach', self=mode==='manual';
    for(const k of ['coach','manual','paste'])$(k).hidden=mode!==k;
    for(const b of each('[data-mode]'))b.setAttribute('aria-pressed',b.dataset.mode===mode);
    $('pick').hidden=mode==='paste';
    $('fields').hidden=!id;
    $('context').hidden=!id;
    $('tip').hidden=!!id;
    next.disabled=sending||(mode!=='paste'&&!id)||(send&&loading);
    next.textContent=send?(loading?'正在读卷…':id&&!doc?'仅复制题型和复盘要求':'复制试卷给 AI'):self?'核对成绩':text.value.trim()?'核对复盘':'粘贴并核对';
    $('range').textContent=selected.size?'已选 '+selected.size+' 道题 · 调整范围':'整卷 · 也可以只选几题';
    const mask=selected.size?doc?.parts.filter((_,i)=>selected.has(i+1)):doc?.parts;
    if(id&&doc){
      const missing=mask.filter(p=>p.includes('【缺失】')).length;
      $('info').textContent='已载入 '+mask.length+' 道题 · '+(missing?missing+' 道题有内容缺失':'题面和评分表文字');
    }
    $('steps').textContent=openedFor?.manual?'填好模板后，复制全文并点「粘贴并核对」。':openedFor?.fallback?'请先手动复制下方文字，发给 AI。收到回复后复制整份复盘回来。':openedFor?'已复制。发给 AI，等它整理好后，复制整份中文复盘，再回来点「粘贴并核对」。':'复制 AI 的整份中文复盘，点下方「粘贴并核对」。';
    $('template').disabled=sending;
  }
  function tabs(which){
    mode=which;resetCopy();showError('');refresh();
    $('score').querySelector('.ai-body').scrollTop=0;
  }
  async function preload(){
    load?.abort();const controller=load=new AbortController();
    doc=null;loading=true;$('retry').hidden=true;
    $('info').textContent='正在读取试题和评分表…';refresh();
    const current=id;
    const timer=setTimeout(()=>controller.abort(),15000);
    try{
      const response=await fetch('ai-papers/'+current+'.txt',{signal:controller.signal,credentials:'omit'});
      if(!response.ok)throw Error();
      const result=splitPaper(await response.text(),current,catalog[current]);
      if(controller===load)doc=result;
    }catch{
      if(controller===load){$('info').textContent='试卷文字未载入，只能复制题型和分值。';$('retry').hidden=false}
    }finally{
      clearTimeout(timer);
      if(controller===load){loading=false;if(!$('entry-form').hidden)refresh()}
    }
  }
  function fill(id){
    unit.value=id;
    paper.replaceChildren(new Option('选择年月和卷别',''),...orderedKeys.filter(k=>k.startsWith(id+'-')).map(k=>new Option(paperLabel(k).slice(3),k)));
  }
  function clearFields(){
    for(const el of fields()){if(el.type==='checkbox')el.checked=false;else el.value=''}
    $('spoken').value='';$('rows').replaceChildren();$('chips').replaceChildren();
    selected.clear();$('scope').open=false;
  }
  function choose(key){
    const unassigned=!id?$('spoken').value:'';
    if(id&&id!==key&&dirty()&&!confirm('切换试卷会清空这套卷尚未提交的口述和自填内容，继续吗？'))return false;
    if(key!==id)openedFor=null;
    $('template').textContent='复制空白模板';
    clearFields();$('spoken').value=unassigned;id=key;version++;load?.abort();load=null;doc=null;loading=false;
    paper.value=id;resetCopy();showError('');
    $('login').href='account.html?next='+encodeURIComponent('analysis.html'+(id?'?paper='+id:'')+'#ai');
    if(!id){refresh();return true}
    catalog[id].forEach(([max,...topics],i)=>{
      const n=i+1,name='Q'+n;
      const chip=make('button',name);chip.type='button';chip.setAttribute('aria-pressed','false');
      chip.onclick=()=>{
        if(selected.has(n))selected.delete(n);else selected.add(n);
        chip.setAttribute('aria-pressed',selected.has(n));resetCopy();refresh();
      };
      $('chips').append(chip);
      const row=make('div',''),label=make('b',name);
      label.append(make('small',max+' 分'));
      const amount=document.createElement('input');
      Object.assign(amount,{type:'number',min:0,max,inputMode:'numeric',placeholder:'扣分'});
      amount.dataset.loss=n;amount.setAttribute('aria-label',name+' 扣分');
      amount.oninput=()=>{if(+amount.value)$('full').checked=false};
      const memo=document.createElement('input');
      memo.dataset.note=n;memo.maxLength=1000;memo.placeholder=topics.slice(0,2).join('、')+' · 备注';
      memo.setAttribute('aria-label',name+' 备注');
      row.append(label,amount,memo);$('rows').append(row);
    });
    if(mode==='coach')preload();else refresh();
    return true;
  }
  for(const b of each('[data-mode]'))b.onclick=()=>{
    tabs(b.dataset.mode);
    if(mode==='coach'&&id&&!doc&&!loading)preload();
  };
  unit.onchange=()=>{
    const u=unit.value;
    if(!choose('')){unit.value=id.split('-')[0];paper.value=id;return}
    fill(u);
  };
  paper.onchange=()=>{if(!choose(paper.value))paper.value=id};
  $('retry').onclick=()=>preload();
  text.oninput=()=>{showError('');refresh()};
  $('spoken').oninput=resetCopy;
  $('full').onchange=()=>{
    if($('full').checked&&values('[data-loss]').some(v=>+v)){
      $('full').checked=false;showError('已填扣分。如果是满分，请先清空扣分。');
    }else showError('');
  };
  function receive(input) {
    requests.active();
    const result=importReview(input,requests,openedFor,catalog,today());
    if(id&&result.data.paper!==id)throw Error('复盘中的卷别和当前选择不同，请核对试卷。');
    return result;
  }
  async function copy(template){
    resetCopy();showError('');
    const stamp=version;
    try{
      if(text.value.trim()&&!confirm('重新复制会清空刚粘贴的复盘，继续吗？'))return;
      const ticket=requests.issue(id);
      const payload=template?reportTemplate(id,catalog).replace('\n','\n复盘时间：'+ticket.stamp+'\n'):
        reviewPrompt(id,catalog[id],doc,selected,$('spoken').value,ticket.stamp);
      sending=true;refresh();
      let copied=true;
      try{await navigator.clipboard.writeText(payload)}catch{copied=false}
      if(stamp!==version||!$('score').open||$('entry-form').hidden)return;
      requests.active();
      openedFor={...ticket,manual:template,fallback:!copied};
      text.value='';
      if(!template)tabs('paste');
      if(!copied){
        const box=$('copy-fallback');box.value=payload;box.hidden=false;
        $('message').textContent='浏览器没有自动复制，请长按下方选中的文字复制。';
        box.focus();box.select();box.scrollIntoView({block:'nearest'});
      }else if(template){
        $('message').textContent='模板已复制。填好后，点「粘贴回复」。';
        $('template').textContent='已复制模板 ✓';
      }
    }catch(e){showError(e.message)}
    finally{sending=false;if(stamp===version&&!$('entry-form').hidden)refresh()}
  }
  $('template').onclick=()=>copy(true);
  async function proceed(){
    try{
      if(mode==='coach')return copy(false);
      if(mode==='manual'){
        requests.active();const data=manual();
        const ticket=requests.issue(data.paper);
        inspect(data,requests.bound(ticket.stamp,data.paper,ticket.token));
      }else{
        let input=text.value;
        if(!input.trim()){
          const prior=version;
          try{input=await navigator.clipboard.readText()}catch{}
          if(prior!==version||mode!=='paste'||!$('score').open||$('entry-form').hidden)return;
          if(!input?.trim()){text.focus();throw Error('请长按上方输入框，选择「粘贴」，再点核对。')}
          if(!/复盘时间|^#?ai=|wk2026[.]cn.*#ai=/m.test(input))
            throw Error('没有识别到完整复盘。请在 AI 回复中复制整份文字，保留试卷和复盘时间。');
        }
        const {data,receipt}=receive(input);
        if(receipt)text.value=input;
        inspect(data,receipt);
      }
    }catch(e){showError(e.message)}
  }
  text.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&!e.isComposing){e.preventDefault();proceed()}};
  function destroy(){
    version++;load?.abort();load=null;loading=false;doc=null;openedFor=id='';sending=false;
    text.value='';clearFields();resetCopy();
  }
  function open(hash,key,initial){
    destroy();requests.active();
    const signed=account.user;
    $('target').textContent=signed?'保存到 '+signed.nickname+' · 本人确认后写入':'访客 · 仅保存在本机';
    $('login').hidden=!!signed;
    unit.replaceChildren(...['P1','P2','P3','P4','S1','M1'].map(u=>new Option(u,u)));
    const inbox=hash==='#ai-paste';
    const legacy=hash.startsWith('#ai=');
    tabs(legacy||inbox?'paste':hash==='#ai-template'?'manual':'coach');
    fill(key?.split('-')[0]||initial||'P1');choose(key||'');
    if(legacy){
      if(hash.length>65537)throw Error('内容太长，请一次只录入一套卷。');
      const data=parseScore(hash.slice(1),catalog,today());inspect(data,null);
    }else if(hash.startsWith('#ai-return-'))throw Error('旧版暂存已失效。请用当前账号重新复制试卷。');
  }
  return {open,destroy,proceed,refresh};
}
