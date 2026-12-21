export const scenarios = {
  idle: ['A · Idle at tee', 30],
  camera: ['B · Camera orbit and zoom', 12],
  driver: ['C · Full-power driver', 25],
  iron: ['D · Iron approach', 20],
  putting: ['E · Short, medium and long putts', 45],
  vegetation: ['F · Dense vegetation', 12],
  overhead: ['G · Overhead and green map', 12],
  collision: ['H · Trunk, canopy, sand and cup', 65],
  restarts: ['I · 20 restarts', null],
  course: ['J · Load all 18 holes', null],
  stability: ['K · 15-minute gameplay loop', 900],
};
const wait = (ms, signal) => new Promise((resolve,reject)=>{
  if(signal.aborted)return reject(signal.reason);
  const stop=()=>{clearTimeout(timer);reject(signal.reason);};
  const timer=setTimeout(()=>{signal.removeEventListener('abort',stop);resolve();},ms);
  signal.addEventListener('abort',stop,{once:true});
});

export function createBenchmark(panel, monitor, game) {
  panel.innerHTML=`<label>Scenario <select></select></label>
    <div><button data-run>Run scenario</button> <button data-suite>Run suite</button> <button data-hardware>Run 90-second hardware check</button> <button data-stop>Stop</button></div>
    <div><button data-json>Export JSON</button> <button data-csv>Export CSV</button></div>
    <label>Compare saved baseline <input type="file" accept=".json,application/json"></label>
    <pre role="status">Ready</pre>`;
  const select=panel.querySelector('select');
  for(const [key,[title]] of Object.entries(scenarios))select.add(new Option(title,key));
  const status=panel.querySelector('[role=status]');
  let controller;
  const results=[];
  const runButton=panel.querySelector('[data-run]');
  const suiteButton=panel.querySelector('[data-suite]');
  const stopButton=panel.querySelector('[data-stop]');
  const hardwareButton=panel.querySelector('[data-hardware]');
  stopButton.disabled=true;
  const scenarioLimit = result => { if(results.length===128)results.shift();results.push(result); };

  async function play(kind, signal, maxMs=20000) {
    game.start(kind);
    await wait(150,signal);
    const deadline=performance.now()+maxMs;
    while(!game.settled() && performance.now()<deadline)await wait(100,signal);
    return game.settled();
  }
  async function runScenario(key, signal) {
    if(key==='hardware'){
      const start=performance.now(), checks=[];
      for(const [scene,budget,shot] of [
        ['idle',10000],['camera',10000],['vegetation',10000],['driver',16000,'driver'],
        ['iron',14000,'iron'],['putting',10000,'short'],['overhead',10000],['restarts',3000],
      ]){
        const beacon=performance.now();
        status.textContent='Hardware check · '+scenarios[scene][0];
        game.prepare(scene);
        await wait(800,signal);
        monitor.reset();
        let settled;
        if(scene==='restarts')game.restart();
        if(scene==='overhead')game.overheadStep(1);
        if(shot)settled=await play(shot,signal,budget-1000);
        await wait(Math.max(0,budget-(performance.now()-beacon)),signal);
        checks.push({scenario:scene,settled,report:monitor.snapshot(false)});
      }
      return {scenario:key,status:checks.some(item=>item.settled===false||
        item.report.counters.errors>0||item.report.counters.contextLost>0)?'failed':'passed',
        durationMs:performance.now()-start,checks,report:monitor.snapshot()};
    }
    if(!scenarios[key])throw new Error('Unknown scenario '+key);
    status.textContent='Running '+scenarios[key][0];
    game.prepare(key);
    await wait(1500,signal);
    monitor.reset();
    const begun=performance.now();
    const initial=monitor.snapshot();
    const checks=[];
    if(key==='course'){
      game.pauseCourseView(true);
      try{
        for(let hole=1;hole<=18;hole++){
          signal.throwIfAborted();
          status.textContent='Loading hole '+hole+' of 18';
          checks.push(await game.loadHole(hole,signal));
        }
      }finally{
        game.pauseCourseView(false);
      }
    }else if(key==='restarts'){
      for(let i=0;i<20;i++){
        signal.throwIfAborted();
        const start=performance.now();
        game.restart();
        const restartMs=performance.now()-start;
        await wait(120,signal);
        const {rendering}=monitor.snapshot();
        const {geometries,textures,programs,heapBytes}=rendering;
        checks.push({restart:i+1,restartMs,geometries,textures,programs,heapBytes});
      }
    }else if(key==='driver'||key==='iron'){
      checks.push({shot:key,settled:await play(key,signal),outcome:game.outcome()});
    }else if(key==='putting'||key==='collision'){
      for(const shot of key==='putting'?['short','medium','long']:['trunk','canopy','sand','cup','lip-out']){
        const settled=await play(shot,signal),outcome=game.outcome();
        const expected={trunk:outcome.trunk||outcome.contacts.includes('trunk'),
          canopy:outcome.canopy||outcome.contacts.includes('canopy'),
          sand:Boolean(outcome.landing),cup:outcome.phase==='holed','lip-out':outcome.lipOut};
        checks.push({shot,settled,outcome,ok:expected[shot]});
      }
    }else if(key==='stability'){
      const shots=['driver','iron','short','medium','long'];
      let count=0,lastCheckpoint=begun;
      while(performance.now()-begun<900000){
        const shot=shots[count++%shots.length];
        const settled=await play(shot,signal);
        if(!settled)checks.push({shot,settled,outcome:game.outcome()});
        const now=performance.now();
        if(now-lastCheckpoint>=60000){
          const {rendering,frame}=monitor.snapshot(false);
          const {geometries,textures,programs,heapBytes}=rendering;
          checks.push({elapsedMs:now-begun,geometries,textures,programs,heapBytes,frame});
          lastCheckpoint=now;
        }
        status.textContent='Stability run · '+Math.floor((performance.now()-begun)/1000)+' of 900 s · '+count+' shots';
        await wait(250,signal);
      }
      checks.push({shotsAttempted:count});
    }else if(key==='overhead'){
      for(let step=0;step<4;step++){
        game.overheadStep(step);
        await wait(3000,signal);
      }
    }else await wait(scenarios[key][1]*1000,signal);
    const report=monitor.snapshot();
    const failed=checks.some(check=>check.settled===false||check.ok===false)||
      ['errors','rejections','contextLost','physicsFallbacks'].some(key=>report.counters[key]>initial.counters[key]);
    return {scenario:key,status:failed?'failed':'passed',durationMs:performance.now()-begun,checks,initial,report};
  }
  async function run(keys) {
    if(controller)return;
    controller=new AbortController();
    runButton.disabled=suiteButton.disabled=hardwareButton.disabled=true;
    stopButton.disabled=false;
    const {signal}=controller;
    const completed=[];
    try{
      for(const key of keys){
        try{
          const result=await runScenario(key,signal);
          scenarioLimit(result);
          completed.push(result);
        }catch(error){
          const result={scenario:key,status:signal.aborted?'stopped':'failed',error:String(error),report:monitor.snapshot()};
          scenarioLimit(result);
          completed.push(result);
          if(signal.aborted)break;
        }
      }
    }finally{
      game.finish();
      status.textContent=completed.map(result=>result.scenario+': '+result.status).join('\n');
      controller=null;
      runButton.disabled=suiteButton.disabled=hardwareButton.disabled=false;
      stopButton.disabled=true;
    }
    return completed;
  }

  function download(text,extension) {
    const url=URL.createObjectURL(new Blob([text],{type:extension==='csv'?'text/csv':'application/json'}));
    const link=document.createElement('a');
    link.href=url;
    link.download='landing-spot-phase2.'+extension;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  const exportReport=()=>({schemaVersion:1,generatedAt:new Date().toISOString(),results:results.length?results:[{scenario:'manual',status:'observed',report:monitor.snapshot()}]});
  hardwareButton.onclick=()=>run(['hardware']);
  runButton.onclick=()=>run([select.value]);
  suiteButton.onclick=()=>run(Object.keys(scenarios));
  stopButton.onclick=()=>controller?.abort('Stopped by user');
  panel.querySelector('[data-json]').onclick=()=>download(JSON.stringify(exportReport(),null,2),'json');
  panel.querySelector('[data-csv]').onclick=()=>{
    const rows=[['Scenario','Status','Timestamp','Duration ms','Samples','Average FPS','P95 frame ms','Details JSON']];
    for(const result of exportReport().results){
      const report=result.report;
      rows.push([result.scenario,result.status,report.timestamp,result.durationMs,report.frame.count,report.fps.average,report.frame.p95,JSON.stringify(result)]);
    }
    download(rows.map(row=>row.map(value=>'"'+String(value??'').replaceAll('"','""')+'"').join(',')).join('\n'),'csv');
  };
  panel.querySelector('input').onchange=async event=>{
    try{
      const baseline=JSON.parse(await event.target.files[0].text());
      if(baseline.schemaVersion!==1||!Array.isArray(baseline.results))throw new Error('Unsupported baseline');
      const lines=results.map(current=>{
        const prior=baseline.results.find(item=>item.scenario===current.scenario&&compatible(item.report,current.report));
        const a=prior?.report.frame.p95,b=current.report.frame.p95;
        const oldFps=prior?.report.fps.average,newFps=current.report.fps.average;
        return a&&b&&oldFps&&newFps?`${current.scenario}: ${((b/a-1)*100).toFixed(1)}% P95 frame time, ${((newFps/oldFps-1)*100).toFixed(1)}% average FPS`:`${current.scenario}: no compatible baseline`;
      });
      status.textContent=lines.join('\n')||'Run a scenario before comparing.';
    }catch(error){status.textContent=String(error);}
  };
  return { run, exportReport };
}

function compatible(a,b){
  return a.device.gpu!==null && a.device.gpu===b.device.gpu &&
    a.device.browser===b.device.browser && a.game.hole===b.game.hole &&
    a.game.engine===b.game.engine && a.detailed===b.detailed &&
    a.rendering.effectivePixelRatio===b.rendering.effectivePixelRatio &&
    (a.game.graphics?.effective??'high')===(b.game.graphics?.effective??'high') &&
    a.rendering.renderResolution.join()===b.rendering.renderResolution.join();
}
