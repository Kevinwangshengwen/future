import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseRecord,recordTemplate,recordInstructions} from '../dist/ai-record.js';
import {parseScore} from '../dist/ai-score-parser.js';

const catalog=JSON.parse(readFileSync(new URL('../dist/data/exam-analysis.json',import.meta.url)));
const today='2027-01-02',id='P2-2026-6-A';
const parse=(raw,selected=id)=>parseRecord(raw,selected,catalog,today);
const template=recordTemplate(id,catalog);
const base=parseScore('ai='+id+'&loss=2:1,7:2&time=78&check=10',catalog,today);
assert.ok(recordInstructions.includes('复盘'));
assert.equal(recordTemplate('',catalog).includes('undefined'),false);
for(const key of Object.keys(catalog)) {
  const blank=recordTemplate(key,catalog);
  assert.throws(()=>parse(blank,key),/扣分/);
  assert.equal(parse(blank.replace('扣分：','扣分：无'),null).score,75);
  assert.equal(parse(blank.replace('总分：','总分：75'),key).paper,key);
  assert.equal(parse(blank.replace('Q1：','Q1：扣1分'),null).scores[0],catalog[key][0][0]-1);
}
for (const clean of [
  '第2题扣1分，Q7扣2分，78分钟做完，检查10分钟',
  '第二题扣一分、Q7扣两分；做题时间78分钟；10分钟检查。',
  '总分：72/75\n扣分：Q2:1，7:2\n做题：78\n检查：10',
  '试卷：P2-2026-06-a\n扣分：Q2扣1分，Q7扣2分\n做题：78分钟\n检查：10分钟',
  '2026年6月中国区P2，72分，Q2扣1分，Q7扣2分，答题78分钟，检查10分钟。',
  '```text\r\n试卷：P2-2026-6-A\r\n做题：78\r\n检查：10\r\n扣分：Q2扣1分，Q7扣2分\r\n```',
  '- **试卷**：P2-2026-6-A\n- **做题：** 78 分钟\n- **检查：**10\n- **扣分：** 第2题扣一分，Q7扣两分',
  template.replace('做题：','做题：78').replace('检查：','检查：10').replace('Q2：','Q2：扣1分').replace('Q7：','Q7：扣2分'),
  'https://wk2026.cn/analysis.html#ai='+id+'&score=72&loss=2:1,7:2&time=78&check=10',
  '[核对](https://wk2026.cn/analysis.html#ai='+id+'&loss=2:1,7:2&time=78&check=10)',
  '`ai='+id+'&loss=2:1,7:2&time=78&check=10`'
])assert.deepEqual(parse(clean),base,clean);

assert.equal(parse('试卷：2026年6月中国区 P2\n总分：满分',null).paper,id);
assert.equal(parse('第2、7题各扣1分').score,73);
assert.equal(parse('第2题和第7题各扣1分').score,73);
assert.equal(parse('扣分：无\nQ2：检查时改对，没扣分').notes[1],'检查时改对，没扣分');
assert.equal(parse('总分：75\nQ2：检查时改对，没扣分').score,75);
assert.equal(parse('总分：75\n日期：2026年12月9日').date,'2026-12-09');
assert.equal(parse('做题：60\n检查：0\n满分').check,0);
const draft=parse('试卷：'+id+'\n总分：72\nQ2：扣1分，审题疏漏｜(e) ln√7 抄成 7，注意 x<3\nQ4：一开始算错，检查改对了\nQ7：扣2分，计算失误 | a + b = 5 & 100% #1\n复盘：审题慢。下次先圈条件，最后 10 分钟再查一遍。',null);
assert.equal(draft.causes[1],'审题疏漏');
assert.equal(draft.causes[6],'计算失误');
assert.equal(draft.notes[1],'(e) ln√7 抄成 7，注意 x<3');
assert.equal(draft.notes[6],'a + b = 5 & 100% #1');
assert.equal(draft.notes[3],'一开始算错，检查改对了');
assert.equal(draft.reflection,'审题慢。下次先圈条件，最后 10 分钟再查一遍。');
const opaque='x²=3 &score=75 #ai=evil 1+2 | %20。';
assert.equal(parse('Q2扣1分\nQ2：'+opaque).notes[1],opaque);
assert.equal(parse('Q2扣1分\nQ2：'+opaque).score,74);

for (const bad of [
  '',template,'Q2：没有扣分','Q2：扣0分','复盘：我不确定第几题扣1分',
  '总分：72','总分：72\n扣分：Q2扣1分','总分：72\n扣分：无','总分：满分\nQ2扣1分',
  '扣分：无\nQ2：扣1分','满分\n检查：10','满分\n做题：0','日期：2026-2-29\n满分',
  '试卷：P1-2024-6-base\n满分','试卷：P2-2026-6-A\n试卷：P2-2026-6-A\n满分',
  'Q2扣7分','Q0扣1分','Q11扣1分','Q1扣1分，第一题扣1分','Q2扣1分，Q7不确定',
  '第2、7题扣2分','Q2：扣1分，Q7扣2分','Q2扣1分\nQ2：扣1分',
  '满分\nQ12：测试','Q2扣1分\nQ2：'+('A'.repeat(1001)),
  '满分\n复盘：'+('A'.repeat(4001)),'满分\n没有说明的语句','总分：74\n扣分：Q2扣一分\n总分：74',
  '满分\nQ2：a\nQ2：b','满分\n#ai=abc','```\n满分\n```\n```\n扣分：Q2扣2分\n```'
])assert.throws(()=>parse(bad),Error,bad);
assert.throws(()=>parse('满分',null),/选试卷/);
assert.throws(()=>parse('2026年6月P2，满分',null),/多套/);
console.log('Plain-language score records checked for '+Object.keys(catalog).length+' papers.');

import {parseReport,reportTemplate,reportInstructions} from '../dist/ai-report.js';
const digest=(raw,selected=id)=>parseReport(raw,selected,catalog,today);
const report=`试卷：P2-2026-6-A
成绩：69/75
失分：6分
做题时间：78分钟
检查时间：10分钟
总用时：88分钟
逐题得分：5、6、7、4、6、8、7、9、10、7
【错题记录】
Q1（扣2分）：方法不熟｜长除法，因式分解没有做完
Q4（扣2分）：漏写单位
Q5（扣2分）：审题疏漏｜看错函数的定义域
【做题情况】
Q2：检查发现并改对，没有丢分
检查时间留得不够。

【整卷复盘】
前面耗时太久。

下次先用 70 分钟完成第一遍。 `;
const result=digest(report,null);
assert.deepEqual(result.scores,[5,6,7,4,6,8,7,9,10,7]);
assert.equal(result.score,69);
assert.equal(result.solve,78);
assert.equal(result.check,10);
assert.equal(result.causes[0],'方法不熟');
assert.equal(result.notes[0],'长除法，因式分解没有做完');
assert.equal(result.notes[1],'检查发现并改对，没有丢分');
assert.equal(result.causes[1],'');
assert.equal(result.reflection,report.slice(report.indexOf('【做题情况】')).trim());
assert.ok(reportInstructions.includes('【整卷复盘】'));
assert.deepEqual(digest('第2题扣1分，Q7扣2分，78分钟做完，检查10分钟'),base);
assert.deepEqual(digest('试卷：'+id+'\nQ2：扣一分 扣完还剩 5 分\nQ7扣2分\n78分钟+10分钟检查').scores,base.scores);
assert.deepEqual(digest('ai='+id+'&loss=2:1,7:2&time=78&check=10'),base);
for(const key of Object.keys(catalog)) {
  const blank=reportTemplate(key,catalog);
  assert.equal(blank.includes(key),false);
  assert.equal(digest(blank.replace('成绩：','成绩：满分'),null).paper,key);
  assert.throws(()=>digest(blank,key),/扣分/);
  assert.equal(digest(blank.replace('成绩：','成绩：满分'),null).score,75);
  assert.equal(digest(blank.replace('失分：','失分：0'),null).score,75);
  const one=blank.replace('【错题记录】','【错题记录】\nQ1（扣1分）：漏写单位');
  assert.equal(digest(one,key).scores[0],catalog[key][0][0]-1);
}
for (const variant of [
  report.replace(/^试卷：.*\n/,''),
  report.replace(/逐题得分：.*\n/,''),
  report.replace(/逐题得分：.*\n/,'').replace(/成绩：.*\n失分：.*\n/,''),
  report.replace(/检查时间：.*\n/,''),
  report.replace(/做题时间：.*\n/,''),
  report.replace(/总用时：.*\n/,''),
  report.replace('69/75\n失分：6分','69分/75分｜失分：共扣6分').replace('78分钟\n检查时间：10分钟\n','78分钟，检查时间：10分钟 · '),
  report.replace('【错题记录】\nQ1','错题记录：\n1. Q1').replace('【整卷复盘】\n','【整卷复盘】'),
  report.replace('（扣2分）',''),
  report.replace('试卷：P2-2026-6-A','## 01｜2026年6月 中国区 P2').replace('【错题记录】','### 错题记录')
    .replace('逐题得分：','**逐题得分（Q1—Q10）**\n').replace('【做题情况】','### 做题情况')
    .replace('【整卷复盘】','### 整卷复盘'),
  '```text\n'+report+'\n```'
])assert.deepEqual(digest(variant),result,variant);
for(const invalid of [
  report.replace('69/75','68/75'),report.replace('6分\n做题','7分\n做题'),
  report.replace('78分钟','70分钟'),report.replace('10分钟','11分钟'),report.replace('88分钟','89分钟'),
  report.replace('5、6、7','4、7、7'),report.replace('5、6、7','6、7'),
  report.replace('5、6、7','6、5、7'),report.replace('扣2分','扣3分'),
  report.replace('Q4','Q1'),report.replace('Q4','Q3'),report.replace('Q4','Q11'),
  report.replace('Q2','Q99'),report.replace(id,'P2-2026-1-A'),
  report.replace('（扣2分）','').replace(/逐题得分：.*\n/,''),
  '成绩：69/75\n总用时：78分钟','失分：6分\n【错题记录】\n无',
  '成绩：69/75\n【错题记录】无\n逐题得分：5、6、7、4、6、8、7、9、10、7',
  '成绩：75分钟\n总用时：78分钟',
  '成绩：75\n总用时：0分钟','【错题记录】\nQ2：含糊的描述','【错题记录】\nQ2（扣3分）：抄错\nQ3：没说扣分'
])assert.throws(()=>digest(invalid),Error,invalid);
console.log('Detailed summaries, cross-checks, headings and templates passed.');
