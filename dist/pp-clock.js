import {pad,digits,splitTime,total,maxPart,validParts,fresh,restore,active,elapsed,toggle,lap,countdown,finish} from './pp-clock-model.js?v=1';

const paths={
  clock:'M21.25 12a9.25 9.25 0 1 1-18.5 0 9.25 9.25 0 1 1 18.5 0ZM12 6.7V12l3.65 2.1',
  close:'M6 6l12 12M18 6 6 18',expand:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  shrink:'M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5',
  bell:'M5 10a7 7 0 0 1 14 0c0 5 2 5 2 7H3c0-2 2-2 2-7m5.2 10a2.4 2.4 0 0 0 3.6 0',
  mute:'M8.8 4A7 7 0 0 1 19 10v3M5.9 6.9A7 7 0 0 0 5 10c0 5-2 5-2 7h13.8M10 20a2.4 2.4 0 0 0 4 0M3 3l18 18',
  plus:'M5 12h14M12 5v14',flag:'M5 21V4q3.5-2 7 0t7 0v10q-3.5 2-7 0t-7 0',
  play:'M7 4.8v14.4a1 1 0 0 0 1.5.9l12-7.2a1 1 0 0 0 0-1.8l-12-7.2a1 1 0 0 0-1.5.9Z',
  pause:'M8 5v14m8-14v14',star:'m12 2.7 2.9 6 6.6 1-4.8 4.6 1.2 6.6-5.9-3.1-5.9 3.1 1.2-6.6-4.8-4.6 6.6-1z'
};
const svg=key=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[key]}"/></svg>`;
const control=(act,key,label)=>`<button type="button" class="icon" data-act="${act}" aria-label="${label}" title="${label}">${svg(key)}</button>`;
const preset=[4200,1200];
const phases=['作答','检查'];
const names={watch:'秒表',timer:'倒计时',clock:'时钟'};
const partName=(parts,i)=>parts.length===1?'倒计时':
  parts.join()===preset.join()?phases[i]:'第 '+(i+1)+' 段';
const shortPart=s=>s%60?digits(s):s/60+' 分';
const text=(el,str)=>{if(el.textContent!==str)el.textContent=str};

export function installPracticeClock(directory,signal,account){
  const bar=directory?.querySelector('.nb-dir-tools');
  if(!bar||bar.querySelector('#pp-clock-open'))return;
  const entry=document.createElement('button');
  entry.className='pp-round';
  entry.id='pp-clock-open';
  entry.type='button';
  entry.title='时钟';
  entry.setAttribute('aria-label','时钟');
  entry.setAttribute('aria-haspopup','dialog');
  entry.innerHTML=svg('clock');
  bar.insertBefore(entry,bar.querySelector('#pp-find,.pp-tone-trigger,.nb-dir-account'));
  const css=document.createElement('style');
  css.textContent=`
    #pp-clock-open{position:relative;flex:none}
    #pp-clock-open svg{fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round}
    #pp-clock-open[data-running]::after{content:'';position:absolute;right:16%;top:19%;width:6px;height:6px;background:#2476de;border-radius:50%;box-shadow:0 0 0 1.5px var(--ui-surface)}
    html:has(pp-practice-clock[data-open]){overflow:hidden}
    @media(max-width:410px){
      html.pp-beta.nb-directory #course-landing #nb-subjects .nb-dir-tools{gap:0}
      html.pp-beta.nb-directory #course-landing #nb-subjects .nb-dir-tools :is(.pp-round,.nb-dir-account){width:clamp(35px,10vw,41px);min-width:0;flex:none}
      html.pp-beta.nb-directory #course-landing #nb-subjects .nb-dir-tools .nb-index::before{display:none}
    }
    @media(max-width:355px){
      html.pp-beta.nb-directory #course-landing #nb-subjects .nb-dir-tools .nb-index{font-size:0;gap:0;justify-content:start}
      html.pp-beta.nb-directory #course-landing #nb-subjects .nb-dir-tools .nb-index::before{display:block;width:27px;height:27px}
    }
  `;
  document.head.append(css);
  const key='pp.clock.v1:'+(account||'guest');
  const state=restore(window.ppUI.read(key));
  let ui;
  const mount=()=>ui??=makeClock({directory,entry,key,state,signal});
  entry.onclick=()=>mount().open();
  if(active(state.timer)||active(state.watch))mount();
  signal.addEventListener('abort',()=>{entry.remove();css.remove()},{once:true});
}

const style=`
:host{--ink:var(--ui-ink,#192433);--muted:var(--ui-muted,#647080);--edge:var(--ui-line,#dee4eb);
  --surface:var(--ui-surface,#fff);--soft:var(--ui-soft,#eef1f6);--accent:var(--ui-link,#48566b);
  --blue:#1563c8;--red:#bd3833;--green:#0b7958;--face:linear-gradient(145deg,#fff,#f1f4f8 80%,#f8f9fb);
  --rim:inset 0 0 0 1px #71859e21,inset 0 2px 2px #fff,0 6px 18px -8px #29436329;
  --num:-apple-system,BlinkMacSystemFont,"Helvetica Neue",Arial,sans-serif;
  font:400 15px/1.45 var(--sans,system-ui);font-variant-numeric:tabular-nums;color:var(--ink);-webkit-tap-highlight-color:transparent}
:host([data-night]){--blue:#87bcff;--red:#ff928b;--green:#6cd4b3;--rim:inset 0 0 0 1px #ffffff14,inset 0 2px 2px #ffffff09,0 4px 12px #0002;--face:linear-gradient(150deg,#373e48,#282d36)}
*{box-sizing:border-box}
[hidden]{display:none!important}
button{background:none;appearance:none;border:0;padding:0;margin:0;color:inherit;font:inherit;cursor:pointer;touch-action:manipulation;white-space:nowrap;border-radius:99px;transition:transform .18s,background-color .18s,color .18s}
button:not(:disabled):active{transform:scale(.956)}
button:disabled{opacity:.42;cursor:default}
:focus-visible{outline:2px solid var(--blue);outline-offset:1px}
svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;display:block;pointer-events:none}
dialog{padding:0;margin:auto;border:0;background:var(--surface);color:inherit;outline:none;
  width:min(454px,calc(100vw - 24px));max-width:none;max-height:calc(100dvh - 26px);
  border-radius:30px;box-shadow:0 1px 0 #fff5 inset,0 0 0 .7px #90a3b72b,0 22px 80px -18px #233c5950;
  overscroll-behavior:contain;scrollbar-width:thin;user-select:none;-webkit-user-select:none}
dialog::backdrop{background:#17263940;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
dialog[open]{animation:enter .24s cubic-bezier(.18,.82,.22,1)}
@keyframes enter{from{opacity:.15;transform:translateY(9px) scale(.975)}}
.shell{min-height:100%;padding:15px 17px 23px;display:flex;flex-direction:column;align-items:center}
header{width:100%;display:flex;align-items:center;justify-content:space-between;gap:6px}
.icon{display:grid;place-items:center;width:42px;height:42px;flex:none;color:var(--muted)}
nav{--pos:1;background:var(--soft);padding:3px;display:grid;grid-template-columns:repeat(3,1fr);border-radius:28px;position:relative;isolation:isolate;flex:1;max-width:260px}
nav::before{content:'';background:var(--surface);box-shadow:0 1px 5px #17294016,0 0 0 .5px #1729400a;position:absolute;inset:3px auto 3px 3px;width:calc((100% - 6px)/3);transform:translateX(calc(100% * var(--pos)));border-radius:inherit;transition:transform .22s cubic-bezier(.2,.8,.2,1);z-index:-1}
nav button{height:33px;font-size:14px;font-weight:500;color:var(--muted);position:relative}
nav button[aria-pressed=true]{font-weight:600;color:var(--ink)}
nav button[data-running]:not([aria-pressed=true])::after{content:'';display:inline-block;position:absolute;top:6px;width:5px;height:5px;background:var(--blue);border-radius:50%}
main{width:100%;max-width:390px;align-self:center;display:flex;flex-direction:column}
.face{display:flex;align-items:center;justify-content:center;flex-direction:column;text-align:center;gap:12px;padding:39px 0 36px;width:100%;container-type:inline-size}
.caption{color:var(--muted);font-size:14px;letter-spacing:.045em;min-height:21px}
.pc-time{font:300 min(80px,19.8cqw)/1.14 var(--num);font-variant-numeric:tabular-nums;letter-spacing:-.037em;white-space:nowrap;
  display:flex;justify-content:center;align-items:baseline;min-width:80%;border-radius:18px}
.pc-time:not(button){user-select:text;-webkit-user-select:text}
.pc-time small{font-size:.56em;color:var(--accent);letter-spacing:-.04em;margin-left:.05em}
.pc-time.precise{font-size:min(67px,16.4cqw)}
.pc-time.long{font-size:min(60px,15cqw)}
.sub{font-size:14px;color:var(--muted);line-height:22px;min-height:22px}
.buttons{display:flex;align-items:center;justify-content:space-between;width:min(83%,307px);margin:0 auto}
.round{position:relative;isolation:isolate;width:84px;aspect-ratio:1;display:grid;place-items:center;border-radius:50%;font-size:16px;font-weight:550;color:var(--ink);background:var(--face);box-shadow:var(--rim)}
.round::after{content:'';position:absolute;inset:4px;border-radius:inherit;border:1px solid color-mix(in srgb,currentColor 11%,transparent)}
.round.primary{color:var(--blue);background:linear-gradient(150deg,color-mix(in srgb,var(--blue) 6%,var(--surface)),color-mix(in srgb,var(--blue) 16%,var(--surface)))}
.round.stop{color:var(--red);background:color-mix(in srgb,var(--red) 10%,var(--surface))}
.round.warn{color:var(--red)}
.rows{margin:25px 8px 0;max-height:191px;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
.row{display:grid;align-items:center;grid-template-columns:1fr 1.45fr 1.45fr;min-height:42px;padding:0 5px;border-top:1px solid var(--edge);font-size:14px}
.row span:not(:first-child){text-align:right;font-family:var(--num);font-size:15px;letter-spacing:-.02em}
.row.top{position:sticky;top:0;z-index:1;background:var(--surface);color:var(--muted);font-size:12px;min-height:33px;border:0}
.row.top span{font:inherit}
.row.best span:nth-child(2){color:var(--green)}
.row.slow span:nth-child(2){color:var(--red)}
.bottom{display:flex;align-items:center;justify-content:space-between;gap:6px;margin:20px 5px 0;font-size:13px;color:var(--muted);min-height:33px}
.bottom button{color:var(--accent);min-height:40px;display:flex;align-items:center;gap:6px;padding-inline:5px}
.bottom svg{width:17px;height:17px}
.bottom [aria-pressed=true] .star svg{fill:currentColor}
.config{padding:25px 4px 0}
.wheels{--step:48px;position:relative;display:flex;justify-content:center;gap:2%;border-radius:18px;isolation:isolate}
.wheels::before{content:'';position:absolute;inset:var(--step) 0;background:var(--soft);border-radius:14px;z-index:-1}
.unit{width:30%;display:flex;align-items:center;justify-content:center;gap:6px}
.unit span{font-size:13px;color:var(--muted)}
.reel{height:calc(3 * var(--step));overflow:auto;scrollbar-width:none;scroll-snap-type:y mandatory;overscroll-behavior:contain;width:68%;outline-offset:-2px;touch-action:pan-y;mask-image:linear-gradient(transparent,#000 34%,#000 66%,transparent);-webkit-mask-image:linear-gradient(transparent,#000 34%,#000 66%,transparent)}
.reel::-webkit-scrollbar{display:none}
.reel::before,.reel::after{content:'';display:block;height:var(--step)}
.reel div{height:var(--step);font:350 30px/var(--step) var(--num);font-variant-numeric:tabular-nums;text-align:center;scroll-snap-align:center;cursor:pointer;letter-spacing:-.03em}
.presets,.steps,.saved{display:flex;align-items:center;gap:5px;overflow:auto;scrollbar-width:none;min-height:42px}
.presets{margin:13px 0 21px;justify-content:space-between}
.presets button,.steps button,.saved button{padding:0 12px;font-size:13px;min-height:36px;background:var(--soft);color:var(--accent);flex:none}
.presets button[aria-pressed=true],.steps button[aria-pressed=true],.saved button[aria-pressed=true]{background:var(--accent);color:var(--surface)}
.steps{margin-bottom:9px}
.steps .drop{padding:0 8px;margin-left:auto;background:none;color:var(--red)}
.saved{margin-top:-16px;margin-bottom:15px}
.saved button{background:none;border:1px solid var(--edge)}
.saved span{flex:none;font-size:12px;color:var(--muted)}
.track{width:74%;max-width:530px;height:4px;border-radius:10px;background:var(--soft);overflow:hidden;margin-top:10px}
.track i{display:block;border-radius:inherit;height:100%;width:100%;background:var(--accent);transform-origin:left}
.cities{margin:0 10px 5px}
.city{width:100%;display:flex;gap:10px;align-items:center;padding:15px 7px;border-radius:0;border-top:1px solid var(--edge);font-size:16px}
.city span:nth-child(2){color:var(--muted);font-size:13px}
.city b{font:400 22px var(--num);margin-left:auto;font-variant-numeric:tabular-nums}
.city[aria-pressed=true]{color:var(--blue)}
.toast{position:fixed;max-width:94vw;bottom:max(22px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:50;font-size:14px;padding:11px 22px;border-radius:24px;background:var(--ink);color:var(--surface);box-shadow:var(--rim);pointer-events:none}
.mini{position:fixed;background:var(--surface);border:1px solid var(--edge);border-radius:50px;box-shadow:0 5px 26px #17294021;display:flex;align-items:center;z-index:45;padding:2px 5px;touch-action:none}
.mini button{width:38px;height:40px}
.mini .read{width:auto;padding:0 10px 0 14px;touch-action:none;font:550 17px var(--num);font-variant-numeric:tabular-nums;cursor:grab}
.mini [data-act=toggle]{color:var(--blue)}
.mini [data-act=toggle] svg{stroke-width:3.4}
.mini [data-act=hide] svg{width:16px}
@media(hover:hover){.icon:hover,.city:hover{background:var(--soft)}.round:not(:disabled):hover{filter:brightness(.97)}}
@media(max-width:410px){
  .shell{padding:13px 10px 18px}
  header{gap:3px}
  nav button{font-size:13px}
  .face{padding:34px 0}
  .round{width:76px}
  .presets button{padding:0 8px;font-size:12px}
  .row span:not(:first-child){font-size:13px}
  .row.top span{font-size:12px}
}
@media(max-width:355px){.presets button{padding:0 6px}.presets{gap:2px}.icon{width:37px}.config{padding-inline:0}.row{padding:0}.row span:not(:first-child){font-size:12px}}
dialog.focus{width:100vw;height:100dvh;max-height:none;border-radius:0}
.focus .shell{padding:max(10px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(15px,env(safe-area-inset-bottom));justify-content:center}
.focus main{max-width:none;flex:1;justify-content:center}
.focus .face{padding:0;gap:clamp(10px,3vh,40px);margin:auto}
.focus .pc-time{font-size:min(19.8cqw,37dvh)}
.focus .pc-time.precise,.focus .pc-time.long{font-size:min(15cqw,35dvh)}
.focus .sub,.focus .caption{font-size:clamp(15px,2vw,28px);line-height:1.5}
.focus .rows,.focus .cities,.focus .bottom{display:none}
.focus .buttons,.focus header{transition:opacity .23s}
.focus.quiet .buttons,.focus.quiet header{opacity:0;pointer-events:none}
.focus .config{margin:auto;width:min(390px,100%)}
.focus:has(.config) .bottom{display:flex;max-width:390px;width:100%;align-self:center}
@media(max-height:480px){
  .face{padding:14px 0;gap:6px}.round{width:62px;font-size:14px}
  .shell{padding-block:6px 10px}.config{padding-top:4px}.bottom{margin-top:6px}
  .presets{margin:5px 0}.wheels{--step:38px}.steps{margin:0}
  .focus .face{gap:5px}.focus .pc-time{font-size:min(18cqw,31dvh)}
}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
`;

function makeClock({directory,entry,key,state,signal}){
  const host=document.createElement('pp-practice-clock');
  const root=host.attachShadow({mode:'open'});
  const $=selector=>root.querySelector(selector);
  const $$=selector=>[...root.querySelectorAll(selector)];
  const modes=['clock','watch','timer'];
  root.innerHTML=`<style>${style}</style>
    <dialog aria-label="时钟">
      <div class="shell">
        <header>${control('expand','expand','全屏专注')}
          <nav aria-label="计时模式">${modes.map(m=>`<button data-mode="${m}">${names[m]}</button>`).join('')}</nav>
          ${control('close','close','收起时钟')}
        </header>
        <main></main>
      </div>
    </dialog>
    <div class="mini" role="group" aria-label="悬浮计时器" hidden>
      <button class="read" data-act="open" title="打开时钟，拖动可移动"></button>
      ${control('lap','flag','分段')}${control('toggle','pause','暂停')}${control('hide','close','隐藏悬浮计时器')}
    </div>
    <div class="toast" role="status" hidden></div>`;
  directory.append(host);
  const dialog=$('dialog'),main=$('main'),mini=$('.mini'),toast=$('.toast');
  const watch=state.watch,timer=state.timer;
  const bookmarkKey=key+':plans';
  const saved=window.ppUI.read(bookmarkKey,[]);
  const plans=Array.isArray(saved)?saved.filter(validParts).slice(0,8):[];
  const cities=[['本地',undefined],['北京','Asia/Shanghai'],['伦敦','Europe/London'],['纽约','America/New_York']];
  let city=0,formatters,selected=0,precise=false,miniMode='',suppress=false;
  let nextTick,quietTimeout,toastTimeout,confirmTimeout,audio,wake,wakePending=false;
  let previousPart=countdown(timer,Date.now()).index,frameKey='',pausedPage=false;
  // A temporary all-zero wheel selection must not invalidate a saved stopwatch.
  const save=()=>window.ppUI.write(key,validParts(timer.parts)?state:{...state,timer:fresh().timer});
  const night=()=>host.toggleAttribute('data-night',document.documentElement.dataset.ppTheme==='dark');
  const focus=()=>dialog.classList.contains('focus');
  const visible=()=>!document.hidden&&!pausedPage&&!signal.aborted&&!directory.hidden;
  const editing=()=>!active(timer)&&timer.elapsed===0&&!timer.done;
  const current=()=>state.mode==='watch'?watch:timer;
  const isLive=m=>m!=='clock'&&active(state[m]);
  const notify=(message,duration=2000)=>{
    clearTimeout(toastTimeout);
    (dialog.open?dialog:root).append(toast);
    toast.hidden=false;
    text(toast,message);
    toastTimeout=setTimeout(()=>toast.hidden=true,duration);
  };
  const setIcon=(el,icon,label)=>{
    el.innerHTML=svg(icon);el.title=label;el.setAttribute('aria-label',label);
  };
  function indicators(){
    entry.toggleAttribute('data-running',active(watch)||active(timer));
    for(const btn of $$('nav button')){
      btn.setAttribute('aria-pressed',String(btn.dataset.mode===state.mode));
      btn.toggleAttribute('data-running',isLive(btn.dataset.mode));
    }
    $('nav').style.setProperty('--pos',modes.indexOf(state.mode));
  }

  // The context stays suspended between short local notification sounds.
  function prime(){
    if(!state.sound)return;
    try{
      audio??=new (window.AudioContext||window.webkitAudioContext)();
      audio.resume().then(()=>audio?.suspend()).catch(()=>{});
    }catch{}
  }
  async function chime(){
    if(!state.sound||!audio||!visible())return;
    try{
      await audio.resume();
      const bell=audio.createOscillator(),gain=audio.createGain(),at=audio.currentTime;
      bell.frequency.value=880;
      gain.gain.setValueAtTime(.0001,at);
      gain.gain.exponentialRampToValueAtTime(.16,at+.024);
      gain.gain.exponentialRampToValueAtTime(.0001,at+1.1);
      bell.connect(gain);gain.connect(audio.destination);
      bell.onended=()=>audio.suspend().catch(()=>{});
      bell.start(at);bell.stop(at+1.12);
    }catch{}
  }
  const needWake=()=>visible()&&dialog.open&&focus()&&(state.mode==='clock'||isLive(state.mode));
  async function screen(){
    if(!needWake()){
      const old=wake;wake=null;
      if(old)old.release().catch(()=>{});
    }else if(!wake&&!wakePending&&navigator.wakeLock){
      wakePending=true;
      try{
        const handle=await navigator.wakeLock.request('screen');
        if(!needWake()){await handle.release();return}
        wake=handle;
        handle.addEventListener('release',()=>{if(wake===handle)wake=null},{once:true});
      }catch{}finally{wakePending=false}
    }
  }
  function reveal(){
    clearTimeout(quietTimeout);
    dialog.classList.remove('quiet');
    if(visible()&&dialog.open&&focus()&&(state.mode==='clock'||isLive(state.mode)))
      quietTimeout=setTimeout(()=>dialog.classList.add('quiet'),3600);
  }
  function expand(enabled){
    dialog.classList.toggle('focus',enabled);
    setIcon($('[data-act=expand]'),enabled?'shrink':'expand',enabled?'退出全屏':'全屏专注');
    reveal();screen();
  }

  function face(interactive=false){
    return `<div class="face"><div class="caption"></div>
      ${interactive?'<button class="pc-time" data-act="precision" title="切换秒表精度" aria-label="切换秒表精度">':'<div class="pc-time" role="timer">'}<span></span><small></small>${interactive?'</button>':'</div>'}
      <div class="sub"></div>${state.mode==='timer'?'<div class="track"><i></i></div>':''}</div>`;
  }
  const actions=(left,label,right,stop=false,disabled=false)=>`<div class="buttons">
    <button class="round" data-act="${left}" ${disabled?'disabled':''}>${label}</button>
    <button class="round ${stop?'stop':'primary'}" data-act="toggle">${right}</button></div>`;
  function watchView(){
    const running=active(watch),laps=watch.laps;
    let rows='';
    if(laps.length){
      const times=laps.map((ms,i)=>ms-(laps[i-1]||0));
      const hi=times.reduce((a,b)=>Math.max(a,b)),lo=times.reduce((a,b)=>Math.min(a,b));
      rows=`<div class="rows" tabindex="0" aria-label="分段记录">
        <div class="row top"><span>分段</span><span>本段用时</span><span>累计用时</span></div>`+
        times.map((ms,i)=>`<div class="row ${hi===lo?'':ms===hi?'slow':ms===lo?'best':''}"><span>${pad(i+1)}</span><span>${splitTime(ms)}</span><span>${splitTime(laps[i])}</span></div>`).reverse().join('')+'</div>';
    }
    return face(true)+(running?actions('lap','分段','暂停',true):
      watch.elapsed||laps.length?actions('reset','归零','继续'):actions('lap','分段','开始',false,true))+rows;
  }
  function clockView(){
    formatters??=cities.map(([,timeZone])=>({
      time:new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',timeZone}),
      date:new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',weekday:'long',timeZone})
    }));
    return face()+`<div class="cities">${cities.map(([name],i)=>
      `<button class="city" data-city="${i}" aria-pressed="${i===city}"><span>${name}</span><span></span><b></b></button>`
    ).join('')}</div>`;
  }
  const bell=()=>`<button data-act="sound" aria-pressed="${state.sound}">${svg(state.sound?'bell':'mute')}${state.sound?'提示音开':'静音'}</button>`;
  function timerView(){
    if(editing())return timerEditor();
    const running=active(timer),multi=timer.parts.length>1;
    return face()+(timer.done?actions('reset','完成','再来一次'):
      actions('reset','取消',running?'暂停':'继续',running))+
      `<div class="bottom">${bell()}${timer.done?'<span>本次计时完成</span>':
        multi?'<button data-act="skip">下一段</button>':'<button data-act="addMinute">＋ 1 分钟</button>'}</div>`;
  }

  const presets=[[300],[900],[1800],[3600],[5400],preset];
  const same=parts=>timer.parts.join()===parts.join();
  function timerEditor(){
    const parts=timer.parts;
    selected=Math.min(selected,parts.length-1);
    const pick=parts.length>1?`<div class="steps">${parts.map((s,i)=>`<button data-part="${i}" aria-pressed="${i===selected}">${partName(parts,i)} · ${shortPart(s)}</button>`).join('')}
      <button class="drop" data-act="drop" aria-label="删除当前段">移除</button></div>`:'';
    const wheels=['时','分','秒'].map((u,i)=>`<div class="unit"><div class="reel" role="spinbutton" tabindex="0" aria-label="${u}" aria-valuemin="0" aria-valuemax="${i?59:99}">
      ${Array.from({length:i?60:100},(_,j)=>`<div data-value="${j}">${pad(j)}</div>`).join('')}</div><span>${u}</span></div>`).join('');
    const options=(list,kind)=>list.map((a,i)=>`<button data-${kind}="${i}" aria-pressed="${same(a)}">${kind==='preset'&&i===5?'70 + 20':a.length===1?shortPart(a[0]):a.map(s=>s%60?digits(s):s/60).join(' + ')}</button>`).join('');
    return `<div class="config">${pick}<div class="wheels">${wheels}</div>
      <div class="presets" aria-label="常用时长（分钟）">${options(presets,'preset')}</div>
      ${plans.length?`<div class="saved"><span>已存</span>${options(plans,'plan')}</div>`:''}
      ${actions('add','加一段','开始',false,parts.length>=12)}
      <div class="bottom">${bell()}<button data-act="save"><span class="star">${svg('star')}</span><span></span></button></div></div>`;
  }
  function updateEditor(){
    const parts=timer.parts,s=parts[selected];
    $$('[data-part]').forEach((b,i)=>text(b,partName(parts,i)+' · '+shortPart(parts[i])));
    $$('[data-preset]').forEach((b,i)=>b.setAttribute('aria-pressed',String(same(presets[i]))));
    $$('[data-plan]').forEach((b,i)=>b.setAttribute('aria-pressed',String(same(plans[i]))));
    const stored=plans.some(same),star=$('[data-act=save]');
    star.setAttribute('aria-pressed',String(stored));
    text(star.lastElementChild,stored?'已保存':'保存方案');
    $('[data-act=toggle]').disabled=!validParts(parts);
    $('[data-act=add]').disabled=parts.length>=12||!s;
    star.disabled=!validParts(parts);
    for(const b of $$('[data-part]'))b.disabled=!s&&+b.dataset.part!==selected;
  }
  function setupReels(){
    const initial=timer.parts[selected],reels=$$('.reel');
    const read=()=>{
      if(!reels[0].isConnected||!reels[0].clientHeight||!editing())return;
      const seconds=reels.reduce((sum,reel)=>{
        const val=Math.min(+reel.getAttribute('aria-valuemax'),Math.max(0,Math.round(reel.scrollTop/reel.firstElementChild.offsetHeight)));
        reel.setAttribute('aria-valuenow',val);
        return sum*60+val;
      },0);
      if(timer.parts[selected]===seconds)return;
      timer.parts[selected]=seconds;
      updateEditor();
    };
    for(const [i,reel] of reels.entries()){
      const factor=[3600,60,1][i],value=Math.floor(initial/factor)%(i?60:100);
      const place=n=>{reel.scrollTop=n*reel.firstElementChild.offsetHeight};
      place(value);
      reel.setAttribute('aria-valuenow',value);
      reel.onscroll=read;
      reel.onscrollend=()=>{if(validParts(timer.parts))save()};
      reel.onclick=e=>{if(e.target.dataset.value!==undefined){place(+e.target.dataset.value);read()}};
      reel.onkeydown=e=>{
        const at=+reel.getAttribute('aria-valuenow');
        if(['ArrowUp','ArrowDown','Home','End'].includes(e.key)){
          e.preventDefault();
          place(e.key==='Home'?0:e.key==='End'?99:at+(e.key==='ArrowUp'?1:-1));read();
        }
      };
    }
    const chosen=$('[data-part][aria-pressed=true]');
    if(chosen)chosen.parentNode.scrollLeft=chosen.offsetLeft-chosen.parentNode.offsetLeft-8;
    updateEditor();
  }

  function render(){
    if(!dialog.open)return;
    const old=main.contains(root.activeElement)?root.activeElement.dataset.act:null;
    clearTimeout(confirmTimeout);
    main.innerHTML=state.mode==='watch'?watchView():state.mode==='timer'?timerView():clockView();
    frameKey='';
    if($('.reel'))setupReels();
    $('[data-act=precision]')?.setAttribute('aria-pressed',String(precise));
    if(old)main.querySelector('[data-act="'+old+'"]')?.focus({preventScroll:true});
    reveal();screen();
  }

  function paint(now,cd){
    const display=$('.pc-time');
    if(!display)return;
    let time='',fraction='',caption='',sub='';
    if(state.mode==='watch'){
      const ms=elapsed(watch,now),showFraction=precise;
      time=digits(Math.floor(ms/1000),!showFraction);
      if(showFraction)fraction='.'+pad(Math.floor(ms/10)%100);
      caption=active(watch)?'总用时':ms?'已暂停':'';
      if(watch.laps.length){
        const part=ms-watch.laps.at(-1);
        sub='第 '+(watch.laps.length+1)+' 段　'+(showFraction?splitTime(part):digits(Math.floor(part/1000)));
      }else sub=ms?'第 1 段':'';
      if(ms&&!active(watch)&&!showFraction)sub='精确用时　'+splitTime(ms);
    }else if(state.mode==='timer'){
      time=digits(Math.ceil(cd.left/1000));
      caption=timer.done?'时间到':partName(timer.parts,cd.index)+(active(timer)?'':' · 已暂停');
      if(timer.done){
        sub='总时长 '+digits(total(timer.parts)/1000);
      }else if(timer.parts.length>1){
        sub='共 '+timer.parts.length+' 段　剩余 '+digits(Math.ceil(cd.remaining/1000));
      }else if(active(timer)){
        const end=new Date(now+cd.remaining);
        sub=pad(end.getHours())+':'+pad(end.getMinutes())+':'+pad(end.getSeconds())+' 结束';
      }else sub='总时长 '+digits(total(timer.parts)/1000);
      $('.track i').style.transform='scaleX('+cd.fraction+')';
      const skip=$('[data-act=skip]');
      if(skip){
        skip.hidden=cd.index===timer.parts.length-1;
        text(skip,same(preset)?'提前检查':'下一段');
      }
      const extra=$('[data-act=addMinute]');
      if(extra)extra.disabled=timer.parts[0]+60>maxPart;
    }else{
      time=formatters[city].time.format(now);
      caption=cities[city][0]+'时间';
      sub=formatters[city].date.format(now);
      if(frameKey!==Math.floor(now/60000)){
        frameKey=Math.floor(now/60000);
        $$('.city').forEach((el,i)=>{
          text(el.lastElementChild,formatters[i].time.format(now).slice(0,5));
          text(el.children[1],formatters[i].date.format(now).split('日')[0]+'日');
        });
      }
    }
    text(display.firstElementChild,time);text(display.lastElementChild,fraction);
    display.classList.toggle('precise',!!fraction&&time.length>=8);
    display.classList.toggle('long',time.length>8);
    text($('.caption'),caption);text($('.sub'),sub);
  }

  function showMini(){
    miniMode=isLive(state.mode)?state.mode:active(timer)?'timer':active(watch)?'watch':'';
    mini.hidden=!miniMode;
    if(!miniMode)return;
    mini.querySelector('[data-act=lap]').hidden=miniMode!=='watch';
    mini.querySelector('.read').setAttribute('aria-label',names[miniMode]+'，打开时钟');
    syncMini();
  }
  function syncMini(){
    if(mini.hidden)return;
    const on=isLive(miniMode);
    setIcon(mini.querySelector('[data-act=toggle]'),on?'pause':'play',on?'暂停':'继续');
    mini.querySelector('[data-act=lap]').disabled=!on;
  }
  function position(x,y){
    if(mini.hidden)return;
    const clamp=(a,b)=>Math.max(7,Math.min(a,b-7));
    mini.style.left=clamp(x,innerWidth-mini.offsetWidth)+'px';
    mini.style.top=clamp(y,innerHeight-mini.offsetHeight)+'px';
  }
  const placeMini=()=>position(parseFloat(mini.style.left)||innerWidth-218,parseFloat(mini.style.top)||innerHeight-98);
  const readout=mini.querySelector('.read');
  let drag;
  readout.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    drag={x:e.clientX,y:e.clientY,left:mini.offsetLeft,top:mini.offsetTop};
    suppress=false;
    readout.setPointerCapture(e.pointerId);
  };
  readout.onpointermove=e=>{
    if(!drag)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(suppress||Math.hypot(dx,dy)>5){suppress=true;position(drag.left+dx,drag.top+dy)}
  };
  readout.onlostpointercapture=readout.onpointercancel=readout.onpointerup=()=>drag=null;
  window.addEventListener('resize',placeMini,{signal});

  // Only schedule a visible tick. A folded countdown needs a single alarm
  // at its next boundary. A folded stopwatch with no readout needs no work.
  function tick(){
    clearTimeout(nextTick);
    if(!visible())return;
    const now=Date.now(),cd=countdown(timer,now);
    if(active(timer)&&(cd.remaining===0||cd.index!==previousPart)){
      previousPart=cd.index;
      if(!cd.remaining){
        finish(timer);save();indicators();
        if(state.mode==='timer')render();
        if(!mini.hidden&&miniMode==='timer')showMini();
      }
      chime();
      notify(cd.remaining?'进入'+partName(timer.parts,cd.index):'倒计时结束',3500);
    }
    let wait=active(timer)?cd.left:Infinity;
    const mode=dialog.open?state.mode:mini.hidden?null:miniMode;
    if(dialog.open)paint(now,cd);
    if(!mini.hidden){
      const value=miniMode==='timer'?digits(Math.ceil(cd.left/1000)):digits(Math.floor(elapsed(watch,now)/1000));
      if(readout.textContent!==value){
        const resized=readout.textContent.length!==value.length;
        text(readout,value);
        if(resized)placeMini();
      }
    }
    if(mode==='clock')wait=Math.min(wait,1000-now%1000);
    if(mode==='watch'&&active(watch)){
      const step=dialog.open&&precise?40:1000;
      wait=Math.min(wait,step-elapsed(watch,now)%step);
    }
    if(mode==='timer'&&active(timer))wait=Math.min(wait,cd.left%1000||1000);
    if(Number.isFinite(wait))nextTick=setTimeout(tick,Math.max(1,wait)+2);
  }
  function open(){
    if(dialog.open||!visible())return;
    night();mini.hidden=true;toast.hidden=true;
    if(state.sound&&active(timer)&&!audio)prime();
    indicators();host.setAttribute('data-open','');
    dialog.showModal();
    render();tick();
    $('nav [aria-pressed=true]').focus({preventScroll:true});
  }
  function close(){
    if(!dialog.open)return;
    if(editing()&&state.mode==='timer')save();
    dialog.close();
    host.removeAttribute('data-open');
    expand(false);toast.hidden=true;
    main.replaceChildren();
    showMini();tick();placeMini();
    entry.focus({preventScroll:true});
  }
  dialog.oncancel=e=>{e.preventDefault();if(focus())expand(false);else close()};
  dialog.onclick=e=>{if(e.target===dialog)close()};
  dialog.addEventListener('keydown',e=>{
    reveal();
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();e.stopPropagation()}
  });
  dialog.addEventListener('click',e=>{
    if(dialog.classList.contains('quiet')){e.stopImmediatePropagation();reveal();return}
    if(focus())reveal();
  },true);
  function bookmark(){
    const i=plans.findIndex(same);
    if(i>=0)plans.splice(i,1);
    else if(plans.length===8){notify('最多保存 8 个方案，请先取消一个收藏');return}
    else plans.unshift([...timer.parts]);
    window.ppUI.write(bookmarkKey,plans);
    notify(i>=0?'已取消保存':'方案已保存');
    render();
  }
  function resetRun(button,run){
    if(!run.done&&!button.classList.contains('warn')){
      const previous=button.textContent;
      text(button,'确认');button.classList.add('warn');
      confirmTimeout=setTimeout(()=>{text(button,previous);button.classList.remove('warn')},3000);
      return false;
    }
    if(run===watch){Object.assign(watch,fresh().watch);precise=false}
    else{timer.elapsed=0;timer.since=null;timer.done=false;delete timer.reviewAt;selected=0;previousPart=0}
    return true;
  }
  root.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b||b.disabled)return;
    const {act,mode,preset:quick,plan,part,city:zone}=b.dataset;
    const small=mini.contains(b),run=small?state[miniMode]:current();
    const now=Date.now();
    if(active(timer)&&countdown(timer,now).remaining===0){tick();return}
    if(state.sound&&active(timer)&&!audio&&act!=='sound')prime();
    if(mode)state.mode=mode;
    else if(zone!==undefined)city=+zone;
    else if(quick!==undefined||plan!==undefined){
      timer.parts=[...(quick!==undefined?presets[+quick]:plans[+plan])];selected=0;
    }else if(part!==undefined)selected=+part;
    else switch(act){
      case 'open':
        if(suppress&&e.detail!==0)return;
        state.mode=miniMode;save();open();return;
      case 'hide':mini.hidden=true;tick();return;
      case 'expand':expand(!focus());return;
      case 'close':close();return;
      case 'sound':
        state.sound=!state.sound;
        if(state.sound)prime();
        b.setAttribute('aria-pressed',String(state.sound));
        b.innerHTML=svg(state.sound?'bell':'mute')+(state.sound?'提示音开':'静音');
        save();return;
      case 'save':bookmark();return;
      case 'add':timer.parts.push(300);selected=timer.parts.length-1;break;
      case 'drop':timer.parts.splice(selected,1);selected=Math.max(0,selected-1);break;
      case 'toggle':
        if(run===timer){
          if(!validParts(timer.parts))return;
          if(!active(timer))prime();
        }
        toggle(run,now);
        if(run===timer)previousPart=countdown(timer,now).index;
        break;
      case 'lap':
        lap(watch,now);
        if(small||focus())notify('第 '+watch.laps.length+' 段　'+splitTime(watch.laps.at(-1)-(watch.laps.at(-2)||0)),1400);
        break;
      case 'reset':if(!resetRun(b,run))return;break;
      case 'skip':{
        const cd=countdown(timer,now);
        if(cd.index>=timer.parts.length-1)return;
        timer.elapsed=elapsed(timer,now);
        if(same(preset))timer.reviewAt=timer.elapsed;
        else timer.elapsed+=cd.left;
        if(active(timer))timer.since=now;
        previousPart=cd.index+1;break;
      }
      case 'addMinute':if(timer.parts[0]+60<=maxPart)timer.parts[0]+=60;break;
      case 'precision':
        precise=!precise;
        b.setAttribute('aria-pressed',String(precise));tick();return;
      default:return;
    }
    save();indicators();
    if(small)syncMini();else render();
    tick();
  });

  const resume=()=>{
    if(directory.hidden){close();mini.hidden=true}
    if(!visible()){clearTimeout(quietTimeout);toast.hidden=true}
    else{night();reveal();placeMini()}
    screen();tick();
  };
  const observer=new MutationObserver(resume);
  observer.observe(directory,{attributes:true,attributeFilter:['hidden']});
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-pp-theme']});
  document.addEventListener('visibilitychange',resume,{signal});
  window.addEventListener('pagehide',()=>{pausedPage=true;resume()},{signal});
  window.addEventListener('pageshow',()=>{pausedPage=false;resume()},{signal});
  signal.addEventListener('abort',()=>{
    observer.disconnect();
    for(const id of [quietTimeout,nextTick,confirmTimeout,toastTimeout])clearTimeout(id);
    screen();audio?.close().catch(()=>{});host.remove();
  },{once:true});
  night();indicators();tick();
  return {open};
}
