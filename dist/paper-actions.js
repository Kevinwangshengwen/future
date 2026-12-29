// Only the PDF selected in the archive is passed to these controls. In
// particular, don't share the surrounding page, a score or a session URL.
const paths = {
  back:'M15 5l-7 7 7 7',
  print:'M6 9V3h12v6M6 17H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M6 14h12v7H6zM17.5 11.5h1',
  share:'M8 9H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2h-2M12 15V2m-4 4 4-4 4 4',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4'
};
function icon(button,kind,text) {
  button.innerHTML='<svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[kind]+'"/></svg>';
  button.append(text);
}

// The reader recycles off-screen canvases. Render each page independently
// into an isolated print layout. Some WebKit clients print the parent
// document even when print() is called on a child frame.
async function printPages(pdf,pages,progress,signal) {
  const first=await pdf.getPage(1);
  const {width,height}=first.getViewport({scale:1});
  const style=document.createElement('style');
  // Reserve room for print drivers that impose non-printable margins.
  style.media='print';
  style.textContent='@page {size:A4 '+(width>height?'landscape':'portrait')+';margin:0}'+
    '.ba-print-pages img {aspect-ratio:'+(width>height?'297/196':'210/282')+'}';
  pages.append(style);
  // Reuse one canvas to keep peak memory bounded on tablets and phones.
  const canvas=document.createElement('canvas');
  let render;
  const cancel=()=>render?.cancel();
  signal.addEventListener('abort',cancel,{once:true});
  try {
    for(let n=1;n<=pdf.numPages;n++) {
      if(signal.aborted)return;
      progress((width>height?'A4 横向 · ':'')+'正在准备打印　'+n+' / '+pdf.numPages);
      const page=n===1?first:await pdf.getPage(n);
      if(signal.aborted)return;
      const natural=page.getViewport({scale:1});
      const viewport=page.getViewport({scale:Math.min(2.5,Math.sqrt(3200000/(natural.width*natural.height)))});
      canvas.width=Math.ceil(viewport.width);
      canvas.height=Math.ceil(viewport.height);
      render=page.render({canvasContext:canvas.getContext('2d'),viewport,intent:'print',background:'#fff'});
      await render.promise;
      render=null;
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(signal.aborted)return;
      if(!blob)throw Error('Could not render print image');
      const img=document.createElement('img');
      img.src=URL.createObjectURL(blob);
      pages.append(img);
      await img.decode();
    }
  } finally {
    signal.removeEventListener('abort',cancel);
    canvas.width=canvas.height=1;
  }
}

function releasePages(pages) {
  if(!pages)return;
  for(const img of pages.querySelectorAll('img'))URL.revokeObjectURL(img.src);
  pages.remove();
}

export function paperActions({box,back,tools,download,title,url,signal}) {
  const print=document.createElement('button'), share=document.createElement('button');
  print.type=share.type='button';
  print.className='ba-print';
  print.disabled=true;
  icon(back,'back','返回');
  icon(print,'print','打印');
  icon(share,'share','分享');
  if(download)icon(download,'download','下载');
  tools.prepend(print,share);
  tools.setAttribute('role','group');
  tools.setAttribute('aria-label','文档操作');

  const status=document.createElement('div');
  status.className='ba-feedback';
  status.setAttribute('role','status');
  status.hidden=true;
  box.append(status);
  let timer,pages,pdf,file;
  function show(text,ms=0) {
    clearTimeout(timer);
    status.replaceChildren(text);
    status.hidden=false;
    if(ms)timer=setTimeout(()=>{status.hidden=true;},ms);
  }
  function direct(text) {
    show(text);
    const link=document.createElement('a');
    link.href=url;
    link.target='_blank';
    link.rel='noopener';
    link.textContent='打开 PDF';
    const close=document.createElement('button');
    close.type='button';
    close.textContent='关闭';
    close.onclick=()=>{status.hidden=true;};
    status.append(link,close);
  }

  share.onclick=async()=>{
    if(navigator.share){
      try {
        // Start the system sheet synchronously within the tap on Safari.
        await navigator.share(file?{title,files:[file]}:{title,url});
        return;
      } catch(e) {
        if(e.name==='AbortError'||signal.aborted)return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      if(!signal.aborted)show('已复制 PDF 链接',2300);
    } catch {
      if(signal.aborted)return;
      direct('长按或选中链接即可复制');
      const input=document.createElement('input');
      input.readOnly=true;
      input.value=url;
      input.setAttribute('aria-label','PDF 链接');
      status.append(input);
      input.focus();
      input.select();
    }
  };

  print.onclick=async()=>{
    if(!pdf||print.disabled||signal.aborted)return;
    print.disabled=true;
    try {
      if(!pages){
        pages=document.createElement('div');
        pages.className='ba-print-pages';
        pages.setAttribute('aria-hidden','true');
        await printPages(pdf,pages,show,signal);
        if(signal.aborted)return;
        document.body.append(pages);
      }
      status.hidden=true;
      let opened=false;
      const started=()=>{opened=true;};
      window.addEventListener('beforeprint',started,{once:true});
      try {window.print();} finally {window.removeEventListener('beforeprint',started);}
      if(!opened&&!signal.aborted){
        direct('也可通过 PDF 打印');
        timer=setTimeout(()=>{status.hidden=true;},5500);
      }
    } catch {
      releasePages(pages);
      pages=null;
      if(!signal.aborted)direct('请打开 PDF，在系统菜单中选择「打印」。');
    } finally {
      print.disabled=false;
    }
  };
  box.addEventListener('keydown',event=>{
    if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='p'){
      event.preventDefault();
      print.click();
    }
  },{signal});
  signal.addEventListener('abort',()=>{
    clearTimeout(timer);
    releasePages(pages);
    file=pdf=null;
  },{once:true});
  return {
    failed() {
      if(pdf)return;
      print.disabled=false;
      print.onclick=()=>direct('请打开 PDF，在系统菜单中选择「打印」。');
    },
    async ready(documentPdf) {
      pdf=documentPdf;
      print.disabled=false;
      if(!navigator.share||!navigator.canShare)return;
      try {
        const make=bytes=>new File([bytes],title+'.pdf',{type:'application/pdf'});
        if(!navigator.canShare({files:[make('%PDF-')]}))return;
        const bytes=await pdf.getData();
        if(signal.aborted)return;
        const candidate=make(bytes);
        if(navigator.canShare({files:[candidate]}))file=candidate;
      } catch { /* The public PDF URL remains shareable. */ }
    }
  };
}
