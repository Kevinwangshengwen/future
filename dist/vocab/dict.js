// Source and licences in LICENSE.txt. Ranges and data are fetched on first use only.
let rangeList;
const cache = new Map();
const pending = new Map();
const valid = /^[a-z]+(?:[ '\-][a-z]+){0,5}$/;
const norm = value => String(value ?? '').toLowerCase()
    .replace(/[’‘ʼ]/g, "'").replace(/[‐‑–]/g, '-')
    .replace(/^[^a-z]+|[^a-z]+$/g, '').replace(/\s+/g, ' ');

async function read(file) {
    const url = new URL(file, import.meta.url);
    url.search = new URL(import.meta.url).search;
    const response = await fetch(url);
    if (!response.ok) throw new Error('词库暂时无法载入');
    return response;
}

async function getShard(key) {
    if (!rangeList) {
        rangeList = read('ranges.json').then(response => response.json())
            .catch(error => { rangeList = null; throw error; });
    }
    const ranges = await rangeList;
    let i = ranges.length - 1;
    while (i > 0 && key < ranges[i]) i--;
    if (cache.has(i)) {
        const data = cache.get(i);
        cache.delete(i);
        cache.set(i, data);
        return data;
    }
    if (pending.has(i)) return pending.get(i);
    const task = read(String(i).padStart(2, '0') + '.json.gz').then(async response => {
        const bytes = new Uint8Array(await response.arrayBuffer());
        // Some hosts transparently decompress files at the HTTP layer.
        const body = bytes[0] === 31 && bytes[1] === 139
            ? new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
            : bytes;
        const data = await new Response(body).json();
        cache.set(i, data);
        if (cache.size > 6) cache.delete(cache.keys().next().value);
        return data;
    }).finally(() => pending.delete(i));
    pending.set(i, task);
    return task;
}

export async function lookup(input) {
    let word = norm(input);
    if (word.length > 60 || !valid.test(word)) return null;
    let shard = await getShard(word);
    let entry = Object.hasOwn(shard, word) ? shard[word] : null;
    if (!entry && word.endsWith("'s")) return lookup(word.slice(0, -2));
    if (typeof entry === 'string') {
        word = entry;
        shard = await getShard(word);
        entry = Object.hasOwn(shard, word) ? shard[word] : null;
    }
    if (!Array.isArray(entry)) return null;
    const [phonetic, gloss, related = [], phrases = []] = entry;
    return {
        word, phonetic, senses: gloss.split('|'),
        related: related.map(pair => [...pair]),
        phrases: phrases.map(pair => [...pair])
    };
}
