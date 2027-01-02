import assert from 'node:assert/strict';
import {encode,unpack,readingMode,readBits} from '../dist/answer-ink.js';
import {recognize} from '../dist/ink-recognizer.js';
import {needsConfirmation,gradePart} from '../dist/answer-marking.js';

// A stroke crossing another subpart keeps its own origin, even after JSON storage.
for(const path of [[[840,480],[5,0]],[[250,30],[10,-300],[0,-1100]],[[45,18003],[0,19000]]]){
  assert.deepEqual(unpack(JSON.parse(JSON.stringify(encode(path)))),path);
}
assert.deepEqual(unpack(String.fromCharCode(356,276,356,420)),[[100,20],[100,164]]);
assert.equal(readingMode('cs','text'),'cs');
assert.equal(readingMode('cs','code'),'cs');
assert.equal(readingMode('cs','choice'),'choice');
assert.equal(readingMode('P3','number'),'math');
const one=[[3,0],[3,90]],zero=[[40,0],[20,0],[5,20],[0,60],[10,80],[30,90],[50,80],[60,60],[70,30],[60,10],[40,0]];
const column=[one.map(([x,y])=>[x,y+150]),zero];
assert.equal(readBits(column,recognize).text,'01');
assert.equal(readBits([one],()=>({text:'2'})),null);
const a={hand:{answer:column.map(encode),work:[[]]},cells:{'0-0':'0','1-0':'1'}};
const form={kind:'truth',marks:1,given:[[0],[1]]},key={cells:['0','1'],thresholds:[2]};
assert.ok(needsConfirmation(a));
assert.equal(gradePart(form,key,a).score,null);
a.hand.confirmed=true;
assert.equal(gradePart(form,key,a).score,1);
console.log('PASS signed ink storage, old pads, CS routing, ordered bit rows and confirmation');
