// No browser permissions or network access. Check the payloads handed to the
// device and the pages in the print layout, including unvisited pages.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {paperActions} from '../dist/paper-actions.js';
for(const script of ['extra-papers','analysis','exam-preview']){
  const code=readFileSync('dist/'+script+'.js','utf8');
  assert.doesNotMatch(code,/打开省纸版/);
  assert.match(code,/打开试卷/);
}
function make(tag){
  return {
    tag,children:[],setAttribute(){},addEventListener(){},
    append(...items){this.children.push(...items);},
    prepend(...items){this.children.unshift(...items);},
    replaceChildren(...items){this.children=items;},
    querySelectorAll(name){return this.children.filter(c=>c.tag===name);},
    remove(){this.removed=true;},
    getContext(){return {};},toBlob(done){done(new Blob(['image']));},
    async decode(){this.decoded=true;}
  };
}
const body=make('body'),tools=make('div'),box=make('dialog');
const life=new AbortController(),url='https://example.test/assets/P3-print.pdf',title='P3';
let shared,copied,prints=0;
const rendered=[];
globalThis.document={body,createElement:make};
globalThis.window=Object.assign(new EventTarget(),{print(){prints++;}});
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{
  share:async data=>{shared=data;},canShare:()=>true,
  clipboard:{writeText:async value=>{copied=value;}}
}});
const actions=paperActions({box,back:make('button'),tools,download:make('button'),title,url,signal:life.signal});
const [print,share]=tools.children;
await share.onclick();
assert.deepEqual(shared,{title,url});
assert.equal(print.disabled,true);
const pdf={
  numPages:15, getData:async()=>new TextEncoder().encode('%PDF-sample'),
  getPage:async n=>({
    getViewport:()=>({width:595,height:842}),
    render(settings){rendered.push([n,settings.intent]);return {promise:Promise.resolve()};}
  })
};
await actions.ready(pdf);
await share.onclick();
assert.equal(shared.files[0].type,'application/pdf');
assert.equal(await shared.files[0].text(),'%PDF-sample');
assert.equal(shared.url,undefined);
navigator.share=async()=>{throw Object.assign(Error(),{name:'AbortError'});};
await share.onclick();
assert.equal(copied,undefined);
delete navigator.share;
await share.onclick();
assert.equal(copied,url);
await print.onclick();
assert.equal(prints,1);
assert.deepEqual(rendered,Array.from({length:15},(_,i)=>[i+1,'print']));
const result=body.children[0];
assert.equal(result.querySelectorAll('img').length,15);
assert(result.querySelectorAll('img').every(img=>img.decoded));
await print.onclick();
assert.equal(prints,2);
assert.equal(rendered.length,15);
life.abort();
assert(result.removed);
console.log('PASS full-document printing, native PDF sharing, cancellation, clipboard and cleanup');
