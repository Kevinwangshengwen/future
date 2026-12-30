// Deterministic release invariants. No network, accounts or timing assertions.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {homeUI,packageControls} from './page-assets.mjs';
import {ContinuousPdfViewer} from '../dist/continuous-pdf.js';

const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const source=read('ui-release-r15.js');
const home=homeUI(source);
assert(home.length < source.length*0.75);
assert(home.includes('installTonePicker(toolbar)'));
assert(!home.includes('openPdf(row'));
new Function(home.replace('export default async','async'));
const bundled=new Map();
const page=packageControls(read('extra-papers.html'),read,(k,v)=>bundled.set(k,v));
assert.equal(bundled.size,1);
for(const [path,body] of bundled){
  assert(page.includes(path));
  assert(body.includes(read('pp-shell.js')));
  assert(body.includes(read('reading-mode.js')));
  new Function(body);
}
const requests=[];
const window={};
const context={window,URL,URLSearchParams,location:new URL('https://example.test/extra-papers.html?subject=physics&view=archive'),
  navigator:{connection:{saveData:true}},fetch:async url=>{requests.push(url);return {ok:false}}};
runInNewContext(read('practice-start.js'),context);
await window.practicePack('archive-physics');
assert.equal(requests.length,1);
assert.match(requests[0],/^data\/start-archive-physics\.json\.gz/);

// The eviction budget applies only to retained pages. A large visible page
// must survive a trim, and leaving the document must release all canvases.
Object.defineProperty(globalThis,'navigator',{value:{deviceMemory:4},configurable:true});
const container={addEventListener(){},removeEventListener(){},replaceChildren(){}};
const viewer=new ContinuousPdfViewer({container});
const frames=[];
for(let i=0;i<10;i++){
  const section={dataset:{renderWidth:'360'}};
  const canvas={width:1000,height:1200,remove(){this.removed=true}};
  frames.push(canvas);
  if(i===0)viewer.visible.add(section);
  viewer.painted.set(section,{canvas,width:360,page:{}});
}
viewer.pageWidth=360;
viewer.trim();
assert.equal(viewer.painted.size,4);
assert(!frames[0].removed && !frames[9].removed && frames[1].removed);
viewer.destroy();
assert(frames.every(c=>c.removed && c.width===1 && c.height===1));
console.log('PASS lean offline cover, control bundle, archive deduplication and bounded PDF retention');
