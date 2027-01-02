import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {subjects,loadCatalog} from '../dist/answer-catalog.js';
import {gradePart} from '../dist/answer-marking.js';

// Read the checked-in question bank. Generated packs and extra image
// directories are not available yet when the Pages tests first run.
globalThis.window={};
globalThis.fetch=async url=>{
  if (!/^data\/(past-bank|past-layout|exam-analysis)\.json$/.test(url)) return {ok:false};
  return {ok:true,json:()=>JSON.parse(readFileSync(new URL('../dist/'+url,import.meta.url)))};
};
await assert.rejects(loadCatalog('__proto__'));
let count=0;
for (const unit of ['P1','P2','P3']) {
  const {bank,forms,keys}=await loadCatalog(unit);
  count+=bank.questions.length;
  for (const p of bank.papers) {
    const rows=bank.questions.filter(q=>q.paper===p.id);
    assert.equal(rows.reduce((sum,q)=>sum+forms[q.id][0].marks,0),75,p.id);
    for (const q of rows) {
      assert.equal(forms[q.id][0].kind,'number');
      assert.equal(keys[q.id][0].manual,true);
      assert.equal(typeof q.searchText,'string');
      assert.ok(q.pages.length && q.pages.every(v=>v.pdf===p.qp && v.crop.length===4 && !v.image));
      assert.ok(q.markSchemePages.length && q.markSchemePages.every(v=>(v.sourcePdf || v.pdf)===p.ms));
      const first=q.markSchemePages[0];
      assert.equal(keys[q.id][0].page,first.sourcePage || first.page);
    }
  }
}
assert.equal(count,572);

// Exercise the two compressed pack shapes without relying on live PDF servers.
for (const subject of Object.keys(subjects)) {
  const unit=/^(?:P[1-4]|M1|S1)$/.test(subject);
  const variant=unit?'A':subject==='edexcel-further'?'FP1':'11';
  const id=[subject,2026,6,variant].join('-');
  const supplement={[subject]:[{year:2026,month:6,paper:variant,qp:'paper.pdf',ms:'scheme.pdf'}]};
  const files={[id]:{downloadMs:'local.pdf',printPdf:'print.pdf'}};
  const row={n:1,q:[['a.webp',1300,300,7]],a:[['b.webp',750,200,11]],marks:4,partMarks:[1,3],answer:'B'};
  const practice={[id]:[row,{...row,n:2,marks:undefined,a:[],answer:'A or C'}]};
  const extra=[[{},null,supplement,files],practice];
  window.practicePack=async()=>unit?{extra,points:{[id]:[[5]]}}:{catalog:{},files,practice,supplement};
  const {bank,forms,keys}=await loadCatalog(subject);
  const [a,b]=bank.questions;
  assert.equal(bank.papers[0].ms,'local.pdf');
  assert.equal(bank.papers[0].printPdf,'print.pdf');
  assert.equal(a.paper,id);
  assert.equal(a.id,id+'-1');
  assert.equal(a.pages[0].page,7);
  assert.deepEqual(a.partMarks,[1,3]);
  assert.equal(keys[a.id][0].page,11);
  assert.deepEqual(b.markSchemePages,[]);
  assert.equal(keys[b.id][0].manual,true);
  const choice=['biology','chemistry','economics'].includes(subject);
  const form=forms[a.id][0],key=keys[a.id][0];
  if (choice) {
    assert.equal(form.kind,'choice');
    assert.equal(gradePart(form,key,{choice:'B'}).score,1);
    assert.equal(gradePart(form,key,{choice:'C'}).score,0);
    supplement[subject][0].paper='41';
    const other=id.replace(/11$/,'41');
    practice[other]=[row];
    assert.equal((await loadCatalog(subject)).keys[other+'-1'][0].manual,true);
  } else {
    assert.equal(form.marks,unit?5:4);
    assert.equal(forms[b.id][0].marks,null);
    assert.equal(gradePart(form,key,{text:'B'}).score,null);
  }
}
console.log('PASS: 572 original maths questions, 13 subject adapters, variant IDs and guarded MCQ keys');
