import {account,authPassword,nicknameIdentity,normalizeNickname} from './account-client.js?v=3';
import {recovery} from './recovery.js';
const ticket=location.hash.slice(1);
history.replaceState(null,'',location.pathname);
const msg=document.querySelector('[role=status]'),form=document.querySelector('form'),button=form.querySelector('button');
await account.ready;
const origin='https://jknifozlymaxpcyaowgk.supabase.co';
if(!/^[A-Za-z0-9_-]{43}$/.test(ticket)||account.config?.url!==origin)msg.textContent='无法确认链接，请返回登录页重新申请。';
else button.disabled=false;
form.onsubmit=async e=>{
 e.preventDefault();button.disabled=true;let token;
 try{
  const {nick,first,second}=form.elements;
  if(first.value!==second.value)throw Error('两次输入的密码不一致。');
  const nickname=normalizeNickname(nick.value),email=await nicknameIdentity(nickname);
  const password=await authPassword(email,first.value);
  msg.textContent='正在核实链接并重设密码…';
  const proof=await recovery('redeem',{ticket,nickname});
  const session=await account.request('/auth/v1/verify',{body:{token_hash:proof.hash,type:'recovery'}});
  token=session?.access_token;
  if(!token||session.user?.id!==proof.uid||session.user?.email!==email)throw Error('账户核验失败，请重新申请链接。');
  const result=await fetch(origin+'/auth/v1/user',{method:'PUT',cache:'no-store',credentials:'omit',redirect:'error',
    headers:{apikey:account.config.key,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({password})});
  if(!result.ok||(await result.json()).id!==proof.uid)throw Error('未确认修改成功，请重新申请链接并使用更强的密码。');
  if(account.session?.user_id===proof.uid)account.clearSession();
  form.reset();form.hidden=true;msg.textContent='密码已更新。请返回登录页，用昵称和新密码登录。';
 }catch(err){msg.textContent=err.message;button.disabled=false;}
 finally{
   if(token)await fetch(origin+'/auth/v1/logout?scope=global',{method:'POST',credentials:'omit',headers:{apikey:account.config.key,Authorization:'Bearer '+token}}).catch(()=>{});
 }
};
