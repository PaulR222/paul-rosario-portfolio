import {courses,terrainPrefix} from './front-nine.mjs';
// Bump when replacing any terrain export. Only immutable course files belong here.
const version='landing-terrain-v1';
const terrain=['layout.json','heights.bin','lies.bin'];
const files=course=>course!=='augusta'?terrain:[...terrain,'aerial.webp'];
export function terrainUrl(number,file,course='augusta'){
  const url=new URL('./'+terrainPrefix(course,number)+'-'+file,import.meta.url);
  if(course==='alpine'&&number>1)url.search=number===9&&file==='lies.bin'?'v=alpenglow-3':'v=alpine-nine-2';
  if(course==='kuroshio')url.search='v=kuroshio-3';
  return url;
}
let store;
async function storage(){
  try{return await (store??=globalThis.caches?.open(version));}catch{return null;}
}
// Decode before caching so prefetch, retries and offline reads share the raw key.
async function fetchTerrain(url,options){
  if(url.pathname.endsWith('-lies.bin')&&typeof DecompressionStream==='function'&&options.cache!=='reload'){
    const packed=new URL(url);
    packed.pathname+='.gz';
    try{
      const response=await fetch(packed,options);
      if(response.ok){
        const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
        return new Response(await new Response(stream).arrayBuffer());
      }
    }catch{
      // A stale edge or a browser without gzip support can use the original.
    }
  }
  return fetch(url,options);
}
export async function terrainFile(url,background=false){
  const cache=await storage();
  const saved=await cache?.match(url).catch(()=>null);
  if(saved)return saved;
  for(let attempt=0;attempt<2;attempt++){
    try{
      const response=await fetchTerrain(url,{priority:background?'low':'high',
        cache:attempt?'reload':'default',signal:globalThis.AbortSignal?.timeout?.(15000)});
      if(!response.ok)throw Error('Missing '+url.pathname);
      if(cache){
        const write=cache.put(url,response.clone()).catch(()=>{});
        if(background)await write;
      }
      return response;
    }catch(error){
      if(attempt||background)throw error;
    }
  }
}
export async function clearTerrain(number,course='augusta'){
  const cache=await storage();
  if(cache)await Promise.allSettled(files(course).map(file=>cache.delete(terrainUrl(number,file,course))));
}
export function warmNext(number,course='augusta'){
  const connection=navigator.connection;
  if(number>=courses[course].holes.length||connection?.saveData||/2g|3g/.test(connection?.effectiveType))return;
  const warm=async()=>{
    if(!await storage())return;
    for(const file of files(course)){
      if(document.hidden||!navigator.onLine)return;
      try{await terrainFile(terrainUrl(number+1,file,course),true);}catch{return;}
    }
  };
  if(window.requestIdleCallback)requestIdleCallback(warm,{timeout:8000});
  else setTimeout(warm,3000);
}
