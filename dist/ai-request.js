// Local correlation only. The site never treats AI output as proof of identity.
// A report echoes a readable timestamp, not a user id, credential or access link.
// Only this browser stores the random draft id and issuing account and paper.
const namespace='pp.review.request.v2:';
export const lifetime=24*60*60*1000;
const unavailable='请回到开始复盘的浏览器和账号。这份复盘可能已保存，或已超过 24 小时。';
const changed='账号已切换，已停止录入。请回到开始复盘的账号。';

export function readReceipt(input) {
  const stamps=[];
  const body=input.replace(/^[ \t]*(?:[-*•]\s*)?(?:\*\*)?复盘时间[ \t]*[：:][ \t]*(?:\*\*)?(\d{4}-\d\d-\d\d[ T]\d\d[:：]\d\d[:：]\d\d)(?:\*\*)?[ \t]*\r?$/gm,
    (_,stamp)=>{stamps.push(stamp.replace('T',' ').replaceAll('：',':'));return ''});
  if(stamps.length>1||/^复盘时间[ \t]*[：:]/m.test(body))throw Error('复盘时间不完整或出现了两次，请复制一份完整的复盘。');
  return {body:body.trim(),stamp:stamps[0]||null};
}
function localTime(ms){
  const d=new Date(ms);
  return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,19).replace('T',' ');
}
export function reviewReceipts({account,storage,clock=Date.now,random=()=>crypto.randomUUID()}) {
  const owner=account.user?.id||null;
  function active(){
    if((account.user?.id||null)!==owner || (account.readSession()?.user_id||null)!==owner)
      throw Error(changed);
    if(owner)account.assertOwner(owner);
    return owner;
  }
  function issue(paper) {
    active();
    const token=random();
    try{
      const now=clock();
      for(let i=storage.length-1;i>=0;i--){
        const k=storage.key(i);
        if(!k?.startsWith(namespace))continue;
        try{if(JSON.parse(storage.getItem(k))?.until<=now)storage.removeItem(k);}catch{}
      }
      let offset=0,stamp=localTime(now);
      while(storage.getItem(namespace+stamp)!==null){
        if(++offset>60)throw Error();
        stamp=localTime(now+offset*1000);
      }
      storage.setItem(namespace+stamp,JSON.stringify({owner,paper,token,until:now+lifetime}));
      return {stamp,token};
    }catch{throw Error('无法保存这次复盘的来源。请允许网站使用本机存储。')}
  }
  function verify(stamp,paper,token){
    active();
    let receipt;
    if(!/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(stamp))throw Error(unavailable);
    try{receipt=JSON.parse(storage.getItem(namespace+stamp))}catch{}
    if(!receipt||receipt.owner!==owner||!receipt.token||receipt.used||!Number.isSafeInteger(receipt.until)||
       receipt.until<=clock()||token&&receipt.token!==token)throw Error(unavailable);
    if(paper&&receipt.paper!==paper)throw Error('这份复盘与选中的试卷不同，请核对卷别。');
    return receipt;
  }
  function bound(stamp,paper,issuedToken) {
    const {token}=verify(stamp,paper,issuedToken);
    return {
      paper,verify:()=>verify(stamp,paper,token),
      commit(write){
        const key=namespace+stamp;
        const receipt=verify(stamp,paper,token);
        storage.setItem(key,JSON.stringify({...receipt,used:true}));
        try{return write()}catch(error){
          storage.setItem(key,JSON.stringify(receipt));
          throw error;
        }
      }
    };
  }
  return {active,issue,verify,bound};
}
