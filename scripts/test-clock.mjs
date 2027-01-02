import assert from 'node:assert/strict';
import {fresh,restore,active,toggle,elapsed,lap,splitTime,countdown,finish,digits} from '../dist/pp-clock-model.js';

const {watch,timer}=fresh();
toggle(watch,0);
lap(watch,1509);
toggle(watch,2100);
lap(watch,3500);
assert.equal(elapsed(watch,4000),2100);
toggle(watch,8000);
lap(watch,10000);
assert.deepEqual(watch.laps,[1509,4100]);
assert.equal(splitTime(watch.laps[0]),'00:01.50');
assert.equal(splitTime(3600000+12340),'01:00:12.34');
assert.equal(digits(359999),'99:59:59');
assert.equal(elapsed(watch,7500),2100);

timer.parts=[4200,1200];
toggle(timer,1000);
assert.equal(countdown(timer,4200999).left,1);
assert.deepEqual(countdown(timer,4201000),{index:1,left:1200000,remaining:1200000,fraction:1});
toggle(timer,4204000);
assert.equal(countdown(timer,9999000).left,1197000);
toggle(timer,10000000);
const resumed=restore(JSON.stringify({...fresh(),watch,timer}));
assert.deepEqual(resumed.watch,watch);
assert.deepEqual(resumed.timer,timer);
assert.equal(countdown(resumed.timer,11197000).remaining,0);
assert.equal(countdown(resumed.timer,21197000).fraction,0);
finish(timer);
assert.equal(active(timer),false);
assert.equal(timer.done,true);
toggle(timer,12000000);
assert.equal(countdown(timer,12000000).remaining,5400000);
assert.equal(timer.done,false);
assert.equal(countdown(timer,12000000).index,0);
for(const raw of ['null','{','{}',JSON.stringify({...fresh(),timer:{...timer,parts:[0]}})])
  assert.deepEqual(restore(raw),fresh());

const series={...fresh().timer,parts:[3,2,1,10]};
toggle(series,100);
assert.equal(countdown(series,5099).index,1);
assert.equal(countdown(series,5100).index,2);
assert.equal(countdown(series,7100).left,9000);
assert.equal(countdown(series,16100).remaining,0);
assert.deepEqual(restore(JSON.stringify({...fresh(),timer:series})).timer,series);
const early={...fresh().timer,parts:[4200,1200],reviewAt:3840000,elapsed:3840000};
assert.deepEqual(countdown(early,1200),{index:1,left:1560000,remaining:1560000,fraction:1});
toggle(early,10000);
assert.equal(countdown(early,10000+1560000).remaining,0);
finish(early);
toggle(early,2000000);
assert.equal(countdown(early,2000000).index,0);
assert.equal(countdown(early,2000000).left,4200000);

console.log('Clock: pause, laps, stage boundaries, early review, restore and replay OK');
