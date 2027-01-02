// Split a question only if its printed subparts account for the entire mark.
// Keep the order stable for the answer/mark IDs saved in the desk.
export function printedParts(text, marks) {
  if (!text || !Number.isInteger(marks)) return null;
  const parts=[];
  for (const line of text.split(/\r?\n/)) {
    const sub=/^\s*\(([a-h])\)(?=\s|$)/.exec(line);
    if (sub) {
      if (sub[1] !== 'abcdefgh'[parts.length]) return null;
      parts.push({label:sub[0].trim(),marks:0});
    }
    const point=/^\s*\((\d{1,2})\)\s*$/.exec(line);
    if (point && parts.length) parts.at(-1).marks+=Number(point[1]);
  }
  return parts.length>1 && parts.every(p=>p.marks>0) &&
    parts.reduce((n,p)=>n+p.marks,0)===marks ? parts : null;
}
export function structure(data,reviewed={}) {
  for(const q of data.bank.questions){
    const prior=data.forms[q.id][0],key=data.keys[q.id][0];
    if(prior.kind==='choice')continue;
    const parts=reviewed[q.id] || q.partMarks || printedParts(q.searchText,q.marks);
    if(!parts?.length || !parts.every(p=>Number.isInteger(p.marks)&&p.marks>0)
      || parts.reduce((n,p)=>n+p.marks,0)!==q.marks)continue;
    data.forms[q.id]=parts.map(({label,marks,value,dp,sf,unit})=>({
      label,marks,kind:prior.kind,checkable:value!=null,dp,sf,unit
    }));
    data.keys[q.id]=parts.map(p=>p.value==null?key:{math:p,page:key.page});
  }
}

// Compare terminating decimals and rational values exactly. Never execute user expressions.
function rational(text){
  const m=/^([+-]?)(?:(\d{1,22})\s*\/\s*(\d{1,22})|(\d{1,22})(?:\.(\d{1,20}))?|\.(\d{1,20}))$/.exec(text);
  if(!m)return;
  const digits=m[5]||m[6]||'';
  const denominator=m[3]?BigInt(m[3]):10n**BigInt(digits.length);
  if(!denominator)return;
  const top=BigInt(m[2]||(m[4]||'0')+digits);
  return [m[1]==='-'?-top:top,denominator];
}
const normalized=v=>String(v??'').replace(/[−–]/g,'-').replace(/⁄|÷/g,'/').trim();
export function compareScalar(raw,expected) {
  let s=normalized(raw);
  const assignment=/^([A-Za-zΑ-ω]+)\s*=\s*/.exec(s);
  if(assignment){
    if(assignment[1]!==expected.variable)return 'unknown';
    s=s.slice(assignment[0].length);
  }
  if(expected.unit){
    const unit=normalized(expected.unit).replaceAll('²','^2').replaceAll('³','^3');
    s=s.replaceAll('²','^2').replaceAll('³','^3');
    if(unit==='£'&&s.startsWith(unit))s=s.slice(1).trim();
    else if(s.endsWith(unit))s=s.slice(0,-unit.length).trim();
  }
  const a=rational(s),b=rational(normalized(expected.value));
  if(!a||!b)return 'unknown';
  if(a[0]*b[1]!==a[1]*b[0])return 'different';
  const sf=s.replace(/^[+-]/,'').replace('.','').replace(/^0+/,'').length;
  if(expected.fraction){
    if(!s.includes('/'))return 'fraction';
    let [x,y]=a;
    while(y)[x,y]=[y,x%y];
    if(x!==1n&&x!==-1n)return 'fraction';
  }
  if((expected.dp!=null && (s.includes('/')||(s.split('.')[1]?.length||0)!==expected.dp)) ||
    (expected.sf!=null && (s.includes('/')||sf!==expected.sf && !(s===expected.value&&/0$/.test(s)&&!s.includes('.')))))return 'precision';
  return 'match';
}
export function checkScalar(text,key,max) {
  const how=compareScalar(text,key);
  const ref=key.unit==='£'?'£'+key.value:key.value+(key.unit?' '+key.unit:'');
  const detail=key.dp!=null?'保留 '+key.dp+' 位小数':key.sf!=null?'保留 '+key.sf+' 位有效数字':'';
  const reason=({
    match:'数值正确',fraction:'数值相同，请用最简分数',precision:'数值相同，请检查精度',different:'数值与参考结果不同',
    unknown:'请对照评分表检查答案的形式和单位'
  })[how];
  // A result alone cannot establish method marks. Units may be printed on the paper.
  const definitive=max===1 && !key.unit && ['match','different'].includes(how);
  return {max,score:definitive?Number(how==='match'):null,review:!definitive,comparison:how,
    reason:[reason,'参考结果 '+ref,detail,!definitive&&(key.unit?'请核对单位与步骤':'请核对过程分')].filter(Boolean).join('。')};
}
