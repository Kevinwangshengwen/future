import {loadPdfJs, openPdfDocument} from './continuous-pdf.js?v=6';

export function cropMarkup(crop, label) {
  if (crop.image) {
    const [name, width, height] = crop.image;
    return `<img class="source-pdf-crop" src="assets/extra-practice/${name}" width="${width}" height="${height}" loading="lazy" decoding="async" alt="${label}">`;
  }
  const source = encodeURIComponent(JSON.stringify(crop));
  if (crop.preview) {
    const [name, width, height] = crop.preview;
    return `<img class="source-pdf-crop" src="assets/practice-previews/${name}.webp" width="${width}" height="${height}" loading="lazy" decoding="async" data-pdf-crop="${source}" alt="${label}">`;
  }
  return `<canvas class="source-pdf-crop" data-pdf-crop="${source}" aria-label="${label}"></canvas>`;
}

// Keep PDF work close to the viewport and reuse previews across list renders.
export function createCropLoader() {
  const maxCachedPixels = 8_000_000;
  const maxCropPixels = 3_000_000;
  const documents = new Map();
  const previews = new Map();
  const pending = new Set();
  const running = new Map();
  let cachedPixels = 0, opening = 0;

  function copy(target, source) {
    observer?.unobserve(target);
    target.width = source.width;
    target.height = source.height;
    target.getContext('2d').drawImage(source, 0, 0);
    target.dataset.ready = 'true';
    retentionObserver?.observe(target);
  }

  function cancel(canvas) {
    pending.delete(canvas);
    const job = running.get(canvas);
    if (!job) return;
    running.delete(canvas);
    job.render?.cancel();
    // Keep the shared PDF.js download alive. Another visible crop can
    // reuse it immediately, without waiting behind the abandoned render.
  }

  async function draw(canvas, job) {
    const stale = () => running.get(canvas) !== job || !canvas.isConnected;
    const source = canvas.dataset.pdfCrop;
    const {pdf: url, page: number, crop: [x, y, width, height]} = JSON.parse(decodeURIComponent(source));
    const displayWidth = canvas.getBoundingClientRect().width;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const targetWidth = Math.max(720, Math.min(1920, Math.ceil(displayWidth * dpr / 160) * 160));
    const key = `${source}:${targetWidth}`;
    if (previews.has(key)) {
      const preview = previews.get(key);
      previews.delete(key);
      previews.set(key, preview);
      copy(canvas, preview);
      return;
    }
    const pdfjs = await loadPdfJs();
    if (stale()) return;

    let entry = documents.get(url);
    if (!entry) {
      const task = openPdfDocument(pdfjs, url, 'preview');
      opening++;
      const ready = task.promise.finally(() => { opening--; });
      entry = {task, ready, users: 0};
    }
    documents.delete(url);
    documents.set(url, entry);
    entry.users++;
    let loaded = false;
    try {
      const pdf = await entry.ready;
      loaded = true;
      if (stale()) return;
      const page = await pdf.getPage(number);
      if (stale()) return;
      const natural = page.getViewport({scale: 1});
      const cropWidth = natural.width * width;
      const cropHeight = natural.height * height;
      const scale = Math.min(targetWidth / cropWidth, Math.sqrt(maxCropPixels / (cropWidth * cropHeight)));
      const viewport = page.getViewport({scale});
      const preview = document.createElement('canvas');
      preview.width = Math.max(1, Math.round(viewport.width * width));
      preview.height = Math.max(1, Math.round(viewport.height * height));
      const context = preview.getContext('2d');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, preview.width, preview.height);
      job.render = page.render({canvasContext: context, viewport, transform: [1, 0, 0, 1, -viewport.width * x, -viewport.height * y]});
      await job.render.promise;
      if (stale()) return;
      const previous = previews.get(key);
      if (previous) cachedPixels -= previous.width * previous.height;
      previews.set(key, preview);
      cachedPixels += preview.width * preview.height;
      while (cachedPixels > maxCachedPixels) {
        const [oldKey, oldest] = previews.entries().next().value;
        previews.delete(oldKey);
        cachedPixels -= oldest.width * oldest.height;
        oldest.width = oldest.height = 1;
      }
      if (canvas.isConnected) copy(canvas, preview);
    } catch (error) {
      if (loaded && stale()) return;
      if (documents.get(url) === entry) documents.delete(url);
      throw error;
    } finally {
      entry.users--;
      if (!entry.users && documents.get(url) !== entry) entry.task.destroy().catch(() => {});
      for (const [oldUrl, old] of documents) {
        if (documents.size <= 6) break;
        if (old.users) continue;
        documents.delete(oldUrl);
        old.task.destroy().catch(() => {});
      }
    }
  }

  function drain() {
    // Bound stale fetches during long flings as well as concurrent renders.
    while (running.size < 2 && opening < 4 && pending.size) {
      const canvas = pending.values().next().value;
      pending.delete(canvas);
      if (running.has(canvas)) continue;
      if (!canvas.isConnected || canvas.closest('[hidden]')) {
        observer?.unobserve(canvas);
        delete canvas.dataset.ready;
        continue;
      }
      const job = {};
      running.set(canvas, job);
      draw(canvas, job).catch(error => {
        if (running.get(canvas) !== job || !canvas.isConnected) return;
        observer?.unobserve(canvas);
        canvas.dataset.ready = 'error';
        const fallback = canvas.nextElementSibling;
        if (fallback?.hasAttribute('data-crop-fallback')) {
          fallback.hidden = false;
          canvas.hidden = true;
        }
        console.error(error);
      }).finally(() => {
        if (running.get(canvas) === job) running.delete(canvas);
        drain();
      });
    }
  }

  const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!target.isConnected) observer.unobserve(target);
      if (!isIntersecting || !target.isConnected || target.closest('[hidden]')) cancel(target);
      else if (!running.has(target)) pending.add(target);
    }
    drain();
  }, {rootMargin: '180px 0px'}) : null;

  // Let long practice lists release off-screen backing stores and redraw on return.
  const retentionObserver = observer && new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (isIntersecting) continue;
      retentionObserver.unobserve(target);
      if (!target.isConnected || target.dataset.ready !== 'true') continue;
      target.height = Math.max(1, Math.round(300 * target.height / target.width));
      target.width = 300;
      target.dataset.ready = 'loading';
      observer.observe(target);
    }
  }, {rootMargin: '900px 0px'});

  function observe(canvas) {
      if (canvas.closest('[hidden]')) return;
      if (canvas.tagName === 'IMG') {
        canvas.dataset.ready = 'preview';
        const recover = () => {
          if (!canvas.isConnected) return;
          const replacement = document.createElement('canvas');
          replacement.className = canvas.className;
          replacement.dataset.pdfCrop = canvas.dataset.pdfCrop;
          replacement.setAttribute('aria-label', canvas.alt);
          canvas.replaceWith(replacement);
          observe(replacement);
        };
        if (canvas.complete && !canvas.naturalWidth) recover();
        else canvas.addEventListener('error', recover, {once:true});
        return;
      }
      const {crop: [, , width, height], width: pageWidth = 595, height: pageHeight = 842} =
        JSON.parse(decodeURIComponent(canvas.dataset.pdfCrop));
      canvas.height = Math.max(1, Math.round(canvas.width * pageHeight * height / (pageWidth * width)));
      canvas.dataset.ready = 'loading';
      if (observer) observer.observe(canvas);
      else {
        pending.add(canvas);
        drain();
      }
  }

  return {
    observe,
    disconnect() {
      observer?.disconnect();
      retentionObserver?.disconnect();
      pending.clear();
      for (const canvas of running.keys()) cancel(canvas);
    }
  };
}
