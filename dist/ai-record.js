// Read only explicit score fields. Leave prose, formulas and corrected mistakes intact.
import {parseScore} from './ai-score-parser.js?v=2';

export const causes = ['概念不清','方法不熟','计算失误','审题疏漏','时间不足','步骤不全','其他'];
export const recordInstructions = `每项单独一行，没提到的选填项省略。
试卷：单元、年份月份和卷别
日期：YYYY-MM-DD
做题：做题分钟数，不含检查
检查：检查分钟数
总分：原始分
扣分：按题号列全，如 Q2扣1分，Q7扣2分。其余题按满分。确认整卷满分时写“无”。
Q2：错因｜我的原话整理成的简短备注
复盘：整卷表现、主要问题、下次具体怎么检查
把 Q2 换成实际题号，按题号排序，每题一行。错因可选${causes.join('、')}。不确定错因或检查时改对了，就只写备注。备注里保留小问、算式和纠正过程。扣分只列在“扣分”行，不在备注里再扣一次。
没有总分但扣分完整时可省略总分。只知道非满分的总分时，先问每题扣了几分，不能反推扣分分布。卷别不清、扣分不全、时间有歧义或分数矛盾时，请先问清楚。`;

export function paperName(id) {
  const [unit,year,month,variant]=id.split('-');
  return unit+' '+year+'年'+month+'月'+(variant==='base'?'国际卷':variant==='A'?'中国区A卷':'R卷');
}

export function recordTemplate(id,catalog) {
  const rows = Object.hasOwn(catalog,id) ? catalog[id] : [];
  return ['试卷：'+(rows.length?paperName(id):''),'日期：','做题：','检查：','总分：','扣分：',
    ...rows.map((_,i)=>'Q'+(i+1)+'：'),'复盘：'].join('\n');
}

function fail(message) { throw new Error(message); }
export function compact(s) {
  return s.normalize('NFKC').replace(/\s+/g,'').toUpperCase();
}
export function digits(text) {
  return text.replace(/[零一二两三四五六七八九十]+/g,part=>{
    const d = part.replace(/两/g,'二').replace(/[零一二三四五六七八九]/g,c=>'零一二三四五六七八九'.indexOf(c));
    const ten = /^([1-9]?)十([1-9]?)$/.exec(d);
    return ten ? (ten[1]||'1')+(ten[2]||'0') : /^\d$/.test(d)?d:part;
  });
}
export function identifyPaper(value,id,catalog,today) {
  let name=compact(value).replace(/·/g,'');
  const direct=/^(P[1-4]|M1|S1)-(20\d\d)-(0?[16]|10)-(BASE|A|R)$/.exec(name);
  let paper;
  if (direct) {
    paper=[direct[1],direct[2],+direct[3],direct[4]==='BASE'?'base':direct[4]].join('-');
  } else {
    if (id&&!/(?:P[1-4]|M1|S1)/.test(name)) name=id.split('-')[0]+name;
    if (!/^(?:P[1-4]|M1|S1)?20\d\d年(?:0?[16]|10)月(?:中国区?|国际|主|卷|A|R|P[1-4]|M1|S1)*$/.test(name))
      fail('请先选试卷，或把试卷一行改成完整名称，例如“试卷：P2 2026年6月中国区A卷”。');
    paper=parseScore(name+'，满分',catalog,today).paper;
  }
  if (id && id!==paper) fail('复盘写的是 '+paperName(paper)+'，你选的是 '+paperName(id)+'。请核对试卷。');
  if (!Object.hasOwn(catalog,paper)) fail('找不到这套卷，请核对单元、年月和卷别。');
  return paper;
}
export function plainText(raw) {
  const text = raw.replace(/\r\n?/g,'\n').trim();
  const fence = /^```[^\n`]*\n([\s\S]*?)\n```$/.exec(text);
  if (text.includes('```') && (!fence || fence[1].includes('```')))
    fail('请只复制其中一套卷的记录，从“试卷”一行开始。');
  return (fence?fence[1]:text).trim().replace(/^`([^`\n]*)`$/,'$1');
}

// Escape separators while keeping formulas, non-ASCII text and literal plus signs intact.
export function validateFields(fields,catalog,today) {
  const ordered=new Map([['ai',fields.get('ai')],...fields]);
  const encoded=[...ordered].map(([k,v])=>k+'='+String(v)
    .replace(/%/g,'%25').replace(/&/g,'%26').replace(/\n/g,'%0A')).join('&');
  return parseScore(encoded,catalog,today);
}

export function parseRecord(raw,id,catalog,today) {
  if (typeof raw!=='string'||!raw.trim()) fail('请填写扣分情况，或粘贴 AI 整理好的记录。');
  if (raw.length>65536) fail('内容太长，请一次只录入一套卷。');
  const text=plainText(raw);
  // Old prefill links contain their own paper. Do not apply a stale selection to them.
  if (/^(?:#?ai=|https?:\/\/|\[[^\]\n]*\]\(https?:\/\/)/i.test(text))
    return parseScore(text,catalog,today);

  const fields = new Map(), losses = new Map();
  let full=false;
  function put(key,value,label) {
    if (fields.has(key)) fail(label+'填了两次，请合并成一项。');
    fields.set(key,value);
  }
  function paper(s) {
    put('ai',identifyPaper(s,id,catalog,today),'试卷');
  }
  function lose(q,n) {
    if (losses.has(q)) fail('Q'+q+' 的扣分重复了，请把这道题的扣分合起来只写一次。');
    if (+n===0) fail('Q'+q+' 没有扣分就不用列在扣分里。整卷满分可写“扣分：无”。');
    losses.set(q,n);
  }
  function duration(activity,minutes) {
    const check=activity==='检查';
    put(check?'check':'time',minutes,check?'检查时间':'做题时间');
  }
  function clause(value,inLoss) {
    const s=compact(value);
    if (!s) return;
    let m;
    if (!inLoss) {
      if (/^(?:P[1-4]|M1|S1|20\d\d年)/.test(s)) return paper(s);
      if ((m=/^(?:日期|练习日期|做题日期):?(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})日?$/.exec(s)))
        return put('date',m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0'),'日期');
      if ((m=/^(做题|答题|检查)(?:时间|用时)?(?:\(分钟\))?:?(\d+)(?:分钟|分|MIN)?$/.exec(s)))
        return duration(m[1],m[2]);
      if ((m=/^(\d+)(?:分钟|MIN)(做完|写完|完成|做题|答题|检查)$/.exec(s)))
        return duration(m[2],m[1]);
      if ((m=/^(\d+)(?:分钟|MIN)(?:做完|写完|做题)?\+(\d+)(?:分钟|MIN)检查$/.exec(s))) {
        duration('做题',m[1]);duration('检查',m[2]);return;
      }
      if ((m=/^(?:(成绩|总分|原始分|得分|RAW):?)?(\d+)(分|\/75)?$/.exec(s)) && (m[1]||m[3]))
        return put('score',m[2],'总分');
      if (/^(?:(?:成绩|总分|原始分|得分):?)?满分$/.test(s)) return put('score','75','总分');
    }
    if (/^(?:无|满分|没扣分|没有扣分|全对|0分?)$/.test(s) && inLoss) {full=true;return;}
    const numeric=digits(s);
    m=/^(?:Q|第)?(\d{1,2}(?:题?[和及、](?:Q|第)?\d{1,2})*)题?(各)?(?:扣(?:了)?|丢|减|失|[-−])(\d{1,2})分?$/.exec(numeric);
    if (m) {
      const qs=m[1].split(/题?[和及、](?:Q|第)?/);
      if (qs.length>1&&!m[2]) fail('请分别写每题扣几分，或写“第2、7题各扣1分”。');
      for (const q of qs) lose(+q,m[3]);
      return;
    }
    if (inLoss && (m=/^(?:Q|第)?(\d{1,2})题?:(\d{1,2})分?$/.exec(numeric))) return lose(+m[1],m[2]);
    fail('没读懂“'+value.trim().slice(0,22)+'”。扣分可写“Q2扣1分”，想法请另起一行写“Q2：…”或“复盘：…”。');
  }

  for (const source of text.replace(/^(?:请)?(?:帮我)?(?:登记|录入)(?:一下)?/,'').split('\n')) {
    const line=source.trim().replace(/^[-*•]\s+/,'').replace(/^\*\*([^*：:]+)\*\*([：:])/,'$1$2')
      .replace(/^\*\*([^*：:]+[：:])\*\*/,'$1').trim();
    if (!line) continue;
    const field=/^([^:：]{1,15})[:：](.*)$/.exec(line);
    const label=field?compact(field[1]):'', body=field?field[2].trim():'';
    if (field && !body && /^(?:试卷|卷号|日期|做题|答题|检查|总分|扣分|失分|Q\d{1,2}|第\d{1,2}题|复盘|整卷复盘)$/.test(label)) continue;
    if (label==='试卷'||label==='卷号') {paper(compact(body));continue;}
    if (label==='复盘'||label==='整卷复盘') {put('note',body,'复盘');continue;}
    const question=/^(?:Q(\d{1,2})|第(\d{1,2})题)$/.exec(digits(label));
    if (question) {
      const q=Number(question[1]||question[2]);
      let note=body;
      // Only a leading, separate deduction is a score. Never scan comments for numbers.
      const explicit=/^扣了?\s*([0-9０-９零一二两三四五六七八九十]{1,3})\s*分?(?:[\s,，。;；|｜]+|$)/.exec(note);
      if (explicit) {
        const n=digits(compact(explicit[1]));
        if (!/^\d{1,2}$/.test(n)) fail('请核对 Q'+q+' 的扣分。');
        if (+n) {
          if (/没有扣分|没扣分|未扣分|不扣分/.test(note)) fail('请确认 Q'+q+' 最终扣了几分。检查改对的题只写备注。');
          lose(q,n);note=note.slice(explicit[0].length);
        }
        if (/^(?:Q|第)\s*\d+\s*题?\s*扣/i.test(note)) fail('请把多题扣分写在“扣分”一行，或每道题单独写一行。');
      } else if (/^扣了?\s*[0-9０-９零一二两三四五六七八九十]/.test(note))
        fail('请把 Q'+q+' 的扣分和备注用逗号隔开，例如“Q'+q+'：扣1分，漏写单位”。');
      if (note) put('q'+q,note,'Q'+q+' 备注');
      continue;
    }
    const inLoss=label==='扣分'||label==='失分';
    const list=(inLoss?body:line).replace(/分、(?=(?:第|Q|\d))/gi,'分，');
    for (const part of list.split(/[，,；;。]/)) clause(part,inLoss);
  }
  if (!fields.has('ai')&&id) put('ai',id,'试卷');
  if (!fields.has('ai')) fail('请先选试卷，或在第一行写“试卷：”和完整卷号。');
  if (full) {
    if (losses.size || (fields.has('score')&&+fields.get('score')!==75))
      fail('“扣分：无”表示整卷满分，与填写的分数冲突，请核对。');
    fields.set('score','75');
  }
  if (!losses.size && +fields.get('score')!==75)
    fail('请列全扣分题，例如“扣分：Q2扣1分，Q7扣2分”。满分请写“扣分：无”。');
  if (fields.has('check')&&!fields.has('time')) fail('请补充做题时间，只填检查之前的分钟数。');
  if (losses.size) put('loss',[...losses].map(([q,n])=>q+':'+n).join(','),'扣分');
  for (const q of losses.keys()) {
    const key='q'+q, note=fields.get(key);
    const category=note && /^([^|｜]+)[|｜](.*)$/.exec(note);
    if (category&&causes.includes(category[1].trim())) {
      fields.set('cause'+q,category[1].trim());
      if (category[2].trim()) fields.set(key,category[2].trim());
      else fields.delete(key);
    }
  }
  return validateFields(fields,catalog,today);
}
