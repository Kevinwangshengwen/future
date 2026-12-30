// Display only: keep source images, document downloads and saved answers intact.
(() => {
  if (new URLSearchParams(location.search).get('view') === 'archive') return;
  const key = 'pure-reading-mode-v1';
  const root = document.documentElement;
  const imageSelector = '.source-pdf-crop,.exam-preview img,.past-images img,.mcq-image img,.question-card img,img[src*="assets/extra-practice/"],img[src*="assets/practice-previews/"],.continuous-pdf-page canvas';
  const modes = ['auto','clear','original'];
  const table = Array.from({length:16}, (_,i) => i === 14 ? 1 : i/15).join(' ');
  const defs = document.createElement('div');
  defs.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
  defs.setAttribute('aria-hidden','true');
  defs.innerHTML = `<svg width="0" height="0"><defs>
    <filter id="paper-white" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feComponentTransfer>${['R','G','B'].map(c=>'<feFunc'+c+' type="table" tableValues="'+table+'"/>').join('')}</feComponentTransfer>
    </filter></defs></svg>
    <style>
      html[data-reading=auto] .light-print,html[data-reading=clear] :is(${imageSelector}) {filter:url(#paper-white)}
      .compact-heading {flex-wrap:wrap}
      body select.paper-display {width:auto;max-width:100%;min-height:36px;font:500 14px/1.4 var(--sans,sans-serif);padding:5px 7px;border:1px solid var(--line,#ccd6d1);border-radius:8px;color:var(--ink,#243d35);background:white}
      .mcq-top:has(.paper-display) {flex-wrap:wrap}
      @media print {select.paper-display {display:none!important}}
    </style>`;
  document.body.append(defs);

  function apply(value) {
    const before = root.dataset.reading;
    root.dataset.reading = modes.includes(value) ? value : 'auto';
    document.querySelectorAll('.paper-display').forEach(s => s.value = root.dataset.reading);
    if (before === root.dataset.reading) return;
    observer?.disconnect();
    pending.clear();
    release();
    if (root.dataset.reading === 'auto') {
      for (const el of document.querySelectorAll(imageSelector)) watch(el);
    }
  }
  function control(parent, before=null) {
    if (!parent || parent.querySelector('.paper-display')) return;
    const select = document.createElement('select');
    select.className = 'paper-display';
    select.setAttribute('aria-label','题图显示模式');
    select.title = '自动清晰会保留普通题图。浅色网格和阴影请切换原图核对。';
    ['自动清晰','强力清晰','原图'].forEach((label,i)=>select.add(new Option(label,modes[i])));
    select.value = root.dataset.reading;
    select.onchange = () => {
      apply(select.value);
      try { localStorage.setItem(key, select.value); } catch {}
    };
    parent.insertBefore(select,before);
  }
  // Flat pale strokes cover adjacent pixels. Thin graph lines and the edges
  // of printed letters can have the same shade, but rarely fill a 3x3 block.
  const memo = new Map();
  const probe = document.createElement('canvas');
  const ctx = probe.getContext('2d',{willReadFrequently:true});
  // Only auto mode needs pixels. Keep the original sampling grid but read
  // bounded strips in idle time; never synchronously scan during a load event.
  const pending = new Set();
  const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!target.isConnected) observer.unobserve(target);
      if (isIntersecting && target.isConnected && root.dataset.reading === 'auto') pending.add(target);
      else pending.delete(target);
    }
    schedule();
  }, {rootMargin:'80px 0px'}) : null;
  let active, scheduled = false;
  function release() {
    active = null;
    if (!pending.size && probe.width > 1) probe.width = probe.height = 1;
  }
  function ready(el) {
    if (!el.isConnected || !el.matches(imageSelector)) return false;
    if (el instanceof HTMLImageElement) return el.complete && !!el.naturalWidth;
    return el instanceof HTMLCanvasElement && !el.hidden &&
      (!el.hasAttribute('data-pdf-crop') || el.dataset.ready === 'true');
  }
  function finish(el, result) {
    observer?.unobserve(el);
    pending.delete(el);
    el.classList.toggle('light-print', result);
  }
  function watch(el) {
    if (active?.el === el) active = null;
    if (root.dataset.reading !== 'auto' || !ctx || !ready(el)) return;
    if (el.currentSrc && memo.has(el.currentSrc)) return finish(el, memo.get(el.currentSrc));
    if (observer) observer.observe(el);
    else { pending.add(el); schedule(); }
  }
  function schedule() {
    if (scheduled || (!pending.size && !active)) return;
    scheduled = true;
    if (window.requestIdleCallback) window.requestIdleCallback(scan, {timeout:350});
    else setTimeout(scan, 20);
  }
  function scan() {
    scheduled = false;
    if (active && !pending.has(active.el)) release();
    if (!pending.size) return;
    const el = pending.values().next().value;
    try {
      if (!ready(el)) {
        pending.delete(el);
        observer?.unobserve(el);
        release();
        return;
      }
      const url = el.currentSrc;
      if (url && memo.has(url)) { finish(el, memo.get(url)); release(); return; }
      if (!active || active.el !== el || active.url !== url) {
        const w = el.naturalWidth || el.width, h = el.naturalHeight || el.height;
        const scale = Math.min(1, 1350 / w, 3600 / h);
        probe.width = Math.max(1, Math.round(w * scale));
        probe.height = Math.max(1, Math.round(h * scale));
        ctx.drawImage(el, 0, 0, probe.width, probe.height);
        active = {el, url, row:0, hits:0};
      }
      const width = probe.width, stride = width * 4;
      const rows = Math.min(243, probe.height - active.row);
      const data = ctx.getImageData(0, active.row, width, rows).data;
      const grey = i => data[i]>=235 && data[i]<=242 && data[i]===data[i+1] && data[i]===data[i+2] && data[i+3]===255;
      for (let y=1; y<rows-1 && active.hits<3; y+=3) {
        for (let x=1; x<width-1; x+=3) {
          const i=y*stride+x*4;
          if (grey(i) && grey(i-4) && grey(i+4) && grey(i-stride) && grey(i+stride) &&
              grey(i-stride-4) && grey(i-stride+4) && grey(i+stride-4) && grey(i+stride+4) && ++active.hits>=3) break;
        }
      }
      active.row += rows;
      const result = active.hits >= 3;
      if (result || active.row >= probe.height) {
        if (url) {
          if (memo.size >= 512) memo.delete(memo.keys().next().value);
          memo.set(url, result);
        }
        finish(el, result);
        release();
      }
    } catch { finish(el, false); release(); }
    finally { schedule(); }
  }

  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  apply(saved);
  window.addEventListener('storage',e=>{if(e.key===key)apply(e.newValue);});
  control(document.querySelector('.compact-heading,.page-title'));
  control(document.querySelector('.pdf-toolbar'));
  const close = document.querySelector('.editor-head #close');
  if(close) control(close.parentElement,close);

  document.addEventListener('load',e=>{if(e.target instanceof HTMLImageElement)watch(e.target);},true);
  new MutationObserver(changes=>{
    for(const {target,type} of changes){
      if(type==='attributes' && target instanceof HTMLCanvasElement)watch(target);
      if(type==='childList' && target instanceof Element && target.matches('dialog.mcq') && target.querySelector('.mcq-image'))
        control(target.querySelector('.mcq-top'),target.querySelector('.mcq-close'));
    }
  }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','data-ready']});
})();
