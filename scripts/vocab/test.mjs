// Usage with Node 22.7+  —  node test.mjs ./dist/vocab
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
const base = pathToFileURL(resolve(process.argv[2]) + '/');
const read = async file => readFile(new URL(file, base));
const ranges = JSON.parse(await read('ranges.json'));
assert.deepEqual(ranges, [...ranges].sort());
const all = new Map();
for (const [i, start] of ranges.entries()) {
    const file = String(i).padStart(2, '0') + '.json.gz';
    const entries = JSON.parse(gunzipSync(await read(file)));
    assert.equal(Object.keys(entries)[0], start);
    for (const [word, entry] of Object.entries(entries)) {
        assert.ok(start <= word && (!ranges[i + 1] || word < ranges[i + 1]));
        assert.ok(!all.has(word));
        all.set(word, entry);
    }
}
for (const [word, entry] of all) {
    if (typeof entry === 'string') {
        assert.ok(Array.isArray(all.get(entry)), word);
    } else {
        assert.ok(Array.isArray(entry) && /[一-鿿]/u.test(entry[1]), word);
        for (const [term, gloss] of [...entry[2] || [], ...entry[3] || []]) {
            assert.ok(Array.isArray(all.get(term)) && gloss, term);
        }
    }
}
const requests = [];
let auto = false;
let fail = false;
globalThis.fetch = async url => {
    assert.equal(url.search, '?v=test');
    requests.push(url.pathname);
    if (fail) return new Response('', { status: 502 });
    const bytes = await readFile(url);
    return new Response(auto && url.pathname.endsWith('.gz') ? gunzipSync(bytes) : bytes);
};
const {lookup} = await import(new URL('dict.js?v=test', base));
assert.equal(requests.length, 0);
assert.equal(await lookup(''), null);
const results = await Promise.all(Array.from({ length: 40 }, () => lookup('  CHARGES. ')));
assert.equal(requests.length, 2, 'one manifest and one shard, including concurrent lookups');
for (const entry of results) {
    assert.equal(entry.word, 'charge');
    assert.match(entry.senses.join(), /电荷/);
    assert.ok(entry.related.some(([term]) => term === 'charger'));
    assert.ok(entry.phrases.some(([term]) => term === 'in charge of'));
}
fail = true;
await assert.rejects(lookup('abandon'));
fail = false;
assert.equal((await lookup('abandon')).word, 'abandon');
auto = true;
assert.equal((await lookup('went')).word, 'go');
assert.equal((await lookup('student’s')).word, 'student');
assert.equal((await lookup('consequences')).word, 'consequence');
assert.equal(await lookup('unknownxyzunknown'), null);
assert.equal(await lookup('__proto__'), null);
assert.equal(await lookup('constructorconstructor'), null);
for (const text of 'take into account|in terms of|in charge of|charge|significant|redundancy|sufficient|appropriate|abandon|hello|apple|test|state|differentiate|current|variable|evaluate|computer science|machine learning'.split('|')) {
    const result = await lookup(text);
    assert.equal(result?.word, text);
    assert.ok(result.senses.length);
}
const before = requests.length;
await lookup('abandon');
assert.equal(requests.length, before + 1, 'old shard should be evicted');
console.log('OK', ranges.length, 'shards,', all.size, 'indexed keys');
