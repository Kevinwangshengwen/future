import assert from 'node:assert/strict';
import {calculatorAllowed as allowed} from '../dist/pp-tool-rules.js';
for (const subject of ['P1','P2','P3','P4','M1','S1','edexcel-further','cambridge-maths','physics','chemistry','biology','economics']) {
  assert.equal(allowed(subject), true, subject);
  assert.equal(allowed(subject, {}, 'Without using\na calculator, show that'), false);
}
for (const subject of ['cs','esl','other','toString','addmaths',null]) assert.equal(allowed(subject),false);
for (const year of [2019,2024,2025,2026,2027]) {
  for (const paper of ['11','12','13',21,22,23]) {
    assert.equal(allowed('addmaths',{year,paper}),year < 2025 || +paper > 20);
  }
}
for (const paper of [{year:2025},{paper:22},{year:2025,paper:'2x'},{year:2025,paper:'31'}])
  assert.equal(allowed('addmaths',paper),false);
assert.equal(allowed('addmaths',{paper:21,year:2025},'You must not use a calculator.'),false);
console.log('Study tools: calculator availability by subject, paper and question OK');

import {parse} from '../dist/pp-scientific.js';
import {encode,unpack} from '../dist/pp-pen.js';
const calc=(tokens,angle='DEG')=>parse(tokens,{Ans:5,π:Math.PI},angle)(0);
const near=(actual,expected)=>assert(Math.abs(actual-expected)<1e-8,[actual,expected]);
near(calc(['sin(','3','0',')']),.5);
near(calc(['sin(','π','÷','2',')'],'RAD'),1);
near(calc(['sin⁻¹(','0','.','5',')']),30);
near(calc(['5','nCr','2']),10);
near(calc(['﹣','3','²']),-9);
near(calc(['2','(','Ans','+','3',')']),16);
near(calc(['1','⁄','2','+','1','⁄','3']),5/6);
near(calc(['log(','2',',','8',')']),3);
near(calc(['d/dx(','x','²',',','3',')']),6);
near(calc(['∫(','x','²',',','0',',','1',')']),1/3);
assert.throws(()=>calc(['1','÷','0']));
assert.throws(()=>calc(['tan(','9','0',')']));
for(const type of ['b','f','h']){
  const sample=[[270,220,3],[40,-517,15],[150,17300,8]];
  const line=encode(sample,{type,colour:'#fc5511',size:2});
  assert.deepEqual(unpack(JSON.parse(JSON.stringify(line))),sample.map(([x,y])=>[x,y]));
}
console.log('Scientific operations, invalid inputs and styled strokes OK');
