// Keep the reader's startup path small. The dictionary, UI, PDF extraction and
// word indexes load on the first actual lookup, never on a tap or scroll.
const media = '.continuous-pdf-page canvas,#pdf-canvas,.ba-first-sheet,.source-pdf-crop,.past-images img,.mcq-image img,.exam-preview img,.question-card img,.official-scheme-images img,img[src*="assets/extra-practice/"],img[src*="assets/practice-previews/"]';
const excluded = 'input,textarea,select,[contenteditable],[data-no-vocab],.inkpad,.ink,#sheets.writing,pp-study-tools,pp-word-lookup,svg,.katex,mjx-container';
const style = document.createElement('style');
style.textContent = ':is('+media+'),.past-image-link,.exam-image-link{-webkit-touch-callout:none;-webkit-user-drag:none}';
document.head.append(style);

let active, hold, selectionTimer;
const element = node => node?.nodeType === 1 ? node : node?.parentElement;
const inBubble = e => e.target?.localName === 'pp-word-lookup';
const editing = () => document.activeElement?.localName==='pp-word-lookup'
  && document.activeElement.shadowRoot?.activeElement?.localName==='input';
const valid = text => text.length <= 90 && /^[A-Za-z]+(?:[-’' ][A-Za-z]+)*$/.test(text)
  && text.split(' ').length <= 8;
const clean = s => s.normalize('NFKC').replace(/\s+/g,' ').replace(/[‐‑]/g,'-')
  .replace(/^[\s“"'‘(]+|[\s”"'’).,?!:;]+$/g,'');

function cancelHold() {
  clearTimeout(hold?.timer);
  hold = null;
}
function dismiss() {
  clearTimeout(selectionTimer);
  cancelHold();
  active?.abort();
  active = null;
}
function show(anchor, box, term='', touch=false) {
  if (!anchor?.isConnected || !box.width || !box.height) return;
  if (active && term && term===active.term && anchor===active.anchor && Math.abs(box.top-active.top)<3 && Math.abs(box.left-active.left)<3) return;
  dismiss();
  const controller = active = new AbortController();
  Object.assign(controller,{anchor,term,top:box.top,left:box.left});
  const {signal} = controller;
  import('./lookup-popover.js').then(({openLookup}) => {
    if (!signal.aborted && anchor.isConnected)
      return openLookup({anchor,box,term,touch,signal,close:dismiss,onManual:()=>controller.manual=true});
  }).catch(()=>{ if (!signal.aborted) dismiss(); });
}

// Preserve system selection handles, keyboard selection and the standard Copy
// command. A double click or a short highlighted phrase uses this path too.
function selected() {
  const selection = window.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed || selection.rangeCount!==1) return;
  const range = selection.getRangeAt(0);
  const anchor = element(range.startContainer);
  if (!anchor || anchor.getRootNode()?.host || anchor.closest(excluded) || element(range.endContainer)?.closest(excluded)) return;
  const text = clean(selection.toString());
  if (valid(text)) show(anchor,range.getBoundingClientRect(),text);
}
document.addEventListener('selectionchange',()=>{
  clearTimeout(selectionTimer);
  if (!window.getSelection()?.isCollapsed && !document.activeElement?.matches('input,textarea,select,[contenteditable],pp-word-lookup'))
    selectionTimer = setTimeout(selected,280);
});

function heldWord(x,y) {
  const caret = document.caretPositionFromPoint?.(x,y);
  const fallback = !caret && document.caretRangeFromPoint?.(x,y);
  const node = caret?.offsetNode || fallback?.startContainer;
  const offset = caret?.offset ?? fallback?.startOffset;
  if (node?.nodeType!==3 || node.parentElement?.closest(excluded)) return;
  const range = document.createRange();
  for (const match of node.data.matchAll(/[A-Za-z]+(?:[-'’‐‑][A-Za-z]+)*/g)) {
    if (match.index>offset) break;
    if (match.index+match[0].length<offset) continue;
    const text = clean(match[0]);
    if (!valid(text)) return;
    range.setStart(node,match.index);
    range.setEnd(node,match.index+match[0].length);
    const box = range.getBoundingClientRect();
    if (x>=box.left-2 && x<=box.right+2 && y>=box.top-2 && y<=box.bottom+2)
      show(node.parentElement,box,text);
    return;
  }
}

function down(e) {
  if (inBubble(e)) return;
  dismiss();
  const target = e.target;
  if (!e.isPrimary || e.button!==0 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey ||
      !target.closest || target.closest(excluded)) return;
  const image = target.closest(media) || target.closest('.past-image-link,.exam-image-link')?.querySelector(media);
  if (!image && target.closest('button,a,label,[role="button"],[role="separator"],canvas,summary')) return;
  const x=e.clientX, y=e.clientY, touch=e.pointerType==='touch';
  hold = {id:e.pointerId,x,y,timer:setTimeout(()=>{
    hold = null;
    if (!target.isConnected) return;
    if (!image) return heldWord(x,y);
    const box = image.getBoundingClientRect();
    if (x<box.left || x>box.right || y<box.top || y>box.bottom) return;
    show(image,new DOMRect(x,y,1,1),'',touch);
  },430)};
}
document.addEventListener('pointerdown',down,{capture:true,passive:true});
document.addEventListener('pointermove',e=>{
  if (hold?.id===e.pointerId && Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>9) cancelHold();
},{capture:true,passive:true});
for (const type of ['pointerup','pointercancel']) document.addEventListener(type,e=>{
  if (hold?.id===e.pointerId) cancelHold();
},{capture:true,passive:true});
// Older cached renderers may still wrap a preview in a link or button.
// Suppress activation regardless of press length or synthesized click timing.
for (const type of ['click','auxclick']) window.addEventListener(type,e=>{
  if (!e.target.closest?.('a.past-image-link,button.past-image-link,a.exam-image-link')) return;
  e.preventDefault();
  e.stopImmediatePropagation();
},true);
// Block the image callout and drag only. Leave text selection, pinch, scroll
// and the explicit reader controls to the browser.
for (const type of ['contextmenu','dragstart']) document.addEventListener(type,e=>{
  if (e.target.closest?.(media) && !e.target.closest(excluded)) e.preventDefault();
},true);
document.addEventListener('keydown',e=>{
  if (active && e.key==='Escape') {
    e.stopImmediatePropagation();
    e.preventDefault();
    dismiss();
  }
},true);
document.addEventListener('scroll',e=>{
  if ((active || hold) && !inBubble(e) && !editing()) dismiss();
},{capture:true,passive:true});
document.addEventListener('close',e=>{
  if (active && e.target.contains(active.anchor)) dismiss();
},true);
for (const event of ['pagehide','popstate','hashchange'])
  window.addEventListener(event,dismiss,{passive:true});
for (const surface of [window,window.visualViewport])
  surface?.addEventListener('resize',()=>{
    if (!editing() && !active?.manual) dismiss();
  },{passive:true});
