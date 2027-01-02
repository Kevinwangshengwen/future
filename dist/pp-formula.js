// Natural input for the scientific keypad. Rows hold keys or templates with editable
// child rows. Keep the cursor separate so history does not depend on DOM positions.
const slots = {
  '▭/▭':['分子','分母'], 'a b/c':['整数','分子','分母'],
  '√':['根号内'], '∛':['根号内'], 'ˣ√':['根指数','根号内'],
  'Σ':['求和式','下限','上限'], '∫':['被积式','下限','上限'],
  'd/dx':['函数','求导点'], 'logₐ':['底数','真数'],
  'xʸ':['底数','指数'], '10ˣ':['指数'], 'eˣ':['指数'], '×10ˣ':['指数'],
  '(':['括号内'], Abs:['绝对值内']
};
for (const fn of ['sin','cos','tan','sin⁻¹','cos⁻¹','tan⁻¹','ln','log','sinh','cosh','tanh']) slots[fn]=['参数'];
const simple = {'x²':'²','x³':'³','x⁻¹':'⁻¹','x!':'!','(−)':'﹣'};
const aliases = {'^':'xʸ','∑':'Σ','⁄':'▭/▭'};
const decimal = t => typeof t==='string' && /^[.0-9]$/.test(t);
const hasBase = t => t && !['+','−','﹣','×','÷','nPr','nCr'].includes(t);
const copy = a => JSON.parse(JSON.stringify(a));
const error = s => {throw new Error(s);};
function pullBase(row, p) {
  let start = p-1;
  while (start>0 && ['²','³','⁻¹','%','!'].includes(row[start])) start--;
  if (decimal(row[start])) while(start>0 && decimal(row[start-1])) start--;
  return row.splice(start,p-start);
}

// Wrap compound fractions and powers so that postfix operators apply to the
// entire visual object. No parsing of rendered HTML or execution of user input.
function flatten(row) {
  const group = a => ['(',...a,')'];
  return row.flatMap(node => {
    if (typeof node==='string') return [node];
    const {key,fields}=node;
    const [a,b,c]=fields.map((field,id)=>{
      if(!field.length) error('请输入'+slots[key][id]);
      return flatten(field);
    });
    switch(key){
      case '▭/▭': return group([...group(a),'⁄',...group(b)]);
      case 'a b/c': {
        if(![a,b,c].every(part=>part.every(t=>/^\d$/.test(t)))) error('带分数请填非负整数');
        return group([...a,'+',...group(b),'⁄',...group(c)]);
      }
      case 'xʸ': return group([...group(a),'^',...group(b)]);
      case 'ˣ√': return group([...group(a),'ˣ√',...group(b)]);
      case '×10ˣ': return ['ᴇ',...group(a)];
      case 'eˣ': case '10ˣ': return [key.slice(0,-1)+'^(',...a,')'];
      case '∫': case 'Σ': return [key+'(',...a,',',...b,',',...c,')'];
      case 'logₐ': case 'd/dx': return [key==='logₐ'?'log(':'d/dx(',...a,',',...b,')'];
      case '(': return group(a);
      default: return [key+'(',...a,')'];
    }
  });
}

// A summation index, integration variable or differentiation variable is local.
// CALC only needs to prompt for x when a free x occurs elsewhere.
function hasX(row) {
  return row.some(t=>typeof t==='string' ? t==='x' :
    t.fields.some((field,id)=> (id!==0 || !['Σ','∫','d/dx'].includes(t.key)) && hasX(field)));
}

export function createFormula(line) {
  let root=[], row=root, path=[], pos=0, targets=[];
  const top=()=>path.at(-1);
  function restore(data) {
    row=root=copy(data);
    pos=row.length;
    path=[];
  }
  function enter(index,slot,atEnd=false) {
    path.push({row,index,slot});
    row=row[index].fields[slot];
    pos=atEnd ? row.length : 0;
  }
  function leave(right) {
    const step=path.pop();
    row=step.row;
    pos=step.index+Number(right);
  }
  function move(right) {
    if(right ? pos<row.length : pos>0) {
      const index=right?pos:pos-1, t=row[index];
      if(typeof t==='string') pos+=right?1:-1;
      else enter(index,right?0:t.fields.length-1,!right);
    } else if(path.length){
      const {slot,index}=top();
      leave(right);
      const dest=slot+(right?1:-1);
      if(row[index].fields[dest]) enter(index,dest,!right);
    }
  }
  function goTo(depth,slot) {
    const {index}=path[depth];
    while(path.length>depth) leave(false);
    enter(index,slot,true);
  }
  function vertical(direction) {
    const up=direction==='▲';
    for(let d=path.length-1;d>=0;d--){
      const {row,index,slot}=path[d], key=row[index].key;
      let dest;
      if (key==='▭/▭') dest=up?0:1;
      if (key==='a b/c') dest=up?1:2;
      if (key==='Σ' || key==='∫') dest=up?2:1;
      if (key==='d/dx' || key==='ˣ√') dest=up?0:1;
      if (key==='logₐ' || key==='xʸ') dest=up?1:0;
      if (dest!=null && slot!==dest) { goTo(d,dest);return true; }
    }
    return !!path.length;
  }
  function next() {
    for(let d=path.length-1;d>=0;d--){
      const {row,index,slot}=path[d];
      if(row[index].fields[slot+1]) {goTo(d,slot+1);return;}
    }
    error('此处无需逗号');
  }
  function erase() {
    if(pos) {
      const t=row[pos-1];
      if(typeof t==='string' || t.fields.every(f=>!f.length)) row.splice(--pos,1);
      else move(false);
    } else if(path.length){
      const {index,slot,row:parent}=top();
      const {fields}=parent[index];
      if(fields.every(f=>!f.length)) {
        leave(false); row.splice(pos,1);
      } else if(slot===0 && fields.slice(1).every(f=>!f.length)) {
        leave(false); row.splice(pos,1,...fields[0]);
      } else move(false);
    }
  }
  function measure(arr) {
    return arr.reduce((n,t)=>n+1+(typeof t==='string'?0:t.fields.reduce((s,f)=>s+measure(f),0)),0);
  }
  function input(raw) {
    const key=aliases[raw] || raw;
    if(key==='◀'||key==='▶') return move(key==='▶');
    if(key==='DEL') return erase();
    if(key===',') return next();
    if(key===')'){
      if(!path.length) error('检查括号');
      const {index,row:parent,slot}=top();
      if(parent[index].fields[slot+1]) return next();
      leave(true);return;
    }
    if(key==='▭/▭' && row.length && pos===row.length && path.length){
      const {index,row:parent,slot}=top();
      const t=parent[index];
      if((t.key==='▭/▭' || t.key==='a b/c') && t.fields.length-2===slot) return next();
    }
    if(measure(root)>=200) error('算式过长');
    if(!Object.hasOwn(slots,key)) {
      row.splice(pos++,0,simple[key] || key);
      return;
    }
    if(path.length>=16) error('嵌套层数过多');
    const fields=slots[key].map(()=>[]);
    let slot=0;
    if(['▭/▭','a b/c','xʸ','ˣ√'].includes(key) && hasBase(row[pos-1])){
      fields[0]=pullBase(row,pos);
      pos-=fields[0].length;
      slot=1;
    }
    if(key==='×10ˣ' && !hasBase(row[pos-1])) row.splice(pos++,0,'1');
    row.splice(pos,0,{key,fields});
    enter(pos,slot);
  }
  function focusEmpty(){
    const missing=targets.find(t=>!t.row.length && t.path.length);
    if(missing){row=missing.row;path=missing.path.slice();pos=0;}
  }
  function hint() {
    if(!path.length) return '';
    const {row,index,slot}=top();
    const {key}=row[index];
    const names=slots[key], name=names[slot];
    const arrow=(key==='▭/▭'&&slot===0 || key==='a b/c' && slot===1)?'▼':'▸';
    return name+'  '+arrow+' '+(names[slot+1] || '移出');
  }

  // Register each visible row for direct editing, including the smaller limits
  // above and below a sum. Resolve a tap by the midpoint of each child box.
  function click(target,clientX) {
    const box=target.closest?.('[data-fe-row]');
    if(!box||!line.contains(box)){ row=root;path=[];pos=root.length;return; }
    const active=targets[+box.dataset.feRow];
    row=active.row;path=active.path.slice();
    pos=0;
    for(const item of box.children){
      if(!item.hasAttribute('data-fe-item')) continue;
      const rect=item.getBoundingClientRect();
      if(clientX<rect.left+rect.width/2) break;
      pos++;
    }
  }
  function render(showCursor=true) {
    targets=[];
    let caret;
    function drawRow(values,steps,name='算式'){
      const active=showCursor && row===values;
      const box=span('row');
      box.dataset.feRow=targets.length;
      box.setAttribute('aria-label',name);
      targets.push({row:values,path:steps});
      if(steps.length) box.classList.add('fe-slot');
      if(active && steps.length) box.classList.add('fe-active');
      if(!values.length && steps.length) box.classList.add('fe-empty');
      for(let i=0;i<=values.length;i++){
        if(active && i===pos) {caret=span('caret');box.append(caret);}
        if(i===values.length) break;
        const t=values[i];
        let item;
        if(typeof t==='string') {
          item=span('atom',t==='﹣'?'−':t);
          if(t==='x' || t==='y') item.classList.add('fe-var');
          if(['+','−','×','÷','nPr','nCr'].includes(t)) item.classList.add('fe-op');
        } else {
          const parts=t.fields.map((f,slot)=>drawRow(f,[...steps,{row:values,index:i,slot}],slots[t.key][slot]));
          item=template(t.key,parts);
          if(['xʸ','10ˣ','eˣ'].includes(t.key) && ['²','³','⁻¹'].includes(values[i+1]))
            item=span('group','(',item,')');
        }
        item.dataset.feItem='';
        box.append(item);
      }
      return box;
    }
    const body=drawRow(root,[]);
    body.classList.add('fe-line');
    line.replaceChildren(body);
    const height=line.clientHeight;
    if(!height) return;
    if(height<67) body.classList.add('fe-tight');
    const h=body.offsetHeight;
    if(h>height) body.style.fontSize=Math.max(65,Math.floor(100*(height-3)/(h-3)))+'%';
    if(caret){
      const outer=line.getBoundingClientRect(), inner=caret.getBoundingClientRect();
      if(inner.left<outer.left+3 || inner.right>outer.right-5)
        line.scrollLeft+=inner.left-outer.left-line.clientWidth*.68;
      if(inner.top<outer.top || inner.bottom>outer.bottom)
        line.scrollTop+=inner.top-outer.top-(height-inner.height)/2;
    } else {line.scrollLeft=0;line.scrollTop=0;}
  }
  return {
    input,vertical,render,hint,click,focusEmpty,
    tokens:()=>flatten(root), hasX:()=>hasX(root),
    clear:()=>restore([]), empty:()=>root.length===0, snapshot:()=>copy(root),restore
  };
}

function span(name,...children) {
  const el=document.createElement('span');
  el.className='fe-'+name;
  el.append(...children);
  return el;
}
function radical(index,radicand) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 18 26');
  svg.setAttribute('preserveAspectRatio','none');
  svg.setAttribute('aria-hidden','true');
  svg.innerHTML='<path d="M.5 14 4 12.5 8 24 15 1H18" stroke="currentColor" fill="none" stroke-width="1.6" vector-effect="non-scaling-stroke"/>';
  return span('radical',index?span('index',index):'',span('surd',svg,radicand));
}
function template(key,[a,b,c]){
  const fraction=(n,d)=>span('stack',span('num',n),d);
  const paren=t=>span('group','(',t,')');
  switch(key){
    case '▭/▭': return fraction(a,b);
    case 'a b/c': return span('group',a,fraction(b,c));
    case '√': return radical(null,a);
    case '∛': return radical('3',a);
    case 'ˣ√': return radical(a,b);
    case 'Σ': return span('group',span('sum',c,span('sigma','∑'),span('bound','x=',b)),paren(a));
    case '∫': return span('group',span('int','∫'),span('limits',c,b),paren(a),span('dx','dx'));
    case 'd/dx': return span('group',span('ddx',fraction('d','dx')),paren(a),span('at','x=',b));
    case 'xʸ': return span('group',a,span('power',b));
    case '10ˣ': case 'eˣ': case '×10ˣ': return span('group',key.slice(0,-1),span('power',a));
    case 'Abs': return span('group','|',a,'|');
    case 'logₐ': return span('group','log',span('base',a),paren(b));
    case '(': return paren(a);
    default: return span('group',key,paren(a));
  }
}

export const formulaCSS=`
.pp-sci .formula {
  display:block; height:var(--line-height,70px); overflow:auto; white-space:nowrap;
  font:500 23px/1.04 "Cambria Math","STIX Two Math","Times New Roman",serif;
  font-variant-numeric:lining-nums; scrollbar-width:none; cursor:text;
  touch-action:pan-x pan-y; overscroll-behavior:contain;
}
.pp-sci .formula::-webkit-scrollbar {display:none}
.pp-sci .formula span {
  display:inline-flex; flex:none; align-items:center; justify-content:center;
  position:relative; line-height:1.04; box-sizing:border-box;
}
.pp-sci .formula .fe-line {display:flex;min-height:100%;width:max-content;padding:2px 4px}
.pp-sci .formula .fe-caret {
  height:1em; width:0; z-index:1; pointer-events:none;
}
.pp-sci .formula .fe-caret::after {
  content:"";position:absolute;inset:0 -1px;background:currentColor
}
.pp-sci .formula .fe-slot {padding:0 .1em;min-width:.86em;min-height:1.04em;border-radius:2px}
.pp-sci .formula .fe-empty {
  width:1.02em; height:1.05em; min-width:15px; min-height:16px;
  box-shadow:inset 0 0 0 1.25px #39493eac; background:#fafff92e
}
.pp-sci .formula .fe-active {background:#305d4e1a}
.pp-sci .formula .fe-empty.fe-active {box-shadow:inset 0 0 0 1.6px currentColor;background:#24493921}
.pp-sci .formula .fe-var {font-style:italic}
.pp-sci .formula .fe-op {margin:0 .09em}
.pp-sci .formula .fe-group,.pp-sci .formula .fe-radical,.pp-sci .formula .fe-stack {margin:0 .055em}
.pp-sci .formula .fe-stack {flex-direction:column;font-size:max(.89em,14px);gap:2px;padding:0 .1em}
.pp-sci .formula .fe-num {border-bottom:1.65px solid currentColor;min-width:100%;padding:0 .1em 2px}
.pp-sci .formula .fe-radical {align-items:flex-start}
.pp-sci .formula .fe-surd {padding:.13em .07em .04em .76em}
.pp-sci .formula .fe-surd::before {content:"";position:absolute;inset:0 0 auto .72em;border-top:1.7px solid currentColor}
.pp-sci .formula .fe-surd svg {position:absolute;inset:0 auto 0 0;width:.8em;height:100%;pointer-events:none}
.pp-sci .formula .fe-index {font-size:max(.66em,13px);margin:-.25em -.47em .35em 0;z-index:1}
.pp-sci .formula .fe-index+.fe-surd {margin-top:.23em}
.pp-sci .formula .fe-power {font-size:max(.73em,13px);align-self:flex-start;margin-top:.03em;margin-bottom:.84em}
.pp-sci .formula .fe-base {font-size:max(.72em,13px);margin-top:.95em}
.pp-sci .formula .fe-sum,.pp-sci .formula .fe-limits,.pp-sci .formula .fe-ddx {
  flex-direction:column;font-size:max(.69em,13px);gap:1px
}
.pp-sci .formula .fe-sigma {font:normal 1.76em/.99 "Cambria Math","STIX Two Math","Times New Roman",serif}
.pp-sci .formula .fe-bound {font-style:italic;margin-right:.16em}
.pp-sci .formula .fe-bound>.fe-row {font-style:normal}
.pp-sci .formula .fe-limits {margin-left:.3em;gap:.7em}
.pp-sci .formula .fe-limits>:last-child {margin-right:.69em}
.pp-sci .formula .fe-int {font-size:2em;line-height:1;top:-.045em}
.pp-sci .formula .fe-tight {padding:0 3px}
.pp-sci .formula .fe-tight .fe-sum {font-size:max(.66em,11px);gap:0}
.pp-sci .formula .fe-tight .fe-sigma {font-size:1.47em;line-height:.92}
.pp-sci .formula .fe-tight .fe-empty {min-height:12px;min-width:12px}
.pp-sci .formula .fe-tight .fe-stack {gap:1px}
.pp-sci .formula .fe-ddx {font-size:1em;font-style:italic;margin-right:.09em}
.pp-sci .formula .fe-dx {font-style:italic;margin-left:.12em}
.pp-sci .formula .fe-at {font-size:max(.79em,13px);padding:.55em 0 0 .25em;margin-left:.1em;border-left:1.5px solid currentColor}
`;
