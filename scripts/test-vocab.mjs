import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {organize, mix, splitInput} from '../dist/vocab/entries.js';
import {lookup} from '../dist/vocab/dict.js';

const original = globalThis.fetch;
const terms = [];
const glosses = new Map([
  ['significant', 'adj. 重要的'], ['consequence', 'n. 结果'], ['charge', 'n. 电荷 v. 充电'],
  ['consequences', 'n. consequence 的复数'], ['student', 'n. 学生'], ['go', 'v. 去'],
  ['solar flare', 'n. 太阳耀斑'], ['cloud', 'n. 云']
]);
globalThis.fetch = async input => {
  const url = new URL(input);
  const word = decodeURIComponent(url.pathname.split('/').at(-1));
  terms.push(word);
  if (word === 'networkfailure') throw Error('offline');
  if (url.host === '3325.cn') {
    const jbjs = glosses.get(word);
    return Response.json(jbjs ? {code: 200, data: {word, jbjs}} : {code: 404});
  }
  if (url.host === 'freedictionaryapi.com' && word === 'went') {
    return Response.json({word, entries: [{
      language: {code: 'en'}, partOfSpeech: 'verb', senses: [{definition: 'simple past of go.'}]
    }]});
  }
  return new Response(null, {status: 404});
};

try {
  const origin = {source: 'Physics 2025 · Q3', sentence: 'Calculate the total charge transferred.'};
  const saved = {word: 'charge', senses: ['n. 电荷'], counts: [3, 1, 7], origin};
  const known = new Map([['charge', saved]]);
  const paste = '1. significant\n2. redundancy\nABANDON, sufficient, appropriate\nsignificant\nin terms of\ntake into account\nconsequences\ncharge\nhello 你好\nxxyyzz';
  const progress = [];
  const list = await organize(paste, known, undefined, {progress: (n, total) => progress.push([n, total])});
  const words = ['significant', 'redundancy', 'abandon', 'sufficient', 'appropriate', 'in terms of',
    'take into account', 'consequence', 'charge', 'hello', 'xxyyzz'];
  assert.deepEqual(list.rows.map(row => row.word), words, 'preserve first-seen order');
  assert.equal(list.duplicates, 1);
  assert.deepEqual(progress.at(-1), [12, 12]);
  assert.deepEqual(list.rows[8], {...saved, existing: true, input: 'charge'});
  assert.equal(list.rows[7].input, 'consequences');
  assert.deepEqual(list.rows[9].senses, ['你好']);
  assert.deepEqual(list.rows[10].senses, []);
  assert.equal(terms.filter(term => term === 'significant').length, 1, 'fetch a repeated word once');
  assert.ok(terms.every(term => term !== 'charge' && term !== 'hello' && (words.includes(term) || term === 'consequences')),
    'skip saved and annotated words, keep snippets and the full list private');
  assert.deepEqual((await organize('in charge of significant charge', known)).rows.map(row => row.word),
    ['in charge of', 'significant', 'charge']);
  assert.deepEqual(splitInput(' 1） apple，chair；pear').map(row => row.word), ['apple', 'chair', 'pear']);
  const edited = await organize('charge: 费用\nCHARGE\ncloud\ncloud 云朵\nconsequences\nconsequence\nsolar flare\nnetworkfailure', known);
  assert.equal(edited.duplicates, 3);
  assert.deepEqual(edited.rows.map(row => row.word), ['charge', 'cloud', 'consequence', 'solar flare', 'networkfailure']);
  assert.deepEqual(edited.rows[0], {...saved, existing: true, input: 'charge'});
  assert.deepEqual(edited.rows[1].senses, ['云朵']);
  assert.deepEqual(edited.rows[3].senses, ['n. 太阳耀斑']);
  assert.ok(edited.rows[4].unavailable);
  assert.deepEqual(saved.senses, ['n. 电荷']);
  assert.equal((await lookup('charge')).senses.length, 2);
  assert.equal((await lookup('went')).word, 'go');
  assert.equal((await lookup('student’s')).word, 'student');
  const spaced = await organize('student significant student charge', known);
  assert.deepEqual(spaced.rows.map(r=>r.word), ['student','significant','charge']);
  assert.equal(spaced.duplicates,1);
  assert.ok(!terms.includes('student significant student charge'));

  const shuffled = mix(list.rows);
  assert.notEqual(shuffled, list.rows);
  assert.deepEqual(new Set(shuffled), new Set(list.rows));
  assert.deepEqual(list.rows.map(row => row.word), words);
  const before = terms.length;
  assert.equal(await organize('first\nsecond', known, () => true), undefined);
  assert.equal(terms.length, before);
  const controller = new AbortController();
  const pending = [];
  globalThis.fetch = (input, {signal}) => new Promise((resolve, reject) => {
    pending.push(signal);
    signal.addEventListener('abort', () => reject(signal.reason), {once: true});
  });
  const cancelled = organize('first\nsecond\nthird\nfourth', known, undefined, {signal: controller.signal});
  controller.abort();
  assert.equal(await cancelled, undefined);
  assert.ok(pending.length > 0 && pending.length < 4 && pending.every(signal => signal.aborted));

  const page = name => readFile(new URL('../dist/' + name + '.html', import.meta.url), 'utf8');
  assert.equal((await page('index')).match(/href="words.html"/g)?.length, 1);
  for (const name of ['past', 'books', 'cs-bank', 'physics-bank', 'extra-papers', 'analysis', 'answer']) {
    const text = await page(name);
    assert.ok(text.includes('vocab/select.js') && !text.includes('href="words.html"'), name);
  }
  console.log('PASS wordbook import, de-duplication, saved snippets, cancellation, shuffle and navigation');
} finally {
  globalThis.fetch = original;
}
