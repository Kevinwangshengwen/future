import {parseScore} from './ai-score-parser.js?v=1';
import {AI_PROMPT} from './ai-prompt.js?v=1';

const $=id=>document.getElementById('ai-'+id);
const showError=message=>{
  $('error').textContent=message;
  $('error').hidden=!message;
  if(message)$('error').scrollIntoView({block:'nearest'});
};
const node=(tag,text)=>{
  const el=document.createElement(tag);
  el.textContent=text;
  return el;
};

export function createQuickEntry({account,catalog,read,today,edit,ready}) {
  const dialog=$('score'), input=$('text');
  const owner=account.user?.id||null;
  let preview=null;
  const pendingKey='pp.ai.login.v1';
  function selectView(data) {
    preview=data;
    const review=!!data;
    $('heading').textContent=review?'核对成绩':'AI 快捷录入';
    $('entry-form').hidden=review;
    for(const k of ['preview','back','edit'])$(k).hidden=!review;
    $('continue').textContent=!review?'核对成绩':owner?'确认保存':'保存到本机';
    $('continue').disabled=false;
    $('copy-fallback').hidden=true;
    $('copy').textContent='复制给 AI';
    showError('');
    dialog.querySelector('.ai-body').scrollTop=0;
  }
  function checkState(){
    if(!preview)return;
    const duplicate=read().some(r=>r.paper===preview.paper&&r.date===preview.date);
    $('duplicate').hidden=!duplicate;
    $('duplicate').textContent=duplicate?'同一天已有这套卷的记录。若确实重做过，保存时可另记一次。':'';
    $('sync').textContent=ready()?'':'正在核对云端记录。若同步失败，请关闭后点「立即同步」再试。';
    $('continue').disabled=!ready();
  }
  function inspect(){
    try{
      const data=parseScore(input.value,catalog,today());
      const [unit,year,month,variant]=data.paper.split('-');
      $('paper').textContent=unit+' · '+year+' 年 '+month+' 月 '+(variant==='base'?'国际卷':variant==='A'?'中国区 A 卷':variant+' 卷');
      $('date').textContent=[data.date,data.solve?'做题 '+data.solve+' 分钟':'',data.check!=null?'检查 '+data.check+' 分钟':''].filter(Boolean).join(' · ');
      $('result').replaceChildren(node('strong',data.score),' / 75');
      $('marks').replaceChildren();
      $('notes').replaceChildren();
      data.scores.forEach((score,i)=>{
        const max=catalog[data.paper][i][0], cell=node('div','');
        cell.append(node('small','Q'+(i+1)),node('b',score),' / '+max);
        if(score<max)cell.className='lost';
        $('marks').append(cell);
        const info=[data.causes[i],data.notes[i]].filter(Boolean).join(' · ');
        if(info)$('notes').append(node('p','Q'+(i+1)+'　'+info));
      });
      if(data.reflection)$('notes').append(node('p','整卷复盘　'+data.reflection));
      $('who').textContent=owner?'保存至 '+account.user.nickname:'访客 · 仅保存在这个浏览器';
      $('login').hidden=!!owner;
      selectView(data);
      checkState();
      $('heading').focus({preventScroll:true});
    }catch(e){selectView(null);showError(e.message);}
  }
  function proceed(save){
    try{
      if(preview)edit(preview,save,()=>dialog.close());
      else inspect();
    }catch(e){showError(e.message);}
  }
  $('heading').tabIndex=-1;
  $('close').onclick=()=>dialog.close();
  $('back').onclick=()=>{selectView(null);input.focus();};
  $('continue').onclick=()=>proceed(true);
  $('edit').onclick=()=>proceed(false);
  input.oninput=()=>showError('');
  input.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&!e.isComposing){e.preventDefault();inspect();}};
  $('copy').onclick=async()=>{
    try{
      await navigator.clipboard.writeText(AI_PROMPT);
      $('copy').textContent='已复制，发给 AI 即可';
    }catch{
      const box=$('copy-fallback');
      box.hidden=false;box.value=AI_PROMPT;box.focus();box.select();
      $('copy').textContent='请长按选中的文字复制';
    }
  };
  $('login').onclick=()=>{
    // Keep the actual draft in this tab only, never in the login request.
    try{
      const token=crypto.randomUUID();
      sessionStorage.setItem(pendingKey,JSON.stringify({token,at:Date.now(),text:input.value}));
      location.assign('account.html?next='+encodeURIComponent('analysis.html#ai-return-'+token));
    }catch{showError('当前浏览器无法暂存内容。请先复制录入文字，登录后再粘贴。');}
  };
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    preview=null;input.value='';$('notes').replaceChildren();
    $('copy-fallback').value='';$('who').textContent='';
  });
  function open(hash){
    let raw=hash==='#ai'?'':hash.slice(1);
    if(hash.startsWith('#ai-return-')){
      raw='';
      try{
        const saved=JSON.parse(sessionStorage.getItem(pendingKey));
        if(saved&&hash==='#ai-return-'+saved.token){
          sessionStorage.removeItem(pendingKey);
          if(Date.now()-saved.at<15*60*1000)raw=saved.text;
        }
      }catch{}
    }
    selectView(null);
    input.value=raw.length<=65536?raw:'';
    dialog.showModal();
    if(raw.length>65536)showError('内容太长，请一次只录入一套卷。');
    else if(raw)inspect();
    else if(hash!=='#ai')showError('暂存已过期，请重新打开录入链接。');
  }
  return {open,checkState};
}
