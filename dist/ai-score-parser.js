// Pure, local decoding. No storage, account access or navigation.
const causes = ['概念不清','方法不熟','计算失误','审题疏漏','时间不足','步骤不全','其他'];
const invalid = message => { throw new Error(message); };
const formatHint = '请粘贴完整录入链接或以 ai= 开头的文字，也可使用示例中的中文格式。';
function integer(text, min, max, label) {
  if (!/^\d{1,4}$/.test(text) || +text < min || +text > max)
    invalid(label + '应为 ' + min + ' 至 ' + max + ' 的整数。');
  return +text;
}

function put(fields, key, value) {
  if (Object.hasOwn(fields,key)) invalid('字段 ' + key + ' 重复，请每项只填一次。');
  if (!value.trim()) invalid('字段 ' + key + ' 不能为空。');
  fields[key] = value.trim();
}

// Split before decoding, and keep literal '+' in mathematical expressions.
function readFields(source) {
  const out = Object.create(null);
  for (const pair of source.replace(/\r?\n&|&\r?\n/g, '&').split(/[&\n]/)) {
    const field = /^([a-z]+\d*)=(.+)$/s.exec(pair.trim());
    if (!field) invalid(formatHint);
    const [,key,raw] = field;
    if (!/^(?:ai|date|time|check|score|marks|loss|note|(?:q|cause)[1-9]\d?)$/.test(key))
      invalid('有不支持的字段 ' + key.slice(0,24) + '，请按说明填写。');
    let value;
    try { value = decodeURIComponent(raw); }
    catch { invalid('链接编码不完整。请重新复制，备注中的 % 请写成 %25。'); }
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value))
      invalid('内容中有无效字符，请检查后重试。');
    put(out,key,value);
  }
  return out;
}

// Accept a narrow, fully matched shorthand. Never skip an unrecognised clause.
function shorthand(source,catalog) {
  const out = Object.create(null);
  const clean = source.normalize('NFKC').replace(/\s+/g,'').replace(/。$/,'')
    .replace(/^(?:请)?(?:帮我)?(?:登记|录入)(?:一下)?/,'').toUpperCase()
    .replace(/中国区?A卷/g,'A卷').replace(/、(?=(?:Q|第)\d+题?扣)/g,',');
  const header = /^(P[1-4]|M1|S1)?(20\d\d)年(0?[16]|10)月(中国区?|国际|主|A|R)?卷?(P[1-4]|M1|S1)?(中国区?|国际|主|A|R)?卷?[,;]?/.exec(clean);
  if (!header) invalid(formatHint);
  const [prefix,first,year,month,before,last,after] = header;
  if (!!first === !!last || (before && after)) invalid('请写明一个考试单元和一个卷别。');
  const id = (first||last) + '-' + year + '-' + Number(month) + '-';
  const region = before || after;
  if (!region && Object.keys(catalog).filter(k=>k.startsWith(id)).length > 1)
    invalid('该考季有多套试卷，请注明国际卷、中国区 A 卷或 R 卷。');
  out.ai = id + (/^(中国区?|A)$/.test(region)?'A':region==='R'?'R':'base');
  const losses = [];
  const digits = v => v.replace(/两/g,'二').replace(/十([一二三四五六七八九])/g,'1$1')
    .replace(/十/g,'10').replace(/[一二三四五六七八九]/g, ch=>'一二三四五六七八九'.indexOf(ch)+1);
  for (const part of clean.slice(prefix.length).split(/[,;。]/)) {
    let m;
    if (part==='满分') put(out,'score','75');
    else if ((m=/^(?:成绩|总分|得分)?:?(\d+)(?:分|\/75)$/.exec(part))) put(out,'score',m[1]);
    else if ((m=/^(做题|答题|检查)(?:时间|用时)?:?(\d+)分钟$/.exec(part))) put(out,m[1]==='检查'?'check':'time',m[2]);
    else if ((m=/^(?:日期|练习日期):?(\d{4}-\d\d-\d\d)$/.exec(part))) put(out,'date',m[1]);
    else if ((m=/^(?:第|Q)?(\d{1,2}(?:[、和及](?:第|Q)?\d{1,2})*)题?(各)?扣(\d{1,2})分?$/.exec(digits(part)))) {
      const items = m[1].split(/[、和及](?:第|Q)?/);
      if (items.length>1 && !m[2]) invalid('请明确每题各扣多少分。');
      for (const q of items) losses.push(q+':'+m[3]);
    } else invalid(formatHint);
  }
  if (losses.length) out.loss = losses.join(',');
  return out;
}

export function parseScore(text,catalog,today) {
  if (typeof text!=='string' || !text.trim()) invalid('请先粘贴成绩或录入链接。');
  if (text.length>65536) invalid('内容太长，请一次只录入一套卷。');
  const raw = text.trim().replace(/^\[[^\]\n]*\]\((https:\/\/wk2026\.cn\/(?:analysis\.html)?#ai=[^\s]+)\)$/i,'$1');
  const source = raw.replace(/^https:\/\/wk2026\.cn\/(?:analysis\.html)?#(?=ai=)/i,'').replace(/^#(?=ai=)/,'');
  const fields = source.startsWith('ai=') ? readFields(source) : shorthand(source,catalog);
  const paper = fields.ai;
  if (!Object.hasOwn(catalog,paper)) invalid('找不到这套试卷，请核对单元、年月和卷别，如 P2-2026-6-A。');
  const maxima = catalog[paper].map(row=>row[0]);
  const index = str => integer(str,1,maxima.length,'题号')-1;
  const full = maxima.reduce((a,b)=>a+b,0);
  const date = fields.date ?? today;
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0,10)!==date || date < '0001-01-01' || date > today)
    invalid('请使用有效的练习日期 YYYY-MM-DD，不能晚于今天。');
  const solve = fields.time ? integer(fields.time,1,1440,'做题分钟数') : null;
  const check = fields.check ? integer(fields.check,0,1439,'检查分钟数') : null;
  if (check!==null && solve===null) invalid('请同时填写做题时间 time 和检查时间 check。');
  if (solve+(check??0)>1440) invalid('合计用时不能超过 1440 分钟。');

  const declared = fields.score ? integer(fields.score,0,full,'总分') : null;
  if (fields.loss && fields.marks) invalid('扣分 loss 与逐题得分 marks 只能填写一项。');
  let scores = maxima.slice();
  if (fields.marks) {
    const list = fields.marks.split(',');
    if (list.length!==maxima.length) invalid('请按顺序填写全部 '+maxima.length+' 道题的得分。');
    scores = list.map((s,i)=>integer(s.trim(),0,maxima[i],'第 '+(i+1)+' 题得分'));
  } else if (fields.loss) {
    for (const item of fields.loss.split(',')) {
      const m = /^(\d+):(\d+)$/.exec(item.trim());
      if (!m) invalid('扣分请按 题号:扣分 填写，如 loss=1:2,4:2。');
      const i = index(m[1]);
      if (scores[i]!==maxima[i]) invalid('第 '+(i+1)+' 题重复扣分，请合并后填写。');
      scores[i] -= integer(m[2],1,maxima[i],'第 '+(i+1)+' 题扣分');
    }
  } else if (declared!==full) {
    invalid('请补充每题扣分 loss 或全部逐题得分 marks，只有满分可以只填总分。');
  }
  const score = scores.reduce((a,b)=>a+b,0);
  if (declared!==null && score!==declared) invalid('逐题合计 '+score+' 分，与填写的 '+declared+' 分不符，请核对。');
  const notes = scores.map(()=>''), reasons = scores.map(()=>'');
  for (const [key,value] of Object.entries(fields)) {
    const m = /^(q|cause)(\d+)$/.exec(key);
    if (!m) continue;
    const i = index(m[2]);
    if (m[1]==='q') {
      if (value.length>1000) invalid('单题备注请缩短到 1000 字以内。');
      notes[i] = value;
    } else {
      if (!causes.includes(value)) invalid('请选择有效的错因，如计算失误、审题疏漏。');
      if (scores[i]===maxima[i]) invalid('第 '+(i+1)+' 题是满分，请将说明写在备注 q'+(i+1)+' 中。');
      reasons[i] = value;
    }
  }
  const reflection = fields.note ?? '';
  if (reflection.length>4000) invalid('整卷复盘请缩短到 4000 字以内。');
  return {paper,date,scores,solve,check,notes,causes:reasons,reflection,score};
}
