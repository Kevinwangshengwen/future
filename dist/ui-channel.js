// The public release is a same-origin static module, pinned with this build.
// No access to private UI channels or admin privileges is needed to render it.
import activate from './ui-release-r15.js?v=5';

const page=location.pathname.split('/').pop()||'index.html';
const sessionKey='pure-account-session-v1';
const read=key=>{
  try{return JSON.parse(localStorage.getItem(key))}catch{return null}
};
const owner=()=>read(sessionKey)?.user_id || null;
const id=owner();
const opening=window.ppFirstPaint;
const life=new AbortController();
const {signal}=life;
let account=null, mounted=false, verified=false;
const publicView=['past','physics-bank','cs-bank','books','extra-papers'].some(name=>page===name+'.html');
function leave(){
  if(signal.aborted)return;
  life.abort();
  opening?.clear?.();
  try{
    sessionStorage.removeItem('pp.navigation.v8');
    sessionStorage.removeItem('pp.presentation.v8');
    if(id && !owner())localStorage.removeItem('pp.local.art.r8');
  }catch{}
  if(!mounted)return;
  document.documentElement.style.visibility='hidden';
  location.replace(page==='account.html' && !owner()?'index.html':'account.html');
}
const matches=()=>owner()===id && (!id ||
  (account?.session?.user_id===id && account.user?.id===id));
function guard(){
  if(owner()!==id || (verified && !matches()))leave();
}
window.addEventListener('storage',e=>{
  if(e.key===null || e.key===sessionKey)guard();
},{signal});
window.addEventListener('pageshow',guard,{signal});
document.addEventListener('visibilitychange',guard,{signal});

async function profile(){
  if(id){
    // Share the existing page's client and wait for its verified profile before
    // attaching account state. Never grant privileges from local storage.
    ({account}=await import(page==='account.html'?'./account-client.js?v=3':'./account-client.js'));
    for(const name of ['logout','account-switch'])account.addEventListener(name,leave,{signal});
    await account.ready;
  }
  if(signal.aborted || !matches())return null;
  verified=!!account;
  return account;
}
async function start(){
  const pending=profile().catch(()=>null);
  // Public navigation and the PDF reader need no private records. Attach
  // account-specific upgrades only after the normal identity check finishes.
  const client=publicView ? null : await pending;
  if(signal.aborted || owner()!==id || (!publicView && id && !client))return;
  // A slow connection may already have revealed the standard view. Do not
  // replace an interactive page while someone is typing or answering a paper.
  if(opening && !document.documentElement.hasAttribute('data-pp-opening') &&
     document.querySelector('dialog[open],#desk:not([hidden]),input:focus,textarea:focus,[contenteditable]:focus'))return;
  mounted=true;
  await activate({account:client,signal,page,appearanceOwner:id,
    resolveAccount:id && publicView ? ()=>pending : undefined});
}
start().catch(()=>console.warn('Interface unavailable')).finally(()=>opening?.finish());
