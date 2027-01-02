let pdfModule;
const workers = new Map();

export function loadPdfJs() {
  pdfModule ??= import('./assets/pdfjs/pdf.mjs').then(module => {
    module.GlobalWorkerOptions.workerSrc = new URL('./assets/pdfjs/pdf.worker.mjs', import.meta.url).href;
    return module;
  }).catch(error => {
    pdfModule = null;
    throw error;
  });
  return pdfModule;
}

// Start the engine on intent. Only archive/book screens also warm it at idle,
// and only when the browser isn't reporting a slow or metered connection.
export function prepareReader(root, channel, selector, signal) {
  const net = navigator.connection;
  let pending;
  const warm = () => {
    if (pending || signal?.aborted || document.hidden) return;
    pending = loadPdfJs().then(js => getPdfWorker(js, channel).promise)
      .catch(() => { pending = null; });
  };
  const intent = event => {
    if (event.target.closest?.(selector)) warm();
  };
  for (const type of ['pointerover', 'pointerdown', 'focusin']) {
    root.addEventListener(type, intent, {passive:true, signal});
  }
  if (net?.saveData || /2g|3g/.test(net?.effectiveType || '')) return;
  const afterPaint = () => {
    if ('requestIdleCallback' in window) requestIdleCallback(warm, {timeout:1800});
    else setTimeout(warm, 450);
  };
  if (document.readyState === 'complete') afterPaint();
  else window.addEventListener('load', afterPaint, {once:true, signal});
}

// Small, size-checked public print files use one cacheable GET. Start it
// concurrently with PDF.js. A large or unknown file stays range-loaded.
export async function openArchive(url, signal, small) {
  const local = new URL(url, location.href);
  const useBytes = small && local.origin === location.origin &&
    local.pathname.startsWith(new URL('assets/extra-papers/', location.href).pathname);
  const bytes = useBytes ? fetch(local, {signal, credentials:'same-origin'}).then(async response => {
    const size = Number(response.headers.get('Content-Length'));
    if (response.status !== 200 || response.redirected || size > 2097152) {
      await response.body?.cancel();
      return null;
    }
    return response.arrayBuffer();
  }).catch(() => null) : null;
  const [js, data] = await Promise.all([loadPdfJs(), bytes]);
  if (signal.aborted) return null;
  if (!data) return openPdfDocument(js,url,'archive');
  return js.getDocument({data,worker:getPdfWorker(js,'archive'),isEvalSupported:false});
}

export function warmPdfControls(root) {
  const warm = event => {
    if (event.target.closest?.('button[data-doc]')) {
      loadPdfJs().then(pdfjs => getPdfWorker(pdfjs, 'reader').promise).catch(() => {});
    }
  };
  for (const event of ['pointerover', 'pointerdown', 'focusin']) {
    root.addEventListener(event, warm, {passive: true});
  }
}

function getPdfWorker(pdfjs, channel) {
  let worker = workers.get(channel);
  if (!worker || worker.destroyed) {
    worker = new pdfjs.PDFWorker();
    workers.set(channel, worker);
    worker.promise.catch(() => {
      if (workers.get(channel) === worker) workers.delete(channel);
    });
  }
  return worker;
}

export function openPdfDocument(pdfjs, url, channel = 'reader', data = null) {
  if (data) return pdfjs.getDocument({data, worker:getPdfWorker(pdfjs,channel), isEvalSupported:false});
  const options = {url, worker: getPdfWorker(pdfjs, channel), isEvalSupported: false};
  if (new URL(url, location.href).origin === location.origin) {
    Object.assign(options, {disableAutoFetch: true, disableStream: true, rangeChunkSize: channel === 'book' ? 262144 : 131072});
  }
  return pdfjs.getDocument(options);
}

// Release the actual backing store promptly, including on WebKit.
function discard(canvas) {
  if (!canvas) return;
  delete canvas._ppPdfPage;
  canvas.remove();
  canvas.width = canvas.height = 1;
}

export class ContinuousPdfViewer {
  constructor({container, pagesRoot = container, pageLabel, onPage, error, maxWidth = 1100}) {
    Object.assign(this, {container, pagesRoot, pageLabel, onPage, error, maxWidth});
    this.pdf = null;
    this.revision = 0;
    this.zoom = 1;
    this.current = 1;
    this.sections = [];
    this.visible = new Set();
    this.pending = new Set();
    this.rendering = new Map();
    this.painted = new Map();
    this.onScroll = () => {
      clearTimeout(this.scrollTimer);
      this.scrollTimer = setTimeout(() => this.track(), 65);
    };
    container.addEventListener('scroll', this.onScroll, {passive: true});
  }

  async open(pdf, {page = 1, zoom = 1} = {}) {
    this.destroyDocument();
    const revision = this.revision;
    this.pdf = pdf;
    this.zoom = zoom;
    this.current = Math.max(1, Math.min(pdf.numPages, page));
    const first = await pdf.getPage(this.current);
    if (revision !== this.revision) return;
    const viewport = first.getViewport({scale: 1});
    this.ratio = viewport.height / viewport.width;
    const fragment = document.createDocumentFragment();
    this.sections = Array.from({length: pdf.numPages}, (_, index) => {
      // Keep jump targets and page geometry stable, but allocate a canvas only
      // for pages that actually reach the viewport or its small lookahead.
      const section = document.createElement('section');
      section.className = 'continuous-pdf-page';
      section.dataset.page = String(index + 1);
      section.setAttribute('aria-label', `第 ${index + 1} 页`);
      section.style.cssText = 'width:var(--pp-pdf-width);height:var(--pp-pdf-height)';
      const badge = document.createElement('span');
      badge.className = 'continuous-page-number';
      badge.textContent = String(index + 1);
      section.append(badge);
      fragment.append(section);
      return section;
    });
    this.layout();
    this.pagesRoot.append(fragment);
    // A classic scrollbar may have appeared when the page stack was inserted.
    if (this.pageWidth !== this.width()) this.layout();
    this.go(this.current, false);
    this.observer = new IntersectionObserver(entries => {
      if (revision !== this.revision) return;
      for (const {target, isIntersecting} of entries) {
        if (isIntersecting) {
          this.visible.add(target);
          this.pending.add(target);
        } else if (this.visible.delete(target) && target !== this.target) {
          this.cancel(target);
        }
      }
      this.trim();
      this.drain();
    }, {root: this.container, rootMargin: '300px 0px'});
    this.sections.forEach(section => this.observer.observe(section));
  }

  width() {
    return Math.max(180, Math.min(this.maxWidth, this.container.clientWidth - 28)) * this.zoom;
  }

  layout() {
    this.pageWidth = this.width();
    this.pagesRoot.style.setProperty('--pp-pdf-width', this.pageWidth + 'px');
    this.pagesRoot.style.setProperty('--pp-pdf-height', this.pageWidth * this.ratio + 'px');
  }

  cancel(section) {
    this.pending.delete(section);
    const job = this.rendering.get(section);
    if (!job) return;
    // A slow getPage() cannot be aborted. Free its slot now and reject its
    // result by identity if the page comes back into view before it resolves.
    this.rendering.delete(section);
    job.task?.cancel();
  }

  drain() {
    if (!this.pdf || this.zoomTimer || this.rendering.size >= 2) return;
    const distance = section => Math.abs(+section.dataset.page - this.current);
    for (const section of [...this.pending].sort((a, b) => distance(a) - distance(b))) {
      if (this.rendering.size >= 2) break;
      this.pending.delete(section);
      if (this.rendering.has(section)) continue;
      const previous = this.painted.get(section);
      if (previous?.width === this.pageWidth) {
        this.painted.delete(section);
        this.painted.set(section, previous);
        continue;
      }
      const job = {task: null};
      this.rendering.set(section, job);
      this.render(section, this.pageWidth, job);
    }
  }

  async render(section, width, job) {
    const active = () => this.rendering.get(section) === job;
    let canvas;
    try {
      const page = await this.pdf.getPage(+section.dataset.page);
      if (!active()) return;
      const natural = page.getViewport({scale: 1});
      const viewport = page.getViewport({scale: width / natural.width});
      const dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(10000000 / (viewport.width * viewport.height)));
      // Render off-DOM so the last sharp frame stays visible during zoom.
      canvas = document.createElement('canvas');
      canvas.hidden = true;
      canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
      canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
      canvas.style.width = canvas.style.height = '100%';
      job.task = page.render({canvasContext: canvas.getContext('2d'), viewport, transform: dpr === 1 ? null : [dpr, 0, 0, dpr, 0, 0]});
      await job.task.promise;
      if (!active()) return;
      const ratio = natural.height / natural.width;
      if (ratio !== this.ratio) section.style.height = 'calc(var(--pp-pdf-width) * ' + ratio + ')';
      discard(this.painted.get(section)?.canvas);
      this.painted.delete(section);
      this.painted.set(section, {canvas, width, page});
      section.classList.remove('render-error');
      section.dataset.renderWidth = String(width);
      section.querySelector(".ba-first-sheet")?.remove();
      section.prepend(canvas);
      canvas._ppPdfPage = page; // Reference the existing rendered page only while its canvas lives.
      canvas.hidden = false;
      canvas = null;
    } catch (error) {
      if (active() && error?.name !== 'RenderingCancelledException') {
        section.classList.add('render-error');
        this.error?.(error);
      }
    } finally {
      discard(canvas);
      if (active()) {
        this.rendering.delete(section);
        this.trim();
        this.drain();
      }
    }
  }

  trim() {
    // Keep up to three recent offscreen pages for quick reversals, bounded
    // by pixel count as a single zoomed canvas can cost tens of megabytes.
    let remaining = navigator.deviceMemory >= 8 ? 7000000 : 4000000;
    let count = 3;
    for (const [section, entry] of [...this.painted].reverse()) {
      if (this.visible.has(section) || this.target === section) continue;
      const pixels = entry.canvas.width * entry.canvas.height;
      if (entry.width === this.pageWidth && count > 0 && pixels <= remaining) {
        count--;
        remaining -= pixels;
        continue;
      }
      discard(entry.canvas);
      this.painted.delete(section);
      delete section.dataset.renderWidth;
      entry.page.cleanup?.();
    }
  }

  track() {
    if (!this.sections.length) return;
    const top = this.container.getBoundingClientRect().top + 12;
    let left = 0, right = this.sections.length - 1;
    while (left < right) {
      const middle = Math.floor((left + right) / 2);
      if (this.sections[middle].getBoundingClientRect().bottom <= top) left = middle + 1;
      else right = middle;
    }
    // The final page cannot align to the top when it is shorter than the
    // viewport. Keep the requested page selected at the lower scroll limit.
    const {scrollHeight, scrollTop, clientHeight} = this.container;
    let next = left + 1;
    if (scrollTop > 0 && scrollHeight - clientHeight - scrollTop < 1) {
      next = this.target && this.target.getBoundingClientRect().top >= top - 13
        ? +this.target.dataset.page : this.sections.length;
    }
    if (this.target && !this.visible.has(this.target)) this.cancel(this.target);
    this.target = null;
    this.trim();
    if (next !== this.current) {
      this.current = next;
      this.updateLabel();
      this.onPage?.(next);
    }
    this.drain();
  }

  updateLabel() {
    if (this.pageLabel && this.pdf) this.pageLabel.textContent = `${this.current} / ${this.pdf.numPages}`;
  }

  go(number, smooth = false) {
    if (!this.pdf || !this.sections.length) return;
    clearTimeout(this.scrollTimer);
    this.current = Math.max(1, Math.min(this.pdf.numPages, number));
    if (this.target && !this.visible.has(this.target)) this.cancel(this.target);
    this.target = this.sections[this.current - 1];
    this.target.scrollIntoView({block: 'start', behavior: smooth ? 'smooth' : 'instant'});
    this.pending.add(this.target);
    this.drain();
    this.updateLabel();
    this.onPage?.(this.current);
  }

  setZoom(value) {
    this.zoom = value;
    this.resize();
  }

  resize() {
    if (!this.sections.length || this.pageWidth === this.width()) return;
    const anchor = this.sections[this.current - 1];
    const top = this.container.getBoundingClientRect().top;
    const rect = anchor.getBoundingClientRect();
    const fraction = (top - rect.top) / rect.height;
    this.layout();
    const scaled = anchor.getBoundingClientRect();
    if (Number.isFinite(fraction)) this.container.scrollTop += scaled.top - top + fraction * scaled.height;
    for (const section of this.rendering.keys()) this.cancel(section);
    for (const section of this.visible) this.pending.add(section);
    if (this.target) this.pending.add(this.target);
    this.trim();
    clearTimeout(this.zoomTimer);
    this.zoomTimer = setTimeout(() => {
      this.zoomTimer = null;
      this.drain();
    }, 90);
  }

  destroyDocument() {
    this.revision++;
    this.observer?.disconnect();
    this.observer = null;
    clearTimeout(this.scrollTimer);
    clearTimeout(this.zoomTimer);
    this.zoomTimer = this.target = null;
    for (const section of this.rendering.keys()) this.cancel(section);
    for (const {canvas} of this.painted.values()) discard(canvas);
    this.painted.clear();
    this.pending.clear();
    this.visible.clear();
    this.sections = [];
    this.pagesRoot.replaceChildren();
    this.pdf = null;
  }

  destroy() {
    this.destroyDocument();
    this.container.removeEventListener('scroll', this.onScroll);
  }
}
