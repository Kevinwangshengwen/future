import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseScore} from '../dist/ai-score-parser.js';
import {AI_PROMPT} from '../dist/ai-prompt.js';

const catalogue = JSON.parse(readFileSync(new URL('../dist/data/exam-analysis.json',import.meta.url),'utf8'));
const today = '2027-01-01';
const parse = value => parseScore(value,catalogue,today);
const publicAsset = file => readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const papers = JSON.parse(publicAsset('ai-papers.json')).papers;
assert.deepEqual(papers,Object.fromEntries(Object.entries(catalogue).map(([id,rows])=>[id,rows.map(row=>row[0])])));
// Existing numeric bookmarks remain readable, but new guides must not instruct
// a model to send a program string or a prefilled URL to a student.
assert.equal(parse('https://wk2026.cn/analysis.html#ai=P2-2024-6-base&score=72&loss=2:1,7:2&time=61&check=14').score,72);
for(const guide of [AI_PROMPT, publicAsset('llms.txt'), publicAsset('ai.html'), publicAsset('index.html')]){
  assert.doesNotMatch(guide,/analysis[.]html#ai=|ai=P[1-4]-|&loss=/);
  assert.match(guide,/复盘/);
}
const prefix = 'ai=P2-2026-6-A&';
const example = prefix+'score=72&loss=1:2,5:1&time=65&check=10';
const s = parse(example);
assert.deepEqual(s.scores,[5,6,7,6,7,8,7,9,10,7]);
assert.equal(s.score,72);
assert.equal(s.solve,65);
assert.equal(s.check,10);
assert.equal(s.date,today);
for (const form of [
  '#'+example, 'https://wk2026.cn/analysis.html#'+example,example.replaceAll('&','\n'),
  '[核对成绩](https://wk2026.cn/analysis.html#'+example+')',
  prefix+'marks='+s.scores.join(',')+'&time=65&check=10',
  '2026年6月中国区P2，72分，Q1扣2分，Q5扣1分，答题65分钟，检查10分钟。',
  'P2 2026年6月中国区 A 卷，72/75，第一题扣两分，第五题扣一分，做题65分钟，检查10分钟'
]) assert.deepEqual(parse(form),s);
assert.equal(parse('2026年6月中国区P2，72分，第1、2、3题各扣1分').score,72);
assert.equal(parse('P1 2024年6月 R卷，满分').paper,'P1-2024-6-R');
assert.equal(parse('2024年10月国际卷P1，满分').paper,'P1-2024-10-base');
const notes = parse(example+'&q1=1+2%3D3%26x%25&cause1=计算失误&note='+encodeURIComponent('试卷\nπ/2')+'&date=2024-02-29');
assert.equal(notes.notes[0],'1+2=3&x%');
assert.equal(notes.causes[0],'计算失误');
assert.equal(notes.reflection,'试卷\nπ/2');
assert.equal(notes.date,'2024-02-29');
for (const [key,questions] of Object.entries(catalogue)) {
  const max = questions.map(row=>row[0]);
  assert.deepEqual(parse('ai='+key+'&score=75').scores,max);
  assert.equal(parse('ai='+key+'&marks='+max.map(()=>0)+'&score=0').score,0);
}
for (const invalid of [
  'score=71', 'loss=1:2&score=70', 'score=75&score=75','loss=1:2&loss=1:2',
  'loss=1:2&marks=1', 'loss=1:1,01:1','loss=0:1','loss=11:1','loss=1:8','loss=-1:2',
  'loss=1:0','loss=1:2,', 'marks=1,2', 'marks=8,6,7,6,7,8,7,9,10,7',
  'score=75&date=2027-01-02','score=75&date=2026-02-29','score=75&time=0',
  'score=75&time=1440&check=1','score=75&check=1', 'score=75&time=1.1',
  'score=75&q11=x', 'score=75&cause1=其他','loss=1:2&cause1=?', 'score=75&note=%xx',
  'score=75&note=','score=75&q1='+'x'.repeat(1001),'score=75&note=%00',
  'score=75&owner=xxx','score=75&save=1','score=75&__proto__=bad','score=75&',
  'score=75&ai=P2-2026-6-A', 'loss=1:2,2:3&score=7e1'
]) assert.throws(()=>parse(prefix+invalid),Error,invalid);
for (const invalid of [
  null,'','ai=constructor&score=75','ai=P1-1900-1-A&score=75',
  'https://other.example/analysis.html#'+example,'2026年6月P2，满分',
  '2026年6月中国区P2，第1、2题扣2分','2026年6月中国区P2，满分，其他内容'
]) assert.throws(()=>parse(invalid),Error,String(invalid));
console.log('AI score parser checks passed');
