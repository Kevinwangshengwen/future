import {imageWords} from './images.js';

// Loaded only after a deliberate hold. Coordinates are fractions of the painted
// image or canvas, so CSS zoom and the screen pixel ratio need no special case.
const recent = new Map();
const pages = new WeakMap();
const whole = [0, 0, 1, 1];

// PDF.js can give one item per word, or an entire line as one item. Distribute
// its measured width by glyph advances, not by the number of characters.
function wordBoxes({items,styles}, vp, [cx,cy,cw,ch]) {
  const ctx = document.createElement('canvas').getContext('2d');
  const result = [];
  for (const item of items) {
    if (!item.str || !item.width || !item.transform) continue;
    const text = item.str.normalize('NFKC').replace(/[‐‑]/g,'-');
    if (!/[a-z]/i.test(text)) continue;
    const [a,b,c,d,e,f] = item.transform;
    const style = styles?.[item.fontName];
    const height = Math.hypot(c,d) || item.height;
    const scale = Math.hypot(a,b);
    if (!height || !scale) continue;
    // Project all four corners to handle rotated pages and nonzero crop origins.
    const [left,baseline] = vp.convertToViewportPoint(e,f);
    const [right,end] = vp.convertToViewportPoint(e+item.width*a/scale,f+item.width*b/scale);
    const dx = right-left, dy = end-baseline;
    const upX = dy*height/item.width, upY = -dx*height/item.width;
    const ascent = style?.ascent > 0 && style.ascent < 1.2 ? style.ascent : .8;
    ctx.font = '50px ' + (style?.fontFamily || 'serif');
    const width = ctx.measureText(text).width;
    if (!width) continue;
    for (const match of text.matchAll(/[A-Za-z]+(?:[-’'][A-Za-z]+)*/g)) {
      const start = ctx.measureText(text.slice(0,match.index)).width / width;
      const finish = ctx.measureText(text.slice(0,match.index+match[0].length)).width / width;
      const x = ((left+Math.min(start*dx,finish*dx)+upX*ascent-Math.max(0,upX))/vp.width-cx)/cw;
      const y = ((baseline+Math.min(start*dy,finish*dy)+upY*ascent-Math.max(0,upY))/vp.height-cy)/ch;
      const w = (Math.abs((finish-start)*dx)+Math.abs(upX))/vp.width/cw;
      const h = (Math.abs((finish-start)*dy)+Math.abs(upY))/vp.height/ch;
      if (x<1 && y<1 && x+w>0 && y+h>0 && w>0 && h>0)
        result.push({text:match[0],x,y,w,h});
    }
  }
  return result;
}

async function fromPage(page, crop=whole) {
  return wordBoxes(await page.getTextContent(), page.getViewport({scale:1}), crop);
}

function pdfInfo(el) {
  if (el.dataset.pdfCrop) return JSON.parse(decodeURIComponent(el.dataset.pdfCrop));
  const link = el.closest('[data-doc][data-page]');
  if (link && !el.classList.contains('source-pdf-crop'))
    return {pdf:link.dataset.doc, page:Number(link.dataset.page)};
}

// Image indexes preserve OCR/PDF punctuation. Strip surrounding punctuation
// and give slash-separated terms independent hit targets.
function imageTokens(rows) {
  const words=[];
  for (const row of rows) {
    const text=row.text.normalize('NFKC').replace(/[‐‑]/g,'-');
    for (const part of text.matchAll(/[A-Za-z]+(?:[-’'][A-Za-z]+)*/g)) {
      const x=row.x+row.w*part.index/text.length;
      const w=row.w*part[0].length/text.length;
      words.push({text:part[0],x,y:row.y,w,h:row.h});
    }
  }
  return words;
}

async function read(el, src) {
  const rows = src ? await imageWords(el).catch(() => []) : [];
  if (rows.length) return imageTokens(rows);
  const info = pdfInfo(el);
  if (!info?.pdf || !(info.page>0)) return [];
  const url = new URL(info.pdf,location.href);
  if (url.origin!==location.origin || !/\.pdf$/i.test(url.pathname)) return [];
  // Use the existing reader's range loader only as a fallback. Destroy this
  // private document after extraction, never the reader's live document.
  const {loadPdfJs,openPdfDocument} = await import('../continuous-pdf.js?v=6');
  const task = openPdfDocument(await loadPdfJs(),url.href,'preview');
  try {
    const pdf = await task.promise;
    return await fromPage(await pdf.getPage(+info.page),info.crop);
  } finally {
    await task.destroy().catch(()=>{});
  }
}

export async function positions(el) {
  const page = el._ppPdfPage;
  if (page) {
    const existing = pages.get(el);
    if (existing?.page === page) return existing.data;
    const data = fromPage(page);
    pages.set(el,{page,data});
    try { return await data; }
    catch (e) { if (pages.get(el)?.data===data) pages.delete(el); throw e; }
  }
  const src = el.currentSrc || el.src;
  const key = src || el.dataset.pdfCrop;
  if (!key) return [];
  if (recent.has(key)) return recent.get(key);
  const data = read(el,src);
  recent.set(key,data);
  while (recent.size>3) recent.delete(recent.keys().next().value);
  try {
    const rows = await data;
    if (!rows.length && recent.get(key)===data) recent.delete(key);
    return rows;
  } catch (e) {
    if (recent.get(key)===data) recent.delete(key);
    throw e;
  }
}
