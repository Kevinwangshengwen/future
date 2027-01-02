import {makeDesk} from './ai-desk.js?v=1';

const $=id=>document.getElementById('ai-'+id);
const showError=message=>{
  $('error').textContent=message;
  $('error').hidden=!message;
  if(message)$('error').scrollIntoView({block:'nearest'});
};
const node=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});

export function createQuickEntry({account,catalog,orderedKeys,read,today,edit,ready}) {
  const dialog=$('score'),owner=account.user?.id||null;
  const desk=makeDesk({account,catalog,orderedKeys,today,showError,inspect});
  let preview=null,receipt=null;
  function selectView(data,binding){
    preview=data;receipt=binding;
    const review=!!data;
    $('heading').textContent=review?(binding?'核对复盘':'旧版记录预览'):'试卷复盘';
    $('entry-form').hidden=review;
    for(const k of ['preview','back'])$(k).hidden=!review;
    $('edit').hidden=!binding;
    $('effect').hidden=!binding;
    $('back').textContent=binding?'返回修改':'返回';
    $('continue').textContent=!binding?'开始新复盘':owner?'确认保存':'保存到本机';
    $('continue').disabled=false;
    showError('');
    dialog.querySelector('.ai-body').scrollTop=0;
    if(!review)desk.refresh();
  }
  function checkState(){
    if(!preview||!receipt)return;
    try{receipt.verify()}catch(error){
      $('continue').disabled=$('edit').disabled=true;
      showError(error.message);return;
    }
    const duplicate=read().some(r=>r.paper===preview.paper&&r.date===preview.date);
    $('duplicate').hidden=!duplicate;
    $('duplicate').textContent=duplicate?'同一天已有这套卷的记录。若确实重做过，保存时可另记一次。':'';
    $('sync').textContent=ready()?'':'正在核对云端记录。若同步失败，请关闭后点「立即同步」再试。';
    $('continue').disabled=!ready();
  }
  function inspect(data,binding){
    const [unit,year,month,variant]=data.paper.split('-');
    $('paper').textContent=unit+' · '+year+' 年 '+month+' 月 '+(variant==='base'?'国际卷':variant==='A'?'中国区 A 卷':variant+' 卷');
    $('date').textContent=[data.date,data.solve?'做题 '+data.solve+' 分钟':'',data.check!=null?'检查 '+data.check+' 分钟':'',data.solve&&data.check!=null?'共 '+(data.solve+data.check)+' 分钟':''].filter(Boolean).join(' · ');
    $('result').replaceChildren(node('strong',data.score),' / 75');
    $('marks').replaceChildren();$('notes').replaceChildren();
    data.scores.forEach((score,i)=>{
      const max=catalog[data.paper][i][0],cell=node('div','');
      cell.append(node('small','Q'+(i+1)),node('b',score),' / '+max);
      if(score<max)cell.className='lost';
      $('marks').append(cell);
      const info=[data.causes[i],data.notes[i]].filter(Boolean).join(' · ');
      if(info)$('notes').append(node('p','Q'+(i+1)+(score<max?'（扣 '+(max-score)+' 分）':'')+'　'+info));
    });
    if(data.reflection)$('notes').append(node('p',data.reflection));
    $('who').textContent=!binding?'旧链接没有绑定账号，仅供查看。请从网站重新发起复盘。':
      owner?'保存至 '+account.user.nickname:'访客 · 仅保存在这个浏览器';
    $('duplicate').hidden=true;$('sync').textContent='';$('edit').disabled=false;
    selectView(data,binding);checkState();$('heading').focus({preventScroll:true});
  }
  function proceed(save){
    try{
      if(!preview)return desk.proceed();
      if(!receipt){open('#ai');return}
      receipt.verify();
      edit(preview,save,()=>dialog.close(),receipt);
    }catch(e){showError(e.message)}
  }
  $('heading').tabIndex=-1;
  $('close').onclick=()=>dialog.close();
  $('back').onclick=()=>selectView(null);
  $('continue').onclick=()=>proceed(true);
  $('edit').onclick=()=>proceed(false);
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    preview=receipt=null;desk.destroy();$('notes').replaceChildren();$('who').textContent='';
  });
  function open(hash,key,unit){
    selectView(null);
    if(!dialog.open)dialog.showModal();
    try{desk.open(hash,key,unit)}catch(e){showError(e.message)}
  }
  return {open,checkState};
}
