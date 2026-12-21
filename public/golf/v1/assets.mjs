// Bump when replacing any terrain export. Only immutable course files belong here.
const version='landing-terrain-v1';
const files=['layout.json','heights.bin','lies.bin','aerial.webp'];
export function terrainUrl(number,file){
  return new URL('./terrain/'+(number===7?'pampas':'hole-'+number)+'-'+file,import.meta.url);
}
let store;
async function storage(){
  try{return await (store??=globalThis.caches?.open(version));}catch{return null;}
}
export async function terrainFile(url,background=false){
  const cache=await storage();
  const saved=await cache?.match(url).catch(()=>null);
  if(saved)return saved;
  for(let attempt=0;attempt<2;attempt++){
    try{
      const response=await fetch(url,{priority:background?'low':'high',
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
export async function clearTerrain(number){
  const cache=await storage();
  if(cache)await Promise.allSettled(files.map(file=>cache.delete(terrainUrl(number,file))));
}
export function warmNext(number){
  const connection=navigator.connection;
  if(number>=18||connection?.saveData||/2g|3g/.test(connection?.effectiveType))return;
  const warm=async()=>{
    if(!await storage())return;
    for(const file of files){
      if(document.hidden||!navigator.onLine)return;
      try{await terrainFile(terrainUrl(number+1,file),true);}catch{return;}
    }
  };
  if(window.requestIdleCallback)requestIdleCallback(warm,{timeout:8000});
  else setTimeout(warm,3000);
}
