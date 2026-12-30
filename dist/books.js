import {account,mountAccountLink} from './account-client.js';
import {ContinuousPdfViewer,loadPdfJs,openPdfDocument,prepareReader} from './continuous-pdf.js?v=6';
const $=s=>document.querySelector(s);let task=null,scale=1,token=0,cover;
const viewer=new ContinuousPdfViewer({container:$('#book-scroll'),pagesRoot:$('#book-pages'),pageLabel:$('#book-page'),error:error=>{console.error(error);$('#book-message').textContent='部分页面暂时无法显示，可打开原文件阅读。';}});
function releaseBook(){
  cover?.removeAttribute('src');
  cover?.remove();
  cover=null;
  viewer.destroyDocument();
  task?.destroy().catch(()=>{});
  task=null;
}
async function savedCopy(url){
  try{
    if(!window.caches)return;
    const base=new URL('./',location.href).href;
    const name='pure-practice:books:'+base+':1';
    if(!await caches.has(name))return;
    const response=await (await caches.open(name)).match(new URL(url,base).href);
    if(response?.status===200)return await response.arrayBuffer();
  }catch{} // Storage limits or private browsing must not block online reading.
}
async function openBook(unit,firstSheet){
  const n=++token,url='assets/'+unit.toLowerCase()+'.pdf';
  releaseBook();
  if(!$('#book-reader').open)$('#book-reader').showModal();
  $('#book-title').textContent=unit+' · Pure Mathematics '+unit.slice(1);
  $('#book-original').href=url;
  $('#book-message').textContent='正在载入连续页面…';
  $('#book-zoom').textContent='适合宽度';
  $('#book-page').textContent='1 / –';
  if(firstSheet){
    cover=document.createElement('img');
    cover.className='ba-first-sheet';
    cover.alt=unit+' 教材封面预览';
    cover.fetchPriority='high';
    cover.style.cssText='display:block;width:100%;height:auto;margin:auto';
    cover.onerror=()=>{if(n===token)cover?.remove()};
    cover.src='assets/practice-previews/'+firstSheet+'.webp';
    $('#book-pages').append(cover);
  }
  scale=1;
  try{
    const [pdfjs,local]=await Promise.all([loadPdfJs(),savedCopy(url)]);
    if(n!==token)return;
    task=local?pdfjs.getDocument({data:local,isEvalSupported:false}):openPdfDocument(pdfjs,url,'book');
    const doc=await task.promise;
    if(n!==token)return;
    $('#book-message').textContent='';
    await viewer.open(doc,{zoom:scale});
    if(n!==token)return;
    if(cover && viewer.sections[0] && !viewer.sections[0].dataset.renderWidth){
      cover.style.cssText='position:absolute;inset:0;width:100%;height:100%';
      viewer.sections[0].prepend(cover);
    }
    account.activity('book','books').catch(()=>{});
  }catch(error){
    if(n!==token)return;
    $('#book-message').textContent='内嵌阅读暂未载入，请点击“原文件”打开。';
    console.error(error);
  }
}
function init(){try{
 prepareReader(document,'book','[data-book]');
 mountAccountLink().then(()=>account.activity('visit','books')).catch(console.error);
 document.addEventListener('click',e=>{const button=e.target.closest('[data-book]');if(button)openBook(button.dataset.book,button.dataset.cover);});$('#book-close').addEventListener('click',()=>$('#book-reader').close());$('#book-prev').addEventListener('click',()=>viewer.go(viewer.current-1));$('#book-next').addEventListener('click',()=>viewer.go(viewer.current+1));$('#book-plus').addEventListener('click',()=>{scale=Math.min(2.5,scale+.2);viewer.setZoom(scale);$('#book-zoom').textContent=Math.round(scale*100)+'%';});$('#book-minus').addEventListener('click',()=>{scale=Math.max(.6,scale-.2);viewer.setZoom(scale);$('#book-zoom').textContent=scale===1?'适合宽度':Math.round(scale*100)+'%';});$('#book-full').addEventListener('click',async()=>{const el=$('#book-reader'),on=el.classList.toggle('expanded');$('#book-full').textContent=on?'退出全屏':'全屏阅读';try{if(on&&document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else if(!on&&document.fullscreenElement)await document.exitFullscreen();}catch{}viewer.resize();});$('#book-reader').addEventListener('close',()=>{token++;releaseBook();$('#book-reader').classList.remove('expanded');$('#book-full').textContent='全屏阅读';if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});});let resize;window.addEventListener('resize',()=>{clearTimeout(resize);resize=setTimeout(()=>viewer.resize(),150);});}catch(error){console.error(error);$('.books-main').innerHTML='<div class="empty"><h1>教材暂时无法载入</h1><p>请刷新页面重试。</p></div>';}}
init();
