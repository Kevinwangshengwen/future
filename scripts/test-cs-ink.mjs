import assert from 'node:assert/strict';
import {recognize} from '../dist/ink-recognizer.js';

// Independently traced block-letter examples, with shuffled stroke order.
const ink={
  0:'30 11 03 06 18 39 58 66 63 51 30',1:'00 09',
  A:'09 40 89|15 75',C:'71 50 20 02 07 29 59 78',D:'00 09|00 40 62 74 66 48 09',
  E:'60 00 09 69|04 54', F:'60 00 09|04 54',
  I:'00 60|30 39|09 69',M:'09 00 45 80 89',O:'30 11 03 06 18 39 58 66 63 51 30',
  P:'09 00 40 61 63 54 04', R:'00 09|00 40 61 63 44 04|24 69',
  T:'00 70|40 49',U:'00 06 18 39 58 67 60'
};
function trace(value){
  const lines=[];
  let x=0,y=0;
  for(const char of value){
    if(char==='\n'){y+=65;x=0;continue}
    if(char===' '){x+=35;continue}
    const parts=ink[char].split('|').map(p=>p.split(' ').map(([a,b])=>[x+5*a,y+5*b]));
    x=Math.max(...parts.flat().map(([a])=>a))+12;
    lines.push(...parts);
  }
  return lines.reverse();
}
for(const value of ['CPU','RAM','ROM','10101001','FACE','F01','CPU RAM','ROM\n1010','TCP','IP']){
  const read=recognize(trace(value),'cs');
  assert.equal(read?.text,value,JSON.stringify({value,read}));
  assert.ok(read.alternatives.length<=2);
}
assert.equal(recognize(trace('0'),'cs').confident,false);
assert.equal(recognize(trace('1'),'digits')?.text,'1');
assert.equal(recognize(trace('A'),'choice')?.text,'A');
for(const paths of [[],[[[1,2]]],[[[NaN,1],[3,4]]],trace('1'.repeat(145))])
  assert.equal(recognize(paths,'cs'),null);
console.log('PASS CS block letters, bits, hexadecimal, lines and uncertain results');
