// Optional reading examples. Query only a chosen headword, never surrounding
// text or a pasted word list. The fourth field must be displayed with the pair.
const recent = new Map();
let retryAfter = 0;

function usable(row, lang, max) {
  return row?.lang === lang && row.is_unapproved === false &&
    Number.isSafeInteger(row.id) && row.id > 0 &&
    ['CC BY 2.0 FR', 'CC0 1.0'].includes(row.license) &&
    typeof row.owner === 'string' && /^[A-Za-z0-9_]{1,60}$/.test(row.owner) &&
    typeof row.text === 'string' && row.text.length <= max &&
    !/[<>\u0000-\u001f\u202a-\u202e\u2066-\u2069]|https?:|www\.|@/i.test(row.text);
}

function pairs(word, rows, englishOnly) {
  const result = [], seen = new Set();
  // The caller restricts input to letters, spaces, apostrophes and hyphens.
  const exact = new RegExp("(^|[^a-z-])" + word + "($|[^a-z-])", 'i');
  for (const row of rows) {
    if (!usable(row, 'eng', 135) || (!englishOnly&&!Array.isArray(row.translations)) ||
        !exact.test(row.text.replace(/[’‘]/g, "'"))) continue;
    const key = row.text.toLowerCase().replace(/[^a-z]/g, '');
    if (seen.has(key)) continue;
    if(englishOnly){
      result.push(['',row.text,'','Tatoeba · '+row.owner+' #'+row.id+' · '+row.license]);
      if(result.length===2)break;
      seen.add(key);continue;
    }
    const choices = row.translations.filter(t => usable(t, 'cmn', 80) &&
      t.is_direct === true && /[\u3400-\u9fff]/.test(t.text) && !seen.has(t.text));
    const zh = choices.find(t => t.script === 'Hans') || choices[0];
    if (!zh) continue;
    const source = s => s.owner + ' #' + s.id;
    const credit = row.license === zh.license
      ? source(row) + ' / ' + source(zh) + ' · ' + row.license
      : source(row) + ' ' + row.license + ' / ' + source(zh) + ' ' + zh.license;
    result.push(['', row.text, zh.text, 'Tatoeba · ' + credit]);
    if (result.length === 2) break;
    seen.add(key);
    seen.add(zh.text);
  }
  return result;
}

export async function fetchExamples(word, signal, englishOnly=false) {
  if (typeof word !== 'string' || word.length > 60 || signal?.aborted) return [];
  const term = word.trim().toLowerCase().replace(/[’‘]/g, "'");
  if (!/^[a-z]+(?:[ '-][a-z]+){0,5}$/.test(term)) return [];
  const cacheKey=(englishOnly?'en:':'bi:')+term;
  if (recent.has(cacheKey)) return recent.get(cacheKey);
  if (Date.now() < retryAfter) return [];

  const url = new URL('https://api.tatoeba.org/v1/sentences');
  url.search = new URLSearchParams({
    lang: 'eng', q: '"' + term + '"', sort: 'relevance', word_count: '4-16', limit: '8',
    is_orphan: 'no', is_unapproved: 'no', tag: '!vulgar,offensive,sexual',
    'trans:lang': 'cmn', 'trans:is_direct': 'yes',
    'trans:is_unapproved': 'no', 'trans:is_orphan': 'no', showtrans: 'matching'
  });
  if(englishOnly){
    for(const key of [...url.searchParams.keys()])if(key.startsWith('trans:'))url.searchParams.delete(key);
    url.searchParams.set('showtrans','none');
    url.searchParams.set('limit','24');
  }
  const controller = new AbortController(), stop = () => controller.abort();
  signal?.addEventListener('abort', stop, {once:true});
  const timer = setTimeout(stop, 4200);
  try {
    const res = await fetch(url, {
      signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer'
    });
    if (res.status === 429) {
      const seconds = Number(res.headers.get('Retry-After'));
      retryAfter = Date.now() + Math.max(60, seconds || 0) * 1000;
    }
    if (!res.ok) return [];
    const {data} = await res.json();
    if (controller.signal.aborted || !Array.isArray(data)) return [];
    const result = pairs(term, data, englishOnly);
    recent.set(cacheKey, result);
    if (recent.size > 32) recent.delete(recent.keys().next().value);
    return result;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}
