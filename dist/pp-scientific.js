import {createFormula,formulaCSS} from './pp-formula.js?v=1';
import {key,keyboard,updateKeys,keypadCSS} from './pp-keypad.js?v=1';

// Pure Practice · scientific keypad. No external services or script evaluation.
export const {mount,parse} = (() => {
  const { PI, abs, floor, round, log10 } = Math;
  const fail = (message = '数学错误') => { throw new Error(message); };
  const finite = x => Number.isFinite(x) ? x : fail();
  function arrange(n, r, choose) {
    if (!Number.isSafeInteger(n) || !Number.isInteger(r) || n < r || r < 0) fail();
    if (choose) r = Math.min(r, n - r);
    if (r > 1024) fail();
    let v = 1;
    for (let i = 1; i <= r; i++) v *= (n - i + 1) / (choose ? i : 1);
    return Number.isSafeInteger(round(v)) ? round(v) : v;
  }

  // Adaptive Simpson integration with a shared evaluation budget for nested functions.
  function integral(fn, a, b) {
    if (a === b) return 0;
    const span = (lo, hi, fl, fm, fh) => (hi - lo) * (fl + 4 * fm + fh) / 6;
    function refine(lo, hi, fl, fm, fh, estimate, tol, depth) {
      const mid = (lo + hi) / 2;
      const u = fn((lo + mid) / 2), v = fn((mid + hi) / 2);
      const l = span(lo, mid, fl, u, fm), r = span(mid, hi, fm, v, fh);
      const delta = l + r - estimate;
      if (abs(delta) <= 15 * tol) return l + r + delta / 15;
      if (!depth) fail('积分未收敛');
      return refine(lo, mid, fl, u, fm, l, tol / 2, depth - 1) +
             refine(mid, hi, fm, v, fh, r, tol / 2, depth - 1);
    }
    let area = 0;
    for (let j = 0; j < 7; j++) {
      const lo = a + (b - a) * j / 7, hi = a + (b - a) * (j + 1) / 7;
      const fl = fn(lo), fm = fn((lo + hi) / 2), fh = fn(hi);
      const s = span(lo, hi, fl, fm, fh);
      area += refine(lo, hi, fl, fm, fh, s, 1e-10 * (1 + abs(s)), 16);
    }
    return area;
  }
  const operators = {
    '+': [1, (a,b) => a+b], '−': [1, (a,b) => a-b],
    '×': [2, (a,b) => a*b], '÷': [2, (a,b) => a/b],
    nCr: [3, (n,r) => arrange(n,r,true)], nPr: [3, (n,r) => arrange(n,r,false)],
    '⁄': [5, (a,b) => a/b], '^': [7, (a,b) => a**b],
    'ˣ√': [7, (n,x) => x < 0 && abs(n % 2) === 1 ? -((-x)**(1/n)) : x**(1/n)],
    'ᴇ': [8, (a,b) => Number.isInteger(b) ? a * 10**b : fail()]
  };
  const postfix = { '²': x => x*x, '³': x => x*x*x, '⁻¹': x => 1/x, '%': x => x/100, '!': x => arrange(x,x,false) };

  // Parse into functions of x to reuse the expression in CALC, d/dx and ∫.
  function parse(tokens, mem, mode) {
    let i = 0, budget = 80000;
    const angle = mode === 'DEG' ? PI / 180 : mode === 'GRAD' ? PI / 200 : 1;
    const trig = (f,x) => {
      const t = x * angle;
      if (f === Math.tan && abs(Math.cos(t)) < 1e-15) fail();
      const v = f(t);
      return abs(v) < 1e-15 && abs(t) > 1 ? 0 : v;
    };
    const unary = {
      sin: x => trig(Math.sin,x), cos: x => trig(Math.cos,x), tan: x => trig(Math.tan,x),
      'sin⁻¹': x => Math.asin(x)/angle, 'cos⁻¹': x => Math.acos(x)/angle, 'tan⁻¹': x => Math.atan(x)/angle,
      '√': Math.sqrt, '∛': Math.cbrt, ln: Math.log, log: log10, Abs: abs,
      '10^': x => 10**x, 'e^': Math.exp, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh
    };
    function atom() {
      const t = tokens[i++];
      if (!t) fail('算式不完整');
      if (t === '−' || t === '+' || t === '﹣') {
        const v = expr(6);
        return x => (t === '+' ? 1 : -1) * v(x);
      }
      if (/^[.\d]$/.test(t)) {
        let str = t;
        while (/^[.\d]$/.test(tokens[i])) str += tokens[i++];
        if (!Number.isFinite(+str)) fail('数字格式有误');
        return () => +str;
      }
      if (t === 'x') return x => x;
      if (Object.hasOwn(mem,t)) return () => mem[t];
      if (!t.endsWith('(')) fail('检查输入');
      const name = t.slice(0,-1), args = [expr(0)];
      while (tokens[i] === ',') { i++; args.push(expr(0)); }
      if (tokens[i] === ')') i++;
      else if (i < tokens.length) fail('检查括号');
      const [a,b,c] = args;
      if (!name && !b) return a;
      if (!b && unary[name]) return x => finite(unary[name](a(x)));
      if (name === 'log' && b && !c) return x => {
        const base = a(x);
        if (base <= 0 || base === 1) fail();
        return finite(Math.log(b(x))/Math.log(base));
      };
      if (name === '∫' && c && args.length === 3) {
        return x => integral(y => { if (--budget < 0) fail('运算量过大'); return finite(a(y)); }, b(x), c(x));
      }
      if (name === 'd/dx' && b && !c) return x => {
        if (--budget < 0) fail('运算量过大');
        const p = b(x), h = 0.0003 * Math.max(1,abs(p));
        const left = (a(p) - a(p-h))/h, right = (a(p+h)-a(p))/h;
        const d = (left+right)/2, half = (a(p+h/2)-a(p-h/2))/h;
        if (abs(left-right) > 0.05 * Math.max(1,abs(d)) || abs(d-half)>1e-5*Math.max(1,abs(d))) fail('检查导数');
        return finite((4*half - d)/3);
      };
      if (name === 'Σ' && c && args.length === 3) return x => {
        const lo = b(x), hi = c(x);
        if (![lo,hi].every(Number.isSafeInteger) || hi < lo || hi - lo > 10000) fail();
        let sum = 0;
        for (let j=lo; j<=hi; j++) { if (--budget < 0) fail('运算量过大'); sum += a(j); }
        return sum;
      };
      fail('检查参数个数');
    }
    function expr(min) {
      let value = atom();
      while (i < tokens.length) {
        const t = tokens[i], prev = value;
        if (t === ')' || t === ',') break;
        if (postfix[t]) { i++; value = x => finite(postfix[t](prev(x))); continue; }
        const implicit = !operators[t];
        const [prec,op] = implicit ? [4, operators['×'][1]] : operators[t];
        if (prec < min) break;
        if (!implicit) i++;
        const other = expr(prec + (prec === 7 ? 0 : 1));
        value = x => finite(op(prev(x), other(x)));
      }
      return value;
    }
    const result = expr(0);
    if (i !== tokens.length) fail('检查括号或逗号');
    return x => finite(result(x));
  }

  function decimal(v) { return String(Number(v.toPrecision(12))).replace('e+', 'ᴇ').replace('e','ᴇ'); }
  function fraction(v) {
    if (Number.isInteger(v) || abs(v) > 1e8 || abs(v) < 1e-8) return '';
    let x = abs(v), p = 1, q = 0, u = 0, w = 1;
    for (let j = 0; j < 24; j++) {
      const m = floor(x);
      [p,u] = [m*p+u,p]; [q,w] = [m*q+w,q];
      if (q > 10000 || p > 1e9) break;
      if (q > 1 && abs(abs(v) - p/q) <= 1e-14 * abs(v)) return (v < 0 ? '−' : '') + p + '⁄' + q;
      if (x === m) break;
      x = 1/(x-m);
    }
    return '';
  }

  // Preserve the surd for a single square root of a small positive integer.
  function surd(tokens){
    if(tokens[0]!=='√(' || tokens.at(-1)!==')' || tokens.length>9 ||
       !tokens.slice(1,-1).every(t=>/^\d$/.test(t)))return '';
    let n=Number(tokens.slice(1,-1).join('')),factor=1;
    if(Number.isInteger(Math.sqrt(n)))return '';
    for(let i=2;i*i<=n;i++)while(n%(i*i)===0){factor*=i;n/=i*i}
    return (factor===1?'':factor)+'√'+n;
  }
  function display(output,value,notice){
    output.classList.toggle('note',notice);
    output.textContent=value;
    output.style.fontSize=!notice&&value.length>16?'18px':'';
    const ratio=/^(−?)(\d+)⁄(\d+)$/.exec(value);
    const root=/^(\d*)√(\d+)$/.exec(value);
    const exponent=/^([-\d.]+)(?:×10\^|ᴇ)(-?\d+)$/.exec(value);
    if(ratio) output.innerHTML=ratio[1]+'<span class="ratio"><span>'+ratio[2]+'</span><span class="slash">⁄</span><span>'+ratio[3]+'</span></span>';
    if(root) output.innerHTML=root[1]+'<span class="surd"><span class="slash">√</span><svg aria-hidden="true" viewBox="0 0 18 26" preserveAspectRatio="none"><path d="M0 14 4 12.5 8 24 15 1H18" stroke="currentColor" stroke-width="1.6" fill="none"/></svg><span class="value">'+root[2]+'</span></span>';
    if(exponent)output.innerHTML=exponent[1]+'×10<sup>'+exponent[2]+'</sup>';
  }
  function mount(container) {
    const el=document.createElement('div');
    el.className='pp-sci';
    el.tabIndex=-1;
    el.innerHTML='<style>'+keypadCSS+formulaCSS+'</style>'+
      '<div class="model"><b>PURE PRACTICE<i>fx-991EX</i></b><em aria-hidden="true"></em></div>'+
      '<div class="lcd"><div class="flags"><strong></strong><b></b><span></span></div>'+
      '<div class="formula" aria-label="输入算式"></div><output aria-live="polite"></output></div>'+
      keyboard()+'<div class="menu" hidden></div>';
    container.replaceChildren(el);
    const $ = s => el.querySelector(s);
    const line = $('.formula'), output = $('output'), menu = $('.menu'), editor=createFormula(line);
    const mem = {Ans:0,A:0,B:0,C:0,D:0,E:0,F:0,M:0,y:0,π:PI,e:Math.E};
    let angle='DEG', xVal=0, modifier='', result=null, exact='';
    let solving=false, message='', disabled=false, history=[], h=0, saved=null, hint='';
    function draw(){
      $('.flags strong').textContent=disabled?'':angle;
      $('.flags b').textContent=modifier+(mem.M?'  M':'');
      const tip = modifier==='SHIFT'?'点金色功能键':modifier==='ALPHA'?'选择红色变量':
        saved?(solving?'输入 x 初值，按 = 求零点':'输入 x 的值，再按 ='):
        hint || (result===null?editor.hint():'') || (editor.empty()?'SHIFT  x  求和　 MENU  设置':'');
      $('.flags span').textContent=disabled?'按 ON 开机':tip;
      updateKeys(el,modifier);
      editor.render(result===null&&!disabled);
      display(output,disabled?'':message||(result??(editor.empty()?'0':'')),!!message);
    }
    function edit(list=[]) { editor.restore(list); result=null; exact=''; hint=''; }
    function clear() { solving=false; edit(); saved=null; h=history.length; modifier=''; }
    let selection='';
    function popup(options, info='') {
      menu.innerHTML = options.map(k=>key(k,6)).join('') + key('返回',6) + '<div>'+info+'</div>';
      menu.hidden = false;
    }
    function compute() {
      if (editor.empty()) fail('请先输入算式');
      return parse(editor.tokens(),mem,angle)(xVal);
    }
    function run(decimalOnly=false) {
      if (saved) { xVal = editor.empty() ? xVal : compute(); edit(saved); saved = null; }
      const tokens=editor.tokens();
      if (solving) {
        solving = false;
        const f = parse(tokens,mem,angle);
        let point = xVal;
        for (let i=0; i<40; i++) {
          const val = f(point);
          if (val === 0) break;
          const step = 1e-6*Math.max(1,abs(point));
          const slope = (f(point+step)-f(point-step))/(2*step);
          if (!Number.isFinite(slope) || slope === 0) fail('请更换初值');
          const next = finite(point-val/slope);
          if (abs(next-point) <= 1e-12*Math.max(1,abs(next))) { point = next; break; }
          if (i === 39) fail('请更换初值');
          point = next;
        }
        const residual = f(point);
        if (abs(residual) > 1e-8) fail('请更换初值');
        mem.Ans = xVal = point;
        result = 'x ≈ ' + decimal(point);
        hint = 'f(x) ≈ ' + decimal(residual);
        return;
      }
      const v = compute();
      mem.Ans = v;
      const entry=editor.snapshot();
      if(JSON.stringify(history.at(-1))!==JSON.stringify(entry))history.push(entry);
      if(history.length>32)history.shift();
      h=history.length;
      const numeric=tokens.some(t=>['d/dx(','∫('].includes(t));
      exact=numeric?'':fraction(v)||surd(tokens);
      result=(!decimalOnly&&exact)||decimal(v);
      hint=numeric?'数值近似':editor.hasX()?'x = '+decimal(xVal):'';
    }
    function press(k,shift='',alpha='') {
      message = '';
      const setting=selection;
      selection='';
      menu.hidden = true;
      if(setting==='setup'&&(k==='2'||k==='2 角度单位')){
        selection='angles';
        return popup(['DEG','RAD','GRAD'],'1 角度　2 弧度　3 百分度');
      }
      if(setting==='angles'&&/^[123]$/.test(k))k=['DEG','RAD','GRAD'][+k-1];
      if (disabled && k !== 'ON') return;
      if (k === 'SHIFT' || k === 'ALPHA') { modifier = modifier === k ? '' : k; return; }
      const mod = modifier;
      modifier = '';
      if (mod === 'SHIFT' && shift) k = shift;
      if (mod === 'ALPHA' && alpha) k = alpha;
      if (['ON','AC','OFF'].includes(k)) { clear(); disabled = k === 'OFF'; return; }
      if(k==='SETUP'){
        selection='setup';
        return popup(['2 角度单位','DEG','RAD','GRAD'],'按 2 选择角度单位，也可以直接点选单位。');
      }
      if (k === 'MENU') return popup(['DEG','RAD','GRAD'],
        'DEG 角度　RAD 弧度　GRAD 百分度<br>直接点选空格或按 ▸ 移到下一格。<br>分数　填分子，按 ▼ 填分母。<br>根号　填完按 ▸，接着写根号外的算式。<br>求和　按 SHIFT 和 x，填算式、下限、上限。<br>积分　按 ∫，填算式、下限、上限。<br>求导　按 SHIFT 和 ∫，填算式、求导点。<br>求零点　输入 f(x)，按 SHIFT 和 CALC，再填初值。<br>按 ▲ 回看算式。数值微积分适合平滑函数。');
      if (k === 'OPTN') return popup(['▭/▭','√','Σ','∫','d/dx','π','e',',','nCr','nPr','x!','Abs','log','sinh','cosh','tanh']);
      if (k === '返回') return;
      if (['DEG','RAD','GRAD'].includes(k)) { angle = k; result = null; return; }
      if (k === 'STO' || k === 'RCL') { modifier = k; popup(['A','B','C','D','E','F','x','y','M'],k === 'STO'?'选择存储位置':'选择要调用的变量'); return; }
      if (mod === 'STO' || mod === 'RCL') {
        k = alpha || k;
        if (!/^[A-FMxy]$/.test(k)) return;
        if (mod === 'STO') {
          if (result === null && !editor.empty()) run();
          if (k === 'x') xVal = mem.Ans; else mem[k] = mem.Ans;
          hint = k + ' = ' + decimal(mem.Ans);
          return;
        }
      }
      if (k === 'M+' || k === 'M−') {
        if (result === null && !editor.empty()) run();
        mem.M = finite(mem.M + mem.Ans * (k === 'M+' ? 1 : -1));
        hint = 'M = ' + decimal(mem.M); return;
      }
      if (k === 'CALC' || k === 'SOLVE') {
        if (saved) return run();
        if (!editor.hasX()) {
          if (k === 'SOLVE') fail('先输入含 x 的函数');
          return run();
        }
        solving = k === 'SOLVE';
        saved = editor.snapshot(); edit(); return;
      }
      if (k === '=' || k === '≈') { if (result === null) run(k === '≈'); else if (k === '≈') result = decimal(mem.Ans); return; }
      if (['S⇔D','ENG','° ′ ″'].includes(k)) {
        if (result === null) run();
        const v = mem.Ans;
        if (k === 'S⇔D') {
          const f = exact || fraction(v);
          result = result === decimal(v) && f ? f : decimal(v);
          if (!f) hint = '当前为小数或整数';
        } else if (k === 'ENG') {
          const exp = v ? 3*floor(log10(abs(v))/3) : 0;
          result = decimal(finite(v/10**exp)) + '×10^' + exp;
        } else {
          const s = round(abs(v)*3600*1e6)/1e6;
          result = (v < 0 ? '−' : '') + floor(s/3600) + '°' + floor(s%3600/60) + '′' + Number((s%60).toFixed(6)) + '″';
        }
        return;
      }

      hint='';
      if (k==='▲'||k==='▼'){
        if(result===null && editor.vertical(k))return;
        if(!history.length)return;
        h=Math.max(0,Math.min(history.length,h+(k==='▲'?-1:1)));
        edit(history[h]||[]);
        return;
      }
      if(result!==null){
        if(['◀','▶','DEL'].includes(k)) {
          edit(editor.snapshot());
          if(k==='▶')return;
        } else {
          edit();
          if(operators[k]||postfix[k]||['x²','x³','x⁻¹','x!','xʸ','▭/▭','×10ˣ'].includes(k))editor.input('Ans');
        }
      }
      editor.input(k);
    }
    function act(...args) {
      try { press(...args); } catch (err) {
        message=err.message;
        result=null;
        if(message.startsWith('请输入')) editor.focusEmpty();
      }
      draw();
    }
    el.addEventListener('click',e=>{
      const btn = e.target.closest('button');
      if(btn){
        const {key,shift,alpha}=btn.dataset;
        // Tapping the printed sum legend also opens the template on touchscreens.
        if(!modifier && key==='x' && shift==='Σ' && e.target.closest('small')) act(shift);
        else act(key,shift,alpha);
      }
      else if (line.contains(e.target)) {
        editor.click(e.target,e.clientX);
        result=null;message=hint='';draw();el.focus({preventScroll:true});
      }
    });
    el.addEventListener('keydown',e=>{
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const map = {Enter:'=',Backspace:'DEL',Delete:'AC','*':'×','/':'÷','-':'−',ArrowLeft:'◀',ArrowRight:'▶',ArrowUp:'▲',ArrowDown:'▼',p:'π'};
      const k = map[e.key] || (/^[0-9.x^+()=,%!]$/.test(e.key) ? e.key : null);
      if (k) { e.preventDefault(); e.stopPropagation(); act(k); }
    });
    const observer=new ResizeObserver(()=>editor.render(result===null&&!disabled));
    observer.observe(line);
    draw();
    return {destroy(){observer.disconnect();el.remove()}};

  }
  return {mount,parse};
})();
