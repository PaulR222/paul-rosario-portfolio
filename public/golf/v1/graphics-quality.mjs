const presets={
  performance:{dpr:1,pixels:1000000,shadow:512,grass:.55,target:30,effects:false},
  balanced:{dpr:1.25,pixels:1800000,shadow:1024,grass:.78,target:60,effects:true},
  high:{dpr:1.6,pixels:4200000,shadow:2048,grass:1,target:60,effects:true},
  ultra:{dpr:2,pixels:7000000,shadow:2048,grass:1,target:60,effects:true},
};
const preference='landing-spot-graphics-v1';
const valid=value=>value==='auto'||Object.prototype.hasOwnProperty.call(presets,value);

export function chooseGraphics(options,isolated) {
  const explicit=options.get('quality');
  if(valid(explicit))return explicit;
  if(isolated)return 'high';
  try {
    const saved=localStorage.getItem(preference);
    if(valid(saved))return saved;
  }catch {}
  return 'auto';
}

export function createQuality({selected='auto',locked=false,isolated=false,compact=false,apply}) {
  const levels=Object.keys(presets);
  const initial=compact?'balanced':'high';
  let effective=selected==='auto'?initial:selected;
  let scale=1, previous, warmUntil=0, lastDecision=0, slowFor=0, fastFor=0, floor=0;
  let samples=[],cpuSamples=[], consecutiveStalls=0, probe, limit='Unknown';
  const history=[];
  let adjustments=0;
  function reset(now) {
    previous=undefined;
    samples=[];cpuSamples=[];
    slowFor=fastFor=consecutiveStalls=0;
    warmUntil=now+2200;
    lastDecision=now;
    probe=undefined;
  }
  function settings() {return {...presets[effective],scale};}
  function announce(now,reason) {
    if(history.length===32)history.shift();
    history.push({at:Math.round(now),effective,scale,reason});
    adjustments++;
    apply(settings());
  }
  function select(value,now,{save=false}={}) {
    if(!valid(value))return;
    selected=value;
    effective=value==='auto'?initial:value;
    scale=1;floor=0;limit='Unknown';
    reset(now);
    if(save&&!isolated){
      try {localStorage.setItem(preference,value);}catch {}
    }
    announce(now,'Preset selected');
  }
  function sample(now,{eligible=true,safe=true,cpu=0,gpu}={}) {
    if(selected!=='auto'||locked)return;
    const dt=now-(previous??now);
    previous=now;
    if(!eligible||now<warmUntil||dt<=0){
      if(!eligible){samples=[];cpuSamples=[];slowFor=fastFor=consecutiveStalls=0;}
      return;
    }
    consecutiveStalls=dt>220?consecutiveStalls+1:0;
    // Ignore isolated scheduling stalls, but still react to sustained very low frame rates.
    if(dt>220&&consecutiveStalls<3)return;
    samples.push(Math.min(dt,400));cpuSamples.push(cpu);
    if(samples.length>120){samples.shift();cpuSamples.shift();}
    if(samples.length<20||now-lastDecision<1000)return;
    const elapsed=Math.min(1500,now-lastDecision);
    lastDecision=now;
    const sorted=[...samples].sort((a,b)=>a-b);
    const median=sorted[Math.floor(sorted.length/2)],p85=sorted[Math.floor(sorted.length*.85)];
    const budget=1000/presets[effective].target;
    const cpuMean=cpuSamples.reduce((sum,value)=>sum+value,0)/cpuSamples.length;
    const cpuBound=cpuMean>budget*.8&&cpuMean>median*.65&&!(gpu>cpuMean);
    limit=cpuBound?'Likely CPU-limited':gpu>budget?'Likely GPU-limited':'Frame-time estimate';
    slowFor=median>budget*1.12&&p85>budget*1.3?slowFor+elapsed:0;
    // A 60 Hz display can provide headroom at a stable vsync interval.
    fastFor=median<=budget*1.04&&p85<budget*1.17&&cpuMean<budget*.8?fastFor+elapsed:0;
    if(!safe)return;
    const level=levels.indexOf(effective);
    const probeFailed=probe&&now-probe.at>3000&&median>probe.median*.95;
    if(probeFailed){floor=scale;probe=undefined;limit='Resolution probe showed limited benefit';}
    if(!cpuBound&&slowFor>=4000){
      if(scale>Math.max(.7,floor)+.01){
        scale=Math.max(.7,Math.round((scale-.1)*100)/100);
        announce(now,'Sustained slow frames');
        reset(now);
        probe={at:now,median};
      }else if(level>0&&scale<=.71&&floor===0){
        effective=levels[level-1];scale=1;
        announce(now,'Lower shadow and vegetation workload');
        reset(now);
      }
    }else if(fastFor>=14000){
      if(scale<1){
        scale=Math.min(1,Math.round((scale+.1)*100)/100);
        floor=0;
        announce(now,'Recovered sustained headroom');
        reset(now);
      }else if(level<levels.indexOf('high')){
        effective=levels[level+1];scale=.8;floor=0;
        announce(now,'Recovered higher detail');
        reset(now);
      }
    }
  }
  return {select,reset,sample,settings,snapshot:()=>({selected,effective,locked,scale,
    status:selected==='auto'&&!locked?'Adapting':locked?'Locked':'Manual',
    target:presets[effective].target,limitation:limit,adjustments,history:[...history]})};
}

export function pixelRatio(settings,width,height,native,maxDimension) {
  return Math.min(native,settings.dpr,Math.sqrt(settings.pixels/(width*height)),
    maxDimension/Math.max(width,height))*settings.scale;
}
