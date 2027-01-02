// Group normalized word coordinates into small same-origin packs. Fetch on intent only.
const packs=new Map();
async function read(code){
  const url=new URL('../data/words-'+code+'.json.gz',import.meta.url);
  const res=await fetch(url,{credentials:'omit'});
  if(!res.ok)throw Error('词位数据未找到');
  const bytes=new Uint8Array(await res.arrayBuffer());
  if(bytes[0]===31 && bytes[1]===139){
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}
export async function imageWords(img){
  const name=new URL(img.currentSrc||img.src,location.href).pathname.split('/').pop();
  if(!/^[\w-]+\.(webp|png)$/i.test(name))return [];
  let h=0;
  for(const c of name)h=(h*31+c.charCodeAt(0))&255;
  const key=h.toString(16).padStart(2,'0');
  if(!packs.has(key)){
    if(packs.size>=3)packs.delete(packs.keys().next().value);
    packs.set(key,read(key).catch(()=>{packs.delete(key);return {}}));
  }
  const rows=(await packs.get(key))[name]||[];
  return rows.map(([text,x,y,w,h])=>({text,x:x/10000,y:y/10000,w:w/10000,h:h/10000}));
}
