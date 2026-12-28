import {contactName} from './login-name.js?v=1';
const root='https://wk2026.cn/api/recovery/';
const pin='https://jknifozlymaxpcyaowgk.supabase.co';
export async function recovery(action,body={},token){
 const headers={'Content-Type':'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 const r=await fetch(root+action,{method:'POST',headers,body:JSON.stringify(body),
   credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)});
 if(!r.ok)throw Error(({400:'请核对昵称、邮箱或验证码，重置链接可能已失效。',401:'请重新登录并确认原密码。',403:'没有权限执行本次操作。',429:'尝试次数较多，请稍后再试。'})[r.status]||'找回服务暂不可用，请通过原有联系方式联系老师或管理员。');
 return r.json();
}
async function recent(a,password){
 const id=a.user.id;a.assertOwner(id);
 if(a.config.url!==pin)throw Error('项目不匹配');
 await a.confirmPassword(password);
 a.assertOwner(id);return a.session.access_token;
}
const help='请通过原有联系方式联系老师或管理员';
export function forgot(main,normalize){
 const box=document.createElement('details');box.className='account-panel';
 box.innerHTML='<summary>忘记密码？</summary><p>已验证找回邮箱的用户可以接收一次性重置链接。未绑定邮箱或无法收信时，'+help+'，核实身份后由管理员提供链接。请勿发送密码或验证码。</p><form class="account-form"><label>账户昵称<input name="nick" required maxlength="20" autocomplete="username"></label><label>已验证的找回邮箱<input type="email" name="mail" autocomplete="email" maxlength="254" required></label><button class="secondary">发送重置链接</button><p role="status"></p></form>';
 main.querySelector('.auth-panel').append(box);
 const form=box.querySelector('form'),label=box.querySelector('[role=status]'),button=form.querySelector('button');
 form.onsubmit=async e=>{
   e.preventDefault();button.disabled=true;label.textContent='正在提交…';
   try{
     await recovery('request',{nickname:normalize(form.elements.nick.value),email:contactName('email',form.elements.mail.value).value});
     label.textContent='如果昵称和验证邮箱匹配，将收到一封邮件。链接 15 分钟内有效，仅可使用一次。若没有收到，'+help+'。';
     form.reset();
   }catch(err){label.textContent=err.message;}
   finally{button.disabled=false;}
 };
}
export async function bindRecovery(a,signupEmail=''){
 const box=document.getElementById('recovery-box');
 if(!box||!a.user)return;
 const uid=a.user.id;
 box.innerHTML='<h2>找回邮箱（选填）</h2><p id="verified" class="account-small">验证后，忘记密码时可通过邮件重设密码。留空不影响注册、登录和学习。</p><form class="account-form"><label>邮箱<input name="mail" type="email" autocomplete="email" maxlength="254" required></label><label id="mail-pass">当前密码<input type="password" name="confirm" autocomplete="current-password" required></label><label id="mail-code" hidden>邮箱验证码<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" disabled></label><button class="secondary">发送验证邮件</button><button type="button" class="secondary" hidden>重新填写</button><p role="status"></p></form>';
 const form=box.querySelector('form'),state=form.querySelector('p'),[send,cancel]=form.querySelectorAll('button');
 const {mail,confirm,code}=form.elements;
 let waiting=false;
 function step(value){
   waiting=value;mail.readOnly=value;confirm.disabled=value;confirm.value='';code.value='';code.disabled=!value;code.required=value;
   box.querySelector('#mail-code').hidden=!value;box.querySelector('#mail-pass').hidden=value;
   cancel.hidden=!value;send.textContent=value?'验证并绑定':'发送验证邮件';
 }
 cancel.onclick=()=>{step(false);state.textContent='';};
 form.onsubmit=async e=>{
  e.preventDefault();send.disabled=cancel.disabled=true;
  try{
    a.assertOwner(uid);
    const email=contactName('email',mail.value).value;
    if(!waiting){
      const viaSignup=!!signupEmail&&signupEmail===mail.value;
      signupEmail='';state.textContent='正在发送…';
      const access=viaSignup?a.session.access_token:await recent(a,confirm.value);
      await recovery('bind',{email},access);a.assertOwner(uid);step(true);code.focus();
      state.textContent='请在 10 分钟内输入邮件中的 6 位验证码。';
    }else{
      await a.ensureToken();a.assertOwner(uid);
      await recovery('verify',{email,code:code.value},a.session.access_token);
      a.assertOwner(uid);step(false);mail.value='';
      box.querySelector('#verified').textContent='已验证 '+contactName('email',email).hint;
      state.textContent='邮箱绑定成功，可用于找回密码。';
    }
  }catch(e){state.textContent=(confirm.disabled&&!waiting?'账户已创建，可稍后再绑定。':'')+e.message;if(!waiting)step(false);}
  finally{confirm.value='';send.disabled=cancel.disabled=false;}
 };
 if(signupEmail){
    box.scrollIntoView({block:'center'});mail.value=signupEmail;confirm.disabled=true;
    form.requestSubmit();return;
 }
 try{
   await a.ensureToken();a.assertOwner(uid);
   const {hint}=await recovery('status',{},a.session.access_token);
   if(hint&&a.user?.id===uid)box.querySelector('#verified').textContent='已验证 '+hint+'。如需更换，请验证新邮箱。';
 }catch{}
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
