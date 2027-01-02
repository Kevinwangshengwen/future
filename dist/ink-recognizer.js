// Local, answer-blind transcription of short, separated symbols. These sketches
// use a 10 x 10 grid, one xy pair per point. A | starts another pen stroke.
// Matching uses pen paths, not pixels, and tolerates reversed/reordered strokes.
const sketches = {
  0: ['40 20 12 04 06 18 39 58 66 73 62 51 40', '30 51 62 66 58 39 18 06 03 11 30', '10 50 61 68 59 19 08 01 10'],
  1: ['20 29', '00 19', '10 09', '01 20 29', '02 20 19', '02 30 39 19 59', '02 30 39|09 59', '03 30 29'],
  2: ['02 11 30 50 61 63 09 69', '02 20 40 62 53 18 09 38 69', '02 10 40 51 54 18 09 18 49 69', '02 20 40 52 44 07 09 19 28 07 38 69'],
  3: ['01 30 50 62 53 24 54 65 67 58 39 18 07', '00 60 24 44 65 67 58 39 19 08', '01 20 40 52 43 24 45 56 58 39 19 08'],
  4: ['50 06 76|50 59', '10 06 66|41 49', '00 05 65|40 49', '10 05 55 50 59', '59 50 06 76'],
  5: ['60 10 04 23 43 65 67 58 39 19 08', '10 04 24 44 65 67 58 29 08|10 60', '60 00 04 44 55 58 49 19 08'],
  6: ['50 30 12 04 07 19 49 68 65 54 24 05', '60 31 13 05 07 29 49 68 66 55 25 06', '50 20 02 07 19 49 58 55 44 14 05'],
  7: ['00 60 19', '00 60 39', '01 20 60 43 27 29', '00 60 29|14 64', '02 00 60 34 29'],
  8: ['34 12 11 20 50 61 63 34 15 06 08 19 49 68 66 34', '30 11 12 23 55 66 68 49 19 08 06 15 53 62 51 30', '30 11 13 34 53 61 50 30|34 15 06 08 29 49 68 66 55 34'],
  9: ['61 40 20 01 03 15 45 63 60 69', '61 40 20 02 04 15 35 54 60 57 39 19', '60 30 11 03 14 34 53 60 39', '60 30 11 03 14 44 53 60|60 59'],
  '-': ['04 74'],
  '+': ['04 84|40 48'],
  '/': ['60 09', '90 09', '40 09'],
  '=': ['02 72|06 76', '02 72|05 75', '01 61|06 66'],
  x: ['00 69|60 09','01 78|71 08', '01 21 33 46 58 78|70 50 43 26 18 08'],
  A: ['09 40 89|25 65','09 40|40 89|16 76','09 20 69|15 55','09 30 40 79|16 66'],
  B: ['09 00 40 51 53 34 04 44 65 67 58 39 09','00 09|00 40 61 63 34 14 44 65 67 58 39 09', '00 09|00 40 51 53 34 04|04 44 65 67 58 39 09'],
  C: ['71 50 30 11 03 06 18 39 59 78', '61 40 20 12 04 06 18 39 58 67', '72 50 20 02 07 29 59 78'],
  D: ['09 00 30 61 73 76 68 39 09','00 09|00 30 61 73 76 68 39 09','00 09|00 31 52 64 66 48 29 09']
};

// Separate alphabet so expanding CS does not change numeric or MCQ matches.
const letters={
  E:['70 00 09 79|04 54','00 09|00 70|04 64|09 79','70 00 04 54 04 09 79'],
  F:['70 00 09|04 64','00 09|00 70|04 54'],
  G:['71 50 30 11 03 06 18 39 59 78 75 45','71 50 20 02 07 29 69 75 45'],
  H:['00 09|70 79|04 74','00 09 04 74 70 79'],
  I:['40 49','10 70|40 49|19 79','00 60 30 39 09 69'],
  J:['60 67 58 39 18 06','20 80|60 67 59 19 07'],
  K:['00 09|70 05 79','00 09|70 05|24 79'],
  L:['00 09 69','00 09|09 79'],
  M:['09 00 46 80 89','09 10 45 70 89','00 09|00 45 80|80 89'],
  N:['09 00 79 70','00 09|00 79|70 79','09 00 69 60'],
  O:['40 20 12 04 06 18 39 58 66 73 62 51 40','40 11 03 06 18 49 78 86 83 71 40','30 51 62 66 58 39 18 06 03 11 30'],
  P:['09 00 50 61 63 54 04','00 09|00 50 71 73 55 05'],
  Q:['40 11 03 06 18 49 78 86 83 71 40|56 99'],
  R:['09 00 50 61 63 54 04 24 79','00 09|00 50 71 73 55 05|24 79','09 00 40 61 63 44 04|24 69'],
  S:['61 40 20 01 03 24 55 66 68 49 19 08','71 50 20 02 13 65 76 78 59 29 08'],
  T:['00 80|40 49','00 80 40 49'],
  U:['00 07 19 59 77 70','00 06 18 39 58 66 60'],
  V:['00 49 80','00 39 60'],
  W:['00 29 44 69 80','00 19 44 79 90'],
  X:sketches.x,
  Y:['00 44 80|44 49','00 44 49|80 44','00 45|80 45 49'],
  Z:['00 70 09 79','00 70 09 79|14 64']
};

function bounds(paths) {
  let l=Infinity, r=-Infinity, t=Infinity, b=-Infinity, length=0;
  for (const path of paths) {
    let last;
    for (const [x,y] of path) {
      l=Math.min(l,x); r=Math.max(r,x);
      t=Math.min(t,y); b=Math.max(b,y);
      if (last) length+=Math.hypot(x-last[0],y-last[1]);
      last=[x,y];
    }
  }
  return {paths,l,r,t,b,w:r-l,h:b-t,y:(t+b)/2,length};
}

// Sample along arc length so a pause with a stylus contributes no extra weight.
function describe(box) {
  const {w,h,l,t}=box, size=Math.max(w,h);
  const sx=.32*size+.68*w, sy=.32*size+.68*h;
  const points=[];
  for (const path of box.paths) {
    let next=0;
    for (let i=1;i<path.length;i++) {
      const [x,y]=path[i-1], dx=path[i][0]-x, dy=path[i][1]-y;
      const d=Math.hypot(dx,dy);
      if (!d) continue;
      for (;next<d;next+=box.length/36)
        points.push([(x-l+dx*next/d-w/2)/sx,(y-t+dy*next/d-h/2)/sy]);
      next-=d;
    }
    const [x,y]=path.at(-1);
    points.push([(x-l-w/2)/sx,(y-t-h/2)/sy]);
  }
  // An 8 nearly closes, while a 3 leaves the endpoints far apart. Stroke
  // direction or the starting point of a loop should not matter here.
  let gap;
  if (box.paths.length===1) {
    const path=box.paths[0], start=path[0], end=path.at(-1);
    gap=Math.hypot(start[0]-end[0],start[1]-end[1])/size;
  }
  return {points,ratio:Math.atan2(w,h),density:box.length/size,gap};
}

function nearestCost(a,b) {
  let cost=0;
  for (const p of a) {
    let best=Infinity;
    for (const q of b) {
      const x=p[0]-q[0], y=p[1]-q[1];
      best=Math.min(best,x*x+y*y);
    }
    cost+=best;
  }
  return cost/a.length;
}
const compile=specs=>Object.entries(specs).flatMap(([char,variants])=>variants.map(spec=>{
  const paths=spec.split('|').map(path=>path.split(' ').map(p=>[+p[0],+p[1]]));
  return {char,...describe(bounds(paths))};
}));

const templates=compile(sketches);
let csTemplates;
function classify(box,mode) {
  if (box.length<1e-10 || box.paths.length>4) return [];
  const a=describe(box), costs=new Map();
  if (a.density>5.8) return [];
  const bank=mode==='cs' ? (csTemplates??=templates.filter(t=>t.char!=='x').concat(compile(letters))) : templates;
  for (const b of bank) {
    // Compare in both directions. Extra ink must count just like missing ink.
    const cost=Math.sqrt((nearestCost(a.points,b.points)+nearestCost(b.points,a.points))/2)
      +.065*Math.abs(a.ratio-b.ratio)+.055*Math.abs(Math.log(a.density/b.density))
      +(a.gap!=null && b.gap!=null ? .062*Math.abs(a.gap-b.gap) : 0);
    if (cost<(costs.get(b.char)??Infinity)) costs.set(b.char,cost);
  }
  const ranked=[...costs].map(([char,cost])=>({char,cost})).sort((a,b)=>a.cost-b.cost);
  if (mode==='cs') return ranked;
  // A circle around an option can resemble D. Reject a much stronger
  // out-of-mode match instead of forcing an answer from the allowed set.
  const allowed=ranked.filter(o=>/[A-D]/.test(o.char)===(mode==='choice'));
  if (!allowed.length || allowed[0].cost>ranked[0].cost+.023) return [];
  if (allowed[0]!==ranked[0]) allowed[0].uncertain=true;
  return allowed;
}

function groupSymbols(boxes) {
  const groups=[];
  for (const a of [...boxes].sort((a,b)=>a.l-b.l)) {
    const prev=groups.at(-1);
    // A vertical stroke may have zero width. Include strokes sitting exactly
    // on an edge, e.g. a 4 with its downstroke on the right.
    // Allow a small gap before the downstroke of a 4 or 9. Do not combine
    // two full-height digits like 01.
    const stem=prev && prev.h<a.h*.7 && prev.h>a.h*.3 &&
      Math.abs(prev.t-a.t)<a.h*.23 && a.w<.22*a.h && a.l-prev.r<a.h*.14;
    if (prev && (a.l<=prev.r || stem)) groups[groups.length-1]=bounds([...prev.paths,...a.paths]);
    else groups.push(a);
  }
  return groups;
}

const fixed=char=>[{char,cost:0}];
function row(boxes,mode) {
  const groups=groupSymbols(boxes);
  const height=Math.max(...groups.map(g=>g.h));
  if (!height || groups.length>18) return null;
  const big=groups.filter(g=>g.h>height*.65);
  const middle=big.reduce((s,g)=>s+g.y,0)/big.length;
  const result=[];
  for (let i=0;i<groups.length;i++) {
    const g=groups[i];
    if (i && g.l-groups[i-1].r>height*1.5) return null;
    const dot=Math.max(g.w,g.h)<height*.18;
    if (dot && g.y>middle+.15*height && g.y<middle+.78*height) {
      result.push(fixed('.')); continue;
    }
    if (dot) return null;
    const matches=classify(g,mode);
    if (mode==='math' && result.at(-1)?.[0]?.char==='x' && g.h>.22*height &&
        g.h<.65*height && g.y<middle-.25*height && g.y>middle-.98*height &&
        /[0-9]/.test(matches[0]?.char)) {
      result.push(fixed('^'),matches); continue;
    }
    if (Math.abs(g.y-middle)>.32*height) return null;
    if (g.h<.4*height && !['-','='].includes(matches[0]?.char)) return null;
    result.push(matches);
  }
  return result;
}

// A single horizontal fraction bar with separate numeric rows. It must span
// both rows. Lines of working and mixed numbers are deliberately ambiguous.
function stacked(boxes,mode) {
  for (const bar of boxes) {
    if (!bar.w || bar.h>.15*bar.w || bar.length>1.18*bar.w) continue;
    const upper=[],lower=[],left=[];
    for (const b of boxes) {
      if (b===bar) continue;
      if (b.r<bar.l && Math.abs(b.y-bar.y)<bar.w*.6) left.push(b);
      else if (b.l>=bar.l-.2*bar.w && b.r<=bar.r+.2*bar.w) {
        if (b.b<bar.y) upper.push(b);
        if (b.t>bar.y) lower.push(b);
      }
    }
    if (!upper.length || !lower.length || upper.length+lower.length+left.length!==boxes.length-1) continue;
    const prefix=groupSymbols(left).map(g=>classify(g,mode));
    if (prefix.some(m=>!m.length) || !/^(x=)?[-+]?$/.test(prefix.map(m=>m[0].char).join(''))) return null;
    const top=row(upper,mode), bottom=row(lower,mode);
    if (top && bottom && [top,bottom].every(r=>/^[+-]?[.\d]+$/.test(r.map(m=>m[0]?.char).join(''))))
      return [...prefix,...top,fixed('/'),...bottom];
  }
  return null;
}

function supported(text,mode) {
  if (mode==='choice') return /^[A-D]$/.test(text);
  if (mode==='digits') return /^[+-]?(?:\d*\.)?\d+(?:\/\d+)?$/.test(text);
  const sides=text.split('=');
  return sides.length<=2 && sides.every(side=>side.replace(/^[+-]/,'').split(/[+\-/]/)
    .every(term=>/^(?:(?:\d*\.)?\d+)?x(?:\^\d)?$|^(?:\d*\.)?\d+$/.test(term)));
}

// Split separated lines geometrically, even if a crossbar was drawn later.
// Resolve ambiguous O/0 and I/1 from other shapes in the same token. Always
// offer the unmodified reading too. No key or question text is consulted.
function readCS(boxes) {
  const rows=[];
  for(const box of [...boxes].sort((a,b)=>a.t-b.t)) {
    const row=rows.at(-1);
    if(!row||box.t>row.bottom) rows.push({bottom:box.b,boxes:[box]});
    else { row.bottom=Math.max(row.bottom,box.b);row.boxes.push(box) }
  }
  if(rows.length>6)return null;
  const symbols=[];
  for(const line of rows) {
    const groups=groupSymbols(line.boxes);
    const height=Math.max(...groups.map(g=>g.h));
    if(!height||groups.length>40||symbols.length+groups.length>72)return null;
    if(symbols.length)symbols.push(fixed('\n'));
    for(const [i,g] of groups.entries()){
      if(i && g.l-groups[i-1].r>height*.68) symbols.push(fixed(' '));
      if(Math.max(g.w,g.h)<height*.16 && g.b>line.bottom-height*.22){
        symbols.push(fixed('.'));continue;
      }
      const list=classify(g,'cs');
      if(!list.length||list[0].cost>.124||g.h<height*.4&&!['-','='].includes(list[0].char))return null;
      symbols.push(list);
    }
  }
  const raw=symbols.map(m=>m[0].char).join('');
  if(!/[A-Z0-9]/.test(raw))return null;
  const text=raw.replace(/[A-Z0-9]+/g,(word,start)=>{
    const alpha=/[G-HJ-NP-Z]/.test(word)||(!/[2-9]/.test(word)&&/[A-F]/.test(word)&&!/[01]/.test(word));
    const binary=/^[01IO]+$/.test(word);
    return word.replace(/[01IO]/g,(char,i)=>{
      const target=alpha?({'0':'O','1':'I'})[char]:binary?({O:'0',I:'1'})[char]:null;
      const list=symbols[start+i];
      return target&&list.some(m=>m.char===target&&m.cost-list[0].cost<.04)?target:char;
    });
  });
  const alternatives=new Set([raw]);
  const changes=[];
  for(const [i,list] of symbols.entries())for(const m of list.slice(0,4)){
    const gap=m.cost-list[0].cost;
    if(m.char!==text[i]&&m.cost<.134&&gap<.038)changes.push({i,char:m.char,gap});
  }
  for(const {i,char} of changes.sort((a,b)=>a.gap-b.gap))
    alternatives.add(text.slice(0,i)+char+text.slice(i+1));
  alternatives.delete(text);
  return {text,alternatives:[...alternatives].slice(0,2),confident:!changes.length&&text===raw&&symbols.every(m=>m[0].cost<.088)};
}

// Confidence describes similarity to these sketches only. Keep the original
// ink and let the writer confirm a transcription before relying on it.
export function recognize(strokes,mode='math') {
  if (!['math','digits','choice','cs'].includes(mode) || !Array.isArray(strokes)
      || !strokes.length || strokes.length>(mode==='cs'?144:36)) return null;
  let n=0;
  for (const path of strokes) {
    if (!Array.isArray(path) || !path.length || (n+=path.length)>24000) return null;
    for (const p of path) if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return null;
  }
  const all=bounds(strokes);
  if (!all.h || !Number.isFinite(all.length) || all.length<1e-8) return null;
  const boxes=strokes.map(path=>bounds([path]));
  if(mode==='cs')return readCS(boxes);
  const symbols=mode==='choice' ? [classify(all,mode)] : stacked(boxes,mode) || row(boxes,mode);
  if (!symbols?.length || symbols.some(s=>!s.length || s[0].cost>.127)) return null;
  const text=symbols.map(s=>s[0].char).join('');
  if (!supported(text,mode)) return null;
  const confident=symbols.every(([first,next])=>!first.uncertain && first.cost<.094 && (!next || next.cost-first.cost>.023));
  const alternatives=[];
  for (const [i,list] of symbols.entries()) {
    for (const m of list.slice(1,3)) {
      if (m.cost>.14 || m.cost-list[0].cost>.045) continue;
      const alt=text.slice(0,i)+m.char+text.slice(i+1);
      if (supported(alt,mode)) alternatives.push({alt,gap:m.cost-list[0].cost});
    }
  }
  return {text,confident,alternatives:alternatives.sort((a,b)=>a.gap-b.gap).slice(0,2).map(a=>a.alt)};
}
