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
  const css = `
.pp-sci{font:14px -apple-system,BlinkMacSystemFont,Arial,sans-serif;position:relative;box-sizing:border-box;width:100%;color:#242c37;padding:11px 12px 15px;background:linear-gradient(112deg,#ecf0f4,#d9dfe6 48%,#f0f2f5);border-radius:16px;user-select:none;-webkit-user-select:none;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.pp-sci *{box-sizing:border-box}
.pp-sci .lcd{background:linear-gradient(#dae6e0,#e8efeb);border:3px solid #404850;border-radius:10px;box-shadow:0 1px 0 white,inset 0 2px 4px #26372828;padding:4px 9px;font-family:Menlo,Consolas,monospace;color:#172c29}
.pp-sci .flags{display:flex;gap:8px;align-items:center;font:600 10px/14px Arial,sans-serif;letter-spacing:.04em}
.pp-sci .flags span{margin-left:auto;font-size:10px;letter-spacing:0;font-weight:500}
.pp-sci .formula,.pp-sci output{display:block;font:18px/23px Menlo,Consolas,monospace;overflow-x:auto;white-space:nowrap;scrollbar-width:none;cursor:text;height:23px}
.pp-sci output{text-align:right;font-size:21px;line-height:26px;height:26px;user-select:text;-webkit-user-select:text}
.pp-sci .formula i{display:inline-block;vertical-align:middle;height:17px;width:2px;background:currentColor}
.pp-sci .keys{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:5px 6px;margin:9px 0 0}
.pp-sci .digits{grid-template-columns:repeat(5,minmax(0,1fr));margin-top:10px}
.pp-sci button{position:relative;cursor:pointer;appearance:none;padding:0;background:linear-gradient(#414b59,#29313e);border:none;color:white;border-radius:7px 7px 9px 9px;box-shadow:0 2px 0 #131b25,inset 0 1px 1px #ffffff52,0 3px 4px #101a2729;font:500 14px/1 Arial,sans-serif;height:28px;margin:11px 0 0}
.pp-sci button small{position:absolute;top:-11px;left:0;right:0;text-align:center;color:#865016;font:600 10px/11px Arial,sans-serif;white-space:nowrap}
.pp-sci small b{color:#a62f51;font-size:9px;padding-left:3px}
.pp-sci .top{margin:0;color:#243547;background:linear-gradient(#fff,#d7dde3);box-shadow:0 2px 0 #89939f,0 3px 4px #192d421c;font:bold 11px Arial;border-radius:16px}
.pp-sci .top small{top:0;font-size:8px;line-height:9px}
.pp-sci .top[data-key=MENU]{padding-top:6px}
.pp-sci .top:first-child{color:#925915}
.pp-sci .top:nth-child(2){color:#aa3056}
.pp-sci .nav{grid-area:1/3/3/5;display:grid;gap:2px;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(2,1fr);background:#333e49;padding:3px;border-radius:45%;overflow:hidden}
.pp-sci .nav button{margin:0;background:linear-gradient(120deg,#fafcff,#a9b5c3);color:#28303b;height:100%;font-size:12px;border-radius:4px;box-shadow:none}
.pp-sci .nav button:first-child,.pp-sci .nav button:last-child{grid-row:1/3;border-radius:70% 0 0 70%}
.pp-sci .nav button:last-child{grid-column:3;border-radius:0 70% 70% 0}
.pp-sci .digits button{background:linear-gradient(#fff,#f4f5f8);color:#192432;font:600 19px/1 Arial;height:34px;box-shadow:0 2px 0 #87919e,0 3px 4px #192d4226}
.pp-sci .digits button:nth-child(4),.pp-sci .digits button:nth-child(5){background:linear-gradient(#3377cd,#19599e);color:white;font-size:15px;box-shadow:0 2px 0 #0d3d76,0 3px 4px #192d4226}
.pp-sci .digits button:nth-child(18),.pp-sci .digits button:nth-child(19){font-size:15px}
.pp-sci button:active,.pp-sci button[aria-pressed=true]{transform:translateY(1px);filter:brightness(.84)}
.pp-sci button:focus-visible{outline:2px solid #1477ce;outline-offset:2px}
.pp-sci .menu{position:absolute;top:92px;left:10px;right:10px;background:#f9fafc;box-shadow:0 5px 24px #1529324d;border:1px solid #bac1cc;padding:12px;border-radius:12px;font-size:12px;line-height:1.7}
.pp-sci .menu button{padding:0 10px;margin:4px 2px;font-size:13px}
@media (max-height:650px){.pp-sci .digits button{height:30px}.pp-sci .keys{row-gap:4px}.pp-sci button{height:25px}}
`;
  const functions = [
    'SHIFT','ALPHA','MENU|SETUP','ON','OPTN','CALC|SOLVE','∫|d/dx','x|Σ',
    '▭/▭','√|∛','x²|x³','xʸ|ˣ√','logₐ|10ˣ','ln|eˣ',
    '(−)|log|A','° ′ ″||B','x⁻¹|x!|C','sin|sin⁻¹|D','cos|cos⁻¹|E','tan|tan⁻¹|F',
    'STO|RCL','ENG','(|Abs',')|,|x','S⇔D||y','M+|M−|M'
  ];
  const numbers = ['7','8','9','DEL','AC|OFF','4','5','6','×|nPr','÷|nCr','1','2','3','+','−','0','.','×10ˣ|π|e','Ans|%','=|≈'];
  const labels = {
    '▭/▭':'输入分子后按分数键，再输入分母', '∫':'∫(函数,下限,上限)', 'd/dx':'d/dx(函数,点)',
    'logₐ':'log(底数,真数)', 'MENU':'角度与使用说明', 'OPTN':'更多函数', 'CALC':'代入 x 的数值',
    '° ′ ″':'结果转为度分秒', 'STO':'存入变量', 'S⇔D':'分数与小数切换', 'ENG':'工程计数法',
    '◀':'向左移动', '▶':'向右移动', '▲':'上一条算式', '▼':'下一条算式'
  };
  function key(code,index) {
    const [main,shift='',alpha=''] = code.split('|');
    const cls = index < 4 ? 'top' : '';
    return `<button type="button" class="${cls}" data-key="${main}" data-shift="${shift}" data-alpha="${alpha}" aria-label="${main}" title="${labels[main]||main}"><small>${shift}${alpha ? '<b>'+alpha+'</b>' : ''}</small>${main === '◀' ? '◂' : main === '▶' ? '▸' : main}</button>`;
  }
  function mount(container) {
    const el = document.createElement('div');
    el.className = 'pp-sci';
    el.tabIndex = -1;
    el.innerHTML = `<style>${css}</style><div class="lcd"><div class="flags"><strong></strong><b></b><span></span></div><div class="formula"></div><output aria-live="polite"></output></div>
    <div class="keys">${functions.map(key).join('')}<div class="nav">${['◀','▲','▼','▶'].map(k=>key(k,5)).join('')}</div></div>
    <div class="keys digits">${numbers.map((k)=>key(k,5)).join('')}</div><div class="menu" hidden></div>`;
    container.replaceChildren(el);
    const $ = s => el.querySelector(s);
    const line = $('.formula'), output = $('output'), menu = $('.menu');
    const mem = { Ans:0, A:0,B:0,C:0,D:0,E:0,F:0,M:0,y:0,π:PI,e:Math.E };
    let angle = 'DEG', xVal = 0, modifier = '', tokens = [], pos = 0, result = null;
    let solving = false, fractionStart = null, message = '', disabled = false, history = [], h = 0, saved = null, hint = '';
    function draw() {
      $('.flags strong').textContent = disabled ? '' : angle;
      $('.flags b').textContent = modifier + (mem.M ? '  M' : '');
      $('.flags span').textContent = disabled ? '按 ON 开机' : saved ? (solving ? '输入 x 初值，按 = 求零点' : '输入 x 的值，再按 =') : hint || 'MENU 切换角度';
      $('[data-key=SHIFT]').setAttribute('aria-pressed',String(modifier === 'SHIFT'));
      $('[data-key=ALPHA]').setAttribute('aria-pressed',String(modifier === 'ALPHA'));
      line.replaceChildren();
      const caret = document.createElement('i');
      for (let j=0;j<=tokens.length;j++) {
        if (j === pos && result === null && !disabled) line.append(caret);
        if (j < tokens.length) {
          const span = document.createElement('span');
          span.textContent = tokens[j]; span.dataset.index = j;
          line.append(span);
        }
      }
      if (caret.parentNode) {
        const offset = caret.getBoundingClientRect().left - line.getBoundingClientRect().left;
        if (offset < 0 || offset > line.clientWidth - 4) line.scrollLeft += offset - line.clientWidth * .7;
      } else line.scrollLeft = line.scrollWidth;
      output.textContent = disabled ? '' : message || (result === null ? '0' : result);
      output.style.fontSize = output.textContent.length > 16 ? '15px' : '';
    }
    function edit(list) { fractionStart = null; tokens = list.slice(); pos = tokens.length; result = null; hint = ''; }
    function clear() { solving = false; edit([]); saved = null; h = history.length; modifier = ''; }
    let selection='';
    function popup(options, info='') {
      menu.innerHTML = options.map(k=>key(k,6)).join('') + key('返回',6) + '<div>'+info+'</div>';
      menu.hidden = false;
    }
    function compute() {
      if (fractionStart !== null) fail('按 ▼ 输入分母');
      if (!tokens.length) fail('请先输入算式');
      return parse(tokens,mem,angle)(xVal);
    }
    function run(decimalOnly=false) {
      if (saved) { xVal = tokens.length ? compute() : xVal; edit(saved); saved = null; }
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
      if (history.at(-1)?.join('') !== tokens.join('')) history.push(tokens.slice());
      if (history.length > 32) history.shift();
      h = history.length;
      result = (!decimalOnly && !tokens.some(t => ['d/dx(','∫('].includes(t)) && fraction(v)) || decimal(v);
      hint = tokens.some(t=>['d/dx(','∫('].includes(t)) ? '数值近似' : '';
      if (tokens.includes('x') && !hint) hint = 'x = ' + decimal(xVal);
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
        'DEG 角度　RAD 弧度　GRAD 百分度<br>金色按 SHIFT，红色按 ALPHA。▲ ▼ 调出历史。<br>按 ▭/▭ 输入分子，按 ▼ 输入分母，▶ 结束。<br>∫(函数,下限,上限)　d/dx(函数,点)<br>数值微积分适用于平滑函数，逗号按 SHIFT 和 )。<br>输入 f(x)，按 SHIFT CALC，再输入初值，求附近一个零点。');
      if (k === 'OPTN') return popup(['π','e',',','nCr','nPr','x!','Abs','log','sinh','cosh','tanh','d/dx','Σ']);
      if (k === '返回') return;
      if (['DEG','RAD','GRAD'].includes(k)) { angle = k; result = null; return; }
      if (k === 'STO' || k === 'RCL') { modifier = k; popup(['A','B','C','D','E','F','x','y','M'],k === 'STO'?'选择存储位置':'选择要调用的变量'); return; }
      if (mod === 'STO' || mod === 'RCL') {
        k = alpha || k;
        if (!/^[A-FMxy]$/.test(k)) return;
        if (mod === 'STO') {
          if (result === null && tokens.length) run();
          if (k === 'x') xVal = mem.Ans; else mem[k] = mem.Ans;
          hint = k + ' = ' + decimal(mem.Ans);
          return;
        }
      }
      if (k === 'M+' || k === 'M−') {
        if (result === null && tokens.length) run();
        mem.M = finite(mem.M + mem.Ans * (k === 'M+' ? 1 : -1));
        hint = 'M = ' + decimal(mem.M); return;
      }
      if (k === 'CALC' || k === 'SOLVE') {
        if (saved) return run();
        if (!tokens.includes('x')) {
          if (k === 'SOLVE') fail('先输入含 x 的函数');
          return run();
        }
        solving = k === 'SOLVE';
        saved = tokens.slice(); edit([]); return;
      }
      if (k === '=' || k === '≈') { if (result === null) run(k === '≈'); else if (k === '≈') result = decimal(mem.Ans); return; }
      if (['S⇔D','ENG','° ′ ″'].includes(k)) {
        if (result === null) run();
        const v = mem.Ans;
        if (k === 'S⇔D') {
          const f = fraction(v);
          result = result === decimal(v) && f ? f : decimal(v);
          if (!f) hint = '无简分数';
        } else if (k === 'ENG') {
          const exp = v ? 3*floor(log10(abs(v))/3) : 0;
          result = decimal(finite(v/10**exp)) + '×10^' + exp;
        } else {
          const s = round(abs(v)*3600*1e6)/1e6;
          result = (v < 0 ? '−' : '') + floor(s/3600) + '°' + floor(s%3600/60) + '′' + Number((s%60).toFixed(6)) + '″';
        }
        return;
      }
      if (fractionStart !== null && ['▼','▶','▭/▭'].includes(k)) {
        if (tokens.length > 197) fail('算式过长');
        if (pos <= fractionStart + 1) fail('请先输入分子');
        tokens.splice(pos,0,')','⁄','('); pos += 3;
        fractionStart = null; hint = '输入分母，按 ▶ 或 ) 结束';
        return;
      }
      if (tokens.length < 200 && k === '▶' && pos === tokens.length && result === null &&
          tokens.reduce((count,t) => count + (t.endsWith('(') ? 1 : t === ')' ? -1 : 0),0)>0) {
        tokens.push(')'); pos++; hint = ''; return;
      }
      if (k === '▲' || k === '▼') {
        h = Math.max(0,Math.min(history.length,h + (k === '▲' ? -1 : 1)));
        edit(history[h] || []); return;
      }
      if (k === '◀' || k === '▶' || k === 'DEL') {
        result = null;
        if (k === 'DEL') {
          if (pos) tokens.splice(--pos,1);
          if (fractionStart !== null && pos <= fractionStart) { fractionStart = null; hint = ''; }
        }
        else pos = Math.max(0, Math.min(tokens.length,pos + (k === '◀' ? -1 : 1)));
        return;
      }
      const map = { 'x²':'²','x³':'³','xʸ':'^','(−)':'﹣','x⁻¹':'⁻¹','x!':'!','▭/▭':'⁄','×10ˣ':'ᴇ','logₐ':'log(','10ˣ':'10^(','eˣ':'e^(' };
      const t = map[k] || (['sin','cos','tan','sin⁻¹','cos⁻¹','tan⁻¹','√','∛','ln','log','Abs','sinh','cosh','tanh','∫','d/dx','Σ'].includes(k) ? k+'(' : k);
      if (result !== null) edit(operators[t] || postfix[t] ? ['Ans'] : []);
      if (tokens.length >= 200) fail('算式过长');
      if (t === '⁄' && (!pos || operators[tokens[pos-1]] || tokens[pos-1].endsWith('('))) {
        fractionStart = pos; tokens.splice(pos++,0,'('); hint = '输入分子，再按 ▼ 输入分母'; return;
      }
      tokens.splice(pos++,0,t);
      if (t === '∫(' || t === 'Σ(') hint = '函数,下限,上限  ·  SHIFT ) 输入逗号';
      else if (t === 'd/dx(') hint = '函数,点  ·  SHIFT ) 输入逗号';
      else if (k === 'logₐ') hint = '底数,真数  ·  SHIFT ) 输入逗号';
      else if (t === '⁄') hint = '复杂分母请加括号';
    }
    function act(...args) {
      try { press(...args); } catch (err) { message = err.message; result = null; }
      draw();
    }
    el.addEventListener('click',e=>{
      const btn = e.target.closest('button');
      if (btn) { const {key,shift,alpha} = btn.dataset; act(key,shift,alpha); }
      else if (line.contains(e.target)) {
        const target = e.target;
        pos = target.dataset.index === undefined ? tokens.length :
          Number(target.dataset.index) + Number(e.clientX > target.getBoundingClientRect().left + target.offsetWidth/2);
        result = null; message = ''; draw(); el.focus({preventScroll:true});
      }
    });
    el.addEventListener('keydown',e=>{
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const map = {Enter:'=',Backspace:'DEL',Delete:'AC','*':'×','/':'÷','-':'−',ArrowLeft:'◀',ArrowRight:'▶',ArrowUp:'▲',ArrowDown:'▼',p:'π'};
      const k = map[e.key] || (/^[0-9.x^+()=,%!]$/.test(e.key) ? e.key : null);
      if (k) { e.preventDefault(); e.stopPropagation(); act(k); }
    });
    draw();
    return {destroy:()=>el.remove()};
  }
  return {mount,parse};
})();
