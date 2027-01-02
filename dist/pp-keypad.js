// Shared EX/X arrangement. The primary legends are drawn as paths for math
// templates so that mobile font substitutions cannot turn them into boxes.
const icons = {
  '▭/▭':'M10 2H22V9H10ZM5 12H27M10 15H22V22H10Z',
  'a b/c':'M2 9H9V16H2ZM16 2H26V9H16ZM12 12H30M16 15H26V22H16Z',
  '√':'M2 13L6 11L10 21L16 3H30M18 9H26V17H18Z',
  '∛':'M3 13L7 11L11 21L17 3H31M19 9H27V17H19ZM3 3Q8 1 8 4Q8 5.5 5 5.5Q9 5.5 8 8Q7 10 3 9',
  'ˣ√':'M3 13L7 11L11 21L17 3H31M19 9H27V17H19ZM3 2H10V8H3Z',
  '∫':'M3 21C13 27 6 -3 16 3M15 3H20V8H15ZM10 16H15V21H10ZM21 9H29V17H21Z',
  'Σ':'M19 6H5L12 12 5 18H19M10 1H15V3H10ZM10 21H15V23H10ZM22 9H29V16H22Z'
};
function face(t) {
  if(icons[t]) return '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="'+icons[t]+'"/></svg>';
  const x='<i>x</i>';
  return ({x, 'x²':x+'<sup>2</sup>','x³':x+'<sup>3</sup>','xʸ':x+'<sup class="expbox"></sup>',
    'logₐ':'log<sub class="expbox"></sub><span class="argbox"></span>',
    'x⁻¹':x+'<sup>−1</sup>', '×10ˣ':'×10<sup><i>x</i></sup>',
    'd/dx':'<span class="deriv"><i>d</i><i>dx</i></span>',
    '◀':'◂','▶':'▸','▲':'▴','▼':'▾','S⇔D':'S↔D','(−)':'(−)'})[t] || t;
}
const labels = {
  '▭/▭':'分数','a b/c':'带分数','∫':'定积分','Σ':'求和','d/dx':'求导',
  '√':'平方根','∛':'立方根','ˣ√':'指定次方根','xʸ':'乘方','x²':'平方','x³':'立方',
  'logₐ':'指定底数的对数','MENU':'角度与使用说明','OPTN':'常用函数','CALC':'代入 x 的值',
  '° ′ ″':'结果转为度分秒','STO':'存入变量','S⇔D':'分数与小数切换','ENG':'工程计数法',
  '◀':'上一格','▶':'下一格','▲':'上移或查看历史','▼':'下移或查看历史',
  'DEL':'删除','AC':'清除','SOLVE':'求零点','(−)':'负号','×10ˣ':'科学计数法'
};
const keys=[
  'SHIFT','ALPHA','MENU|SETUP','ON',
  'OPTN','CALC|SOLVE','∫|d/dx','x|Σ',
  '▭/▭|a b/c','√|∛','x²|x³','xʸ|ˣ√','logₐ|10ˣ','ln|eˣ',
  '(−)|log|A','° ′ ″||B','x⁻¹|x!|C','sin|sin⁻¹|D','cos|cos⁻¹|E','tan|tan⁻¹|F',
  'STO|RCL','ENG','(|Abs',')|,|x','S⇔D||y','M+|M−|M'
];
const numbers=['7','8','9','DEL','AC|OFF','4','5','6','×|nPr','÷|nCr','1','2','3','+','−','0','.','×10ˣ|π|e','Ans|%','=|≈'];
const arrows=['◀','▲','▼','▶'];
function legend(token){
  if(token==='Σ')return '<em>∑</em> 求和';
  if(token==='d/dx')return 'd/dx';
  if(token==='a b/c')return '带分数';
  if(token==='ˣ√'||token==='∛')return face(token);
  return token;
}
export function key(code,index=9) {
  const [main,shift='',alpha='']=code.split('|');
  const top=index<4;
  const cap=top?main+(shift?' <span>'+shift+'</span>':''):legend(shift);
  const title=(labels[main]||main)+(shift?' · SHIFT '+(labels[shift]||shift):'');
  return '<button type="button" class="'+(top?'top':'')+'" data-key="'+main+'" data-shift="'+shift+'" data-alpha="'+alpha+'" aria-label="'+main+'" title="'+title+'">'+
    '<small>'+cap+(alpha?'<b>'+alpha+'</b>':'')+'</small><span class="face">'+(top?'':face(main))+'</span></button>';
}
export function keyboard(){
  return '<div class="keys funcs">'+keys.map(key).join('')+'<div class="nav">'+arrows.map(k=>key(k)).join('')+'</div></div>'+
    '<div class="keys digits">'+numbers.map(k=>key(k)).join('')+'</div>';
}
export function updateKeys(el,modifier){
  if(el.dataset.mod===modifier)return;
  el.dataset.mod=modifier;
  const field=modifier==='SHIFT'?'shift':modifier==='ALPHA'?'alpha':'';
  for(const btn of el.querySelectorAll('.keys button')){
    const k=btn.dataset.key, alt=field && btn.dataset[field];
    if(k==='SHIFT'||k==='ALPHA')btn.setAttribute('aria-pressed',String(k===modifier));
    if(!btn.dataset.shift&&!btn.dataset.alpha)continue;
    btn.classList.toggle('alt',!!alt);
    btn.setAttribute('aria-label',alt||k);
    if(!btn.classList.contains('top'))btn.querySelector('.face').innerHTML=face(alt||k);
  }
}
export const keypadCSS=`
.pp-sci{--fn:34px;--digit:39px;--legend:17px;--gap:7px;--gold:#ffda75;--red:#ff8ea2;--result:40px;
  font:14px -apple-system,BlinkMacSystemFont,Arial,sans-serif;position:relative;box-sizing:border-box;width:100%;padding:12px 15px 19px;
  background:linear-gradient(110deg,#fff1,transparent 47%,#0002),repeating-linear-gradient(120deg,#c8d9e607 0 3px,transparent 3px 7px),repeating-linear-gradient(60deg,#0002 0 3px,transparent 3px 7px),#23262c;
  border:2px solid #aeb6c0;border-bottom:5px solid #c0c7cf;border-radius:27px 27px 30px 30px;box-shadow:inset 0 0 0 1px #070c12,inset 0 1px 3px #ffffff89,inset 0 -5px 6px #0007;
  color:white;user-select:none;-webkit-user-select:none;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.pp-sci *{box-sizing:border-box}
.pp-sci .model{display:flex;align-items:center;justify-content:space-between;padding:0 6px;margin:0 0 9px}
.pp-sci .model b{font:900 15px/1.08 Arial,sans-serif;letter-spacing:.025em;color:#f4f5fa}
.pp-sci .model i{display:block;font:italic 11px/1.3 Arial,sans-serif;color:#cfd7e1;margin-top:3px;letter-spacing:1px}
.pp-sci .model em{width:42%;height:36px;border-radius:5px;background:repeating-linear-gradient(to right,transparent 0 calc(25% - 1px),#b6a7a642 calc(25% - 1px) 25%),linear-gradient(135deg,#432d29,#66504d 55%,#382d2c);border:2px solid #101116;box-shadow:inset 1px 2px 4px #2015159e,0 1px 0 #ffffff40}
.pp-sci .lcd{background:linear-gradient(160deg,#c3d7c9,#dfebde);border:5px solid #101316;border-radius:10px;box-shadow:0 1px 0 #ffffff4d,inset 1px 2px 5px #17272554;padding:4px 8px;font-family:Menlo,Consolas,monospace;color:#10221b}
.pp-sci .flags{display:flex;gap:9px;align-items:center;font:700 12px/17px Arial,sans-serif;letter-spacing:.025em;border-bottom:1px solid #364b3529;height:20px}
.pp-sci .flags span{margin-left:auto;font:550 12px/1.35 -apple-system,Arial,sans-serif;letter-spacing:0;white-space:nowrap;overflow-x:auto;scrollbar-width:none}
.pp-sci output{display:flex;justify-content:flex-end;align-items:center;font:normal 26px/1.02 "Cambria Math","Times New Roman",serif;white-space:nowrap;height:var(--result);user-select:text;-webkit-user-select:text;overflow-x:auto;scrollbar-width:none}
.pp-sci output .ratio{display:inline-grid;justify-items:center;font-size:calc(var(--result)*.45);line-height:1;vertical-align:middle;margin:0 3px}
.pp-sci .ratio span:first-child{border-bottom:1.6px solid;width:100%;text-align:center;padding:0 3px 1px}
.pp-sci .slash{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.pp-sci .surd{display:inline-flex;align-items:stretch}
.pp-sci .surd svg{height:1.08em;width:.71em}
.pp-sci .surd .value{border-top:1.7px solid;padding:0 3px;margin-left:-1px}
.pp-sci output sup{font-size:.68em;transform:translateY(-.4em)}
.pp-sci output.note{font:600 15px/1.35 -apple-system,Arial,sans-serif;white-space:normal}
.pp-sci .keys{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));column-gap:var(--gap);margin-top:7px}
.pp-sci .digits{grid-template-columns:repeat(5,minmax(0,1fr));margin-top:4px;column-gap:calc(var(--gap) + 1px)}
.pp-sci button{position:relative;border:0;cursor:pointer;appearance:none;display:flex;align-items:center;justify-content:center;margin:var(--legend) 0 0;height:var(--fn);padding:0;
  background:linear-gradient(110deg,#45494f,#1c1f24 57%,#121418);color:#fff;border-radius:7px 7px 9px 9px;box-shadow:0 0 0 1.5px #090a0e,0 2px 1px 1px #030407,inset 0 1px 1px #ffffff4d; font:600 16px/1 Arial,sans-serif}
.pp-sci .face{display:inline-block;white-space:nowrap;pointer-events:none}
.pp-sci .face i{font:italic bold 23px/1 "Times New Roman",serif}
.pp-sci .face sup,.pp-sci .face sub{font:bold .69em/1 Arial,sans-serif}
.pp-sci .face sup i{font-size:1em}
.pp-sci .expbox,.pp-sci .argbox{display:inline-block;width:6px;height:7px;box-shadow:inset 0 0 0 1.5px;margin-left:1px}
.pp-sci .argbox{width:7px;height:10px}
.pp-sci [data-key="logₐ"],.pp-sci [data-key="OPTN"],.pp-sci [data-key="CALC"],.pp-sci [data-key="S⇔D"]{font-size:14px}
.pp-sci .face svg,.pp-sci small svg{display:block;stroke:currentColor;fill:none;stroke-width:1.95;stroke-linejoin:round;stroke-linecap:round;height:min(24px,calc(var(--fn) - 4px));width:32px}
.pp-sci .deriv{display:inline-grid;text-align:center}
.pp-sci .deriv i{font-size:14px}
.pp-sci .deriv i:first-child{border-bottom:1.5px solid}
.pp-sci button small{display:flex;align-items:center;justify-content:center;position:absolute;bottom:100%;left:-2px;right:-2px;white-space:nowrap;gap:3px;color:var(--gold);font:bold 12px/1 Arial,sans-serif;height:var(--legend);padding-top:1px}
.pp-sci button small em{font:700 14px/1 Georgia,serif}
.pp-sci button small svg{width:21px;height:15px;stroke-width:2.35}
.pp-sci button small b{color:var(--red);font-size:12px}
.pp-sci .top{width:var(--fn);justify-self:center;border-radius:100%;background:conic-gradient(from 10deg,#8e929a,#fafbff,#838894,#fafbff,#9aa2ad,#fff,#858790,#fff,#8e929a);box-shadow:0 0 0 2px #0b0b0e,inset 0 0 0 2px #ffffff47,0 2px 2px 2px #0008}
.pp-sci .top small{color:#fff;left:-10px;right:-10px;font-size:11px;bottom:calc(100% + 1px)}
.pp-sci .top:first-child small,.pp-sci .top small span{color:var(--gold)}
.pp-sci .top:nth-child(2) small{color:var(--red)}
.pp-sci .top:nth-child(3) small{font-size:9px;gap:2px}

.pp-sci .nav{grid-area:1/3/3/5;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(2,1fr);background:radial-gradient(#0a0c0f 0 26%,#1e2226 30%,#08090c 63%);padding:4px;gap:4px;border-radius:48%;margin-top:12px;box-shadow:0 0 0 1px #878e985e}
.pp-sci .nav button{margin:0;color:#252b32;height:100%;border-radius:36% 36% 50% 50%;font-size:22px;background:linear-gradient(120deg,#f7fbff,#858c98 76%,#dadce4);box-shadow:inset 1px 1px 1px #fffe}
.pp-sci .nav button:first-child,.pp-sci .nav button:last-child{grid-row:1/3;border-radius:100% 38% 38% 100%}
.pp-sci .nav button:last-child{grid-column:3;border-radius:38% 100% 100% 38%}
.pp-sci .digits button{background:linear-gradient(120deg,#fff,#e7e9ee);color:#0d1119;font:600 24px/1 Arial,sans-serif;height:var(--digit);box-shadow:0 0 0 1.5px #080b0f,inset 0 -2px 1px #adb7c0,0 2px 1px 1px #0008}
.pp-sci .digits button:nth-child(4),.pp-sci .digits button:nth-child(5){background:linear-gradient(120deg,#3078c7,#014d99);color:white;font-size:19px;box-shadow:0 0 0 1.5px #080b0f,inset 0 -2px 1px #0c3972,0 2px 1px 1px #0008}
.pp-sci .digits button:nth-child(18),.pp-sci .digits button:nth-child(19){font-size:18px}
.pp-sci .digits button:nth-child(16){border-bottom-left-radius:14px}
.pp-sci .digits button:last-child{border-bottom-right-radius:14px}
.pp-sci button:active{transform:translateY(1.5px);filter:brightness(.82)}
.pp-sci button.alt{color:var(--gold);font-size:15px;box-shadow:0 0 0 1.2px #e4c36d,inset 0 1px 2px #ffffff4d}
.pp-sci .digits button.alt{color:#804800}
.pp-sci .digits [data-key=AC].alt{color:var(--gold)}
.pp-sci[data-mod=ALPHA] button.alt{color:#ffacbd;box-shadow:0 0 0 1px #ffacbd}
.pp-sci[data-mod=ALPHA] .digits button.alt{color:#a22449}
.pp-sci button[aria-pressed=true]{box-shadow:0 0 0 2px var(--gold),inset 0 0 0 2px #ffffff57}
.pp-sci[data-mod=ALPHA] button[aria-pressed=true]{box-shadow:0 0 0 2px var(--red)}
.pp-sci button:focus-visible{outline:2px solid #73bcff;outline-offset:2px}
.pp-sci .menu{position:absolute;z-index:2;top:12px;left:10px;right:10px;max-height:calc(100% - 24px);overflow:auto;background:#f8fafc;box-shadow:0 5px 24px #0005;border:1px solid #bac1cc;padding:12px;border-radius:12px;color:#223344;font:14px/1.7 -apple-system,Arial,sans-serif}
.pp-sci .menu button{display:inline-flex;vertical-align:middle;padding:0 9px;margin:4px 3px;font-size:14px;min-height:34px}
.pp-sci .menu small{display:none}
.pp-sci .menu div{margin:8px 3px 0}
@media(max-width:375px){.pp-sci{padding-inline:10px;--gap:5px}.pp-sci .funcs button{font-size:14px}.pp-sci [data-key="OPTN"],.pp-sci [data-key="CALC"],.pp-sci [data-key="S⇔D"],.pp-sci [data-key="logₐ"]{font-size:12px!important}.pp-sci .digits button:nth-child(18){font-size:16px}.pp-sci button small{font-size:11px}.pp-sci .top small{font-size:10px}.pp-sci .top:nth-child(3) small{font-size:8px}.pp-sci .funcs button.alt{font-size:12px}}
@media(max-height:812px){.pp-sci{--fn:32px;--digit:35px;--legend:16px;padding-block:7px 14px}.pp-sci .model em{height:30px}}
@media(max-height:764px){.pp-sci .model{display:none}.pp-sci{--line-height:62px;--result:36px}}
@media(max-height:720px){.pp-sci{--line-height:56px;--fn:28px;--digit:32px;--legend:15px;padding-block:7px 11px}.pp-sci .keys{margin-top:4px}}
@media(max-height:656px){.pp-sci{--line-height:51px;--fn:26px;--digit:29px;--legend:14px;--result:32px}.pp-sci button small{font-size:11px}}
@media(max-height:614px) and (min-height:511px){
  .pp-sci{padding-block:5px 11px;--digit:27px;--fn:25px;--legend:14px;--result:30px}
  .pp-sci .lcd{border-width:3px;padding-block:2px}
}
@media(max-height:510px) and (min-width:640px){
  .pp-sci{display:grid;grid-template-columns:1.23fr 1fr;column-gap:17px;--line-height:51px;--result:30px;--gap:5px;padding:5px 11px 10px;--fn:26px;--legend:14px}
  .pp-sci .lcd{grid-column:1/3;display:grid;grid-template-columns:2fr 1fr;gap:0 6px;padding:1px 6px}
  .pp-sci .flags{grid-column:1/3;height:17px}

  .pp-sci output{height:100%}
  .pp-sci .menu{left:22%;right:22%}
  .pp-sci .funcs{--fn:24px}
  .pp-sci .digits{--digit:35px}
}
`;
