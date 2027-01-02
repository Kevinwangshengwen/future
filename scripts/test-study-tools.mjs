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

import {createFormula} from '../dist/pp-formula.js';
const input=createFormula();
function evaluate(seq){
  input.clear();
  for(const k of seq){
    if(k==='▲'||k==='▼')input.vertical(k);
    else input.input(k);
  }
  return calc(input.tokens());
}
near(evaluate(['▭/▭','1','▼','2','▶','+','1','▭/▭','3']),5/6);
near(evaluate(['√','▭/▭','1','▼','4']),.5);
near(evaluate(['Σ','x','x²','▶','1','▶','5']),55);
assert.equal(input.hasX(),false);
const old=input.snapshot();
near(evaluate(['Σ','x','▼','1','▲','3']),6);
near(evaluate(['∫','x','x²','▶','0','▶','1']),1/3);
near(evaluate(['d/dx','x','x²','▶','3']),6);
near(evaluate(['a b/c','1','▶','2','▼','3']),5/3);
near(evaluate(['logₐ','2','▶','8']),3);
near(evaluate(['2','xʸ','3','▶','x²']),64);
near(evaluate(['ˣ√','3','▶','(−)','8']),-2);
assert.throws(()=>evaluate(['▭/▭','5']),/分母/);
assert.throws(()=>evaluate(['Σ','x','▶','1']),/上限/);
input.restore(old);
near(calc(input.tokens()),55);
console.log('Natural entry, cursor movement, validation and recall OK');
