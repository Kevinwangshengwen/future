import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {organize,mix,splitInput} from '../dist/vocab/entries.js';
import {lookup} from '../dist/vocab/dict.js';
const original=globalThis.fetch;
globalThis.fetch=async url=>new Response(await readFile(url));
try {
  const known=new Map([['charge',{word:'charge',senses:['n. 电荷'],counts:[3,1,7]}]]);
  const list=await organize('1. significant\n2. redundancy\nABANDON, sufficient, appropriate\nsignificant\nin terms of\ntake into account\nconsequences\ncharge\nhello 你好\nxxyyzz',known);
  assert.equal(list.rows.length,11);
  assert.equal(list.duplicates,1);
  assert.deepEqual(list.rows[8].senses,['n. 电荷']);
  assert.deepEqual(list.rows[8].counts,[3,1,7]);
  assert.equal(list.rows[7].word,'consequence');
  assert.equal(list.rows[6].word,'take into account');
  assert.equal(list.rows[9].senses[0],'你好');
  assert.deepEqual(list.rows[10].senses,[]);
  assert.deepEqual((await organize('in charge of significant charge',known)).rows.map(x=>x.word),['in charge of','significant','charge']);
  assert.equal(splitInput(' 1） apple，chair；pear').length,3);
  assert.equal((await lookup('charge')).senses.length,2);
  assert.equal(new Set(mix(list.rows)).size,11);
  assert.equal((await readFile('dist/index.html','utf8')).match(/href="words.html"/g)?.length,1);
  for(const page of ['past','books','cs-bank','physics-bank','extra-papers','analysis','answer']){
    const text=await readFile('dist/'+page+'.html','utf8');
    assert.ok(text.includes('vocab/select.js')&&!text.includes('href="words.html"'));
  }
  console.log('PASS wordbook import, duplicate handling, shuffle and navigation');
} finally {globalThis.fetch=original}
