// The existing Physics and CS sheets use per-part keys. Other banks supply
// whole questions and official scheme images, with keys for selected MCQs.
export const subjects = Object.freeze({
  P1:'纯数 P1', P2:'纯数 P2', P3:'纯数 P3', P4:'纯数 P4', S1:'统计 S1', M1:'力学 M1',
  'cambridge-maths':'剑桥数学 9709', 'edexcel-further':'爱德思进阶数学',
  addmaths:'附加数学 0606', biology:'生物 0610', chemistry:'化学 0620',
  economics:'经济 0455', esl:'英语第二语言 0510'
});

const isUnit = subject => /^(?:P[1-4]|S1|M1)$/.test(subject);
const advanced = ['cambridge-maths','edexcel-further'];
const paperId = (subject, entry, variant) =>
  [subject,entry.year,entry.month,variant || 'base'].join('-');

async function read(name) {
  const response = await fetch('data/'+name+'.json');
  if (!response.ok) throw Error('题库暂时无法载入');
  return response.json();
}

// Mirror the compact catalogue for browsers without gzip decompression.
async function fallback(subject) {
  const original = /^P[123]$/.test(subject);
  const optional = name => read(name).catch(()=>({}));
  const [past,layout,points,catalog,supplement,files,practice] = await Promise.all([
    original ? read('past-bank') : null, original ? optional('past-layout') : null,
    isUnit(subject) ? optional('exam-analysis') : {},
    original ? {} : read(advanced.includes(subject) ? 'ial-papers' : 'extra-papers'),
    optional('archive-supplement'),optional('extra-downloads'),
    original ? optional('extra-practice-'+subject) : read('extra-practice-'+subject)
  ]);
  const questions = past?.questions.filter(q=>q.stage===subject).map(q=>({
    ...q,pages:layout.questions?.[q.id] || q.pages
  }));
  return {questions,papers:past?.papers.filter(p=>p.stage===subject),
    points,catalog,supplement,files,practice};
}

function images(rows, pdf, start) {
  if (!Array.isArray(rows)) return [];
  return rows.map(([file,w,h,page])=>({pdf,page:page || start,image:[file,w,h]}));
}

export async function loadCatalog(subject) {
  if (!Object.hasOwn(subjects,subject)) throw Error('未知科目');
  const maths = isUnit(subject) || advanced.includes(subject) || subject==='addmaths';
  let pack;
  try { pack = await window.practicePack?.(subject); } catch {}
  if (!pack) pack = await fallback(subject);
  const [[catalog,,supplement,files],practice] = pack.extra ||
    [[pack.catalog,null,pack.supplement,pack.files],pack.practice];
  const papers = new Map(), questions = [], forms = {}, keys = {};
  function add(entry,variant,id,number,pages,markSchemePages,row) {
    if (!pages.length || forms[id]) return;
    const paper = paperId(subject,entry,variant);
    const {year,month} = entry;
    const session = {1:'j',3:'m',6:'s',10:'w'}[month];
    const group = 'Paper'+(isUnit(subject) ? variant || '标准卷' :
      subject==='edexcel-further' ? variant.replace(/[AR]$/,'') : variant[0]);
    if (!papers.has(paper)) {
      const local = files?.[paper];
      const component = isUnit(subject) ? (variant ? variant+' 卷' : '标准卷') :
        subject==='edexcel-further' ? variant : 'Paper '+variant;
      const title = (isUnit(subject) ? subject+' · ' : '')+year+' 年 '+month+' 月 · '+component;
      papers.set(paper,{...entry,...local,id:paper,title,session,group,paper:variant,
        qp:local?.downloadQp || entry.qp || entry.pdf,
        ms:local?.downloadMs || entry.ms || entry.markScheme});
    }
    const choice = subject==='economics' ? /^1/.test(variant) :
      ['biology','chemistry'].includes(subject) && /^[12]/.test(variant);
    const key = choice && typeof row.answer==='string' && /^[A-D]$/.test(row.answer)
      ? {choice:row.answer} : {manual:true};
    if (markSchemePages.length) key.page = markSchemePages[0].sourcePage || markSchemePages[0].page;
    const points = pack.points?.[paper]?.[number-1]?.[0] ?? row.marks;
    const marks = choice ? (row.answer==='Question Discounted' ? 0 : 1) :
      Number.isInteger(points) && points>0 ? points : null;
    const kind = choice ? 'choice' : maths ? 'number' : 'text';
    questions.push({id,paper,number,year,session,group,marks,pages,markSchemePages,
      partMarks:row.partMarks,searchText:row.searchText,
      requiredSections:row.requiredChapters || row.chapters || row.topics || [],
      scopeComplete:row.scopeComplete===true});
    forms[id] = [{label:'',marks,kind}];
    keys[id] = [key];
  }

  // Preserve historical IDs, but use the same variant-aware paper key as
  // the archive. Keep both page numbers for each scheme preview — page for
  // rendering the excerpt and sourcePage for opening the official original.
  const originals = new Map(pack.papers?.map(p=>[p.id,p]));
  for (const q of pack.questions || []) {
    const entry = originals.get(q.paper);
    if (!entry || entry.stage!==subject) continue;
    const pages = q.pages.map(v=>({pdf:v.pdf || entry.pdf,page:v.page,
      crop:v.crop || [0,0,1,1],preview:v.preview}));
    add(entry,entry.variant || '',q.id,q.number,pages,q.markSchemePages || [],q);
  }
  for (const entry of [...(catalog?.[subject] || []),...(supplement?.[subject] || [])]) {
    const paper = paperId(subject,entry,entry.paper);
    const local = files?.[paper];
    for (const row of practice?.[paper] || []) {
      add(entry,entry.paper,paper+'-'+row.n,row.n,
        images(row.q,local?.downloadQp || entry.qp,row.qPage),
        images(row.a,local?.downloadMs || entry.ms,row.aPage),row);
    }
  }
  return {bank:{questions,papers:[...papers.values()]},forms,keys};
}
