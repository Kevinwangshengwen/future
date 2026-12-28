import {progressStore} from '../dist/progress-sync.js';
import assert from 'node:assert/strict';
class Storage extends Map{
 get length(){return this.size;}
 key(i){return [...this.keys()][i];}
 getItem(k){return this.get(k)??null;}
 setItem(k,v){this.set(k,String(v));}
 removeItem(k){this.delete(k);}
}
const left=new Storage(),right=new Storage(),cloud=new Map();
let rev=0,uid='u1';
const a={user:{id:'u1'},assertOwner(id){assert.equal(id,uid);},
 async rpc(name,p){
 if(name==='pp_progress_since')return [...cloud.values()].filter(r=>r.rev>p.p_after).sort((a,b)=>a.rev-b.rev).slice(0,12);
 const prev=cloud.get(p.p_key);
 if((prev?.rev??0)!==p.p_base)return {...prev,ok:false};
 const row={k:p.p_key,v:p.p_value,rev:++rev};
 cloud.set(row.k,row);return {ok:true,rev};
 }};
const sync=s=>progressStore(a,s,'u1').sync(rev);
const key='pure-quiz-v1:u1:P1:test',row={id:'test',ids:['q1'],updated:5};
left.setItem('pure-account-session-v1','private');
left.setItem('pp.review.v1:u2:x','1');left.setItem('pp.review.v1:guest:x','1');
left.setItem(key,JSON.stringify(row));
for(let i=0;i<24;i++)left.setItem('pp.review.v1:u1:item'+i,i);
await sync(left);assert.equal(rev,25);await sync(right);
assert.equal(right.getItem('pp.review.v1:u1:item23'),'23');assert.equal(right.getItem(key),JSON.stringify(row));
await sync(left);assert.equal(rev,25);
right.setItem(key,JSON.stringify({...row,updated:6}));await sync(right);
left.setItem(key,JSON.stringify({...row,updated:7}));assert(await sync(left));
assert.equal(JSON.parse(left.getItem(key)).updated,6);
assert([...left.keys()].some(k=>k.includes(':conflict:')));
right.removeItem(key);right.setItem('pp.remove.1:u1:pure-quiz-v1:P1:test','1');await sync(right);await sync(left);
assert.equal(left.getItem(key),null);assert.equal(rev,27);
left.setItem(key,JSON.stringify({...row,password:'private'}));await assert.rejects(sync(left));assert.equal(rev,27);
uid='u2';await assert.rejects(sync(right));assert.equal(rev,27);
console.log('PASS two origins, offline drafts, owner isolation, paging, conflicts, privacy & explicit deletes');
