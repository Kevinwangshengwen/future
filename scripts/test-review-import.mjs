import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reviewReceipts,lifetime} from '../dist/ai-request.js';
import {handEntry,importReview} from '../dist/ai-desk.js';
import {reviewPrompt,splitPaper} from '../dist/ai-prompt.js';
const load=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const catalog=JSON.parse(load('data/exam-analysis.json')), id='P1-2026-6-A';
const today='2027-01-02';
const account={user:{id:'fake-user-a',nickname:'dummy'},session:'fake-user-a',
  readSession(){return this.session?{user_id:this.session,access_token:'TEST-ACCESS',refresh_token:'TEST-REFRESH'}:null},
  assertOwner(id){assert.equal(this.session,id)}};
function mockStorage(){
  const map=new Map();
  return {get length(){return map.size},key:i=>[...map.keys()][i],getItem:k=>map.get(k)??null,
    setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
}
let now=Date.parse(today+'T00:00:01Z'),n=0,saved=0;
const options={storage:mockStorage(),account,clock:()=>now,random:()=>'DRAFT-ID-'+(++n)};
const issuer=reviewReceipts(options);
const ticket=issuer.issue(id);
const article=`试卷：P1 2026年6月中国区A卷
复盘时间：${ticket.stamp}
成绩：65/75
失分：10分
做题时间：78分钟
检查时间：4分钟
总用时：82分钟
逐题得分：5、6、1、7、5、8、11、9、4、9
【错题记录】
Q3（扣6分）：方法不熟｜三角形面积，没找出夹角。
Q5（扣2分）：切线和法线
Q9（扣2分）：三角函数图像
【做题情况】
Q2：这题检查时改对，不扣分。
【整卷复盘】
我时间分配得不好。
下次给检查多留五分钟。`;
const parse=(raw=article,session=issuer,t=ticket)=>importReview(raw,session,t,catalog,today);
const result=parse();
assert.equal(result.data.paper,id);
assert.deepEqual(result.data.scores,[5,6,1,7,5,8,11,9,4,9]);
assert.deepEqual([result.data.score,result.data.solve,result.data.check],[65,78,4]);
assert.equal(result.data.causes[2],'方法不熟');
assert.ok(result.data.notes[1].includes('检查时改对'));
assert.ok(result.data.reflection.includes('下次给检查'));
assert.deepEqual(parse('以下是你的复盘。\n```text\n'+article+'\n```').data,result.data);
assert.deepEqual(parse(article.replace('试卷','**试卷**').replace('复盘时间','**复盘时间**')).data,result.data);
assert.deepEqual(parse(article,reviewReceipts(options),null).data,result.data);
assert.throws(()=>parse(article,reviewReceipts({...options,storage:mockStorage()}),null));
assert.throws(()=>parse(article.replace('65/75','66/75')));
assert.throws(()=>parse(article.replace('P1 2026年6月中国区A卷','')));
assert.throws(()=>parse(article.replace('中国区A卷','国际卷')));
assert.throws(()=>parse(article.replace('中国区A卷','')));
assert.throws(()=>parse(article.replace('复盘时间：'+ticket.stamp,'')));
assert.throws(()=>parse(article+'\n复盘时间：'+ticket.stamp));
assert.throws(()=>parse(article,issuer,issuer.issue(id)));
assert.throws(()=>parse(article,issuer,{stamp:ticket.stamp,token:'another-local-draft'}));
const old=parse('ai=P1-2026-6-A&score=65&loss=3:6,5:2,9:2&time=78&check=4',issuer,null);
assert.equal(old.receipt,null);
assert.equal(old.data.score,65);
assert.throws(()=>parse('ai=P1-2026-6-A&score=65&loss=3:6,5:2,9:2&time=78&check=4'));
const save=()=>result.receipt.commit(()=>{saved++});
account.session='fake-user-b';
assert.throws(save);
assert.throws(()=>parse());
account.user={id:'fake-user-b'};
assert.throws(()=>parse(article,reviewReceipts(options),null));
assert.throws(save);
account.user=account.session=null;
const guest=reviewReceipts(options);
assert.throws(()=>parse(article,guest,null));
const local=guest.issue(id);
account.user={id:'fake-user-a'};account.session=account.user.id;
assert.throws(()=>issuer.verify(local.stamp,id));
assert.throws(()=>guest.verify(local.stamp,id));
assert.equal(saved,0);
assert.throws(()=>result.receipt.commit(()=>{throw Error('quota')}),/quota/);
save();assert.equal(saved,1);
assert.throws(save);assert.throws(()=>parse());assert.equal(saved,1);
const expiring=issuer.issue(id);now+=lifetime;
assert.throws(()=>issuer.verify(expiring.stamp,id));
const blank={id,catalog,today,solve:'78',check:'4',full:false,losses:catalog[id].map(()=>''),notes:[],situation:'',summary:''};
assert.throws(()=>handEntry(blank));
assert.equal(handEntry({...blank,full:true}).score,75);
assert.equal(handEntry({...blank,losses:['','','6','','2','','','','2','']}).score,65);
assert.throws(()=>handEntry({...blank,full:true,losses:['1']}));
assert.throws(()=>handEntry({...blank,losses:['6']}));
const paper='P2-2025-1-base',rows=catalog[paper];
const mock=['Pure Practice · Edexcel IAL · '+paper,...rows.map(([max],i)=>'## Q'+(i+1)+' · '+max+' 分 · test\n题面 Test '+(i+1)+'\n评分表 Answer '+(i+1))].join('\n');
const doc=splitPaper(mock,paper,rows);
assert.throws(()=>splitPaper(mock,id,catalog[id]));
assert.throws(()=>splitPaper(mock.replace('## Q3','## Q4'),paper,rows));
const prompt=reviewPrompt(paper,rows,doc,new Set([1,3]),'我用了六十分钟',ticket.stamp);
assert.match(prompt,/题面 Test 1/);assert.match(prompt,/评分表 Answer 3/);
assert.doesNotMatch(prompt,/## Q2 |fake-user|DRAFT-ID|TEST-ACCESS|TEST-REFRESH|#ai=|ai=P[1-4]|%E[0-9A-Z]/);
assert.ok(prompt.includes('试卷：P2 2025年1月国际卷\n复盘时间：'+ticket.stamp));
assert.ok(prompt.includes('我用了六十分钟'));
assert.ok(prompt.indexOf('【错题记录】')<prompt.indexOf('【做题情况】'));
assert.ok(prompt.indexOf('【做题情况】')<prompt.indexOf('【整卷复盘】'));
const ui=load('analysis.html');
for(const file of ['ai-score.js','ai-desk.js'])for(const m of load(file).matchAll(/\$\('([a-z-]+)'\)/g))
  assert.ok(ui.includes('id="ai-'+m[1]+'"'),m[1]);
assert.ok(load('analysis.js').includes('quickEdit.commit(persist)'));
console.log('PASS 65/75 report, clipboard scope, account changes, wrong paper, expiry, retry and single-use confirmation.');
