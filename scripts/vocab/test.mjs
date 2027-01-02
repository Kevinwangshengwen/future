// Run from the project root with node scripts/vocab/test.mjs [dist/vocab].
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const base = process.argv[2] ? pathToFileURL(resolve(process.argv[2]) + '/') : new URL('../../dist/vocab/', import.meta.url);
const requests = [];
const json = data => Response.json(data);
const failure = status => new Response(null, {status});
const cn = data => json({code: 200, data});
const waitForAbort = ({signal}) => new Promise((resolve, reject) => {
  signal.throwIfAborted();
  signal.addEventListener('abort', () => reject(signal.reason), {once: true});
});
const original = globalThis.fetch;
let respond = () => failure(404);
globalThis.fetch = async (input, options) => {
  const request = {url: new URL(input), ...options};
  requests.push(request);
  return respond(request);
};

try {
  const {lookup, english, examNote, prefixOf, instant, suggestions} = await import(new URL('dict.js', base));
  const {fetchExamples} = await import(new URL('examples.js', base));
  const {reading} = await import(new URL('reading.js', base));

  for (const term of ['', '__proto__', 'hello@example.com', 'https://example.org', 'a'.repeat(61)]) {
    assert.equal(await lookup(term), null);
    assert.deepEqual(await suggestions(term), []);
  }
  for (const term of ['take into account', 'in terms of', 'in charge of', 'charge', 'significant', 'redundancy',
    'sufficient', 'appropriate', 'abandon', 'hello', 'apple', 'test', 'state', 'differentiate', 'current',
    'variable', 'evaluate', 'computer science', 'machine learning']) {
    assert.match(examNote(term).senses.join(), /[一-鿿]/, term);
  }
  assert.ok(reading.get('charge').some(([pos, en, zh]) => pos === 'n.' && en.includes('charge') && zh.includes('电荷')));
  assert.equal(prefixOf(' ＳＩＧＮＩ '), 'signi');
  assert.equal(prefixOf('don’t'), "don't");
  assert.equal(prefixOf('red\nblue'), '');
  const hints = instant('signi', new Map([['significant', {senses: ['我的释义']}]]));
  assert.deepEqual(hints[0], ['significant', '我的释义']);
  assert.ok(hints.some(([term]) => term === 'significance'));
  assert.equal(requests.length, 0, 'no requests on import, invalid input or instant hints');

  // Online results take precedence over study notes. Simultaneous requests share the same two calls.
  respond = ({url}) => url.host === '3325.cn'
    ? cn({word: 'charge', jbjs: 'n. <b>电荷，费用</b>；vt. 收费', british: '[tʃɑːdʒ]', american: '/tʃɑrdʒ/'})
    : failure(502);
  const hits = await Promise.all(Array.from({length: 40}, () => lookup(' CHARGE. ')));
  const charge = hits[0];
  assert.ok(hits.every(row => row.provider === '3325'));
  assert.deepEqual(charge.senses, ['n. 电荷；费用', 'vt. 收费']);
  assert.equal(charge.phonetic, 'tʃɑːdʒ');
  assert.equal(charge.american, 'tʃɑrdʒ');
  assert.ok(charge.related.some(([term]) => term === 'charger'));
  assert.ok(charge.phrases.some(([term]) => term === 'in charge of'));
  assert.deepEqual(requests.map(r => r.url.href).sort(), [
    'https://3325.cn/api/word/charge', 'https://freedictionaryapi.com/api/v1/entries/en/charge?translations=true'
  ]);
  await lookup('charge', {batch: true});
  assert.equal(requests.length, 2, 'reuse a successful result in bulk import');

  const translation = (code, word) => ({language: {code}, word});
  const englishEntry = {
    language: {code: 'en'}, partOfSpeech: 'noun', pronunciations: [{type: 'ipa', text: '/triː/'}],
    forms: [{word: 'trees', tags: ['plural']}], synonyms: ['sapling', {word: 'tree trunk'}],
    senses: [
      {definition: 'A woody plant.', examples: [{text: 'The tree is tall.'}],
        translations: [translation('cmn', '樹／树'), translation('ja', '木'), translation('zh', '树')],
        subsenses: [{definition: 'A diagram.', translations: [translation('zh-hans', '树状图')]}]},
      {tags: ['obsolete'], translations: [translation('zh', '旧义')]}
    ]
  };
  respond = ({url}) => url.host === '3325.cn'
    ? failure(503)
    : json({word: 'tree', entries: [englishEntry, {...englishEntry, language: {code: 'fr'}, partOfSpeech: 'verb'}]});
  const tree = await lookup('tree');
  assert.equal(tree.provider, 'wiki');
  assert.deepEqual(tree.senses, ['n. 树；树状图']);
  assert.deepEqual(tree.usage[0], ['n.', 'A woody plant.', 'The tree is tall.']);
  assert.deepEqual(tree.forms, [['trees', '复数']]);
  assert.deepEqual(tree.synonyms, [['sapling', '']]);
  assert.deepEqual(tree.phrases, [['tree trunk', '']]);
  const beforeCache = requests.length;
  assert.equal((await english('tree')).phonetic, 'triː');
  assert.equal(requests.length, beforeCache);

  respond = () => failure(502);
  const fallback = await lookup('abandon');
  assert.equal(fallback.provider, 'exam');
  assert.ok(fallback.unavailable);
  await assert.rejects(lookup('nebula'));
  respond = ({url}) => url.host === '3325.cn' ? cn({word: 'nebula', jbjs: 'n. 星云'}) : failure(404);
  assert.deepEqual((await lookup('nebula')).senses, ['n. 星云'], 'failures are retryable');
  respond = ({url}) => url.host === '3325.cn' ? cn({word: 'other', jbjs: 'n. 其他'}) : failure(404);
  assert.equal(await lookup('unknownxyzunknown'), null, 'reject mismatched words');

  respond = waitForAbort;
  const cancel = new AbortController();
  const pending = lookup('river', {signal: cancel.signal});
  cancel.abort();
  await assert.rejects(pending, {name: 'AbortError'});
  assert.ok(requests.slice(-2).every(r => r.signal.aborted));

  // A useful provider wins. The losing suggestion request is cancelled.
  respond = req => req.url.host === '3325.cn'
    ? cn({words: {data: [{word: 'Signal', jbjs: 'n. 信号 v. 示意'}, {word: 'assign'}, {word: 'sign!'}]}})
    : waitForAbort(req);
  assert.deepEqual(await suggestions('sig'), [['signal', 'n. 信号']]);
  const [local, wiki] = requests.slice(-2);
  assert.equal(local.url.pathname, '/api/search');
  assert.equal(local.url.searchParams.get('q'), 'sig');
  assert.equal(wiki.url.origin, 'https://en.wiktionary.org');
  assert.equal(wiki.url.searchParams.get('generator'), 'prefixsearch');
  assert.equal(wiki.url.searchParams.get('origin'), '*');
  assert.equal(wiki.url.searchParams.get('gpssearch'), 'sig');
  assert.ok(wiki.signal.aborted);
  respond = waitForAbort;
  const stale = new AbortController();
  const previous = suggestions('plan', stale.signal);
  stale.abort();
  assert.deepEqual(await previous, []);
  assert.ok(requests.slice(-2).every(r => r.signal.aborted));
  respond = ({url}) => url.host === '3325.cn' ? failure(503) : json({query:{pages:[
    {index:2,title:'plant',categories:[{}]}, {index:1,title:'Planet',categories:[{}]},
    {index:3,title:'plain',categories:[{}]}, {index:4,title:'plantae'}
  ]}});
  assert.deepEqual(await suggestions('plan'), [['planet', ''], ['plant', '']]);
  respond = () => failure(429);
  assert.deepEqual(await suggestions('zzz'), []);
  const limited = requests.length;
  assert.deepEqual(await suggestions('yyyy'), []);
  assert.equal(requests.length, limited, 'respect provider cooldowns');

  // Only exact, directly translated, attributable sentence pairs are eligible.
  const source = {id: 1, lang: 'eng', text: 'These findings are significant.', is_unapproved: false, owner: 'Charles', license: 'CC BY 2.0 FR'};
  const zh = {...source, id: 2, lang: 'cmn', is_direct: true, text: '结果很重要。', owner: 'Li'};
  const beforeExamples = requests.length;
  for (const term of [null, undefined, '', 'red\nblue', 'hello@example.com', 'visit https://example.org', 'there are rather too many words here']) {
    assert.deepEqual(await fetchExamples(term), []);
  }
  assert.equal(requests.length, beforeExamples);
  respond = () => json({data: [
    {...source, text: 'This is quite insignificant.', translations: [zh]},
    {...source, text: 'Those were significant <a>findings</a>.', translations: [zh]},
    ...[{is_direct: false}, {license: 'PROBLEM'}, {owner: null}, {is_unapproved: true}, {owner: '<script>'}, {lang: 'eng'}]
      .map(invalid => ({...source, translations: [{...zh, ...invalid}]})),
    {...source, translations: [{...zh, script: 'Hant', text: '結果很重要。'}, {...zh, script: 'Hans'}]},
    {...source, translations: [zh]},
    {...source, id: 3, text: 'These are significant results.', license: 'CC0 1.0', translations: [{...zh, id: 4, text: '这是重要的结果。'}]},
    {...source, id: 5, text: 'This appears significant to me.', translations: [{...zh, id: 6, text: '我认为，这很重要。'}]}
  ]});
  const rows = await fetchExamples('Significant');
  const {url} = requests.at(-1);
  assert.equal(url.origin, 'https://api.tatoeba.org');
  for (const [key, value] of Object.entries({q: '"significant"', 'trans:lang': 'cmn', 'trans:is_direct': 'yes', sort: 'relevance'})) {
    assert.equal(url.searchParams.get(key), value);
  }
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0].slice(0, 3), ['', source.text, zh.text]);
  assert.match(rows[0][3], /Charles #1.*Li #2.*CC BY 2.0 FR/);
  assert.match(rows[1][3], /Charles #3 CC0 1.0.*Li #4 CC BY 2.0 FR/);
  assert.equal(await fetchExamples('significant'), rows);
  assert.equal(requests.length, beforeExamples + 1);
  respond = waitForAbort;
  const controller = new AbortController();
  const examples = fetchExamples('train', controller.signal);
  controller.abort();
  assert.deepEqual(await examples, []);
  assert.deepEqual(await fetchExamples('significant', controller.signal), []);
  respond = () => new Response('<html>not json</html>');
  assert.deepEqual(await fetchExamples('train'), []);
  respond = () => failure(429);
  assert.deepEqual(await fetchExamples('train'), []);
  const count = requests.length;
  assert.deepEqual(await fetchExamples('fly'), []);
  assert.equal(requests.length, count);
  for (const request of requests) {
    assert.equal(request.credentials, 'omit');
    assert.equal(request.referrerPolicy, 'no-referrer');
    assert.equal(request.url.protocol, 'https:');
  }
  console.log('PASS online lookup, study notes, autocomplete, examples, cancellation and provider limits');
} finally {
  globalThis.fetch = original;
}
