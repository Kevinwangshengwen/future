import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {scoreFromInput, total, losses} from '../dist/exam-stats.js';

const papers=JSON.parse(readFileSync(new URL('../dist/data/exam-analysis.json',import.meta.url),'utf8'));
function field(max,value='',valid=true){
  return {max:String(max),value:String(value),valueAsNumber:value===''?NaN:Number(value),validity:{valid}};
}
for(const [paper,rows] of Object.entries(papers)){
  const fields=rows.map(([max])=>field(max));
  const attempt=(draft=false)=>({paper,draft,questions:fields.map(f=>({score:scoreFromInput(f,draft)}))});
  assert.equal(total(attempt()),75,paper);
  assert.ok(attempt(true).questions.every(q=>q.score===null),paper);
  for(const i of [0,1]){
    const [max]=rows[i];
    fields[i]=field(max,max-1);
  }
  assert.equal(total(attempt()),73,paper);
  assert.equal(losses([attempt()],papers).missed,2,paper);
  assert.equal(attempt(true).questions.filter(q=>q.score!==null).length,2,paper);
  fields[0]=field(rows[0][0]);
  assert.equal(total(attempt()),74,paper);
}
for(const draft of [true,false]){
  assert.equal(scoreFromInput(field(8,0),draft),0);
  assert.equal(scoreFromInput(field(8,8),draft),8);
  // A partial number such as "-" can have an empty value with badInput set.
  for(const v of ['',-1,2.5,9])assert.equal(scoreFromInput(field(8,v,false),draft),null);
}
console.log('PASS blank, partial, zero, cleared and draft scores across',Object.keys(papers).length,'papers');
