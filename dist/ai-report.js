// The report is both readable on its own and directly importable.
// Keep validation in the same code path as link imports and short dictation.
import {causes,compact,digits,identifyPaper,paperName,parseRecord,plainText,validateFields} from './ai-record.js?v=1';

export const reportInstructions = `请只输出一份可以直接粘贴的中文复盘稿，不附录入链接、试卷编号或程序代码。按以下顺序，每项单独一行。用实际内容替换说明文字，缺少的选填项整行省略。
试卷：单元 年份月份卷别（卷别写国际卷、中国区A卷或R卷）
成绩：原始分/75
失分：共扣几分
做题时间：整数分钟
检查时间：整数分钟
总用时：整数分钟
逐题得分：按 Q1 到最后一题列出实得整数分，以顿号隔开
【错题记录】
Q1（扣2分）：方法不熟｜知识点、出错的具体步骤、原因和下次怎么检查
【做题情况】
Q2：遇到的困难、检查时发现什么、怎样改对
写整体用时和考场表现。
【整卷复盘】
第一段用我的口吻总结这次最主要的问题和做得好的地方。
第二段写下一次具体如何调整。
上面的题号、扣分、错因仅演示写法。按实际题号排序，同一题的扣分合并，注明小问。错因可选${causes.join('、')}，不确定时省去类别和竖线。检查改对、没扣分但耗时的题写入做题情况。整卷满分写“成绩：满分”，错题记录写“无”。
成绩、失分和逐题得分必须相符。只有掌握了每题的实得分或有完整的扣分明细与题目满分时，才写逐题得分。只知道一个非满分总分时先问扣分分布。做题时间不含检查，两者相加才是总用时。不要编造日期、时间、扣分、感受或原因。`;

export function reportTemplate(id,catalog) {
  const rows=Object.hasOwn(catalog,id)?catalog[id]:[];
  return ['试卷：'+(rows.length?paperName(id):''),'成绩：','失分：','做题时间：','检查时间：','总用时：',
    '逐题得分：','','【错题记录】','','【做题情况】','','【整卷复盘】',''].join('\n');
}

function fail(s) {throw new Error(s);}
function clean(line) {
  return line.trim().replace(/^#{1,6}\s+/,'').replace(/^[-*•]\s+/,'')
    .replace(/^\d{1,2}[.、]\s*(?=(?:Q\d|第))/i,'')
    .replace(/\*\*([^*\n]+)\*\*/g,'$1').trim();
}
function number(raw,label) {
  const time=/^(?:做题|答题|检查|总用时)/.test(label);
  const n=digits(compact(raw)).replace(time?/(?:分钟|分|MIN)$/:/分$/,'');
  if (!/^\d{1,4}$/.test(n)) fail('请用整数填写“'+label+'”。');
  return Number(n);
}
function linesOf(text) {
  // Older summaries sometimes put all timing fields on the same line.
  return text.split('\n').map(clean).flatMap(line=>{
    const inline=/^(【(?:错题记录|做题情况|整卷复盘)】\s*[:：]?|(?:错题记录|做题情况|整卷复盘)\s*[:：])\s*(\S.*)$/.exec(line);
    if (inline) return [inline[1].trim(),inline[2]];
    if (/^(?:成绩|原始分|总分|失分|做题时间|检查时间|总用时|做题|检查)[：:]/.test(line))
      return line.split(/(?=(?:成绩|原始分|总分|失分|做题时间|检查时间|总用时|做题|检查)\s*[:：])/)
        .map(s=>s.replace(/[\s，,；;｜|·]+$/,''));
    return [line];
  });
}
function marksList(value) {
  const items=value.normalize('NFKC').trim().replace(/。$/,'').split(/\s*[,、;]\s*|\s+/);
  if (!items.every(x=>/^\d{1,2}分?$/.test(x))) fail('逐题得分请按题号顺序填写，例如“5、6、7”，中间不要空题。');
  return items.map(x=>parseInt(x,10));
}
function readQuestion(line) {
  const row=/^(?:Q\s*([0-9０-９]{1,2})|第\s*([0-9０-９一二三四五六七八九十]{1,2})\s*题)(?![0-9０-９])\s*(.*)$/i.exec(line);
  if (!row) return null;
  const q=Number(digits(compact(row[1]||row[2])));
  let text=row[3].trim();
  const score=/[（(]\s*(?:扣(?:了)?|失|丢|[-−])\s*([0-9０-９一二两三四五六七八九十]{1,3})\s*分?\s*[)）]/.exec(text)
    || /(?:^|[｜|：:·])\s*扣(?:了)?\s*([0-9０-９一二两三四五六七八九十]{1,3})\s*分(?=$|[，,。：:｜|\s])/.exec(text);
  const lost=score?number(score[1],'Q'+q+' 扣分'):null;
  if (score) text=text.replace(score[0],'');
  return {q,lost,text:text.replace(/^[\s.。、,，：:｜|·—-]+|[\s：:｜|·—]+$/g,'')};
}

export function parseReport(raw,id,catalog,today) {
  if (typeof raw!=='string'||raw.length>65536) return parseRecord(raw,id,catalog,today);
  const text=plainText(raw);
  if (/^(?:#?ai=|https?:\/\/|\[[^\]\n]*\]\(https?:\/\/)/i.test(text) ||
      !/^[\s*#•-]*(?:【?(?:错题记录|做题情况|整卷复盘)|逐题得分|总用时|失分\s*[:：]\s*\d+分|Q\d+\s*[（(]扣)/im.test(text))
    return parseRecord(text,id,catalog,today);
  const fields=new Map(), errors=new Map(), notes=new Map();
  const sections={错题记录:[],做题情况:[],整卷复盘:[]};
  let section='', last=null, pendingMarks=false, noErrors=false;
  function set(key,value,label) {
    if (fields.has(key)) fail('“'+label+'”写了两次，请每项只填一次。');
    fields.set(key,value);
  }
  function addNote(q,value) {
    if (value) notes.set(q,[notes.get(q),value].filter(Boolean).join('\n'));
  }
  for (const line of linesOf(text)) {
    if (!line) {
      if (section==='整卷复盘'&&sections[section].at(-1)) sections[section].push('');
      continue;
    }
    const heading=/^(?:[一二三123][、. ]\s*)?[【\[]?(错题记录|做题情况|整卷复盘)[】\]]?\s*[：:]?$/.exec(line);
    if (heading) {section=heading[1];last=null;pendingMarks=false;continue;}
    if (/^[-—]{3,}$/.test(line)) continue;
    const title=/^\d{1,2}\s*[|｜]\s*(.*)$/.exec(line);
    if (title || (!section&&/^(?:P[1-4]|M1|S1|20\d\d年)/i.test(line))) {
      set('ai',identifyPaper(title?title[1]:line,id,catalog,today),'试卷');continue;
    }
    const item=/^(试卷|卷号|练习日期|日期|成绩|原始分|总分|失分|总失分|做题时间|做题|答题时间|检查时间|检查|总用时|逐题得分)(?:[（(][^）)]*[）)])?\s*[：:]\s*(.*)$/.exec(line);
    if (item || /^逐题得分(?:[（(][^）)]*[）)])?$/.test(line)) {
      const label=item?item[1]:'逐题得分', body=item?item[2].trim():'';
      pendingMarks=label==='逐题得分'&&!body;
      if (!body) continue;
      if (label==='试卷'||label==='卷号') set('ai',identifyPaper(body,id,catalog,today),label);
      else if (label.endsWith('日期')) set('date',compact(body),label);
      else if (['成绩','原始分','总分'].includes(label))
        set('score',/^满分(?:[（(]75[）)])?$/.test(body)?75:number(compact(body).replace(/\/75分?$/,''),label),label);
      else if (label.endsWith('失分')) set('totalLost',body==='无'?0:number(body.replace(/^(?:共扣|扣|共)/,''),label),label);
      else if (label==='总用时') set('totalTime',number(body,label),label);
      else if (label==='逐题得分') set('marks',marksList(body),label);
      else set(label.startsWith('检查')?'check':'time',number(body,label),label);
      continue;
    }
    if (pendingMarks) {set('marks',marksList(line),'逐题得分');pendingMarks=false;continue;}
    if (section==='整卷复盘') {sections[section].push(line);continue;}
    if (section==='做题情况') sections[section].push(line);
    const record=readQuestion(line);
    if (record) {
      const {q,lost,text:note}=record;
      if (section==='错题记录'||lost>0) {
        if (errors.has(q)) fail('Q'+q+' 出现两次，请合并小问并写这道题的总扣分。');
        errors.set(q,lost);
        last=q;
      }
      addNote(q,note);continue;
    }
    if (section==='做题情况') continue;
    if (section==='错题记录'&&last!==null) {addNote(last,line);continue;}
    if (section==='错题记录'&&/^无[。.]?$/.test(line)) {noErrors=true;continue;}
    if (line==='满分') {set('score',75,'成绩');continue;}
    fail('无法识别“'+line.slice(0,24)+'”。请把错题写成“Q2（扣1分）：具体原因”，其余感受放在【做题情况】下。');
  }

  if (!fields.has('ai')&&id) fields.set('ai',id);
  const paper=fields.get('ai');
  if (!Object.hasOwn(catalog,paper)) fail('请先选择试卷，或在第一行填写完整卷号。');
  const rows=catalog[paper];
  const full=rows.reduce((n,row)=>n+row[0],0);
  const score=fields.get('score'),lost=fields.get('totalLost'),marks=fields.get('marks');
  fields.delete('totalLost');
  if (lost!=null) {
    if (lost>full||score!=null&&score+lost!==full) fail('成绩和失分相加应为 '+full+' 分，请核对。');
    fields.set('score',full-lost);
  }
  if (marks && marks.length!==rows.length) fail('这套卷有 '+rows.length+' 题，请按顺序列全逐题得分，或仅填写各错题扣分。');
  if (noErrors && (errors.size || fields.has('score')&&fields.get('score')!==full ||
      marks?.some((mark,i)=>mark!==rows[i][0])))
    fail('错题记录写了“无”，但分数还有扣分，请核对。');
  const deductions=[];
  for (const [q,n] of errors) {
    if (!rows[q-1]) fail('这份试卷没有 Q'+q+'，请核对题号。');
    if (marks) {
      const diff=rows[q-1][0]-marks[q-1];
      if ((n!=null&&diff!==n)||diff===0) fail('Q'+q+' 的逐题得分与错题记录不符，请核对。');
    } else {
      if (!n) fail('请写出 Q'+q+' 扣了多少分。检查后改对的题写在【做题情况】里。');
      deductions.push(q+':'+n);
    }
  }
  if (marks) fields.set('marks',marks.join(','));
  else if (deductions.length) fields.set('loss',deductions.join(','));
  else if (fields.get('score')!==full) fail('请列出逐题得分或每道错题的扣分。整卷满分可以只填“成绩：满分”。');

  const total=fields.get('totalTime'),time=fields.get('time'),check=fields.get('check');
  fields.delete('totalTime');
  if (total!=null) {
    if (!total||total>1440||time!=null&&check!=null&&time+check!==total||time>total||check>=total)
      fail('做题时间加检查时间应等于总用时，请核对分钟数。');
    if (time!=null) fields.set('check',total-time);
    else if (check!=null) fields.set('time',total-check);
    else sections.做题情况.unshift('总用时 '+total+' 分钟');
  }
  if (fields.has('check')&&!fields.has('time')) fail('请补充做题时间或总用时，方便核对检查时间。');
  for (const [q,note] of notes) {
    const category=/^([^|｜\n]+)[|｜]([\s\S]*)$/.exec(note);
    if (errors.has(q)&&category&&causes.includes(category[1].trim())) {
      fields.set('cause'+q,category[1].trim());
      if (category[2].trim()) fields.set('q'+q,category[2].trim());
    } else fields.set('q'+q,note);
  }
  const summary=['做题情况','整卷复盘'].filter(s=>sections[s].length)
    .map(s=>'【'+s+'】\n'+sections[s].join('\n').trim()).join('\n\n');
  if (summary) fields.set('note',summary);
  return validateFields(fields,catalog,today);
}
