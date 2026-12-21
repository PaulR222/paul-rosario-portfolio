// One render at a time. A page owns one hole and at most eight saved views.
export function createMinimapCache(render, wake, report, available=()=>true) {
  const images=new Map();
  const stats={hits:0,misses:0,builds:0,failures:0};
  let wanted, pending, generation=0, timer, failed;
  function pump() {
    if(!available()||pending||timer!==undefined||!wanted||images.has(wanted.key)||failed===wanted.key)return;
    timer=setTimeout(async()=>{
      timer=undefined;
      if(!available()||!wanted||images.has(wanted.key))return;
      const {key,view}=wanted, epoch=generation;
      const start=performance.now();
      pending={epoch};
      try {
        const image=await render(view);
        if(epoch!==generation)return;
        images.set(key,image);
        if(images.size>8)images.delete(images.keys().next().value);
        stats.builds++;
        report(view.kind==='green'?'Green map generation':'Hole map generation',start);
      } catch(error) {
        if(epoch===generation){
          failed=key;
          stats.failures++;
        }
      } finally {
        if(pending?.epoch===epoch)pending=undefined;
        wake();
        pump();
      }
    },0);
  }
  return {
    get(key,view) {
      if(wanted?.key!==key){
        const started=performance.now();
        const image=images.get(key);
        if(image){
          stats.hits++;
          images.delete(key);
          images.set(key,image);
          report('Cached map retrieval',started);
        }else stats.misses++;
        wanted={key,view};
      }
      pump();
      return images.get(key);
    },
    reuse(key) {
      const started=performance.now();
      if(!images.has(key))return;
      stats.hits++;
      report('Cached map retrieval',started);
    },
    clear() {
      generation++;
      clearTimeout(timer);
      timer=undefined;
      pending=wanted=failed=undefined;
      images.clear();
    },
    snapshot() {
      let bytes=0;
      for(const image of images.values())bytes+=image.width*image.height*4;
      return {...stats,entries:images.size,estimatedImageBytes:bytes,activeReady:Boolean(wanted&&images.has(wanted.key))};
    },
  };
}
