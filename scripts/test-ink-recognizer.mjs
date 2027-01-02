import assert from 'node:assert/strict';
import {recognize} from '../dist/ink-recognizer.js';

// Independent, synthetic pen paths. These check geometry and integration
// contracts and are not a benchmark of real handwriting accuracy.
const glyphs={
  0:[[[30,0],[51,10],[60,30],[60,70],[50,90],[19,90],[0,80],[0,30],[20,10],[30,0]]],
  1:[[[11,2],[12,88]]],
  2:[[[0,20],[10,10],[31,0],[51,8],[54,28],[35,53],[2,88],[66,88]]],
  3:[[[0,20],[20,0],[50,10],[50,20],[42,40],[20,40],[40,50],[50,60],[40,80],[20,90],[0,80]]],
  4:[[[52,0],[0,61],[63,60]],[[43,1],[42,91]]],
  5:[[[61,0],[10,0],[0,38],[30,40],[50,60],[50,79],[43,90],[10,90],[0,80]]],
  6:[[[50,0],[20,0],[11,18],[0,50],[0,81],[20,90],[50,90],[60,80],[60,50],[40,40],[20,40],[0,50]]],
  7:[[[0,0],[68,0],[20,90]],[[20,50],[50,54]]],
  8:[[[30,0],[50,10],[50,30],[30,40],[10,50],[0,61],[0,80],[10,90],[40,90],[60,80],[60,60],[50,50],[30,30],[10,10],[30,0]]],
  9:[[[60,0],[30,0],[10,10],[0,30],[10,40],[30,40],[50,20],[50,0],[40,90]]],
  A:[[[0,90],[52,0]],[[52,1],[82,90]],[[21,50],[70,50]]],
  B:[[[0,0],[0,90]],[[0,0],[30,0],[50,10],[50,30],[30,40],[10,40],[40,50],[60,60],[50,70],[30,90],[0,90]]],
  C:[[[70,10],[50,0],[20,0],[10,10],[0,30],[0,60],[10,80],[30,90],[60,90],[70,70]]],
  D:[[[0,0],[0,90]],[[0,0],[30,0],[50,10],[60,30],[60,70],[40,90],[0,90]]],
  x:[[[0,4],[65,86]],[[62,5],[2,86]]],
  '=':[[[0,23],[62,22]],[[0,63],[66,61]]],
  '-':[[[0,40],[65,42]]],
  '+':[[[0,40],[65,42]],[[30,4],[30,79]]],
  '/':[[[65,0],[0,90]]],
  '.':[[[10,88]]]
};
const place=(char,x,y=0,k=1)=>glyphs[char].map(line=>line.map(([u,v])=>[x+k*u,y+k*v]));
const line=answer=>[...answer].flatMap((char,i)=>place(char,i*95));
function expect(strokes,expected,mode='math') {
  const before=JSON.stringify(strokes);
  const r=recognize(strokes,mode);
  assert.equal(r?.text,expected,expected+' got '+JSON.stringify(r));
  assert.equal(typeof r.confident,'boolean');
  assert.ok(Array.isArray(r.alternatives) && !r.alternatives.includes(expected));
  assert.equal(JSON.stringify(strokes),before);
  return r;
}
for(const c of '0123456789ABCD') {
  const mode=/[A-D]/.test(c)?'choice':'digits';
  expect(glyphs[c],c,mode);
  // Rotation of a device can redisplay the same answer at another scale.
  const transformed=glyphs[c].map(path=>path.map(([x,y])=>[.2+x*.003,.5+y*.003]).reverse()).reverse();
  expect(transformed,c,mode);
}
assert.ok(expect(glyphs[1],'1').confident);
const ambiguous=recognize([[[0,0],[90,0],[0,90],[90,90]]]);
assert.equal(ambiguous?.confident,false);
assert.ok(ambiguous.alternatives.length>0);
for (const answer of ['-12.50','1/2','+34','001101','0123456789']) expect(line(answer),answer,'digits');
for (const answer of ['x=-3.5','2x+1=5','x=1/2','7-4']) expect(line(answer),answer);
expect([...place('x',0),...place('2',80,-24,.46),...place('+',140),...place('4',225)],'x^2+4');
const fraction=[...place('1',35,-66,.65),[[0,0],[80,2]],...place('2',16,12,.65)];
expect(fraction,'1/2');
expect([...place('-',-88,-40),...fraction],'-1/2','digits');
expect([...place('x',-180,-40),...place('=',-92,-40),...fraction],'x=1/2');

for(const bad of [null, [], [[]], [[[1,1]]], [[[2,5],[NaN,1]]], [[[2,4],[3,Infinity]]],
    Array(37).fill([[1,1],[2,2]]),[Array(24001).fill([1,1])],
    [[[0,0],[85,83]]],[[[0,0],[0,100],[25,0],[25,100],[50,0],[50,100],[75,0],[75,100]]],
    [...place('1',0),...place('2',95,155)],line('1..2'),line('1=2=3')])
  assert.equal(recognize(bad),null);
assert.equal(recognize(line('2x'),'digits'),null);
assert.equal(recognize(glyphs[1],'choice'),null);
assert.equal(recognize(glyphs[0],'choice'),null);
assert.equal(recognize(glyphs.A,'digits'),null);
assert.equal(recognize(glyphs[1],'unknown'),null);
console.log('Offline ink recognizer: symbols, scale, fractions, equations and rejection checks passed.');
