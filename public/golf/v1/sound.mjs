export function impactSound(club,power,yards){
  if(!club.flight)return 'putt';
  if(club.group==='Driver and woods')return 'drive';
  if(club.group==='Hybrids')return 'hybrid';
  if(club.group==='Irons')return 'iron';
  return power<=.62&&yards<=35?'chip':'strike';
}

export function golfAudio({persistent=true,muted=false,ambience=null}={}) {
  let context, master, noise;
  let recordings,bagGain;
  let bagTake=-1,bagRequest=0;
  let background,level,touring=false;
  let enabled=!muted;
  try { if(persistent)enabled=localStorage.getItem('landing-spot-sound')!=='off'; } catch { /* Storage is optional. */ }
  let sources;
  function mix(){
    if(!level)return;
    const volume=document.hidden?0:touring?.88:.41;
    level.gain.setTargetAtTime(volume,context.currentTime,document.hidden?.025:.27);
  }

  // Fetch one local loop after a gesture. Sound effects and the landscape
  // share the same mute control. Never start a stream just for loading a URL.
  async function loadAmbience(){
    const response=await fetch(ambience,{priority:'low'});
    if(!response.ok)return;
    const buffer=await context.decodeAudioData(await response.arrayBuffer());
    if(context.state==='closed')return;
    background=context.createBufferSource();
    background.buffer=buffer;
    background.loop=true;
    level=context.createGain();
    level.gain.value=0;
    background.connect(level).connect(master);
    background.start();
    document.addEventListener('visibilitychange',mix);
    mix();
  }

  function loadSources(){
    return new Map(['clubs','drive','hybrid','iron','strike','chip','putt','cup'].map(name=>[
      name,fetch(new URL('./audio/'+name+'.wav',import.meta.url))
        .then(response=>response.ok?response.arrayBuffer():null)
        .catch(()=>null),
    ]));
  }

  function unlock() {
    if(!enabled)return;
    const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(!Audio)return;
    if(!context){
      try { context=new Audio(); } catch { return; }
      master=context.createGain();
      master.gain.value=.49;
      master.connect(context.destination);
      noise=context.createBuffer(1,Math.floor(context.sampleRate*.34),context.sampleRate);
      const samples=noise.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=2*Math.random()-1;
      sources ||= loadSources();
      recordings=new Map(Array.from(sources,([name,source])=>[
        name,source.then(bytes=>bytes?context.decodeAudioData(bytes):null).catch(()=>null),
      ]));
      if(ambience)loadAmbience().catch(()=>{});
    }
    if(context.state==='suspended')context.resume().catch(()=>{});
  }

  function rustle(){
    // While the first sample loads, only the latest selection should sound.
    const request=++bagRequest;
    recordings.get('clubs').then(buffer=>{
      if(!buffer||request!==bagRequest||!enabled||context.state==='closed')return;
      const now=context.currentTime;
      // Fade the previous shuffle when moving quickly through the rack.
      bagGain?.gain.setTargetAtTime(0,now,.012);
      bagGain=context.createGain();
      bagGain.gain.value=.53;
      const source=context.createBufferSource();
      source.buffer=buffer;
      source.connect(bagGain).connect(master);
      // Three equal-length takes in one file. Avoid consecutive repeats.
      const duration=buffer.duration/3;
      bagTake=bagTake<0?Math.floor(Math.random()*3):(bagTake+1+Math.floor(Math.random()*2))%3;
      source.start(now,bagTake*duration,duration);
    });
  }

  function tone(now,frequency,end,duration,volume,type='sine',attack=.005){
    const oscillator=context.createOscillator();
    const envelope=context.createGain();
    oscillator.type=type;
    oscillator.frequency.setValueAtTime(frequency,now);
    oscillator.frequency.exponentialRampToValueAtTime(end,now+duration);
    envelope.gain.setValueAtTime(.0001,now);
    envelope.gain.exponentialRampToValueAtTime(volume,now+attack);
    envelope.gain.exponentialRampToValueAtTime(.0001,now+duration);
    oscillator.connect(envelope).connect(master);
    oscillator.start(now);
    oscillator.stop(now+duration+.02);
  }

  function crunch(now,frequency,end,duration,volume,type='bandpass'){
    const source=context.createBufferSource();
    const filter=context.createBiquadFilter();
    const envelope=context.createGain();
    source.buffer=noise;
    filter.type=type;
    filter.Q.value=.86;
    filter.frequency.setValueAtTime(frequency,now);
    filter.frequency.exponentialRampToValueAtTime(end,now+duration);
    envelope.gain.setValueAtTime(volume,now);
    envelope.gain.exponentialRampToValueAtTime(.0001,now+duration);
    source.connect(filter).connect(envelope).connect(master);
    source.start(now);
    source.stop(now+duration);
  }

  return {
    get enabled(){return enabled;},
    unlock,
    flyover(active){
      touring=active;
      if(active&&navigator.userActivation?.isActive)unlock();
      mix();
    },
    dispose(){
      if(background){
        document.removeEventListener('visibilitychange',mix);
        background.stop();
      }
      context?.close().catch(()=>{});
    },
    toggle(){
      enabled=!enabled;
      try {if(persistent)localStorage.setItem('landing-spot-sound',enabled?'on':'off');} catch { /* Storage is optional. */ }
      if(enabled)unlock();
      if(master)master.gain.setTargetAtTime(enabled ? .49 : 0,context.currentTime,.018);
      return enabled;
    },
    play(event,power=1){
      if(!enabled||!context)return;
      const now=context.currentTime;
      if(event==='clubs')return rustle();
      if(recordings.has(event)){
        recordings.get(event).then(buffer=>{
          if(!buffer||!enabled)return;
          const source=context.createBufferSource();
          const level=context.createGain();
          source.buffer=buffer;
          const strength=event==='chip'?.66+power*.34:.58+power*.39;
          level.gain.value=event==='putt'?.55+power*.27:strength;
          source.connect(level).connect(master);
          source.start();
        });
      }else if(event==='sand'){
        crunch(now,800,270,.22,.28,'lowpass');
        tone(now,125,65,.08,.08);
      }else if(event==='land'){
        crunch(now,850,220,.085,.21,'lowpass');
        tone(now,190,80,.09,.22);
      }else if(event==='sizzle'){
        crunch(now,290,100,.31,.48,'lowpass');
        crunch(now+.018,7100,1550,.32,.24);
        crunch(now+.21,4400,900,.32,.09);
      }else if(event==='splash'){
        crunch(now,1100,330,.28,.30);
        tone(now,190,310,.15,.16);
        tone(now+.065,275,505,.14,.11);
      }
    },
  };
}
