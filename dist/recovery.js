const root='https://wk2026.cn/api/recovery/';
const pin='https://jknifozlymaxpcyaowgk.supabase.co';
export async function recovery(action,body={},token){
 const headers={'Content-Type':'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 const r=await fetch(root+action,{method:'POST',headers,body:JSON.stringify(body),
   credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)});
 if(!r.ok)throw Error(({400:'请核对账户昵称，重置链接可能已失效。',401:'请重新登录并确认原密码。',403:'没有权限执行本次操作。',429:'尝试次数较多，请稍后再试。'})[r.status]||'找回服务暂不可用，请通过原有联系方式联系老师或管理员。');
 return r.json();
}
async function recent(a,password){
 const id=a.user.id;a.assertOwner(id);
 if(a.config.url!==pin)throw Error('项目不匹配');
 await a.confirmPassword(password);
 a.assertOwner(id);return a.session.access_token;
}
export function forgot(main){
 const box=document.createElement('details');box.className='account-panel';
 box.innerHTML='<summary>忘记密码？</summary><p>请通过原有联系方式联系老师或管理员。核实身份后，你会收到一次性重置链接。请在 15 分钟内打开链接，输入昵称并自己设置新密码。无需提供旧密码，请勿转发链接。</p>';
 main.querySelector('.auth-panel').append(box);
}
export function setupAdmin(a,button){
 if(!a.user?.is_admin)return;
 const nick=button.dataset.reset;
 const dialog=document.createElement('dialog');
 dialog.className='account-panel';
 dialog.innerHTML='<h2>协助重置密码</h2><p></p><form class="account-form"><label><input type="checkbox" required> 我已通过原有渠道独立核实本人身份</label><label>管理员自己的当前密码<input type="password" autocomplete="current-password" required></label><button class="primary">生成一次性链接</button><p role="status"></p><textarea readonly hidden rows="5" aria-label="重置链接"></textarea></form><button type="button" class="secondary">关闭</button>';
 dialog.querySelector('p').textContent='目标账号为 '+nick+'。仅私下交给本人，15 分钟内有效。切勿在群里分享链接。';
 const form=dialog.querySelector('form'),password=form.querySelector('[type=password]'),msg=form.querySelector('p');
 dialog.querySelector('[type=button]').onclick=()=>dialog.close();
 dialog.onclose=()=>dialog.remove();
 form.onsubmit=async e=>{
  e.preventDefault();const btn=form.querySelector('button');btn.disabled=true;
  try{
   const access=await recent(a,password.value);password.value='';
   const {link}=await recovery('admin',{uid:button.dataset.uid,nickname:nick},access);
   const t=form.querySelector('textarea');t.value=link;t.hidden=false;t.select();
   msg.textContent='请复制链接并私下交给本人，完成后关闭。';
  }catch(err){msg.textContent=err.message;btn.disabled=false;}finally{password.value='';}
 };
 document.body.append(dialog);dialog.showModal();
}
